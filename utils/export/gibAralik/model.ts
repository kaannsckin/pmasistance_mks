/**
 * GİB Aralık planı — Excel şablonunun veri modeli.
 *
 * Uygulamadaki güncel projeden (görevler, kaynaklar, sprint adları, izinler) şablonun
 * beklediği modeli kurar. Referans: docs/gib-aralik/generator_build_data.py ve
 * generator_adjust.py. Uygulamada karşılığı olmayan veriler (PoC test kalemleri,
 * %87,2 hedef kapsamı, EMS Board durumu/RC, inceleyen, efor kaynağı, kişi rolleri)
 * `reference.json`'dan gelir.
 *
 * Plan alanları uygulamadan okunur:
 *   RC (bitiş)      = RC etiketi (yoksa version + sprintSpan − 1; bkz. utils/planning/rcPlan)
 *   Başlangıç RC    = bitiş RC − sprintSpan + 1
 *   Sorumlu         = resourceName
 *   Efor            = time.avg (gün)
 *   Tamamlanma %    = progressPct (yoksa Jira harcanan / kalan)
 *   Grup            = faz etiketi (spam, shared-mailbox …)
 *   RC1 bulgusu / Backlog / Mutabık / Aktivite = etiketler (RC1-bulgu, backlog, mutabik-kapatildi, aktivite)
 */
import type { Leave, Person, Project, Task } from '../../../types';
import { TaskStatus } from '../../../types';
import { rcWindowOf, sprintNumberByName } from '../../planning/rcPlan';
import { rcWeeksOf } from '../../planning/rcWeeks';
import REF from './reference.json';

export type TaskRef = { status?: string; jiraStatus?: string; type?: string; team?: string; reviewer?: string; epic?: string; jiraRc?: string; boardRc?: string; boardStatus?: string; effortSource?: string; source?: string; scope?: boolean };
export interface GibReference {
    /** Referans anlık görüntüsünün zamanı (Jira dışa aktarımı); uygulama kaydı bundan eskiyse referanstaki Jira/pano durumu kullanılır */
    asOf: string;
    target: number;
    sharedOriginal: Record<string, number>;
    tasks: Record<string, TaskRef>;
    /** [test no, alan, önem, ağırlık, PoC sonucu, Jira, değerlendirme dışı, başlık] */
    poc: [string, string, string, number, string, string | null, boolean, string][];
    /** kişi → [takım, rol] */
    roles: Record<string, [string, string]>;
    phases: {
        spam: { label: string; person: string; rcs: string[]; alloc: Record<string, number>; title: string };
        shared: { label: string; person: string; devShare: number; devWeeks: string[]; testWeek: string; title: string };
    };
    testFill: string[];
    groupNames: Record<string, string>;
}
export const GIB_REFERENCE = REF as unknown as GibReference;

export const TEAMS = ['EMS', 'İstemci', 'Destek', 'Genel', 'DSS'] as const;
export type Team = typeof TEAMS[number] | string;

export interface GTask {
    key: string;
    id: string;
    summary: string;
    type: string;
    team: string;
    assignee: string;
    reviewer: string | null;
    group: string | null;
    epic: string | null;
    rc: string;
    startRc: string | null;
    start: Date | null;
    end: Date | null;
    effort: number | null;
    remaining: number | null;
    pct: number;
    status: string;
    jiraStatus: string | null;
    boardStatus: string | null;
    jiraRc: string | null;
    boardRc: string | null;
    testWeek: string | null;
    tester: string | null;
    testEff: number;
    effortSrc: string | null;
    src: string | null;
    notes: string[];
    flags: [string, string][];
    scope: boolean;
    backlog: boolean;
    rc1Finding: boolean;
    mutabik: boolean;
    done: boolean;
    research: boolean;
}
export interface GTest { week: string; rc: string; key: string; summary: string; type: string; team: string; dev: string; tester: string; start: Date; end: Date; eff: number; jstatus: string | null; bstatus: string | null; tstatus: string; note: string }
export interface GLoad { p: string; team: string; w: string; kind: string; key: string; d: number }
export interface GActivity { p: string; team: string; w: string; text: string; d: number; pct: number }
/** [kişi, takım, rol, haftalık kapasite (g), Jira kullanıcısı] */
export type GResource = [string, string, string, number, string];
export interface GWeek { code: string; label: string; mon: Date; fri: Date; relFrom: Date | null; relTo: Date | null; testFrom: Date | null; testTo: Date | null; factor: number; note: string }
export interface GPocItem { no: string; alan: string; onem: string; w: number; poc: string; keys: string[]; excluded: boolean; title: string; rc: string | null }
export interface GSharedItem { key: string; summary: string; rem: number | null; plan: number; drop: number }

export interface GibModel {
    projectName: string;
    today: Date;
    cur: string;
    weeks: GWeek[];
    W: string[];
    tasks: GTask[];
    tests: GTest[];
    load: GLoad[];
    resources: GResource[];
    avail: Map<string, number>;
    activities: GActivity[];
    phaseNotes: [string, string, string][];
    spamAlloc: Record<string, number>;
    sharedAlloc: Record<string, number>;
    sharedItems: GSharedItem[];
    sharedTotal: { rem: number; plan: number; drop: number } | null;
    pulled: Record<string, { start: string; clusters: string[]; n: number }>;
    poc: GPocItem[];
    target: number;
    rc2bugs: string[];
    testers: string[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const ymd = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const lower = (s: string) => s.toLocaleLowerCase('tr-TR');

const JIRA_STATUS: Record<string, string> = {
    CLOSED: 'Closed', RESOLVED: 'Resolved', TESTING: 'Testing', 'IN PROGRESS': 'In Progress', OPEN: 'Open', REOPENED: 'Reopened',
    'IN REVIEW': 'In Review', 'TO DO': 'To Do', BACKLOG: 'Backlog', BLOCKED: 'Blocked', ANALYSIS: 'Analysis', REJECTED: 'Rejected', POSTPONED: 'Postponed',
};
export const jiraStatusLabel = (s?: string): string | null => {
    if (!s) return null;
    const u = s.trim().toLocaleUpperCase('en-US');
    return JIRA_STATUS[u] || s;
};

/** EMS panosundan gelen kayıtlarda `jiraStatus` pano kolonunu taşır (Türkçe ad) */
const isBoardColumn = (s?: string) => !!s && !JIRA_STATUS[s.trim().toLocaleUpperCase('en-US')] && /[a-zçğıöşü]/i.test(s) && /[çğıİöşüÇĞÖŞÜ]|Devam|Yapılacak|Süren|Bloklandı|İncelemede|Tamamlandı/.test(s);
const JMAP: Record<string, string> = { Closed: 'Tamamlandı', Resolved: 'Tamamlandı', Testing: 'Testte', 'In Progress': 'Devam ediyor', Reopened: 'Yeniden açıldı', Open: 'Yapılacak', 'In Review': 'İncelemede' };

/**
 * Jira'dan okunan durum → plan kaydındaki (RC planı `tasks`) durum alanları. EMS panosunun
 * Türkçe kolonu pano durumu olarak, Jira iş akışı durumu Jira durumu olarak yazılır.
 */
export const planStatusFromJira = (status: string, category: 'new' | 'indeterminate' | 'done' | null): { status: string; jiraStatus?: string; boardStatus?: string } => {
    const s = status.trim();
    if (isBoardColumn(s)) return { status: category === 'done' ? 'Tamamlandı' : s, boardStatus: s };
    const jira = jiraStatusLabel(s) || s;
    return { status: JMAP[jira] || (category === 'done' ? 'Tamamlandı' : category === 'indeterminate' ? 'Devam ediyor' : 'Yapılacak'), jiraStatus: jira };
};

const statusTr = (t: Task, labels: Set<string>, jira: string | null, board: string | null): string => {
    if (labels.has('mutabik-kapatildi')) return 'Mutabık – kapatıldı';
    if (board) return t.status === TaskStatus.Done && board !== 'Tamamlandı' ? 'Tamamlandı' : board;
    if (jira && JMAP[jira]) return JMAP[jira];
    if (t.status === TaskStatus.Done) return 'Tamamlandı';
    if (t.status === TaskStatus.InProgress) return 'Devam ediyor';
    return 'Yapılacak';
};

const teamOf = (t: Task, labels: Set<string>, ref?: TaskRef): string => {
    if (labels.has('board') || ref?.boardStatus || ref?.boardRc) return 'EMS'; // EMS Board'daki her iş EMS
    const c = (t.components || []).map(x => x.trim());
    if (c.includes('EMS')) return 'EMS';
    if (c.includes('İstemci')) return 'İstemci';
    if (c.includes('Destek')) return 'Destek';
    if (c.includes('DSS')) return 'DSS';
    if (ref?.team) return ref.team;
    if (c.length) return 'Genel';
    const u = t.unit === 'Test' ? 'Destek' : t.unit;
    return (TEAMS as readonly string[]).includes(u) ? u : 'Genel';
};

export interface BuildOptions {
    today?: Date;
    /**
     * "Bu hafta" sayılacak hafta kodu (RC3 …). Verilmezse RC planında başlatılan hafta
     * (`rcPlan.activeWeek`, Haftayı bitir akışı), o da yoksa bugünün tarihi belirler.
     */
    week?: string;
    people?: Person[];
    leaves?: Leave[];
    reference?: GibReference;
}

/** Uygulamadaki projeden şablon modeli */
export const buildGibModel = (project: Project, opts: BuildOptions = {}): GibModel => {
    // RC planı (Excel'den aktarılan haftalık plan) varsa referans verinin yerine o kullanılır
    const plan = project.rcPlan;
    const REFD: GibReference = opts.reference || (plan ? {
        ...GIB_REFERENCE, asOf: plan.importedAt, target: plan.target, poc: plan.poc,
        tasks: plan.tasks as Record<string, TaskRef>,
        roles: Object.fromEntries(plan.people.map(x => [x.name, [x.team, x.role]] as [string, [string, string]])),
    } : GIB_REFERENCE);
    const today = ymd(opts.today || new Date());

    // ---- hafta takvimi (uygulamanın sprint takviminden) + final test haftası
    const rcw = [...rcWeeksOf(project).values()].sort((a, b) => a.version - b.version);
    if (!rcw.length) throw new Error('Projede adlı sprint (RC) tanımlı değil; GİB şablonu RC takvimi ister.');
    const weeks: GWeek[] = rcw.map((w, i) => {
        const mon = ymd(w.start), fri = addDays(mon, 4);
        const relFrom = fri, relTo = addDays(mon, 6);
        const testFrom = addDays(mon, 7), testTo = addDays(mon, 11);
        return { code: w.name, label: w.name, mon, fri, relFrom, relTo, testFrom, testTo, factor: 1, note: i === 0 ? '' : '' };
    });
    const lastMon = weeks[weeks.length - 1].mon;
    const finalMon = addDays(lastMon, 7);
    // Final test haftasında resmî tatil (1 Ocak) → kapasite %80
    const holiday = [0, 1, 2, 3, 4].some(k => { const d = addDays(finalMon, k); return d.getMonth() === 0 && d.getDate() === 1; });
    weeks.push({ code: 'TEST', label: 'Final test', mon: finalMon, fri: addDays(finalMon, 4), relFrom: null, relTo: null, testFrom: null, testTo: null, factor: plan?.testWeekFactor ?? (holiday ? 0.8 : 1), note: '' });
    const W = weeks.map(w => w.code);
    const WI = new Map(W.map((w, i) => [w, i] as const));
    const MON = new Map(weeks.map(w => [w.code, w.mon] as const));
    let curIdx = 0;
    weeks.forEach((w, i) => { if (today >= w.mon) curIdx = i; });
    const fixedWeek = opts.week ?? plan?.activeWeek;
    if (fixedWeek && WI.has(fixedWeek)) curIdx = WI.get(fixedWeek)!;
    const CUR = W[curIdx];
    const wi = (w: string | null | undefined) => (w && WI.has(w) ? WI.get(w)! : 99);
    const devWeeks = W.slice(0, -1); // RC1..RC6
    const byName = sprintNumberByName(project.settings.sprintNames);
    const nameOfSprint = (n: number) => project.settings.sprintNames?.[String(n)]?.trim() || '';
    weeks.forEach((w, i) => {
        if (w.code === 'TEST') w.note = `Final test ve bulgu haftası${w.factor < 1 ? ' · 1 Oca tatil (kapasite %80)' : ''}`;
        else if (i < curIdx - 1) w.note = 'Geçmiş';
        else if (i === curIdx - 1) w.note = 'Geçen hafta · testi bu hafta (Destek)';
        else if (i === curIdx) w.note = `Bu hafta geliştirme · testi ${w.testFrom!.getDate()} ${MONTHS[w.testFrom!.getMonth()]} kurulumla`;
    });

    // ---- görevler
    const groupNames = REFD.groupNames;
    const asOf = Date.parse(REFD.asOf) || 0;
    const groupLabels = Object.keys(groupNames);
    const activitiesSrc: Task[] = [];
    const tasks: GTask[] = [];
    for (const t of project.tasks) {
        const labels = new Set((t.labels || []).map(lower));
        if (labels.has('aktivite')) { activitiesSrc.push(t); continue; }
        const key = t.jiraId?.trim() || t.id;
        const ref = REFD.tasks[key];
        const win = rcWindowOf(t, byName);
        const rcFind = labels.has('rc1-bulgu'), backlog = labels.has('backlog'), mutabik = labels.has('mutabik-kapatildi');
        // Aralık planına ait olmayan, etiketsiz backlog kayıtları dışarıda
        if (!win && !rcFind && !backlog && !ref && (t.status === TaskStatus.Backlog || t.includeInSprints === false || !(t.version > 0))) continue;
        // RC planı varsa: planda olmayan kayıt yalnız bir RC'ye atanmışsa (sonradan eklenen iş) görünür
        if (plan && !ref && !win) continue;
        let rc: string;
        let startRc: string | null = null;
        if (rcFind) rc = 'RC1 bulgusu';
        else if (backlog) rc = 'Backlog';
        else if (win) { rc = nameOfSprint(win.end); startRc = nameOfSprint(win.start); }
        // RC etiketi olmayan kayıt: yalnız kapanmış / testteki iş sprintine göre RC'ye düşer (çözülme haftası); açık iş Havuz
        else if ((t.status === TaskStatus.Done || /^testing$/i.test(t.jiraStatus || '')) && t.version > 0 && t.includeInSprints !== false && nameOfSprint(t.version + Math.max(1, t.sprintSpan || 1) - 1)) {
            const end = t.version + Math.max(1, t.sprintSpan || 1) - 1;
            rc = nameOfSprint(end); startRc = nameOfSprint(t.version);
        } else rc = 'Havuz';
        if (!WI.has(rc)) startRc = null;
        // Jira / pano durumu: uygulama kaydı referans anından eskiyse referanstaki (daha yeni) değer
        const lastChange = t.statusLog?.length ? t.statusLog[t.statusLog.length - 1].at : t.resolvedAt || t.startedAt || '';
        const appAt = Date.parse(lastChange) || 0; // son durum değişikliği (eşitleme zamanı Jira durumunu yenilemeyebilir)
        const refNewer = !!ref && (!t.jiraStatus || appAt < asOf);
        const appBoard = isBoardColumn(t.jiraStatus) ? t.jiraStatus!.trim() : null;
        const jiraStatus = refNewer && ref ? (ref.jiraStatus || null) : appBoard ? null : jiraStatusLabel(t.jiraStatus);
        const boardStatus = refNewer && ref ? (ref.boardStatus || null) : appBoard || ref?.boardStatus || null;
        const status = refNewer && ref?.status && !mutabik ? ref.status : statusTr(t, labels, jiraStatus, boardStatus);
        const done = status === 'Tamamlandı' || mutabik;
        const group = groupLabels.find(g => labels.has(g)) || null;
        let type = t.jiraIssueType === 'Bug' || t.issueType === 'bug' ? 'Hata' : t.jiraIssueType === 'Change Request' ? 'CR' : 'İş';
        if (ref?.type === 'Üst kayıt') type = 'Üst kayıt';
        const effort = t.time?.avg > 0 ? r2(t.time.avg) : null;
        const spent = t.actualHours, remH = t.remainingEstimateHours;
        let pct: number;
        if (done) pct = 100;
        else if (typeof t.progressPct === 'number') pct = t.progressPct;
        else if (spent && remH !== undefined && spent + remH > 0) pct = Math.round(100 * spent / (spent + remH));
        else pct = status === 'Testte' ? 90 : 0;
        let remaining: number | null;
        if (done) remaining = 0;
        else if (effort && typeof t.progressPct === 'number') remaining = r2(effort * (1 - pct / 100));
        else if (typeof remH === 'number') remaining = r2(remH / 8);
        else remaining = effort ? r2(effort * (1 - pct / 100)) : null;
        const team = plan && ref?.team ? ref.team : teamOf(t, labels, ref);
        const notes: string[] = [];
        const flags: [string, string][] = [];
        if (t.notes && /EMS Board'dan eklendi/.test(t.notes)) notes.push(t.notes.split('\n')[0]);
        if (ref?.jiraRc && ref.boardRc && ref.jiraRc !== ref.boardRc) flags.push(['Jira RC etiketi farklı', `Board: ${ref.boardRc} · Jira: ${ref.jiraRc}`]);
        if (t.jiraPlanDiff) Object.entries(t.jiraPlanDiff).forEach(([f, d]) => d && flags.push(['Jira farkı (plan kilidi)', `${f}: plan ${d.local} · Jira ${d.jira}`]));
        if (!done && WI.has(rc) && !effort && type !== 'Üst kayıt') flags.push(['Tahmin yok', `${team} · ${t.resourceName || '—'}`]);
        if (mutabik) notes.push("Müşteri ile mutabık kalınarak kapatıldı → PoC'de karşılandı");
        if (rcFind) notes.push("RC1 testi bulgusu; düzeltme RC'si atanmadı");
        if (backlog) notes.push("Backlog'a alındı (Aralık dışı)");
        if (rc === nameOfSprint(curIdx) && !done && WI.get(rc)! < curIdx) notes.push(`${rc} bitmedi → ${rc} testine dahil, testte doğrulanacak`);
        tasks.push({
            key, id: t.id, summary: t.name, type, team, assignee: t.resourceName || '', reviewer: ref?.reviewer || null, group: group ? groupNames[group] : null,
            epic: ref?.epic || null, rc, startRc, start: null, end: null, effort, remaining, pct, status, jiraStatus,
            boardStatus, jiraRc: ref?.jiraRc || null, boardRc: ref?.boardRc || null, testWeek: null, tester: null, testEff: 0,
            effortSrc: ref?.effortSource || (t.estimateSource === 'jira' ? 'Jira tahmini' : t.estimateSource === 'user' ? 'Plan (kullanıcı)' : null),
            src: ref?.source || null, notes, flags, scope: !!ref?.scope, backlog, rc1Finding: rcFind, mutabik, done,
            research: /Araştırma/i.test(t.name),
        });
    }
    for (const t of tasks) {
        if (!WI.has(t.rc)) continue;
        if (!t.startRc || !WI.has(t.startRc)) t.startRc = t.rc;
        t.start = MON.get(t.startRc)!;
        t.end = addDays(MON.get(t.rc)!, 4);
        if (t.startRc !== t.rc) t.notes.push(`Çok haftalık: ${t.startRc}–${t.rc}`);
    }

    // ---- kaynaklar
    const resList = project.resources.filter(r => r.name.trim());
    const known = new Set(resList.map(r => r.name));
    const order = Object.keys(REFD.roles);
    const extraPeople = [...new Set(tasks.map(t => t.assignee).filter(a => a && !known.has(a)))];
    const resources: GResource[] = plan ? [
        ...plan.people.map(x => [x.name, x.team, x.role, x.weeklyDays, x.jiraUser || ''] as GResource),
        ...[...new Set(tasks.map(t => t.assignee).filter(a => a && !plan.people.some(x => x.name === a)))].map(p => [p, tasks.find(t => t.assignee === p)?.team || 'Genel', '', 5, ''] as GResource),
    ] : [
        ...resList.map(r => {
            const role = REFD.roles[r.name];
            const team = r.unit === 'Test' ? 'Destek' : r.unit || role?.[0] || 'Genel';
            return [r.name, team, role?.[1] || r.title || '', r2(5 * (r.participation ?? 100) / 100), ''] as GResource;
        }),
        ...extraPeople.map(p => [p, REFD.roles[p]?.[0] || tasks.find(t => t.assignee === p)?.team || 'Genel', REFD.roles[p]?.[1] || '', 5, ''] as GResource),
    ].sort((a, b) => {
        const ia = order.indexOf(a[0]), ib = order.indexOf(b[0]);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a[0].localeCompare(b[0], 'tr');
    });
    const BASE = new Map(resources.map(r => [r[0], r[3]] as const));
    const HOME = new Map(resources.map(r => [r[0], r[1]] as const));
    // izin: izin gerekçesinde RC adı geçiyorsa o haftanın müsaitliği düşer (aa × ayın iş günü)
    const avail = new Map<string, number>();
    const personName = new Map((opts.people || []).map(p => [p.id, `${p.firstName} ${p.lastName}`.trim()] as const));
    for (const l of opts.leaves || []) {
        const name = personName.get(l.personId);
        if (!name) continue;
        const wk = W.find(w => w !== 'TEST' && new RegExp(`\\b${w}\\b`, 'i').test(l.reason || ''));
        if (!wk) continue;
        const days = workdaysInMonth(l.year, l.month) * l.aa;
        avail.set(`${name}|${wk}`, Math.max(0, r2(1 - days / 5)));
    }
    if (plan) { avail.clear(); plan.people.forEach(x => Object.entries(x.availability || {}).forEach(([w, v]) => avail.set(`${x.name}|${w}`, v))); }
    const AV = (p: string, w: string) => avail.get(`${p}|${w}`) ?? 1;
    const factor = (w: string) => weeks[WI.get(w)!]?.factor ?? 1;
    const cap = (p: string, w: string) => (BASE.get(p) ?? 5) * factor(w) * AV(p, w);
    const destek = resources.filter(r => r[1] === 'Destek').map(r => r[0]);
    const TESTERS = destek.length ? destek : REFD.testFill;

    const tests: GTest[] = [];
    let load: GLoad[] = [];
    let activities: GActivity[] = [];
    const phaseNotes: [string, string, string][] = [];
    const spamAlloc: Record<string, number> = {};
    const sharedAlloc: Record<string, number> = {};
    let sharedItems: GSharedItem[] = [];
    let sharedTotal: GibModel['sharedTotal'] = null;
    const testStatus = (t: GTask, tw: string) => {
        const js = t.jiraStatus, twI = WI.get(tw)!;
        return twI < curIdx ? (js === 'Closed' ? 'Tamamlandı (geçmiş)' : js === 'Testing' ? 'Testte' : 'Kapandı/çözüldü')
            : twI === curIdx ? (js === 'Closed' ? 'Test geçti' : js === 'Testing' ? 'Testte' : t.done ? 'Test bekliyor' : 'Geliştirme sürüyor – testte doğrulanacak')
            : 'Planlandı';
    };
    if (plan) {
        // ---- saklanan plan: test atamaları, haftalık yük, aktiviteler olduğu gibi (durumlar canlı)
        const byKeyT = new Map(tasks.map(t => [t.key, t] as const));
        for (const x of plan.tests) {
            const t = byKeyT.get(x.key);
            if (!t || !WI.has(x.week)) continue;
            t.testWeek = x.week; t.tester = x.tester; t.testEff = x.days;
            tests.push({ week: x.week, rc: t.rc, key: t.key, summary: t.summary, type: t.type, team: t.team, dev: t.assignee, tester: x.tester, start: MON.get(x.week)!, end: addDays(MON.get(x.week)!, 4),
                eff: x.days, jstatus: t.jiraStatus, bstatus: t.boardStatus, tstatus: testStatus(t, x.week), note: '' });
        }
        load = plan.loads.filter(l => WI.has(l.week)).map(l => ({ p: l.person, team: l.team || HOME.get(l.person) || 'Genel', w: l.week, kind: l.kind, key: l.ref, d: l.days }));
        activities = load.filter(x => x.kind === 'Aktivite').map(x => ({ p: x.p, team: x.team, w: x.w, text: x.key, d: x.d, pct: x.d / ((BASE.get(x.p) ?? 5) * factor(x.w)) }));
        load.forEach(x => {
            if (x.key === 'GRUP: Spam') spamAlloc[x.w] = r2((spamAlloc[x.w] || 0) + x.d);
            if (x.key === 'GRUP: Shared mailbox') sharedAlloc[x.w] = r2((sharedAlloc[x.w] || 0) + x.d);
        });
        const sh = REFD.phases.shared;
        const shTasks = tasks.filter(t => t.group === (groupNames[sh.label] || sh.title) && t.assignee === sh.person && !t.done);
        if (shTasks.length && Object.keys(sharedAlloc).length) {
            sharedItems = [...shTasks].sort((a, b) => a.key.localeCompare(b.key)).map(t => {
                const planned = t.remaining || 0;
                const orig = REFD.sharedOriginal[t.key] ?? t.remaining;
                return { key: t.key, summary: t.summary, rem: orig, plan: planned, drop: r2((orig || 0) - planned) };
            });
            const origTot = sharedItems.reduce((a, x) => a + (x.rem || 0), 0), shRem = shTasks.reduce((a, t) => a + (t.remaining || 0), 0);
            sharedTotal = { rem: r2(origTot), plan: r2(shRem), drop: r2(origTot - shRem) };
            phaseNotes.push(['Shared mailbox faz planı', sh.person, `${shTasks.length} iş · kalan ${shRem.toFixed(1)} g · haftalık plan: ${Object.entries(sharedAlloc).map(([w, d]) => `${w} ${d}`).join(' · ')} g`]);
        }
        if (Object.keys(spamAlloc).length) phaseNotes.push(['Spam grubu faz planı', REFD.phases.spam.person, `Haftalık plan: ${Object.entries(spamAlloc).map(([w, d]) => `${w} ${d}`).join(' · ')} g`]);
    } else {
    // ---- test atamaları (RC n → RC n+1 haftası)
    const TEST_EFF: Record<string, number> = { Hata: 0.25, İş: 0.5, CR: 0.5 };
    const testerLoad = new Map<string, number>();
    const sorted = [...tasks].sort((a, b) => wi(a.rc) - wi(b.rc) || a.team.localeCompare(b.team, 'tr') || a.key.localeCompare(b.key));
    for (const t of sorted) {
        if (!devWeeks.includes(t.rc) || t.type === 'Üst kayıt') continue;
        if (t.team === 'Destek' || t.team === 'DSS' || t.research || t.mutabik) continue;
        const tw = W[WI.get(t.rc)! + 1];
        const tester = TESTERS.includes(t.assignee) && t.team !== 'EMS' ? t.assignee
            : [...TESTERS].sort((a, b) => (testerLoad.get(`${a}|${tw}`) || 0) - (testerLoad.get(`${b}|${tw}`) || 0) || TESTERS.indexOf(a) - TESTERS.indexOf(b))[0];
        const te = TEST_EFF[t.type] ?? 0.5;
        testerLoad.set(`${tester}|${tw}`, (testerLoad.get(`${tester}|${tw}`) || 0) + te);
        t.testWeek = tw; t.tester = tester; t.testEff = te;
        const js = t.jiraStatus;
        const twI = WI.get(tw)!;
        const tstat = testStatus(t, tw);
        tests.push({ week: tw, rc: t.rc, key: t.key, summary: t.summary, type: t.type, team: t.team, dev: t.assignee, tester, start: MON.get(tw)!, end: addDays(MON.get(tw)!, 4),
            eff: te, jstatus: js, bstatus: t.boardStatus, tstatus: tstat, note: t.notes.filter(n => /RC\d testine/.test(n)).join('; ') });
        if (twI >= curIdx) load.push({ p: tester, team: HOME.get(tester) || 'Destek', w: tw, kind: 'Test', key: t.key, d: te });
    }
    // ---- geliştirme yükü: kalan efor başlangıç..bitiş haftalarına (en erken bu hafta)
    for (const t of tasks) {
        if (t.done || !devWeeks.includes(t.rc) || !t.remaining) continue;
        const ri = WI.get(t.rc)!;
        const wk = ri < curIdx ? [CUR] : W.slice(Math.max(curIdx, wi(t.startRc)), ri + 1);
        const per = t.remaining / wk.length;
        for (const w of wk) load.push({ p: t.assignee, team: HOME.get(t.assignee) || t.team, w, kind: 'Geliştirme', key: t.key, d: r3(per) });
    }

    // ---- faz planları (generator_adjust.py)
    const sp = REFD.phases.spam;
    const spamTitle = groupNames[sp.label] || sp.title;
    const spamKeys = new Set(tasks.filter(t => t.group === spamTitle && t.assignee === sp.person && sp.rcs.includes(t.rc) && !t.done).map(t => t.key));
    if (spamKeys.size) {
        const spamRem = tasks.filter(t => spamKeys.has(t.key)).reduce((s, t) => s + (t.remaining || 0), 0);
        load = load.filter(x => !(spamKeys.has(x.key) && x.kind === 'Geliştirme'));
        Object.entries(sp.alloc).forEach(([w, d]) => { if (WI.has(w)) { spamAlloc[w] = d; load.push({ p: sp.person, team: HOME.get(sp.person) || 'EMS', w, kind: 'Geliştirme', key: 'GRUP: Spam', d }); } });
        const off = W.filter(w => AV(sp.person, w) === 0);
        tasks.filter(t => spamKeys.has(t.key)).forEach(t => t.notes.push(`Spam fazı: ${Object.keys(spamAlloc).join(' + ')}${off.length ? ` · ${off.join(', ')} izin` : ''} · test bulgularıyla tamamlanma`));
        const tot = Object.values(spamAlloc).reduce((a, b) => a + b, 0);
        phaseNotes.push(['Spam grubu faz planı', sp.person, `${spamKeys.size} iş · kalan tahmin ${spamRem.toFixed(1)} g → planlanan ${Object.entries(spamAlloc).map(([w, d]) => `${w} ${d.toFixed(1)} g`).join(' + ')}${off.length ? ` (${off.join(', ')} izin)` : ''}. Kalan tahminle fark: ${(spamRem - tot).toFixed(1)} g`]);
    }
    // izinli haftadaki geliştirme yükü sonraki haftaya
    for (const x of load) {
        if (x.kind !== 'Geliştirme') continue;
        let i = WI.get(x.w)!;
        while (AV(x.p, W[i]) === 0 && i < W.length - 1) i++;
        x.w = W[i];
    }
    const sh = REFD.phases.shared;
    const shTitle = groupNames[sh.label] || sh.title;
    const shKeys = new Set(tasks.filter(t => t.group === shTitle && t.assignee === sh.person && !t.done).map(t => t.key));
    if (shKeys.size) {
        const shTasks = tasks.filter(t => shKeys.has(t.key));
        const shRem = shTasks.reduce((s, t) => s + (t.remaining || 0), 0);
        load = load.filter(x => !(shKeys.has(x.key) && x.kind === 'Geliştirme'));
        const other = new Map<string, number>();
        load.filter(x => x.p === sh.person).forEach(x => other.set(x.w, (other.get(x.w) || 0) + x.d));
        const dev = sh.devWeeks.filter(w => WI.has(w));
        const devTotal = r2(shRem * sh.devShare);
        const tgt = (dev.reduce((s, w) => s + (other.get(w) || 0), 0) + devTotal) / dev.length;
        dev.forEach(w => { sharedAlloc[w] = r2(Math.max(0, tgt - (other.get(w) || 0))); });
        sharedAlloc[sh.testWeek] = r2(shRem - Object.values(sharedAlloc).reduce((a, b) => a + b, 0));
        Object.entries(sharedAlloc).forEach(([w, d]) => load.push({ p: sh.person, team: HOME.get(sh.person) || 'EMS', w, kind: w === sh.testWeek ? 'Test / eksik kapatma' : 'Geliştirme', key: 'GRUP: Shared mailbox', d }));
        sharedItems = [...shTasks].sort((a, b) => a.key.localeCompare(b.key)).map(t => {
            const planned = t.remaining || 0;
            const orig = REFD.sharedOriginal[t.key] ?? t.remaining;
            return { key: t.key, summary: t.summary, rem: orig, plan: planned, drop: r2((orig || 0) - planned) };
        });
        const origTot = sharedItems.reduce((s, x) => s + (x.rem || 0), 0);
        sharedTotal = { rem: r2(origTot), plan: r2(shRem), drop: r2(origTot - shRem) };
        shTasks.forEach(t => t.notes.push(`Shared mailbox fazı: ${dev.join('–')} geliştirme · ${sh.testWeek} test ve eksiklerin kapatılması`));
        const lowered = sharedItems.filter(x => x.drop > 0).map(x => `${x.key} ${x.rem} g → ${x.plan} g`).join(', ');
        phaseNotes.push(['Shared mailbox faz planı', sh.person, `${shKeys.size} iş · efor ${origTot.toFixed(1)} g → ${shRem.toFixed(1)} g${lowered ? ` (${lowered} düşürüldü; diğer tahminler korundu)` : ''}. Dağılım: ${dev.map(w => `${w} ${sharedAlloc[w]}`).join(' · ')} geliştirme · ${sh.testWeek} ${sharedAlloc[sh.testWeek]} test/eksik kapatma → ${sh.person} kapasite üstünde (over-kontenjan)`]);
    }
    // ---- test haftaları (bu haftadan sonra): test ekibi kapasitesini doldur
    const fill3 = REFD.testFill.filter(p => BASE.has(p));
    const futureTestWeeks = W.filter(w => WI.get(w)! > curIdx);
    if (fill3.length) {
        load = load.filter(x => !(x.kind === 'Test' && futureTestWeeks.includes(x.w)));
        const dev = new Map<string, number>();
        load.forEach(x => dev.set(`${x.p}|${x.w}`, (dev.get(`${x.p}|${x.w}`) || 0) + x.d));
        for (const w of futureTestWeeks) {
            const rows = tests.filter(x => x.week === w).sort((a, b) => a.team.localeCompare(b.team, 'tr') || a.key.localeCompare(b.key));
            const cnt = new Map<string, number>();
            const fillv = new Map(fill3.map(p => [p, Math.max(0, cap(p, w) - (dev.get(`${p}|${w}`) || 0))] as const));
            for (const x of rows) {
                const p = [...fill3].sort((a, b) => ((cnt.get(a) || 0) + 1) / Math.max(fillv.get(a)!, 0.01) - ((cnt.get(b) || 0) + 1) / Math.max(fillv.get(b)!, 0.01) || fill3.indexOf(a) - fill3.indexOf(b))[0];
                cnt.set(p, (cnt.get(p) || 0) + 1); x.tester = p;
            }
            for (const p of fill3) {
                const n = cnt.get(p) || 0;
                rows.filter(x => x.tester === p).forEach(x => { x.eff = n ? r3(fillv.get(p)! / n) : 0; });
                if (n && fillv.get(p)! > 0) load.push({ p, team: 'Destek', w, kind: 'Test', key: `${n} test kalemi`, d: r3(fillv.get(p)!) });
            }
            const T_ = new Map(tasks.map(t => [t.key, t] as const));
            rows.forEach(x => { const t = T_.get(x.key); if (t) { t.tester = x.tester; t.testEff = x.eff; } });
        }
    }
    // ---- kapasite tamamlama aktiviteleri (uygulamadaki "aktivite" görevleri)
    const L = new Map<string, number>();
    load.forEach(x => L.set(`${x.p}|${x.w}`, (L.get(`${x.p}|${x.w}`) || 0) + x.d));
    for (const a of activitiesSrc) {
        const p = a.resourceName;
        if (!p) continue;
        const win = rcWindowOf(a, byName) || (a.version > 0 ? { start: a.version, end: a.version + Math.max(1, a.sprintSpan || 1) - 1 } : null);
        if (!win) continue;
        const text = a.name.split(' — ')[0].trim();
        for (let v = win.start; v <= win.end; v++) {
            const w = nameOfSprint(v);
            if (!WI.has(w) || WI.get(w)! < curIdx) continue;
            const g = r2(cap(p, w) - (L.get(`${p}|${w}`) || 0));
            if (g <= 0.05) continue;
            const team = HOME.get(p) || 'Genel';
            activities.push({ p, team, w, text, d: g, pct: g / ((BASE.get(p) ?? 5) * factor(w)) });
            load.push({ p, team, w, kind: 'Aktivite', key: text, d: g });
            L.set(`${p}|${w}`, (L.get(`${p}|${w}`) || 0) + g);
        }
    }
    }
    load = load.map(x => ({ ...x, d: r3(x.d) }));

    // ---- grup başlangıcı öne çekilenler (çok haftalık faz grupları)
    const pulled: GibModel['pulled'] = {};
    const byGroup = new Map<string, GTask[]>();
    tasks.filter(t => t.team === 'EMS' && t.group && WI.has(t.rc) && !t.done).forEach(t => byGroup.set(t.group!, [...(byGroup.get(t.group!) || []), t]));
    byGroup.forEach((ts, g) => {
        const cnt = new Map<string, number>();
        ts.forEach(t => cnt.set(t.rc, (cnt.get(t.rc) || 0) + 1));
        const clusters = [...cnt.entries()].filter(([, n]) => n > 3).map(([rc]) => rc);
        const members = ts.filter(t => clusters.includes(t.rc));
        const early = members.filter(t => wi(t.startRc) < wi(t.rc));
        if (!clusters.length || !early.length) return;
        const start = early.map(t => t.startRc!).sort((a, b) => wi(a) - wi(b))[0];
        pulled[g] = { start, clusters, n: members.length };
    });

    // ---- PoC kalemleri
    const T = new Map(tasks.map(t => [t.key, t] as const));
    const poc: GPocItem[] = REFD.poc.map(([no, alan, onem, w, res, key, excluded, title]) => {
        const keys = key ? [key] : [];
        const t = key ? T.get(key) : undefined;
        return { no, alan, onem, w, poc: res, keys, excluded, title, rc: t ? t.rc : null };
    });

    return {
        projectName: project.name, today, cur: CUR, weeks, W, tasks, tests, load, resources, avail, activities, phaseNotes,
        spamAlloc, sharedAlloc, sharedItems, sharedTotal, pulled, poc, target: REFD.target,
        rc2bugs: [], testers: TESTERS,
    };
};

export const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
export const trDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;

const workdaysInMonth = (year: number, month: number) => {
    let n = 0;
    for (let d = new Date(year, month - 1, 1); d.getMonth() === month - 1; d.setDate(d.getDate() + 1)) if (d.getDay() % 6 !== 0) n++;
    return n;
};

/** Kişi × hafta yük ve kapasite (Kişi yükü sayfasının formülsüz karşılığı; testler ve özet için) */
export const loadMatrix = (m: GibModel) => {
    const L = new Map<string, number>();
    m.load.forEach(x => L.set(`${x.p}|${x.w}`, (L.get(`${x.p}|${x.w}`) || 0) + x.d));
    const base = new Map(m.resources.map(r => [r[0], r[3]] as const));
    const factor = new Map(m.weeks.map(w => [w.code, w.factor] as const));
    const cap = (p: string, w: string) => (base.get(p) ?? 5) * (factor.get(w) ?? 1) * (m.avail.get(`${p}|${w}`) ?? 1);
    return { load: (p: string, w: string) => L.get(`${p}|${w}`) || 0, cap, entries: L };
};

/** PoC kalemi başına güncel karşılanma ve puan (PoC kalemleri sayfasının formülsüz karşılığı) */
export interface PocRow { item: GPocItem; task?: GTask; coverage: number; score: number | null }
export const pocRows = (m: GibModel, rules = { closed: 1, testing: 0.5, dev: 0.25, none: 0 }): PocRow[] => {
    const T = new Map(m.tasks.map(t => [t.key, t] as const));
    const cov = (t?: GTask) => {
        if (!t) return 0;
        const O = t.status, P = (t.jiraStatus || '').toLowerCase();
        if (O === 'Mutabık – kapatıldı' || P === 'closed') return rules.closed;
        if (P === 'testing' || P === 'resolved' || O === 'Tamamlandı' || O === 'Testte') return rules.testing;
        if (['İncelemede', 'Devam ediyor', 'Yeniden açıldı', 'Bloklandı', 'Süren'].map(s => s.toLowerCase()).includes(O.toLowerCase()) || P === 'in progress' || P === 'reopened' || t.rc === m.cur) return rules.dev;
        return rules.none;
    };
    return m.poc.map(item => {
        const task = item.keys.length ? T.get(item.keys[0]) : undefined;
        const g = item.poc === 'Karşılandı' ? 1 : item.poc === 'Kısmen karşılandı' ? 0.5 : 0;
        const evaluated = ['Karşılandı', 'Kısmen karşılandı', 'Karşılanmadı'].includes(item.poc);
        const coverage = item.keys.length ? cov(task) : 0;
        const score = item.excluded ? null : coverage > 0 ? Math.max(g, coverage) : evaluated ? g : null;
        return { item, task, coverage, score };
    });
};

/** Güncel PoC skoru (İlerleme!C5 formülünün karşılığı) */
export const currentPocScore = (m: GibModel, rules = { closed: 1, testing: 0.5, dev: 0.25, none: 0 }) => {
    let s = 0, e = 0;
    for (const r of pocRows(m, rules)) { if (r.score === null) continue; s += r.item.w * r.score; e += r.item.w; }
    return e ? s / e : 0;
};
