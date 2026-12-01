/**
 * GİB plan Excel'ini (şablon / final) içe aktarma.
 *
 * `readGibPlanWorkbook` Görevler, Kaynaklar, Yük, PoC kalemleri ve RC takvimi sayfalarını okur;
 * `planGibImport` uygulamadaki projeyle farkı çıkarır ve yeni projeyi üretir:
 *  - var olan görevlerde sorumlu, efor, ilerleme, RC etiketi / sprint penceresi, faz etiketi,
 *  - Excel'de olup uygulamada olmayan görevler (yeni kayıt),
 *  - kaynaklar (yeni kişiler, katılım, takım),
 *  - `rcPlan`: haftalık yük, test atamaları, kişi müsaitlikleri, görev bilgileri, PoC kalemleri.
 * İçe aktarılan görevlere plan kilidi konur (Jira eşitlemesi planı ezmez).
 */
import type ExcelJS from 'exceljs';
import type { Person, Project, Resource, Task, TaskStatus } from '../../../types';
import { alignRcVersions, isRcLabel, sprintNumberByName } from '../../planning/rcPlan';
import { DEFAULT_PLAN_LOCK, lockTasks } from '../../planning/planLock';
import type { RcPlan, RcPlanLoad, RcPlanPerson, RcPlanPocItem, RcPlanTaskMeta, RcPlanTest } from '../../planning/rcPlanStore';
import { GIB_REFERENCE } from './model';

export interface GibTaskRow {
    key: string; summary: string; type: string; team: string; assignee: string; group: string | null; epic: string | null;
    rc: string; startRc: string | null; effort: number | null; remaining: number | null; pct: number | null; status: string;
    jiraStatus: string | null; boardStatus: string | null; jiraRc: string | null; boardRc: string | null;
    testWeek: string | null; tester: string | null; testDays: number | null; effortSource: string | null; source: string | null;
    reviewer: string | null; note: string | null; scope: boolean;
}
export interface ParsedGibPlan {
    tasks: GibTaskRow[];
    people: RcPlanPerson[];
    loads: RcPlanLoad[];
    poc: RcPlanPocItem[];
    target: number;
    testWeekFactor?: number;
}

// ---------------------------------------------------------------- okuma

type Raw = ExcelJS.CellValue;
const cellText = (v: Raw): string => {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (typeof v === 'object') {
        if ('richText' in v) return v.richText.map(r => r.text).join('');
        if ('result' in v) return cellText((v as { result?: Raw }).result ?? null);
        if ('text' in v) return String((v as { text: unknown }).text ?? '');
        if ('formula' in v || 'sharedFormula' in v) return '';
        if ('error' in v) return '';
    }
    return String(v).trim();
};
const cellNum = (v: Raw): number | null => {
    if (typeof v === 'number') return v;
    if (v && typeof v === 'object' && 'result' in v) return cellNum((v as { result?: Raw }).result ?? null);
    const s = cellText(v).replace('%', '').replace(',', '.');
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
};

const rowsOf = (ws: ExcelJS.Worksheet | undefined, headerRow: number) => {
    if (!ws) return { header: new Map<string, number>(), rows: [] as ExcelJS.Row[] };
    const header = new Map<string, number>();
    ws.getRow(headerRow).eachCell((c, col) => { const t = cellText(c.value); if (t) header.set(t, col); });
    const rows: ExcelJS.Row[] = [];
    for (let r = headerRow + 1; r <= ws.rowCount; r++) rows.push(ws.getRow(r));
    return { header, rows };
};

const WEEK_OF_AVAIL = (h: string) => { const m = /^Müsaitlik\s+(.+)$/i.exec(h); if (!m) return null; return /final/i.test(m[1]) ? 'TEST' : m[1].trim(); };

export const readGibPlanWorkbook = (wb: ExcelJS.Workbook): ParsedGibPlan => {
    const sheet = (n: string) => wb.getWorksheet(n);
    if (!sheet('Görevler')) throw new Error('Excel\'de "Görevler" sayfası yok; GİB plan şablonu bekleniyor.');
    // Görevler
    const g = rowsOf(sheet('Görevler'), 1);
    const col = (row: ExcelJS.Row, name: string) => { const c = g.header.get(name); return c ? row.getCell(c).value : null; };
    const tasks: GibTaskRow[] = [];
    for (const row of g.rows) {
        const key = cellText(col(row, 'Jira'));
        if (!key) continue;
        const t = (n: string) => cellText(col(row, n)) || null;
        const pct = cellNum(col(row, 'Tamamlanma %'));
        tasks.push({
            key, summary: cellText(col(row, 'İş')), type: cellText(col(row, 'Tür')) || 'İş', team: cellText(col(row, 'Takım')) || 'Genel', assignee: cellText(col(row, 'Sorumlu')),
            group: t('Grup (board etiketi)'), epic: t('Epic'), rc: cellText(col(row, 'RC (bitiş)')) || 'Havuz', startRc: t('Başlangıç RC'),
            effort: cellNum(col(row, 'Efor (g)')), remaining: cellNum(col(row, 'Kalan (g)')), pct: pct === null ? null : pct <= 1 ? Math.round(pct * 100) : Math.round(pct),
            status: cellText(col(row, 'Durum')), jiraStatus: t('Jira durumu'), boardStatus: t('Board durumu'), jiraRc: t('Jira RC'), boardRc: t('Board RC'),
            testWeek: t('Test haftası'), tester: t('Test sorumlusu'), testDays: cellNum(col(row, 'Test eforu (g)')), effortSource: t('Efor kaynağı'), source: t('Kaynak dosya'),
            reviewer: t('İnceleyen'), note: t('Not'), scope: /^evet$/i.test(cellText(col(row, 'Hedef kapsam (%87,2)'))),
        });
    }
    // Kaynaklar
    const k = rowsOf(sheet('Kaynaklar'), 1);
    const kc = (row: ExcelJS.Row, name: string) => { const c = k.header.get(name); return c ? row.getCell(c).value : null; };
    const availCols = [...k.header.entries()].map(([h, c]) => [WEEK_OF_AVAIL(h), c] as const).filter((x): x is [string, number] => !!x[0]);
    const people: RcPlanPerson[] = [];
    for (const row of k.rows) {
        const name = cellText(kc(row, 'Kişi'));
        const cap = cellNum(kc(row, 'Haftalık kapasite (g)'));
        if (!name || cap === null) continue;
        const availability: Record<string, number> = {};
        availCols.forEach(([w, c]) => { const v = cellNum(row.getCell(c).value); if (v !== null && v !== 1) availability[w] = v; });
        people.push({ name, team: cellText(kc(row, 'Takım')) || 'Genel', role: cellText(kc(row, 'Rol')), weeklyDays: cap, jiraUser: cellText(kc(row, 'Jira kullanıcısı')) || undefined, availability });
    }
    // Yük
    const y = rowsOf(sheet('Yük'), 1);
    const yc = (row: ExcelJS.Row, name: string) => { const c = y.header.get(name); return c ? row.getCell(c).value : null; };
    const loads: RcPlanLoad[] = [];
    for (const row of y.rows) {
        const person = cellText(yc(row, 'Kişi'));
        const days = cellNum(yc(row, 'Gün'));
        if (!person || days === null) continue;
        loads.push({ person, team: cellText(yc(row, 'Takım (kişinin)')), week: cellText(yc(row, 'Hafta')), kind: cellText(yc(row, 'Tür')), ref: cellText(yc(row, 'Jira')), days });
    }
    // PoC kalemleri (başlık 4. satır)
    const poc: RcPlanPocItem[] = [];
    const p = sheet('PoC kalemleri');
    if (p) for (let r = 5; r <= p.rowCount; r++) {
        const row = p.getRow(r);
        const no = cellText(row.getCell(1).value);
        if (!no) continue;
        poc.push([no, cellText(row.getCell(2).value), cellText(row.getCell(3).value), cellNum(row.getCell(4).value) ?? 0, cellText(row.getCell(6).value),
            cellText(row.getCell(9).value) || null, /^evet$/i.test(cellText(row.getCell(10).value)), cellText(row.getCell(5).value)]);
    }
    // Hedef: Özet ya da İlerleme'de "hedefi" yazan satırın sayısal hücresi
    let target = GIB_REFERENCE.target;
    for (const name of ['Özet', 'İlerleme']) {
        const ws = sheet(name);
        if (!ws) continue;
        ws.eachRow(row => row.eachCell((c, cn) => {
            if (/PoC skoru hedefi/i.test(cellText(c.value))) {
                for (let j = cn + 1; j <= cn + 3; j++) { const v = cellNum(row.getCell(j).value); if (v !== null && v > 0 && v <= 1) { target = v; return; } }
            }
        }));
    }
    let testWeekFactor: number | undefined;
    const cal = sheet('RC takvimi');
    if (cal) cal.eachRow(row => { if (cellText(row.getCell(1).value) === 'TEST') testWeekFactor = cellNum(row.getCell(9).value) ?? undefined; });
    return { tasks, people, loads, poc, target, testWeekFactor };
};

// ---------------------------------------------------------------- fark ve uygulama

export interface GibImportChange { key: string; field: string; from: string; to: string }
export interface GibImportResult {
    project: Project;
    changes: GibImportChange[];
    added: string[];
    newPeople: string[];
    /** Excel'deki ad → uygulamadaki kaynak adı (Jira kullanıcısından eşlendi) */
    aliases: Record<string, string>;
    warnings: string[];
}

const STATUS_OF: Record<string, TaskStatus> = {
    'tamamlandı': 'Done' as TaskStatus, 'mutabık – kapatıldı': 'Done' as TaskStatus, 'yapılacak': 'ToDo' as TaskStatus, backlog: 'Backlog' as TaskStatus,
};
const statusFromTr = (s: string): TaskStatus => STATUS_OF[s.toLocaleLowerCase('tr-TR')] || (s ? 'InProgress' as TaskStatus : 'ToDo' as TaskStatus);
const slug = (s: string) => s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const show = (v: unknown) => v === undefined || v === null || v === '' ? '—' : Array.isArray(v) ? v.join(', ') : String(v);

export const planGibImport = (project: Project, people: Person[], parsed: ParsedGibPlan, o: { source: string; now?: Date }): GibImportResult => {
    const now = (o.now || new Date()).toISOString();
    const byName = sprintNumberByName(project.settings.sprintNames);
    const rcNames = Object.values(project.settings.sprintNames || {}).map(s => s.trim());
    const changes: GibImportChange[] = [];
    const warnings: string[] = [];
    const ch = (key: string, field: string, from: unknown, to: unknown) => changes.push({ key, field, from: show(from), to: show(to) });

    // Excel adları → uygulamadaki kaynak adları (Jira kullanıcısı = e-posta yerel kısmı)
    const resNames = new Set(project.resources.map(r => r.name));
    const aliases: Record<string, string> = {};
    for (const p of parsed.people) {
        if (resNames.has(p.name) || !p.jiraUser) continue;
        const person = people.find(x => (x.email || '').toLocaleLowerCase('tr-TR').split('@')[0] === p.jiraUser!.toLocaleLowerCase('tr-TR'));
        const display = person ? `${person.firstName} ${person.lastName}`.trim() : '';
        if (display && resNames.has(display)) aliases[p.name] = display;
    }
    const alias = (n: string | null | undefined) => (n ? aliases[n] || n : '');

    // Kaynaklar
    const resources: Resource[] = [...project.resources];
    const newPeople: string[] = [];
    for (const p of parsed.people) {
        const name = alias(p.name);
        const participation = Math.round((p.weeklyDays / 5) * 100);
        const i = resources.findIndex(r => r.name === name);
        if (i < 0) {
            resources.push({ id: `res-gib-${slug(name)}`, name, unit: p.team, title: p.role, participation });
            newPeople.push(name); ch(name, 'yeni kaynak', '—', `${p.team} · %${participation}`);
            continue;
        }
        const r = resources[i];
        const next = { ...r };
        if (r.participation !== participation) { ch(name, 'katılım', `%${r.participation}`, `%${participation}`); next.participation = participation; }
        if (r.unit !== p.team) { ch(name, 'takım (birim)', r.unit, p.team); next.unit = p.team; }
        resources[i] = next;
    }

    // Görevler
    const groupKey = new Map(Object.entries(GIB_REFERENCE.groupNames).map(([k, v]) => [v, k] as const));
    const groupLabels = new Set(Object.keys(GIB_REFERENCE.groupNames));
    const byKey = new Map(project.tasks.map(t => [t.jiraId?.trim() || t.id, t] as const));
    const touched = new Set<string>();
    const added: string[] = [];
    const rcIdx = (rc: string | null) => (rc ? byName.get(rc.toLocaleUpperCase('tr-TR')) : undefined);
    const labelsFor = (current: string[], row: GibTaskRow): { labels: string[]; include?: boolean; version?: number; span?: number | null; status?: TaskStatus } => {
        let labels = current.filter(l => !isRcLabel(l, byName) && l !== 'backlog' && l !== 'RC1-bulgu');
        const g = row.group ? groupKey.get(row.group) : undefined;
        if (g && !labels.includes(g)) labels = [...labels.filter(l => !groupLabels.has(l)), g];
        const end = rcIdx(row.rc);
        if (end !== undefined) {
            const start = rcIdx(row.startRc) ?? end;
            const span = Math.max(1, end - Math.min(start, end) + 1);
            return { labels: [...labels, rcNames.find(n => n.toLocaleUpperCase('tr-TR') === row.rc.toLocaleUpperCase('tr-TR')) || row.rc], include: true, span };
        }
        if (/^backlog$/i.test(row.rc)) return { labels: [...labels, 'backlog'], include: false, version: 0, span: null, status: 'Backlog' as TaskStatus };
        if (/RC1 bulgusu/i.test(row.rc)) return { labels: [...labels, 'RC1-bulgu'], version: 0, span: null };
        if (!/^havuz$/i.test(row.rc) && !rcNames.includes(row.rc)) warnings.push(`${row.key}: RC "${row.rc}" tanınmadı → Havuz`);
        return { labels, version: 0, span: null };
    };
    const tasks: Task[] = project.tasks.map(t => {
        const row = parsed.tasks.find(r => r.key === (t.jiraId?.trim() || t.id));
        if (!row) return t;
        const key = row.key;
        const next: Task = { ...t };
        const set = <K extends keyof Task>(f: K, v: Task[K], label = String(f)) => {
            if (show(t[f]) === show(v)) return;
            ch(key, label, t[f], v); (next as Task)[f] = v; touched.add(key);
        };
        const who = alias(row.assignee);
        if (who && who !== t.resourceName) set('resourceName', who, 'sorumlu');
        if (row.effort !== null && Math.abs((t.time?.avg ?? 0) - row.effort) > 0.005) set('time', { best: row.effort, avg: row.effort, worst: row.effort }, 'efor (g)');
        if (row.pct !== null && t.status !== ('Done' as TaskStatus) && row.pct !== (t.progressPct ?? null) && !(row.pct === 0 && t.progressPct === undefined)) set('progressPct', row.pct, 'ilerleme %');
        const L = labelsFor(t.labels || [], row);
        const sortedOld = [...(t.labels || [])].sort().join(','), sortedNew = [...L.labels].sort().join(',');
        if (sortedOld !== sortedNew) set('labels', L.labels, 'etiketler (RC / grup)');
        if (L.include !== undefined && (t.includeInSprints !== false) !== L.include) set('includeInSprints', L.include, 'sprintlere dahil');
        if (L.span !== undefined) {
            const span = L.span && L.span > 1 ? L.span : undefined;
            if ((t.sprintSpan || 1) !== (L.span || 1)) set('sprintSpan', span, 'sprint sayısı');
        }
        if (L.version !== undefined && (t.version || 0) !== L.version) set('version', L.version, 'sprint (Havuz)');
        if (L.status && t.status !== L.status) set('status', L.status, 'durum');
        touched.add(key);
        return next;
    });
    for (const row of parsed.tasks) {
        if (byKey.has(row.key)) continue;
        const L = labelsFor([], row);
        const who = alias(row.assignee);
        const eff = row.effort ?? 0;
        const status = L.status || statusFromTr(row.status);
        tasks.push({
            id: `jira-${row.key.toLowerCase()}`, name: row.summary, jiraId: row.key, availability: true, priority: 'Medium', version: L.version ?? 0, predecessor: null,
            unit: row.team, resourceName: who, time: { best: eff, avg: eff, worst: eff }, notes: `GİB plan Excel'inden eklendi (${o.source})`, status,
            labels: L.labels, includeInSprints: L.include ?? true, ...(L.span && L.span > 1 ? { sprintSpan: L.span } : {}),
            issueType: row.type === 'Hata' ? 'bug' : 'task', components: [row.team], ...(row.pct !== null ? { progressPct: row.pct } : {}),
            ...(row.jiraStatus ? { jiraStatus: row.jiraStatus } : {}), estimateSource: 'user', createdAt: now, updatedAt: now,
        } as Task);
        added.push(row.key); touched.add(row.key);
        ch(row.key, 'yeni görev', '—', `${row.summary} · ${who || '—'} · ${row.rc}`);
    }
    const locked = lockTasks(tasks, touched, DEFAULT_PLAN_LOCK, `excel:${o.source}`, now);

    // rcPlan
    const meta: Record<string, RcPlanTaskMeta> = {};
    const tests: RcPlanTest[] = [];
    for (const r of parsed.tasks) {
        const m: RcPlanTaskMeta = {
            type: r.type, team: r.team, ...(r.group ? { group: r.group } : {}), ...(r.epic ? { epic: r.epic } : {}), ...(r.boardStatus ? { boardStatus: r.boardStatus } : {}),
            ...(r.boardRc ? { boardRc: r.boardRc } : {}), ...(r.jiraRc ? { jiraRc: r.jiraRc } : {}), ...(r.reviewer ? { reviewer: alias(r.reviewer) } : {}),
            ...(r.effortSource ? { effortSource: r.effortSource } : {}), ...(r.source ? { source: r.source } : {}), ...(r.scope ? { scope: true } : {}), ...(r.note ? { note: r.note } : {}),
            ...(r.status ? { status: r.status } : {}), ...(r.jiraStatus ? { jiraStatus: r.jiraStatus } : {}),
        };
        meta[r.key] = m;
        if (r.testWeek && r.tester) tests.push({ key: r.key, week: r.testWeek, testedRc: r.rc, tester: alias(r.tester), days: r.testDays ?? 0 });
    }
    const rcPlan: RcPlan = {
        source: o.source, importedAt: now, target: parsed.target, ...(parsed.testWeekFactor !== undefined ? { testWeekFactor: parsed.testWeekFactor } : {}),
        people: parsed.people.map(p => ({ ...p, name: alias(p.name) })),
        loads: parsed.loads.map(l => ({ ...l, person: alias(l.person) })),
        tests, tasks: meta, poc: parsed.poc, snapshots: project.rcPlan?.snapshots || [],
    };
    const nextProject = alignRcVersions({ ...project, resources, tasks: locked, rcPlan });
    return { project: nextProject, changes, added, newPeople, aliases, warnings };
};
