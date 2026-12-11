import { IssueType, Person, PlanningSettings, Task, TaskStatus, WorkspaceData } from '../types';
import { effectiveCapacity, monthLeaveAA } from './availability';
import { effectiveWorkdays } from './planning/workdays';
import { PersonWorkItem, personYearLoad, WorkBranch } from './personWorklog';
import { Identity, visibleProjectIds } from './rbac';
import { homeDepartment, ProjectBranch, projectBranch } from './teamScope';
import { HOURS_PER_DAY, matchWorklogPerson } from './workforce';

/**
 * Gerçekleşen › Özet: plan ile gerçekleşenin proje × ay kıyası, kayıt oranı,
 * dış projelere giden yük, kişinin zamanının dağılımı ve kapanan işler.
 *
 * Gerçekleşen iki kaynaktan okunabilir: Jira worklog'ları (saat → AA) ya da
 * tahsis tablosundaki gerçekleşen AA. Kapsam ortak süzgeçteki kişilerdir:
 * projenin planı ve gerçekleşeni yalnız bu kişilerin payıdır.
 *
 * Kapanan işlerin ağırlığı sırayla: tahmini efor (Jira ilk tahmini ya da elle
 * girilmiş tahmin) → harcanan süre (worklog) → iş türü ağırlığı → düz sayım.
 * Birim 1 iş günüdür (8 saat).
 */

export type ActualSource = 'worklog' | 'allocation';

const r2 = (v: number) => Math.round(v * 100) / 100;
const zeros = () => Array.from({ length: 12 }, () => 0);
const sum = (a: number[], upto = 12) => a.slice(0, upto).reduce((s, v) => s + v, 0);

/** Yılın tamamlanmış ay sayısı (içinde bulunulan ay sayılmaz; kıyas bu aylarda yapılır) */
export const elapsedMonths = (year: number, now = new Date()): number =>
    year < now.getFullYear() ? 12 : year > now.getFullYear() ? 0 : now.getMonth();

export type RowKind = 'project' | 'hiddenProjects' | 'external';

export interface ActualsRow {
    key: string;
    kind: RowKind;
    branch: WorkBranch;
    label: string;
    projectId?: string;
    /** Kırılımı kapalı satırda kaç proje */
    count?: number;
    plan: number[]; // 12 ay, AA
    actual: number[]; // 12 ay, AA (gelecek aylar 0; içinde bulunulan ay kısmi)
    planTotal: number; // geçen aylar
    actualTotal: number; // geçen aylar
    planYear: number; // bütün yıl
    /** (gerçekleşen − plan) ÷ plan, geçen aylar; planı yoksa null */
    deviation: number | null;
}

export interface ActualsGroup {
    id: 'mine' | 'dept' | 'other' | 'outside';
    label: string;
    rows: ActualsRow[];
}

export interface PersonSplit {
    personId: string;
    name: string;
    /** Aylık ortalama AA: benim, bölüm (+ diğer görünür), dış (+ kırılımı kapalı), izin, boş */
    mine: number;
    dept: number;
    outside: number;
    leave: number;
    idle: number;
    capacity: number;
}

export type WeightSource = 'estimate' | 'spent' | 'type' | 'count';

export const WEIGHT_SOURCE_LABEL: Record<WeightSource, string> = {
    estimate: 'Tahmini efor',
    spent: 'Harcanan süre',
    type: 'İş türü ağırlığı',
    count: 'Düz sayım',
};

/** İş türü ağırlıkları (saat); yalnız tahmin ve harcanan süre yoksa kullanılır */
export const DEFAULT_TYPE_WEIGHTS: Record<IssueType, number> = { feature: 8, improvement: 6, task: 4, bug: 3, other: 4 };
/** Hiçbir bilgi yoksa bir kaydın sayıldığı saat */
export const COUNT_WEIGHT_HOURS = 4;

export interface ClosedWork {
    count: number;
    /** Ağırlıklı birim (1 = 8 saat) */
    units: number;
    monthlyCount: number[];
    monthlyUnits: number[];
    bySource: Record<WeightSource, number>; // kayıt sayısı
    /** Ağırlığı ölçümden (tahmin ya da harcanan süre) gelen kayıtların payı */
    measuredShare: number;
    reliability: 'yüksek' | 'orta' | 'düşük' | 'veri yok';
    /** Kişi başına aylık ağırlıklı birim (birleşik yoğunluk için) */
    personUnits: Record<string, number[]>;
}

/** Kapanan işin ağırlık kaynakları: kapatılan adım atlanır, düz sayım her zaman son adım */
export type ClosedSources = PlanningSettings['closedSources'];
const ALL_SOURCES: ClosedSources = { estimate: true, spent: true, type: true };

export interface ActualsSummary {
    year: number;
    source: ActualSource;
    /** Kıyasa giren tamamlanmış ay sayısı */
    through: number;
    /** İçinde bulunulan ay (gerçekleşeni kısmi; tabloda gösterilir, toplamlara girmez) */
    partialMonth: number | null;
    planAA: number;
    actualAA: number;
    deviation: number | null;
    /** Girilen saat ÷ çalışılabilir saat (yalnız worklog kaynağında) */
    recordRate: number | null;
    loggedHours: number;
    workableHours: number;
    /** Dış projeler ve kırılımı kapalı işe giden AA, ekip kapasitesindeki payı */
    outsideAA: number;
    outsideShare: number;
    groups: ActualsGroup[];
    people: PersonSplit[];
    closed: ClosedWork;
}

const deviationOf = (plan: number, actual: number): number | null => (plan > 0.004 ? (actual - plan) / plan : null);

/** Kapanan kaydın ağırlığı (saat) ve kaynağı */
export const closedWeight = (t: Pick<Task, 'originalEstimateHours' | 'time' | 'estimateSource' | 'actualHours' | 'jiraWorklog' | 'issueType'>, typeWeights = DEFAULT_TYPE_WEIGHTS, sources: ClosedSources = ALL_SOURCES): { hours: number; source: WeightSource } => {
    if (sources.estimate) {
        if ((t.originalEstimateHours || 0) > 0) return { hours: t.originalEstimateHours!, source: 'estimate' };
        if ((t.estimateSource === 'user' || t.estimateSource === 'jira' || t.estimateSource === 'import') && (t.time?.avg || 0) > 0) return { hours: t.time.avg * HOURS_PER_DAY, source: 'estimate' };
    }
    if (sources.spent) {
        const spent = (t.actualHours || 0) > 0 ? t.actualHours! : (t.jiraWorklog?.entries || []).reduce((s, e) => s + e.hours, 0);
        if (spent > 0) return { hours: spent, source: 'spent' };
    }
    if (sources.type && t.issueType) return { hours: typeWeights[t.issueType] ?? COUNT_WEIGHT_HOURS, source: 'type' };
    return { hours: COUNT_WEIGHT_HOURS, source: 'count' };
};

export const reliabilityOf = (measuredShare: number, count: number): ClosedWork['reliability'] =>
    count === 0 ? 'veri yok' : measuredShare >= 0.6 ? 'yüksek' : measuredShare >= 0.3 ? 'orta' : 'düşük';

type Ws = Pick<WorkspaceData, 'people' | 'projects' | 'allocations' | 'leaves'>;

interface Options {
    year: number;
    people: Person[];
    /** Kapsamdaki kişilerin iş kayıtları (collectPersonWork) */
    items: PersonWorkItem[];
    source: ActualSource;
    now?: Date;
    /** İş türü ağırlıkları ve kapanan iş kaynakları buradan okunur */
    settings?: Pick<PlanningSettings, 'typeWeights' | 'closedSources'>;
}

export const buildActualsSummary = (ws: Ws, id: Identity, o: Options): ActualsSummary => {
    const { year, people, items, source } = o;
    const through = elapsedMonths(year, o.now);
    const now = o.now || new Date();
    const partialMonth = year === now.getFullYear() ? now.getMonth() + 1 : null;
    const shown = partialMonth ?? through;
    const ids = new Set(people.map(p => p.id));
    const visible = visibleProjectIds(ws, id);
    const home = homeDepartment(ws, id);
    const leaves = ws.leaves || [];
    const allocs = ws.allocations.filter(a => a.year === year && ids.has(a.personId));
    const branchOf = new Map<string, ProjectBranch>();
    ws.projects.forEach(p => { if (visible.has(p.id)) branchOf.set(p.id, projectBranch(p, ws, id, home)); });
    const loads = new Map(people.map(p => [p.id, personYearLoad(items, p.id, year)]));
    const hoursAA = (h: number, m: number) => { const d = effectiveWorkdays(year, m); return d > 0 ? h / (d * HOURS_PER_DAY) : 0; };

    // Proje satırları
    const rows = new Map<string, ActualsRow>();
    const row = (key: string, init: Omit<ActualsRow, 'plan' | 'actual' | 'planTotal' | 'actualTotal' | 'planYear' | 'deviation'>) => {
        let r = rows.get(key);
        if (!r) rows.set(key, r = { ...init, plan: zeros(), actual: zeros(), planTotal: 0, actualTotal: 0, planYear: 0, deviation: null });
        return r;
    };
    const hiddenProjects = new Set<string>();
    const projectName = new Map(ws.projects.map(p => [p.id, p.name]));
    for (const a of allocs) {
        const b = branchOf.get(a.projectId);
        const r = b
            ? row(a.projectId, { key: a.projectId, kind: 'project', branch: b, label: projectName.get(a.projectId) || 'Silinmiş proje', projectId: a.projectId })
            : row('hidden', { key: 'hidden', kind: 'hiddenProjects', branch: 'hidden', label: 'Kırılımı kapalı projeler' });
        if (!b) hiddenProjects.add(a.projectId);
        for (let m = 1; m <= 12; m++) {
            r.plan[m - 1] += a.plan[m] || 0;
            if (source === 'allocation' && m <= shown) r.actual[m - 1] += a.actual[m] || 0;
        }
    }
    if (source === 'worklog') {
        for (const it of items) {
            if (!ids.has(it.personId) || !it.date.startsWith(`${year}-`)) continue;
            const m = Number(it.date.slice(5, 7));
            if (m > shown) continue;
            const aa = hoursAA(it.hours, m);
            let r: ActualsRow;
            if (it.branch === 'external') {
                const key = (it.issueKey || '').split('-')[0] || 'Jira';
                r = row(`ext:${key}`, { key: `ext:${key}`, kind: 'external', branch: 'external', label: key });
            } else if (it.branch === 'hidden' || !it.projectId) {
                r = row('hidden', { key: 'hidden', kind: 'hiddenProjects', branch: 'hidden', label: 'Kırılımı kapalı projeler' });
            } else {
                r = row(it.projectId, { key: it.projectId, kind: 'project', branch: it.branch, label: projectName.get(it.projectId) || it.projectId, projectId: it.projectId });
            }
            r.actual[m - 1] += aa;
        }
    }
    const finished = [...rows.values()].map(r => {
        const plan = r.plan.map(r2), actual = r.actual.map(r2);
        const planTotal = r2(sum(r.plan, through)), actualTotal = r2(sum(r.actual, through));
        return { ...r, plan, actual, planTotal, actualTotal, planYear: r2(sum(r.plan)), deviation: deviationOf(planTotal, actualTotal), ...(r.kind === 'hiddenProjects' && hiddenProjects.size ? { count: hiddenProjects.size } : {}) };
    }).filter(r => r.planYear > 0.004 || r.actualTotal > 0.004);
    const byLabel = (a: ActualsRow, b: ActualsRow) => b.planYear + b.actualTotal - (a.planYear + a.actualTotal) || a.label.localeCompare(b.label, 'tr');
    const groups: ActualsGroup[] = ([
        { id: 'mine', label: 'Benim projelerim', rows: finished.filter(r => r.branch === 'mine').sort(byLabel) },
        { id: 'dept', label: 'Bölüm projeleri', rows: finished.filter(r => r.branch === 'dept').sort(byLabel) },
        { id: 'other', label: 'Diğer projeler', rows: finished.filter(r => r.branch === 'other').sort(byLabel) },
        { id: 'outside', label: 'Dış projeler ve kırılımı kapalı', rows: finished.filter(r => r.branch === 'external' || r.branch === 'hidden').sort((a, b) => (a.kind === 'hiddenProjects' ? 1 : 0) - (b.kind === 'hiddenProjects' ? 1 : 0) || byLabel(a, b)) },
    ] as ActualsGroup[]).filter(g => g.rows.length > 0);

    // Kapasite, kayıt oranı, kişi dağılımı
    let workableHours = 0, loggedHours = 0, capacityAA = 0;
    const split: PersonSplit[] = people.map(p => {
        const load = loads.get(p.id)!;
        const acc = { mine: 0, dept: 0, outside: 0, leave: 0, idle: 0, capacity: 0 };
        for (let m = 1; m <= through; m++) {
            const cap = effectiveCapacity(p, leaves, year, m);
            const days = effectiveWorkdays(year, m);
            workableHours += cap * days * HOURS_PER_DAY;
            capacityAA += cap;
            loggedHours += load[m - 1].hours;
            const leave = monthLeaveAA(leaves, p.id, year, m);
            let mine = 0, dept = 0, outside = 0;
            if (source === 'worklog') {
                const b = load[m - 1].byBranch;
                mine = hoursAA(b.mine, m); dept = hoursAA(b.dept + b.other, m); outside = hoursAA(b.external + b.hidden, m);
            } else {
                for (const a of allocs) {
                    if (a.personId !== p.id) continue;
                    const v = a.actual[m] || 0;
                    const br = branchOf.get(a.projectId);
                    if (br === 'mine') mine += v; else if (br) dept += v; else outside += v;
                }
            }
            acc.mine += mine; acc.dept += dept; acc.outside += outside; acc.leave += leave;
            acc.capacity += p.availableAA || 0;
            acc.idle += Math.max(0, (p.availableAA || 0) - leave - mine - dept - outside);
        }
        const n = through || 1;
        return {
            personId: p.id, name: `${p.firstName} ${p.lastName}`.trim(),
            mine: r2(acc.mine / n), dept: r2(acc.dept / n), outside: r2(acc.outside / n), leave: r2(acc.leave / n), idle: r2(acc.idle / n), capacity: r2(acc.capacity / n),
        };
    });

    const planAA = r2(finished.reduce((s, r) => s + r.planTotal, 0));
    const actualAA = r2(finished.reduce((s, r) => s + r.actualTotal, 0));
    const outsideAA = r2(finished.filter(r => r.branch === 'external' || r.branch === 'hidden').reduce((s, r) => s + r.actualTotal, 0));

    return {
        year, source, through, partialMonth, planAA, actualAA,
        deviation: deviationOf(planAA, actualAA),
        recordRate: source === 'worklog' && workableHours > 0 ? r2(loggedHours / workableHours) : null,
        loggedHours: r2(loggedHours), workableHours: r2(workableHours),
        outsideAA, outsideShare: capacityAA > 0 ? r2(outsideAA / capacityAA) : 0,
        groups,
        people: split.sort((a, b) => a.name.localeCompare(b.name, 'tr')),
        closed: closedWorkOf(ws, id, people, year, through, o.settings?.typeWeights, o.settings?.closedSources),
    };
};

/** Kapsamdaki kişilerin (atanan) görünür projelerde yıl içinde kapattığı kayıtlar */
export const closedWorkOf = (ws: Pick<WorkspaceData, 'people' | 'projects' | 'allocations'>, id: Identity, people: Person[], year: number, through = 12, typeWeights = DEFAULT_TYPE_WEIGHTS, sources: ClosedSources = ALL_SOURCES): ClosedWork => {
    const ids = new Set(people.map(p => p.id));
    const visible = visibleProjectIds(ws, id);
    const bySource: Record<WeightSource, number> = { estimate: 0, spent: 0, type: 0, count: 0 };
    const monthlyCount = zeros(), monthlyUnits = zeros();
    const personUnits: Record<string, number[]> = {};
    const match = new Map<string, Person | undefined>();
    for (const p of ws.projects) {
        if (!visible.has(p.id)) continue;
        for (const t of p.tasks) {
            if (t.status !== TaskStatus.Done || !t.resolvedAt?.startsWith(`${year}-`)) continue;
            const m = Number(t.resolvedAt.slice(5, 7));
            if (m > through) continue;
            const name = (t.resourceName || '').trim();
            if (!name) continue;
            if (!match.has(name)) match.set(name, matchWorklogPerson(ws.people, name));
            const person = match.get(name);
            if (!person || !ids.has(person.id)) continue;
            const w = closedWeight(t, typeWeights, sources);
            bySource[w.source]++;
            monthlyCount[m - 1]++;
            monthlyUnits[m - 1] += w.hours / HOURS_PER_DAY;
            (personUnits[person.id] ||= zeros())[m - 1] += w.hours / HOURS_PER_DAY;
        }
    }
    const count = sum(monthlyCount);
    const measuredShare = count ? (bySource.estimate + bySource.spent) / count : 0;
    return {
        count,
        units: r2(sum(monthlyUnits)),
        monthlyCount,
        monthlyUnits: monthlyUnits.map(r2),
        bySource,
        measuredShare: r2(measuredShare),
        reliability: reliabilityOf(measuredShare, count),
        personUnits: Object.fromEntries(Object.entries(personUnits).map(([k, v]) => [k, v.map(r2)])),
    };
};

/** Planından eşikten fazla sapan proje × ay hücreleri (en büyük sapma önce) */
export const deviatingMonths = (s: ActualsSummary, threshold = 0.15): { row: ActualsRow; month: number; plan: number; actual: number; deviation: number }[] =>
    s.groups.flatMap(g => g.rows)
        .filter(r => r.kind === 'project')
        .flatMap(r => r.plan.slice(0, s.through).map((plan, i) => ({ row: r, month: i + 1, plan, actual: r.actual[i], deviation: plan > 0.004 ? (r.actual[i] - plan) / plan : 0 })))
        .filter(x => x.plan > 0.004 && Math.abs(x.deviation) > threshold)
        .sort((a, b) => Math.abs(b.deviation) - Math.abs(a.deviation));
