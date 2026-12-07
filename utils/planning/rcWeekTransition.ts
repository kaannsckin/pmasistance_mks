/**
 * RC planı · hafta geçişi (ör. RC3 haftasından RC4 haftasına).
 *
 * Geçen haftanın planı (Excel'den aktarılan RC planı) Jira'nın güncel hâliyle
 * karşılaştırılır; sonuç projeye uygulanınca haftalık takvim bu haftaya geçer.
 *
 * Jira etiketleri belirleyicidir (RC etiketleri = proje ayarlarındaki sprint adları):
 *  - RC3 etiketi duruyor, yanına RC4 (ya da daha sonraki bir RC) eklendi → iş RC3'te
 *    başladı, RC4'e **sarktı** (pencere RC3–RC4).
 *  - RC3 etiketi duruyor, yanına RC olmayan başka bir etiket eklendi → iş bu haftaya
 *    sarktı (pencere RC3–bu haftanın RC'si). Jira'ya RC etiketi eklenene dek bu varsayım
 *    `rcPlan.spills`'te tutulur.
 *  - RC3 kaldırıldı, yerine RC4 (ya da başka bir RC) yazıldı → **planlama değişti**
 *    (pencere yalnız yeni RC'ler).
 *  - Yalnız RC3 kaldı ve kayıt açık → Jira'da etiket güncellenmedi; iş bu haftaya devreder.
 *  - RC etiketi hiç kalmadı → plandan çıkarıldı (Havuz).
 *
 * Jira durumu: Testing → test sürüyor; Closed → tamamlandı; Resolved → geliştirme bitti,
 * test bekliyor. Testler ve yeni açılan kayıtlar test filtresinden (Proje ayarları › Jira ›
 * RC planı filtresi, ör. gib_test_aralık) okunur: filtrede olup planda olmayan kayıtlar
 * yeni kayıt olarak plana eklenir.
 *
 * Kapanan / teste geçen işlerin bu hafta ve sonrasındaki geliştirme yükü silinir; sarkan,
 * planı değişen ve devreden açık işlerin kalan eforu yeni haftalarına taşınır.
 */
import type { Project, Task } from '../../types';
import type { JiraIssueRecord } from '../integrations';
import type { GibModel, GTask } from '../export/gibAralik/model';
import { planStatusFromJira, TEAMS } from '../export/gibAralik/model';
import { issueToTask } from './jiraImport';
import { DEFAULT_PLAN_LOCK, PlanLockField } from './planLock';
import { alignRcVersions, isRcLabel, sprintNumberByName } from './rcPlan';
import { addSnapshot, MAX_RC_TRANSITIONS, RcPlan, RcPlanLoad, RcPlanSnapshot, RcPlanTaskMeta } from './rcPlanStore';

export type JiraWorkState = 'closed' | 'resolved' | 'testing' | 'open';
export type RcChange = 'same' | 'spilled' | 'replanned' | 'stale' | 'removed' | 'none';

/** Jira durumundan işin hâli (Closed / Testing / Resolved; diğerleri açık) */
export const jiraWorkState = (r: Pick<JiraIssueRecord, 'status' | 'statusCategory'>): JiraWorkState => {
    // İngilizce (TESTING) ve Türkçe (KAPATILDI) adlar: ı/i farkı yok sayılır
    const s = (r.status || '').trim().toLocaleLowerCase('en-US').replace(/ı/g, 'i');
    if (/^(closed|kapandi|kapatildi)$/.test(s)) return 'closed';
    if (/^(testing|in test|testte|test ediliyor)$/.test(s)) return 'testing';
    if (/^(resolved|çözüldü)$/.test(s)) return 'resolved';
    return r.statusCategory === 'done' ? 'closed' : 'open';
};

export interface TransitionItem {
    key: string;
    taskId: string;
    summary: string;
    assignee: string;
    status: string;
    state: JiraWorkState;
    change: RcChange;
    /** Plandaki pencere (geçişten önce) */
    planRc: string | null;
    planStartRc: string | null;
    /** Geçişten sonraki pencere */
    newRc: string | null;
    newStartRc: string | null;
    /** Jira'daki RC etiketleri */
    jiraRcs: string[];
    /** Önceki okumadan bu yana eklenen, RC olmayan etiketler */
    addedLabels: string[];
    /** Geçen haftanın işi mi (geçen hafta ya da öncesinde başlayıp bitmesi gereken) */
    inWeek: boolean;
}

export interface TransitionRecord {
    key: string;
    summary: string;
    status: string;
    state: JiraWorkState;
    assignee: string;
    created?: string;
    rc: string | null;
    /** Geçen hafta (ya da bu hafta) açıldı */
    recent: boolean;
}

export interface WeekTransition {
    from: string;
    to: string;
    items: TransitionItem[];
    closed: TransitionItem[];
    testing: TransitionItem[];
    resolved: TransitionItem[];
    spilled: TransitionItem[];
    replanned: TransitionItem[];
    stale: TransitionItem[];
    removed: TransitionItem[];
    /** Test filtresinden: planda olmayan, plana eklenen kayıtlar */
    added: TransitionRecord[];
    /** Test filtresindeki plan kayıtları, Jira durumuna göre */
    tests: Record<JiraWorkState, TransitionRecord[]>;
    /** Planda olup Jira'da bulunamayanlar */
    missing: string[];
    project: Project;
}

export interface TransitionInput {
    project: Project;
    /** Bugünkü model (buildGibModel): `cur` bu hafta, bir önceki hafta geçen hafta */
    model: GibModel;
    /** Plan kayıtlarının Jira'daki güncel hâli */
    records: JiraIssueRecord[];
    /** Test filtresinin kayıtları (açık ve kapalı) */
    filterRecords?: JiraIssueRecord[];
    filterName?: string;
    missing?: string[];
    now: Date;
    by?: string;
    /** Geçen haftanın takviminin anlık görüntüsü (o hafta için görüntü yoksa saklanır) */
    snapshot?: RcPlanSnapshot;
}

const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{1,19}-\d{1,9}$/;
const fold = (s: string) => s.trim().toLocaleUpperCase('tr-TR');
const day = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : undefined);
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const r2 = (n: number) => Math.round(n * 100) / 100;
const byKey = (a: { key: string }, b: { key: string }) => a.key.localeCompare(b.key, 'tr', { numeric: true });

/** Geçen hafta → bu hafta (bugüne göre); ilk haftada geçiş yok */
export const transitionWeeks = (m: Pick<GibModel, 'W' | 'cur'>): { from: string; to: string } | null => {
    const i = m.W.indexOf(m.cur);
    return i > 0 ? { from: m.W[i - 1], to: m.cur } : null;
};

export const buildWeekTransition = (input: TransitionInput): WeekTransition => {
    const { project, model, now } = input;
    const plan = project.rcPlan;
    if (!plan) throw new Error('Projede RC planı yok: önce geçen haftanın plan Excel\'ini içe aktarın.');
    const weeks = transitionWeeks(model);
    if (!weeks) throw new Error('Bu hafta RC takviminin ilk haftası; geçilecek önceki hafta yok.');
    const { from, to } = weeks;
    const at = now.toISOString();

    const names = project.settings.sprintNames || {};
    const byName = sprintNumberByName(names);
    const nameOf = (n: number) => names[String(n)]?.trim() || '';
    const num = (rc: string | null | undefined) => (rc ? byName.get(fold(rc)) : undefined);
    const fromNum = num(from)!;
    const toNum = num(to); // final test haftasının sprint adı yok
    const WI = new Map(model.W.map((w, i) => [w, i] as const));
    const toIdx = WI.get(to)!;
    const fromMonday = ymd(model.weeks[WI.get(from)!].mon);

    const recs = new Map<string, JiraIssueRecord>();
    [...(input.filterRecords || []), ...input.records].forEach(r => recs.set(r.key.toUpperCase(), r));
    const filterKeys = new Set((input.filterRecords || []).map(r => r.key.toUpperCase()));
    const tasksById = new Map(project.tasks.map(t => [t.id, t] as const));
    const peopleByJira = new Map(plan.people.filter(p => p.jiraUser).map(p => [p.jiraUser!.toLocaleLowerCase('tr-TR'), p] as const));
    const personOf = (r: JiraIssueRecord) => {
        const local = (r.assigneeEmail || '').toLocaleLowerCase('tr-TR').split('@')[0];
        return (local && peopleByJira.get(local)?.name) || r.assignee || '';
    };

    const sprintNums = (labels: string[]) => [...new Set(labels.map(l => byName.get(fold(l))).filter((n): n is number => n !== undefined))].sort((a, b) => a - b);
    const otherLabels = (labels: string[]) => labels.filter(l => !isRcLabel(l, byName));

    // ---- plan kayıtları
    const items: TransitionItem[] = [];
    const nextTasks = new Map<string, Task>();
    const meta: Record<string, RcPlanTaskMeta> = { ...plan.tasks };
    const spills: Record<string, string> = { ...(plan.spills || {}) };
    const jiraLabels: Record<string, string[]> = { ...(plan.jiraLabels || {}) };
    let loads: RcPlanLoad[] = [...plan.loads];
    const planKeys = new Set<string>();
    const missing = new Set((input.missing || []).map(k => k.toUpperCase()));
    const gByKey = new Map<string, GTask>();

    const devLoad = (l: RcPlanLoad) => l.kind !== 'Test' && l.kind !== 'Aktivite';
    const dropFutureDevLoads = (key: string) => {
        loads = loads.filter(l => !(l.ref.toUpperCase() === key && devLoad(l) && (WI.get(l.week) ?? -1) >= toIdx));
    };
    const loadOwner = (key: string, fallback: string) => {
        const l = plan.loads.find(x => x.ref.toUpperCase() === key && devLoad(x));
        const person = l?.person || fallback;
        return { person, team: l?.team || plan.people.find(p => p.name === person)?.team || 'Genel' };
    };
    /** Kalan eforu [başlangıç, bitiş] penceresinin bu hafta ve sonrasına yayar */
    const placeRemaining = (key: string, owner: { person: string; team: string }, remaining: number, start: number | undefined, end: number | undefined) => {
        if (!owner.person || !(remaining > 0)) return;
        let target: string[] = [];
        if (toNum !== undefined && end !== undefined && end >= toNum) {
            for (let n = Math.max(start ?? end, toNum); n <= end; n++) if (nameOf(n) && WI.has(nameOf(n))) target.push(nameOf(n));
        }
        if (!target.length) target = [to];
        const per = r2(remaining / target.length);
        target.forEach(w => loads.push({ person: owner.person, team: owner.team, week: w, kind: 'Geliştirme', ref: key, days: per }));
    };

    for (const g of model.tasks) {
        const key = g.key.toUpperCase();
        if (!KEY_RE.test(key)) continue;
        planKeys.add(key);
        gByKey.set(key, g);
        const r = recs.get(key);
        const task = tasksById.get(g.id);
        if (!r || !task) { if (!r) missing.add(key); continue; }
        missing.delete(key);

        const planRc = WI.has(g.rc) && num(g.rc) !== undefined ? g.rc : null;
        const planStartRc = planRc ? (g.startRc && num(g.startRc) !== undefined ? g.startRc : planRc) : null;
        const E = num(planRc), S = num(planStartRc);
        const J = sprintNums(r.labels);
        const base = new Set((plan.jiraLabels?.[key] ?? task.labels ?? []).map(fold));
        const added = otherLabels(r.labels).filter(l => !base.has(fold(l)));
        const state = jiraWorkState(r);
        const maxJ = J.length ? J[J.length - 1] : undefined;
        const minJ = J.length ? J[0] : undefined;
        // önceki geçişte varsayılan sarkma: Jira'da daha sonraki RC yoksa varsayılan bitiş RC'si sayılır
        const assumed = spills[key] && planRc && fold(spills[key]) === fold(planRc) && maxJ !== undefined && E !== undefined && maxJ < E;
        if (spills[key] && !assumed) delete spills[key];
        const effJ = assumed ? [...J, E!] : J;

        let change: RcChange = 'same';
        let start = S, end = E;
        const labelRcs: number[] = [...J];
        if (!J.length) {
            change = E !== undefined ? 'removed' : 'none';
            start = end = undefined;
        } else if (E === undefined || !effJ.includes(E)) {
            change = 'replanned';
            start = minJ; end = maxJ;
        } else if (maxJ! > E) {
            change = 'spilled';
            start = Math.min(S ?? E, minJ!); end = maxJ;
        } else if (state === 'open' && E <= fromNum) {
            if (added.length && toNum !== undefined && toNum > E) {
                change = 'spilled';
                start = S ?? E; end = toNum;
                labelRcs.push(toNum);
                spills[key] = to;
            } else change = 'stale'; // Jira'da etiket güncellenmedi; açık iş bu haftaya devreder
        }

        const inWeek = S !== undefined && E !== undefined && S <= fromNum && (E >= fromNum || !g.done);
        items.push({
            key, taskId: task.id, summary: r.summary || g.summary, assignee: g.assignee || personOf(r), status: r.status, state, change,
            planRc, planStartRc, newRc: end !== undefined ? nameOf(end) : null, newStartRc: start !== undefined ? nameOf(start) : null,
            jiraRcs: J.map(nameOf), addedLabels: added, inWeek,
        });

        // görev: durum Jira'dan; pencere değiştiyse RC etiketleri ve yayılım
        const fresh = issueToTask(r, { importedAt: at, defaultUnit: task.unit });
        let next: Task = {
            ...task, status: fresh.status, jiraStatus: r.status || task.jiraStatus, updatedAt: fresh.updatedAt ?? task.updatedAt,
            ...(fresh.statusLog ? { statusLog: fresh.statusLog } : {}), ...(fresh.startedAt ? { startedAt: fresh.startedAt } : {}),
            resolvedAt: fresh.resolvedAt,
        };
        if (!next.resolvedAt) delete next.resolvedAt;
        if (change === 'spilled' || change === 'replanned' || change === 'removed') {
            const rcNames = [...new Set(labelRcs)].sort((a, b) => a - b).map(nameOf).filter(Boolean);
            // RC'ye alınan "RC1 bulgusu" / backlog kaydı bu işaretlerini Jira'da da taşımıyorsa bırakır (içe aktarmadaki gibi)
            const inJira = new Set(r.labels.map(fold));
            const keep = otherLabels(task.labels || []).filter(l => !(change !== 'removed' && /^(backlog|rc1-bulgu)$/i.test(l) && !inJira.has(fold(l))));
            next.labels = [...keep, ...rcNames];
            const span = start !== undefined && end !== undefined ? end - start + 1 : 1;
            if (span > 1) next.sprintSpan = span; else delete next.sprintSpan;
            if (change === 'removed') next.version = 0;
            else next.includeInSprints = true;
        }
        const cleared: PlanLockField[] = ['labels', 'sprintSpan', 'version', 'status'];
        if (next.jiraPlanDiff) {
            const diff = { ...next.jiraPlanDiff };
            cleared.forEach(f => delete diff[f]);
            if (Object.keys(diff).length) next.jiraPlanDiff = diff; else delete next.jiraPlanDiff;
        }
        if (next.planLock) next = { ...next, planLock: { ...next.planLock, at, source: `hafta-gecisi:${from}-${to}` } };
        nextTasks.set(task.id, next);

        meta[key] = { ...(meta[key] || {}), ...planStatusFromJira(r.status, r.statusCategory), ...(J.length ? { jiraRc: J.map(nameOf).join(', ') } : {}) };
        if (!J.length) delete meta[key].jiraRc;
        jiraLabels[key] = [...r.labels];

        // yük
        if (state !== 'open') dropFutureDevLoads(key);
        else if (change === 'spilled' || change === 'replanned' || change === 'stale' || change === 'removed') {
            dropFutureDevLoads(key);
            if (change !== 'removed') placeRemaining(key, loadOwner(key, task.resourceName || ''), g.remaining || 0, start, end);
        }
    }

    // ---- test filtresi: yeni kayıtlar
    const known = new Set(project.tasks.map(t => (t.jiraId || '').trim().toUpperCase()).filter(Boolean));
    const ids = new Set(project.tasks.map(t => t.id));
    const newTasks: Task[] = [];
    const added: TransitionRecord[] = [];
    const tests: WeekTransition['tests'] = { testing: [], closed: [], resolved: [], open: [] };
    for (const key of [...filterKeys].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }))) {
        const r = recs.get(key)!;
        const state = jiraWorkState(r);
        const J = sprintNums(r.labels);
        const row: TransitionRecord = {
            key, summary: r.summary, status: r.status, state, assignee: personOf(r), ...(day(r.created) ? { created: day(r.created) } : {}),
            rc: J.length ? nameOf(J[J.length - 1]) : null, recent: (day(r.created) || '') >= fromMonday,
        };
        if (planKeys.has(key) || known.has(key)) { tests[state].push(row); continue; }
        let id = `jira-${key.toLowerCase()}`;
        for (let i = 2; ids.has(id); i++) id = `jira-${key.toLowerCase()}-${i}`;
        ids.add(id);
        const assignee = personOf(r);
        const comps = r.components.map(c => c.trim());
        const team = (TEAMS as readonly string[]).find(t => t !== 'Genel' && comps.includes(t)) || plan.people.find(p => p.name === assignee)?.team || 'Genel';
        const base = issueToTask(r, { importedAt: at, defaultUnit: team }, id);
        const span = J.length ? J[J.length - 1] - J[0] + 1 : 1;
        const t: Task = {
            ...base, resourceName: assignee, ...(J.length ? { includeInSprints: true } : {}), ...(span > 1 ? { sprintSpan: span } : {}),
            notes: [base.notes, `RC planı hafta geçişinde (${from} → ${to}) test filtresinden eklendi.`].filter(Boolean).join('\n\n'),
            planLock: { ...DEFAULT_PLAN_LOCK, at, source: `hafta-gecisi:${from}-${to}` },
        };
        newTasks.push(t);
        known.add(key);
        added.push(row);
        const type = /bug|hata/i.test(r.issueType) ? 'Hata' : /change request/i.test(r.issueType) ? 'CR' : 'İş';
        meta[key] = { type, team, source: `Jira filtresi${input.filterName ? `: ${input.filterName}` : ''}`, ...planStatusFromJira(r.status, r.statusCategory), ...(J.length ? { jiraRc: J.map(nameOf).join(', ') } : {}) };
        jiraLabels[key] = [...r.labels];
        if (state === 'open' && J.length && t.time.avg > 0) placeRemaining(key, { person: assignee, team }, t.time.avg, J[0], J[J.length - 1]);
    }
    Object.values(tests).forEach(l => l.sort(byKey));

    const counts = (l: TransitionItem[]) => l.length;
    const pick = (f: (i: TransitionItem) => boolean) => items.filter(f).sort(byKey);
    const closed = pick(i => i.state === 'closed' && i.inWeek);
    const testing = pick(i => i.state === 'testing' && i.inWeek);
    const resolved = pick(i => i.state === 'resolved' && i.inWeek);
    const spilled = pick(i => i.change === 'spilled' && i.state !== 'closed');
    const replanned = pick(i => i.change === 'replanned' && i.state !== 'closed');
    const stale = pick(i => i.change === 'stale');
    const removed = pick(i => i.change === 'removed' && i.state !== 'closed');

    let rcPlan: RcPlan = {
        ...plan, tasks: meta, loads, jiraLabels, spills,
        transitions: [...(plan.transitions || []), {
            from, to, at, ...(input.by ? { by: input.by } : {}),
            counts: { closed: counts(closed), testing: counts(testing), resolved: counts(resolved), spilled: counts(spilled), replanned: counts(replanned), stale: counts(stale), removed: counts(removed), added: added.length },
        }].slice(-MAX_RC_TRANSITIONS),
    };
    if (!Object.keys(spills).length) delete rcPlan.spills;
    if (input.snapshot && !(plan.snapshots || []).some(s => s.week === input.snapshot!.week)) rcPlan = addSnapshot(rcPlan, input.snapshot);

    const tasks = [...project.tasks.map(t => nextTasks.get(t.id) || t), ...newTasks];
    const next = alignRcVersions({ ...project, tasks, rcPlan });
    return {
        from, to, items: items.sort(byKey), closed, testing, resolved, spilled, replanned, stale, removed, added, tests,
        missing: [...missing].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true })), project: next,
    };
};

/** Pencereyi okunur yazar: "RC3" ya da "RC3–RC4" */
export const rcSpan = (start: string | null, end: string | null): string => (!end ? 'Havuz' : start && start !== end ? `${start}–${end}` : end);
