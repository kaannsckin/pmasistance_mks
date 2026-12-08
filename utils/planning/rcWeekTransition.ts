/**
 * RC planı · Haftayı bitir (ör. RC3 haftasını bitirip RC4 haftasını başlatmak).
 *
 * Akış üç adımdır:
 *  1. **Son durum** — biten haftanın planı Jira'nın güncel hâliyle karşılaştırılır
 *     (`analyzeWeek`); her iş için Jira'dan bir varsayılan karar çıkar (tamamlandı,
 *     testte, devrediyor, planı değişti …). Kullanıcı kararları düzeltebilir.
 *  2. **Rapor** — kararlarla biten haftanın raporu üretilir (`finishWeek` → `report`).
 *  3. **Yeni hafta** — kararlar projeye uygulanır; `rcPlan.activeWeek` yeni hafta olur ve
 *     haftalık takvim ona geçer.
 *
 * Jira etiketleri belirleyicidir (RC etiketleri = proje ayarlarındaki sprint adları):
 *  - RC3 duruyor, yanına RC4 (ya da daha sonraki bir RC) eklendi → iş RC3'te başladı,
 *    RC4'e **sarktı** (pencere RC3–RC4).
 *  - RC3 duruyor, yanına RC olmayan başka bir etiket eklendi → iş yeni haftaya sarktı.
 *  - RC3 kaldırıldı, yerine RC4 (ya da başka bir RC) yazıldı → **planlama değişti**.
 *  - Yalnız RC3 kaldı ve kayıt açık → Jira'da etiket güncellenmedi; iş yeni haftaya devreder.
 *  - RC etiketi hiç kalmadı → plandan çıkarıldı (Havuz).
 * Jira'da olmayan bitiş RC'si (varsayılan sarkma) `rcPlan.spills`'te tutulur; Jira'ya o RC
 * etiketi eklenene dek sonraki haftalarda "planı değişti" sayılmaz.
 *
 * Jira durumu: Closed → tamamlandı, Testing → test sürüyor, Resolved → geliştirme bitti,
 * test bekliyor. Testler ve yeni açılan kayıtlar test filtresinden (Proje ayarları › Jira ›
 * RC planı filtresi) okunur; filtrede olup planda olmayan kayıtlar
 * yeni kayıt olarak eklenir.
 *
 * Kapanan / teste geçen işin yeni hafta ve sonrasındaki geliştirme yükü silinir; devreden
 * ve planı değişen açık işlerin kalan eforu yeni haftalarına taşınır.
 */
import type { Project, Task } from '../../types';
import { TaskStatus } from '../../types';
import type { JiraIssueRecord } from '../integrations';
import type { PocPlanModel, GTask } from '../export/pocPlan/model';
import { planStatusFromJira, TEAMS } from '../export/pocPlan/model';
import { issueToTask } from './jiraImport';
import { DEFAULT_PLAN_LOCK, PlanLockField } from './planLock';
import { alignRcVersions, isRcLabel, sprintNumberByName } from './rcPlan';
import { addSnapshot, MAX_RC_REPORTS, MAX_RC_TRANSITIONS, RcPlan, RcPlanLoad, RcPlanSnapshot, RcPlanTaskMeta, RcWeekReport, RcWeekReportRow } from './rcPlanStore';

export type JiraWorkState = 'closed' | 'resolved' | 'testing' | 'open';
export type RcChange = 'same' | 'spilled' | 'replanned' | 'stale' | 'removed' | 'none';
/** Biten haftanın işi için karar */
export type Outcome = 'keep' | 'closed' | 'testing' | 'resolved' | 'carry' | 'replan' | 'pool';

export const OUTCOME_LABEL: Record<Outcome, string> = {
    keep: 'Plana uygun', closed: 'Tamamlandı', testing: 'Testte', resolved: 'Test bekliyor', carry: 'Yeni haftaya devrediyor', replan: 'Planı değişti', pool: "Havuz'a",
};
export const OUTCOMES: Outcome[] = ['closed', 'testing', 'resolved', 'carry', 'replan', 'pool', 'keep'];

/** Karar ve (devreden / planı değişen işte) yeni pencere */
export interface Decision { outcome: Outcome; startRc?: string | null; rc?: string | null }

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
    /** Jira'ya göre pencere */
    newRc: string | null;
    newStartRc: string | null;
    /** Jira'daki RC etiketleri */
    jiraRcs: string[];
    /** Önceki okumadan bu yana eklenen, RC olmayan etiketler */
    addedLabels: string[];
    /** Biten haftanın işi mi (o hafta ya da öncesinde başlayıp bitmesi gereken) */
    inWeek: boolean;
    /** Jira'dan çıkan varsayılan karar */
    decision: Decision;
    /** Kalan efor (gün) */
    remaining: number;
}

export interface TransitionRecord {
    key: string;
    summary: string;
    status: string;
    state: JiraWorkState;
    assignee: string;
    created?: string;
    rc: string | null;
    /** Biten hafta ya da sonrasında açıldı */
    recent: boolean;
}

export interface WeekAnalysis {
    from: string;
    to: string;
    items: TransitionItem[];
    /** Test filtresinden: planda olmayan kayıtlar (eklenecek) */
    added: TransitionRecord[];
    /** Test filtresindeki plan kayıtları, Jira durumuna göre */
    tests: Record<JiraWorkState, TransitionRecord[]>;
    /** Planda olup Jira'da bulunamayanlar */
    missing: string[];
}

export interface TransitionInput {
    project: Project;
    /** buildPocPlanModel: görevlerin plandaki hâli (RC, kalan efor) */
    model: PocPlanModel;
    /** Biten ve başlatılacak hafta; verilmezse modelin önceki haftası → bu haftası */
    from?: string;
    to?: string;
    /** Plan kayıtlarının Jira'daki güncel hâli */
    records: JiraIssueRecord[];
    /** Test filtresinin kayıtları (açık ve kapalı) */
    filterRecords?: JiraIssueRecord[];
    filterName?: string;
    missing?: string[];
    now: Date;
    by?: string;
    /** Biten haftanın takviminin anlık görüntüsü (o hafta için görüntü yoksa saklanır) */
    snapshot?: RcPlanSnapshot;
}

export interface FinishOptions {
    /** Kullanıcının düzelttiği kararlar (anahtar → karar); verilmeyen iş Jira'dan çıkan kararla */
    decisions?: Record<string, Decision>;
    /** Plana eklenmeyecek yeni kayıtlar */
    exclude?: string[];
    /** Raporun notu */
    note?: string;
}

export interface WeekFinish extends WeekAnalysis {
    /** Kararlar uygulanmış proje (yeni hafta başlamış) */
    project: Project;
    report: RcWeekReport;
    /** Son kararlar (anahtar → karar) */
    decisions: Record<string, Decision>;
}

const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{1,19}-\d{1,9}$/;
const fold = (s: string) => s.trim().toLocaleUpperCase('tr-TR');
const day = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : undefined);
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const r2 = (n: number) => Math.round(n * 100) / 100;
const byKey = (a: { key: string }, b: { key: string }) => a.key.localeCompare(b.key, 'tr', { numeric: true });

/** Geçen hafta → bu hafta (modelin "bu hafta"sına göre); ilk haftada geçiş yok */
export const transitionWeeks = (m: Pick<PocPlanModel, 'W' | 'cur'>): { from: string; to: string } | null => {
    const i = m.W.indexOf(m.cur);
    return i > 0 ? { from: m.W[i - 1], to: m.cur } : null;
};

/** Bugünün tarihine göre hafta (RC takviminde pazartesisi bugünden önce olan son hafta) */
export const dateWeek = (m: Pick<PocPlanModel, 'weeks'>, today: Date): string => {
    const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    let code = m.weeks[0]?.code || '';
    m.weeks.forEach(w => { if (t >= w.mon) code = w.code; });
    return code;
};

/**
 * Bitirilecek hafta ve başlatılacak hafta. Hafta bitir akışıyla başlatılan hafta
 * (`rcPlan.activeWeek`) varsa o biter; yoksa bugünden önceki hafta (ilk kullanım).
 */
export const finishWeeks = (plan: Pick<RcPlan, 'activeWeek'> | undefined, m: Pick<PocPlanModel, 'W' | 'weeks'>, today: Date): { from: string; to: string } | null => {
    const W = m.W;
    const from = plan?.activeWeek && W.includes(plan.activeWeek) ? plan.activeWeek : W[W.indexOf(dateWeek(m, today)) - 1];
    const to = from ? W[W.indexOf(from) + 1] : undefined;
    return from && to ? { from, to } : null;
};

/** Hafta geride mi kaldı: bugünün haftası bitirilecek haftadan sonra */
export const weekOverdue = (plan: Pick<RcPlan, 'activeWeek'> | undefined, m: Pick<PocPlanModel, 'W' | 'weeks'>, today: Date): boolean => {
    const w = finishWeeks(plan, m, today);
    return !!w && m.W.indexOf(dateWeek(m, today)) > m.W.indexOf(w.from);
};

interface Ctx {
    plan: RcPlan;
    from: string;
    to: string;
    fromNum: number;
    toNum: number | undefined;
    WI: Map<string, number>;
    toIdx: number;
    num: (rc: string | null | undefined) => number | undefined;
    nameOf: (n: number) => string;
    byName: Map<string, number>;
    recs: Map<string, JiraIssueRecord>;
    filterKeys: Set<string>;
    personOf: (r: JiraIssueRecord) => string;
    sprintNums: (labels: string[]) => number[];
    otherLabels: (labels: string[]) => string[];
    gByKey: Map<string, GTask>;
}

const context = (input: TransitionInput): Ctx => {
    const { project, model } = input;
    const plan = project.rcPlan;
    if (!plan) throw new Error('Projede RC planı yok: önce geçen haftanın plan Excel\'ini içe aktarın.');
    const weeks = input.from && input.to ? { from: input.from, to: input.to } : transitionWeeks(model);
    if (!weeks) throw new Error('Bu hafta RC takviminin ilk haftası; bitirilecek önceki hafta yok.');
    const { from, to } = weeks;
    const names = project.settings.sprintNames || {};
    const byName = sprintNumberByName(names);
    const num = (rc: string | null | undefined) => (rc ? byName.get(fold(rc)) : undefined);
    const WI = new Map(model.W.map((w, i) => [w, i] as const));
    if (!WI.has(from) || !WI.has(to) || WI.get(to)! <= WI.get(from)! || num(from) === undefined) throw new Error(`Geçersiz hafta: ${from} → ${to}.`);
    const recs = new Map<string, JiraIssueRecord>();
    [...(input.filterRecords || []), ...input.records].forEach(r => recs.set(r.key.toUpperCase(), r));
    const peopleByJira = new Map(plan.people.filter(p => p.jiraUser).map(p => [p.jiraUser!.toLocaleLowerCase('tr-TR'), p] as const));
    return {
        plan, from, to, fromNum: num(from)!, toNum: num(to), WI, toIdx: WI.get(to)!, num, byName,
        nameOf: (n: number) => names[String(n)]?.trim() || '',
        recs, filterKeys: new Set((input.filterRecords || []).map(r => r.key.toUpperCase())),
        personOf: (r: JiraIssueRecord) => {
            const local = (r.assigneeEmail || '').toLocaleLowerCase('tr-TR').split('@')[0];
            return (local && peopleByJira.get(local)?.name) || r.assignee || '';
        },
        sprintNums: (labels: string[]) => [...new Set(labels.map(l => byName.get(fold(l))).filter((n): n is number => n !== undefined))].sort((a, b) => a - b),
        otherLabels: (labels: string[]) => labels.filter(l => !isRcLabel(l, byName)),
        gByKey: new Map(model.tasks.map(g => [g.key.toUpperCase(), g] as const)),
    };
};

/** "Haftayı bitir"de plan Excel'i içe aktarılmamışsa planın kaynağı */
export const MODEL_PLAN_SOURCE = 'Uygulamadaki takvim (Jira etiketleri)';

/**
 * Plan Excel'i içe aktarılmamış projede RC planını ekrandaki takvimden kurar: işler ve
 * RC pencereleri Jira etiketlerinden, kişiler, yükler ve test atamaları kurallarla
 * hesaplanan modelden gelir. "Haftayı bitir" böylece Excel olmadan da çalışır; bitirilen
 * hafta ve sonrası bu planın üzerine kaydedilir.
 */
export const rcPlanFromModel = (m: PocPlanModel, at: string): RcPlan => {
    const test = m.weeks.find(w => w.code === 'TEST');
    const meta = (g: GTask): RcPlanTaskMeta => {
        const x: RcPlanTaskMeta = { type: g.type, team: g.team, status: g.status, scope: g.scope };
        const opt: [keyof RcPlanTaskMeta, string | null][] = [['group', g.group], ['epic', g.epic], ['reviewer', g.reviewer], ['jiraStatus', g.jiraStatus], ['boardStatus', g.boardStatus],
            ['boardRc', g.boardRc], ['jiraRc', g.jiraRc], ['effortSource', g.effortSrc], ['source', g.src]];
        for (const [k, v] of opt) if (v) (x as Record<string, unknown>)[k] = v;
        return x;
    };
    return {
        source: MODEL_PLAN_SOURCE, importedAt: at, target: m.target,
        ...(test && test.factor !== 1 ? { testWeekFactor: test.factor } : {}),
        people: m.resources.map(([name, team, role, weeklyDays, jiraUser]) => ({
            name, team, role, weeklyDays, ...(jiraUser ? { jiraUser } : {}),
            availability: Object.fromEntries(m.W.flatMap(w => { const v = m.avail.get(`${name}|${w}`); return v === undefined ? [] : [[w, v]]; })),
        })),
        loads: m.load.map(l => ({ person: l.p, team: l.team, week: l.w, kind: l.kind, ref: l.key, days: l.d })),
        tests: m.tests.map(t => ({ key: t.key, week: t.week, testedRc: t.rc, tester: t.tester, days: t.eff })),
        tasks: Object.fromEntries(m.tasks.map(g => [g.key, meta(g)])),
        poc: m.poc.map(r => [r.no, r.alan, r.onem, r.w, r.poc, r.keys[0] ?? null, r.excluded, r.title] as RcPlan['poc'][number]),
    };
};

/** Biten haftanın planı ile Jira'nın karşılaştırması; her iş için varsayılan karar */
export const analyzeWeek = (input: TransitionInput): WeekAnalysis => {
    const c = context(input);
    const { plan, from, to, fromNum, toNum, num, nameOf, recs, personOf, sprintNums, otherLabels } = c;
    const tasksById = new Map(input.project.tasks.map(t => [t.id, t] as const));
    const fromMonday = ymd(input.model.weeks[c.WI.get(from)!].mon);
    const items: TransitionItem[] = [];
    const planKeys = new Set<string>();
    const missing = new Set((input.missing || []).map(k => k.toUpperCase()));

    for (const g of input.model.tasks) {
        const key = g.key.toUpperCase();
        if (!KEY_RE.test(key)) continue;
        planKeys.add(key);
        const r = recs.get(key);
        const task = tasksById.get(g.id);
        if (!r || !task) { if (!r) missing.add(key); continue; }
        missing.delete(key);

        const planRc = c.WI.has(g.rc) && num(g.rc) !== undefined ? g.rc : null;
        const planStartRc = planRc ? (g.startRc && num(g.startRc) !== undefined ? g.startRc : planRc) : null;
        const E = num(planRc), S = num(planStartRc);
        const J = sprintNums(r.labels);
        const base = new Set((plan.jiraLabels?.[key] ?? task.labels ?? []).map(fold));
        const added = otherLabels(r.labels).filter(l => !base.has(fold(l)));
        const state = jiraWorkState(r);
        const maxJ = J.length ? J[J.length - 1] : undefined;
        const minJ = J.length ? J[0] : undefined;
        // önceki geçişte varsayılan sarkma: Jira'da daha sonraki RC yoksa varsayılan bitiş RC'si sayılır
        const assumed = !!plan.spills?.[key] && !!planRc && fold(plan.spills[key]) === fold(planRc) && maxJ !== undefined && E !== undefined && maxJ < E;
        const effJ = assumed ? [...J, E!] : J;

        let change: RcChange = 'same';
        let start = S, end = E;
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
            } else change = 'stale'; // Jira'da etiket güncellenmedi; açık iş yeni haftaya devreder
        }
        const newRc = end !== undefined ? nameOf(end) : null;
        const newStartRc = start !== undefined ? nameOf(start) : null;

        let decision: Decision;
        const win = change === 'spilled' || change === 'replanned' ? { startRc: newStartRc, rc: newRc } : {};
        if (state !== 'open') decision = { outcome: state, ...win };
        else if (change === 'spilled') decision = { outcome: 'carry', ...win };
        else if (change === 'stale') decision = toNum !== undefined ? { outcome: 'carry', startRc: planStartRc, rc: to } : { outcome: 'keep' };
        else if (change === 'replanned') decision = { outcome: 'replan', ...win };
        else if (change === 'removed') decision = { outcome: 'pool' };
        else decision = { outcome: 'keep' };

        items.push({
            key, taskId: task.id, summary: r.summary || g.summary, assignee: g.assignee || personOf(r), status: r.status, state, change,
            planRc, planStartRc, newRc, newStartRc, jiraRcs: J.map(nameOf), addedLabels: added,
            inWeek: S !== undefined && E !== undefined && S <= fromNum && (E >= fromNum || !g.done),
            decision, remaining: g.remaining || 0,
        });
    }

    const known = new Set(input.project.tasks.map(t => (t.jiraId || '').trim().toUpperCase()).filter(Boolean));
    const added: TransitionRecord[] = [];
    const tests: WeekAnalysis['tests'] = { testing: [], closed: [], resolved: [], open: [] };
    for (const key of [...c.filterKeys].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }))) {
        const r = recs.get(key)!;
        const J = sprintNums(r.labels);
        const row: TransitionRecord = {
            key, summary: r.summary, status: r.status, state: jiraWorkState(r), assignee: personOf(r), ...(day(r.created) ? { created: day(r.created) } : {}),
            rc: J.length ? nameOf(J[J.length - 1]) : null, recent: (day(r.created) || '') >= fromMonday,
        };
        if (planKeys.has(key) || known.has(key)) tests[row.state].push(row);
        else added.push(row);
    }
    Object.values(tests).forEach(l => l.sort(byKey));
    return { from, to, items: items.sort(byKey), added, tests, missing: [...missing].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true })) };
};

/** Karar seçildiğinde pencere: devreden iş başladığı RC'de kalır, planı değişen iş yalnız yeni RC'de */
export const makeDecision = (item: TransitionItem, outcome: Outcome, rc?: string | null): Decision => {
    if (outcome === item.decision.outcome && (rc === undefined || rc === item.decision.rc)) return item.decision;
    if (outcome === 'carry') return { outcome, startRc: item.planStartRc || rc || null, rc: rc ?? (item.decision.outcome === 'carry' ? item.decision.rc : null) ?? null };
    if (outcome === 'replan') {
        const r = rc ?? (item.decision.outcome === 'replan' ? item.decision.rc : item.newRc) ?? null;
        return { outcome, startRc: r === item.newRc && item.change === 'replanned' ? item.newStartRc : r, rc: r };
    }
    if (outcome === 'closed' || outcome === 'testing' || outcome === 'resolved') {
        const w = item.change === 'spilled' || item.change === 'replanned' ? { startRc: item.newStartRc, rc: item.newRc } : {};
        return { outcome, ...w };
    }
    return { outcome };
};

const STATUS_OF: Record<'closed' | 'testing' | 'resolved' | 'open', { status: string; jiraStatus: string; task: TaskStatus }> = {
    closed: { status: 'Tamamlandı', jiraStatus: 'Closed', task: TaskStatus.Done },
    resolved: { status: 'Tamamlandı', jiraStatus: 'Resolved', task: TaskStatus.Done },
    testing: { status: 'Testte', jiraStatus: 'Testing', task: TaskStatus.InProgress },
    open: { status: 'Devam ediyor', jiraStatus: 'In Progress', task: TaskStatus.InProgress },
};

/** Kararları uygular: yeni hafta başlar, biten haftanın raporu çıkar */
export const finishWeek = (input: TransitionInput, analysis: WeekAnalysis = analyzeWeek(input), opts: FinishOptions = {}): WeekFinish => {
    const c = context(input);
    const { plan, from, to, toNum, toIdx, WI, num, nameOf, recs, personOf, sprintNums, otherLabels } = c;
    const { project, now } = input;
    const at = now.toISOString();
    const source = `hafta-bitir:${from}-${to}`;

    const meta: Record<string, RcPlanTaskMeta> = { ...plan.tasks };
    const spills: Record<string, string> = { ...(plan.spills || {}) };
    const jiraLabels: Record<string, string[]> = { ...(plan.jiraLabels || {}) };
    let loads: RcPlanLoad[] = [...plan.loads];
    const nextTasks = new Map<string, Task>();
    const tasksById = new Map(project.tasks.map(t => [t.id, t] as const));
    const decisions: Record<string, Decision> = {};
    let edited = 0;

    const devLoad = (l: RcPlanLoad) => l.kind !== 'Test' && l.kind !== 'Aktivite';
    const dropFutureDevLoads = (key: string) => {
        loads = loads.filter(l => !(l.ref.toUpperCase() === key && devLoad(l) && (WI.get(l.week) ?? -1) >= toIdx));
    };
    const loadOwner = (key: string, fallback: string) => {
        const l = plan.loads.find(x => x.ref.toUpperCase() === key && devLoad(x));
        const person = l?.person || fallback;
        return { person, team: l?.team || plan.people.find(p => p.name === person)?.team || 'Genel' };
    };
    /** Kalan eforu [başlangıç, bitiş] penceresinin yeni hafta ve sonrasına yayar */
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

    for (const item of analysis.items) {
        const key = item.key;
        const r = recs.get(key);
        const task = tasksById.get(item.taskId);
        if (!r || !task) continue;
        const d = opts.decisions?.[key] || item.decision;
        decisions[key] = d;
        if (opts.decisions?.[key] && JSON.stringify(opts.decisions[key]) !== JSON.stringify(item.decision)) edited++;
        const J = sprintNums(r.labels);

        // durum: Jira'dan; karar Jira'dan farklıysa kararın durumu (plan kilidiyle korunur)
        const decided: JiraWorkState = d.outcome === 'closed' || d.outcome === 'testing' || d.outcome === 'resolved' ? d.outcome : 'open';
        const override = decided !== item.state;
        const fresh = issueToTask(r, { importedAt: at, defaultUnit: task.unit });
        let next: Task = {
            ...task, status: fresh.status, jiraStatus: r.status || task.jiraStatus, updatedAt: fresh.updatedAt ?? task.updatedAt,
            ...(fresh.statusLog ? { statusLog: fresh.statusLog } : {}), ...(fresh.startedAt ? { startedAt: fresh.startedAt } : {}),
            resolvedAt: fresh.resolvedAt,
        };
        if (override) {
            const s = STATUS_OF[decided];
            next.status = s.task;
            next.jiraStatus = s.jiraStatus;
            next.resolvedAt = s.task === TaskStatus.Done ? (fresh.resolvedAt || at) : undefined;
        }
        if (!next.resolvedAt) delete next.resolvedAt;

        // pencere
        const end = num(d.rc), start = num(d.startRc) ?? end;
        const planEnd = num(item.planRc), planStart = num(item.planStartRc);
        if (d.outcome === 'pool') {
            next.labels = otherLabels(task.labels || []);
            delete next.sprintSpan;
            next.version = 0;
        } else if (end !== undefined && (end !== planEnd || (start ?? end) !== (planStart ?? planEnd))) {
            const s = Math.min(start ?? end, end);
            const rcNames = [...new Set([...J.filter(n => n >= s && n <= end), end])].sort((a, b) => a - b).map(nameOf).filter(Boolean);
            // RC'ye alınan "RC1 bulgusu" / backlog kaydı bu işaretlerini Jira'da da taşımıyorsa bırakır (içe aktarmadaki gibi)
            const inJira = new Set(r.labels.map(fold));
            const keep = otherLabels(task.labels || []).filter(l => !(/^(backlog|rc1-bulgu)$/i.test(l) && !inJira.has(fold(l))));
            next.labels = [...keep, ...rcNames];
            if (end - s + 1 > 1) next.sprintSpan = end - s + 1; else delete next.sprintSpan;
            next.includeInSprints = true;
        }
        // Jira'da olmayan bitiş RC'si: varsayılan sarkma olarak hatırlanır
        const finalEnd = d.outcome === 'pool' ? undefined : end ?? planEnd;
        if (finalEnd !== undefined && !J.includes(finalEnd) && (J.length ? J[J.length - 1] : 0) < finalEnd) spills[key] = nameOf(finalEnd);
        else delete spills[key];

        const cleared: PlanLockField[] = ['labels', 'sprintSpan', 'version', 'status'];
        if (next.jiraPlanDiff) {
            const diff = { ...next.jiraPlanDiff };
            cleared.forEach(f => delete diff[f]);
            if (Object.keys(diff).length) next.jiraPlanDiff = diff; else delete next.jiraPlanDiff;
        }
        if (next.planLock || override) {
            const lock = { ...DEFAULT_PLAN_LOCK, ...(next.planLock || {}), at, source };
            if (override) lock.status = true; else if (lock.status && next.planLock?.source?.startsWith('hafta-bitir:')) delete lock.status;
            next = { ...next, planLock: lock };
        }
        nextTasks.set(task.id, next);

        meta[key] = { ...(meta[key] || {}), ...(override ? { status: STATUS_OF[decided].status, jiraStatus: STATUS_OF[decided].jiraStatus } : planStatusFromJira(r.status, r.statusCategory)) };
        if (J.length) meta[key].jiraRc = J.map(nameOf).join(', '); else delete meta[key].jiraRc;
        jiraLabels[key] = [...r.labels];

        // yük
        if (decided !== 'open' || d.outcome === 'pool') dropFutureDevLoads(key);
        else if (d.outcome === 'carry' || d.outcome === 'replan') {
            dropFutureDevLoads(key);
            placeRemaining(key, loadOwner(key, task.resourceName || ''), item.remaining, start, end);
        }
    }

    // yeni kayıtlar (test filtresinden)
    const exclude = new Set((opts.exclude || []).map(k => k.toUpperCase()));
    const ids = new Set(project.tasks.map(t => t.id));
    const newTasks: Task[] = [];
    const addedRows: TransitionRecord[] = [];
    for (const row of analysis.added) {
        if (exclude.has(row.key)) continue;
        const r = recs.get(row.key);
        if (!r) continue;
        let id = `jira-${row.key.toLowerCase()}`;
        for (let i = 2; ids.has(id); i++) id = `jira-${row.key.toLowerCase()}-${i}`;
        ids.add(id);
        const J = sprintNums(r.labels);
        const assignee = personOf(r);
        const comps = r.components.map(x => x.trim());
        const team = (TEAMS as readonly string[]).find(t => t !== 'Genel' && comps.includes(t)) || plan.people.find(p => p.name === assignee)?.team || 'Genel';
        const base = issueToTask(r, { importedAt: at, defaultUnit: team }, id);
        const span = J.length ? J[J.length - 1] - J[0] + 1 : 1;
        const t: Task = {
            ...base, resourceName: assignee, ...(J.length ? { includeInSprints: true } : {}), ...(span > 1 ? { sprintSpan: span } : {}),
            notes: [base.notes, `RC planında ${from} haftası bitirilirken test filtresinden eklendi.`].filter(Boolean).join('\n\n'),
            planLock: { ...DEFAULT_PLAN_LOCK, at, source },
        };
        newTasks.push(t);
        addedRows.push(row);
        const type = /bug|hata/i.test(r.issueType) ? 'Hata' : /change request/i.test(r.issueType) ? 'CR' : 'İş';
        meta[row.key] = { type, team, source: `Jira filtresi${input.filterName ? `: ${input.filterName}` : ''}`, ...planStatusFromJira(r.status, r.statusCategory), ...(J.length ? { jiraRc: J.map(nameOf).join(', ') } : {}) };
        jiraLabels[row.key] = [...r.labels];
        if (row.state === 'open' && J.length && t.time.avg > 0) placeRemaining(row.key, { person: assignee, team }, t.time.avg, J[0], J[J.length - 1]);
    }

    // rapor
    const reportRow = (i: TransitionItem, d: Decision): RcWeekReportRow => {
        const win = d.outcome === 'pool' ? 'Havuz' : rcSpan(d.startRc ?? (d.rc ? null : i.planStartRc), d.rc ?? i.planRc);
        return { key: i.key, summary: i.summary, assignee: i.assignee, status: i.status, rc: win, ...(d.outcome === 'carry' && i.addedLabels.length ? { note: `yeni etiket: ${i.addedLabels.join(', ')}` } : {}) };
    };
    const groups: Record<string, RcWeekReportRow[]> = { closed: [], testing: [], resolved: [], carried: [], replanned: [], pool: [] };
    const groupOf: Partial<Record<Outcome, string>> = { closed: 'closed', testing: 'testing', resolved: 'resolved', carry: 'carried', replan: 'replanned', pool: 'pool' };
    for (const i of analysis.items) {
        const d = decisions[i.key];
        const g = d && groupOf[d.outcome];
        if (!g) continue;
        // tamamlanan / testteki iş yalnız biten haftanınsa; devreden, planı değişen ve Havuz'a alınan hepsi
        if ((g === 'closed' || g === 'testing' || g === 'resolved') && !i.inWeek) continue;
        groups[g].push(reportRow(i, d));
    }
    // yeni haftanın yük / kapasitesi
    const factor = to === 'TEST' ? plan.testWeekFactor ?? 1 : 1;
    const loadBy = new Map<string, number>();
    loads.filter(l => l.week === to).forEach(l => loadBy.set(l.person, r2((loadBy.get(l.person) || 0) + l.days)));
    const nextLoad = [...new Set([...plan.people.map(p => p.name), ...loadBy.keys()])]
        .map(person => {
            const p = plan.people.find(x => x.name === person);
            return { person, team: p?.team || loads.find(l => l.person === person)?.team || 'Genel', load: loadBy.get(person) || 0, cap: r2((p?.weeklyDays ?? 5) * factor * (p?.availability?.[to] ?? 1)) };
        })
        .filter(x => x.load > 0)
        .sort((a, b) => (b.cap ? b.load / b.cap : 99) - (a.cap ? a.load / a.cap : 99) || a.person.localeCompare(b.person, 'tr'));
    const report: RcWeekReport = {
        id: `rcr-${now.getTime().toString(36)}`, week: from, next: to, at, ...(input.by ? { by: input.by } : {}),
        planned: analysis.items.filter(i => i.inWeek).length, groups,
        added: addedRows.map(x => ({ key: x.key, summary: x.summary, assignee: x.assignee, status: x.status, rc: x.rc || 'Havuz', ...(x.created ? { note: `açıldı ${x.created}` } : {}) })),
        tests: { testing: analysis.tests.testing.length, closed: analysis.tests.closed.length, resolved: analysis.tests.resolved.length, open: analysis.tests.open.length },
        nextLoad, edited, ...(opts.note?.trim() ? { note: opts.note.trim() } : {}),
    };

    let rcPlan: RcPlan = {
        ...plan, tasks: meta, loads, jiraLabels, spills, activeWeek: to,
        reports: [...(plan.reports || []).filter(x => x.week !== from), report].slice(-MAX_RC_REPORTS),
        transitions: [...(plan.transitions || []), {
            from, to, at, ...(input.by ? { by: input.by } : {}),
            counts: { ...Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])), added: addedRows.length, edited },
        }].slice(-MAX_RC_TRANSITIONS),
    };
    if (!Object.keys(spills).length) delete rcPlan.spills;
    if (input.snapshot && !(plan.snapshots || []).some(s => s.week === input.snapshot!.week)) rcPlan = addSnapshot(rcPlan, input.snapshot);

    const tasks = [...project.tasks.map(t => nextTasks.get(t.id) || t), ...newTasks];
    return { ...analysis, project: alignRcVersions({ ...project, tasks, rcPlan }), report, decisions };
};

/** Pencereyi okunur yazar: "RC3" ya da "RC3–RC4" */
export const rcSpan = (start: string | null | undefined, end: string | null | undefined): string => (!end ? 'Havuz' : start && start !== end ? `${start}–${end}` : end);

const GROUP_TITLE: Record<string, string> = {
    closed: 'Tamamlananlar (Closed)', testing: 'Test sürüyor (Testing)', resolved: 'Geliştirme bitti, test bekliyor (Resolved)',
    carried: 'Yeni haftaya devredenler', replanned: 'Planı değişenler', pool: "Havuz'a alınanlar",
};
export const REPORT_GROUPS = Object.keys(GROUP_TITLE);
export const reportGroupTitle = (g: string) => GROUP_TITLE[g] || g;

/** Raporun tamamlanma oranı: biten haftanın işlerinden tamamlanan (Closed) */
export const reportCompletion = (r: RcWeekReport): number => (r.planned ? Math.round((100 * r.groups.closed.length) / r.planned) : 0);

/** Rapor metni (Markdown): kopyalanır ya da indirilir */
export const weekReportMarkdown = (r: RcWeekReport, projectName: string): string => {
    const d = new Date(r.at).toLocaleDateString('tr-TR');
    const lines: string[] = [
        `# ${projectName} · ${r.week} haftası raporu`, '',
        `${d}${r.by ? ` · ${r.by}` : ''} · yeni hafta: ${r.next === 'TEST' ? 'Final test' : r.next}`, '',
        `- Haftanın işi: ${r.planned} · tamamlanan ${r.groups.closed.length} (%${reportCompletion(r)}) · testte ${r.groups.testing.length + r.groups.resolved.length}`,
        `- Yeni haftaya devreden: ${r.groups.carried.length} · planı değişen: ${r.groups.replanned.length} · Havuz'a: ${r.groups.pool.length}`,
        `- Yeni kayıt: ${r.added.length} · testler: sürüyor ${r.tests.testing ?? 0}, tamamlandı ${r.tests.closed ?? 0}, bekliyor ${r.tests.resolved ?? 0}`,
        ...(r.edited ? [`- Elle düzeltilen karar: ${r.edited}`] : []),
    ];
    if (r.note) lines.push('', '## Not', '', r.note);
    const table = (rows: RcWeekReportRow[]) => ['| Kayıt | İş | Sorumlu | RC | Jira durumu |', '|---|---|---|---|---|',
        ...rows.map(x => `| ${x.key} | ${x.summary.replace(/\|/g, '/')}${x.note ? ` (${x.note})` : ''} | ${x.assignee || '—'} | ${x.rc} | ${x.status} |`)];
    REPORT_GROUPS.forEach(g => { if (r.groups[g]?.length) lines.push('', `## ${GROUP_TITLE[g]} (${r.groups[g].length})`, '', ...table(r.groups[g])); });
    if (r.added.length) lines.push('', `## Yeni kayıtlar (${r.added.length})`, '', ...table(r.added));
    if (r.nextLoad.length) {
        lines.push('', `## ${r.next === 'TEST' ? 'Final test' : r.next} haftası yükü`, '', '| Kişi | Takım | Yük (g) | Kapasite (g) | Doluluk |', '|---|---|---|---|---|',
            ...r.nextLoad.map(x => `| ${x.person} | ${x.team} | ${x.load} | ${x.cap} | ${x.cap ? `%${Math.round((100 * x.load) / x.cap)}` : 'izin'} |`));
    }
    return lines.join('\n') + '\n';
};
