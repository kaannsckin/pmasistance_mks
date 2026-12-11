import { Person, PlanningSettings, Project, ProjectDemand, SqueezeScore, WorkspaceData } from '../types';
import { monthLeaveAA } from './availability';
import { PersonWorkItem, hoursToAA } from './personWorklog';
import { personMonthSqueeze, projectMonthSqueeze } from './squeeze';
import type { AllocationSuggestion } from './taskToAllocation';

/**
 * Yıl planı (ör. 2027, taban 2026).
 *
 * 1. Proje talebi: projenin yıllık AA hedefi, aylara 2026 profiline göre, eşit
 *    ya da elle dağılır. İstenirse 2026 sıkışma puanına göre pay eklenir
 *    (Planlama ayarları › sıkışma payı).
 * 2. Kişi kapasitesi: kullanılabilir − izin − başka projelerin planı − dış yük.
 *    Başka projelerin yeni yıl planı yoksa kişinin taban yıldaki planı sürer;
 *    dış yük elle girilmediyse taban yılın worklog ortalamasıdır.
 * 3. Dağılım önerisi: talep kişilere taban yılın proje oranlarıyla dağılır;
 *    kapasitesini aşan kişinin fazlası boşluğu olana kaydırılır (önce aynı
 *    projedekiler, sonra ekibin diğerleri, istenirse bölümden kişiler).
 *    Taban yılda sıkışma puanı ≥ 4 olan kişinin kapasitesi %90 sayılır.
 *    Karşılanamayan talep "açık" olarak kalır.
 */

type Ws = Pick<WorkspaceData, 'people' | 'projects' | 'allocations' | 'leaves' | 'externalLoads'>;

const zeros = () => Array.from({ length: 12 }, () => 0);
const r2 = (v: number) => Math.round(v * 100) / 100;
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const EPS = 0.005;

/** Taban yılda sıkışık sayılan kişinin kapasite tavanı */
export const SQUEEZED_CAP = 0.9;

// ── 1. Proje talebi ──────────────────────────────────────────────────────────

export interface BaseProfile {
    months: number[];
    total: number;
    /** Tamamlanmış aylar gerçekleşenden mi (yoksa yalnız plandan) */
    source: 'actual' | 'plan' | 'none';
}

/** Projenin taban yıl profili: tamamlanmış aylar tahsis gerçekleşeni, kalanlar plan */
export const baseProfile = (ws: Pick<WorkspaceData, 'allocations'>, projectId: string, base: number, through: number, personIds?: Set<string>): BaseProfile => {
    const rows = ws.allocations.filter(a => a.projectId === projectId && a.year === base && (!personIds || personIds.has(a.personId)));
    const plan = zeros(), actual = zeros();
    for (const a of rows) for (let m = 1; m <= 12; m++) { plan[m - 1] += a.plan?.[m] || 0; actual[m - 1] += a.actual?.[m] || 0; }
    const hasActual = sum(actual.slice(0, through)) > EPS;
    const months = plan.map((p, i) => r2(hasActual && i < through ? actual[i] : p));
    const total = r2(sum(months));
    return { months, total, source: total <= EPS ? 'none' : hasActual ? 'actual' : 'plan' };
};

export const defaultDemand = (profile: BaseProfile, year: number): ProjectDemand => ({
    year, target: Math.round(profile.total * 10) / 10, rule: profile.total > EPS ? 'profile' : 'manual', applyMargin: true,
});

export const demandOf = (project: Pick<Project, 'planDemands'>, year: number): ProjectDemand | undefined => (project.planDemands || []).find(d => d.year === year);

export const withDemand = (demands: ProjectDemand[] | undefined, demand: ProjectDemand | null, year: number): ProjectDemand[] =>
    [...(demands || []).filter(d => d.year !== year), ...(demand ? [demand] : [])].sort((a, b) => a.year - b.year);

export interface MarginRates {
    /** Taban yıl ayın sıkışma puanı (girilmişse) */
    score: (number | null)[];
    rate: number[];
}

/** Taban yılın sıkışma puanına göre aylık talep payı */
export const marginRates = (project: Project, ws: Pick<WorkspaceData, 'allocations'>, base: number, settings: Pick<PlanningSettings, 'squeezeMargin'>): MarginRates => {
    const score: (number | null)[] = [], rate: number[] = [];
    for (let m = 1; m <= 12; m++) {
        const sq = projectMonthSqueeze(project, ws.allocations, base, m);
        const s = sq?.scored ? sq.score : null;
        score.push(s);
        rate.push(s === null ? 0 : settings.squeezeMargin[Math.min(5, Math.max(1, Math.round(s))) as SqueezeScore] || 0);
    }
    return { score, rate };
};

export interface DemandMonths {
    /** Pay öncesi aylık talep */
    base: number[];
    /** Pay eklenmiş aylık talep */
    months: number[];
    margin: number[];
    total: number;
    marginTotal: number;
}

export const demandMonths = (demand: ProjectDemand, profile: BaseProfile, rates?: MarginRates): DemandMonths => {
    let base: number[];
    if (demand.rule === 'manual') base = Array.from({ length: 12 }, (_, i) => Math.max(0, demand.months?.[i + 1] || 0));
    else if (demand.rule === 'profile' && profile.total > EPS) base = profile.months.map(v => (demand.target * v) / profile.total);
    else base = Array.from({ length: 12 }, () => demand.target / 12);
    const margin = base.map((v, i) => (demand.applyMargin && rates ? v * rates.rate[i] : 0));
    const months = base.map((v, i) => Math.max(0, v + margin[i]));
    return { base: base.map(r2), months: months.map(r2), margin: margin.map(r2), total: r2(sum(months)), marginTotal: r2(sum(margin)) };
};

/** Hedefi oranla değiştirir (elle kuralda aylar da ölçeklenir) */
export const scaleDemand = (d: ProjectDemand, factor: number): ProjectDemand => d.rule === 'manual'
    ? { ...d, months: Object.fromEntries(Object.entries(d.months || {}).map(([m, v]) => [m, r2(v * factor)])), target: r2(d.target * factor) }
    : { ...d, target: Math.round(d.target * factor * 10) / 10 };

/** Ay aralığına tek değer yazar; talep elle kurala geçer (diğer aylar mevcut dağılımla dolar) */
export const setDemandRange = (d: ProjectDemand, current: number[], from: number, to: number, value: number): ProjectDemand => {
    const months: Record<number, number> = {};
    for (let m = 1; m <= 12; m++) months[m] = r2(m >= from && m <= to ? Math.max(0, value) : current[m - 1]);
    return { ...d, rule: 'manual', months, target: r2(sum(Object.values(months))) };
};

/** Excel'den yapıştırılan satır: 12 sayı (sekme, noktalı virgül ya da boşlukla ayrılmış; ondalık virgül olabilir) */
export const parsePastedMonths = (text: string): number[] | null => {
    const parts = text.trim().split(/[\t;\s]+/).filter(Boolean).map(s => Number(s.replace(',', '.')));
    if (parts.length !== 12 || parts.some(n => !Number.isFinite(n) || n < 0)) return null;
    return parts.map(r2);
};

// ── 2. Kişi kapasitesi ───────────────────────────────────────────────────────

export interface CapacityMonth {
    available: number;
    leave: number;
    other: number;
    external: number;
    remaining: number;
}

export interface PersonCapacity {
    personId: string;
    months: CapacityMonth[];
    /** İzin yeni yıl için girilmemiş: taban yılın aylık ortalaması */
    leaveEstimated: boolean;
    /** Başka projelerin bir kısmı taban yıldan sürdü (yeni yıl planı yok) */
    otherFromBase: boolean;
    externalSource: 'manual' | 'worklog' | 'none';
    /** Taban yılda sıkışma puanı ortalaması ≥ 4 */
    squeezed: boolean;
}

interface CapacityOptions {
    year: number;
    base: number;
    through: number;
    /** Planlanan (benim) projeler: başka projeler bunların dışındakiler */
    planned: Set<string>;
    /** Taban yılın worklog kayıtları (dış yük için) */
    items: PersonWorkItem[];
}

export const personCapacity = (ws: Ws, person: Person, o: CapacityOptions): PersonCapacity => {
    const { year, base, through, planned } = o;
    const leaves = ws.leaves || [];
    const hasLeave = leaves.some(l => l.personId === person.id && l.year === year);
    const baseLeaveAvg = leaves.filter(l => l.personId === person.id && l.year === base).reduce((s, l) => s + (l.aa || 0), 0) / 12;
    const projectsWithPlan = new Set(ws.allocations.filter(a => a.year === year && Object.values(a.plan || {}).some(v => (v || 0) > 0)).map(a => a.projectId));
    const status = new Map(ws.projects.map(p => [p.id, p.status]));
    const own = ws.allocations.filter(a => a.personId === person.id && !planned.has(a.projectId));
    let otherFromBase = false;
    const other = zeros();
    for (const a of own) {
        if (a.year === year) for (let m = 1; m <= 12; m++) other[m - 1] += a.plan?.[m] || 0;
        else if (a.year === base && !projectsWithPlan.has(a.projectId) && status.get(a.projectId) !== 'tamamlandi') {
            const v = Object.values(a.plan || {}).reduce((s, x) => s + (x || 0), 0);
            if (v > EPS) { otherFromBase = true; for (let m = 1; m <= 12; m++) other[m - 1] += a.plan?.[m] || 0; }
        }
    }
    const manual = (ws.externalLoads || []).find(e => e.personId === person.id && e.year === year);
    let external = 0, externalSource: PersonCapacity['externalSource'] = 'none';
    if (manual) { external = manual.aa; externalSource = 'manual'; }
    else if (through > 0) {
        let aa = 0;
        for (const it of o.items) {
            if (it.personId !== person.id || it.branch !== 'external' || !it.date.startsWith(`${base}-`)) continue;
            const m = Number(it.date.slice(5, 7));
            if (m <= through) aa += hoursToAA(it.hours, base, m);
        }
        if (aa > EPS) { external = aa / through; externalSource = 'worklog'; }
    }
    const available = person.availableAA ?? 1;
    const months = Array.from({ length: 12 }, (_, i) => {
        const leave = hasLeave ? monthLeaveAA(leaves, person.id, year, i + 1) : baseLeaveAvg;
        // Bileşenler önce yuvarlanır; kalan ve doluluk ekranda görünen sayılarla tutarlı olur
        const l = r2(leave), ot = r2(other[i]), ex = r2(external);
        return { available, leave: l, other: ot, external: ex, remaining: r2(Math.max(0, available - l - ot - ex)) };
    });
    let sq = 0, n = 0;
    for (let m = 1; m <= through; m++) {
        const s = personMonthSqueeze(ws, person.id, base, m);
        if (s && s.scoredShare > 0) { sq += s.score; n++; }
    }
    return { personId: person.id, months, leaveEstimated: !hasLeave && baseLeaveAvg > EPS, otherFromBase, externalSource, squeezed: n > 0 && sq / n >= 4 };
};

// ── 3. Dağılım önerisi ───────────────────────────────────────────────────────

export interface PlanMove {
    from: string | null; // null: payı olmayan (yeni proje ya da üye yok)
    to: string;
    projectId: string;
    month: number;
    aa: number;
}

export interface PlanSuggestion {
    /** Kişi × proje × ay önerilen AA */
    rows: { personId: string; projectId: string; months: number[] }[];
    moves: PlanMove[];
    /** Projenin karşılanamayan aylık talebi */
    gap: Record<string, number[]>;
    totalGap: number;
    /** Önerilen (benim projelerim) aylık yük, kişi başına */
    load: Record<string, number[]>;
    /** Bölümden önerilen yeni kişiler */
    newPeople: string[];
}

interface SuggestOptions {
    base: number;
    through: number;
    /** Proje → aylık talep (pay eklenmiş) */
    demand: Record<string, number[]>;
    capacity: Record<string, PersonCapacity>;
    /** Ekip: süzgeçteki kişiler ve planlanan projelerin taban yıl üyeleri */
    team: string[];
    /** Bölümden aday kişiler (ekipte olmayan) */
    candidates?: string[];
    /** Proje → taban yılda üyesi olmasa da önce dağıtılacak kişiler (ör. senaryodaki işe alım) */
    preferred?: Record<string, string[]>;
}

export const suggestPlan = (ws: Pick<WorkspaceData, 'allocations'>, o: SuggestOptions): PlanSuggestion => {
    const projects = Object.keys(o.demand);
    const limit = (id: string, i: number) => {
        const c = o.capacity[id];
        return c ? c.months[i].remaining * (c.squeezed ? SQUEEZED_CAP : 1) : 0;
    };
    // Taban yıl ağırlıkları: tamamlanmış aylar gerçekleşen, kalanlar plan
    const weights: Record<string, Record<string, number>> = {};
    for (const p of projects) {
        const w: Record<string, number> = {};
        const rows = ws.allocations.filter(a => a.projectId === p && a.year === o.base && o.capacity[a.personId]);
        const hasActual = rows.some(a => Object.entries(a.actual || {}).some(([m, v]) => Number(m) <= o.through && (v || 0) > 0));
        for (const a of rows) {
            let v = 0;
            for (let m = 1; m <= 12; m++) v += hasActual && m <= o.through ? a.actual?.[m] || 0 : a.plan?.[m] || 0;
            if (v > EPS) w[a.personId] = (w[a.personId] || 0) + v;
        }
        weights[p] = w;
    }
    const x: Record<string, Record<string, number[]>> = {}; // kişi → proje → ay
    const cell = (id: string, p: string) => ((x[id] ||= {})[p] ||= zeros());
    const used = (id: string, i: number) => Object.values(x[id] || {}).reduce((s, a) => s + a[i], 0);
    const gap: Record<string, number[]> = Object.fromEntries(projects.map(p => [p, zeros()]));
    const moves: PlanMove[] = [];
    const newPeople = new Set<string>();
    const team = o.team.filter(id => o.capacity[id]);
    const candidates = (o.candidates || []).filter(id => o.capacity[id] && !team.includes(id));

    // Geçiş 1 ve 2, bütün aylar: taban oranlarıyla dağıt, kapasiteyi aşanın fazlasını ayır
    const overflow: Record<string, { from: string | null; aa: number }[]>[] = Array.from({ length: 12 }, () => ({}));
    for (let i = 0; i < 12; i++) {
        for (const p of projects) {
            const d = o.demand[p][i];
            if (d <= EPS) continue;
            const w = weights[p];
            const total = Object.values(w).reduce((s, v) => s + v, 0);
            if (total <= EPS) { (overflow[i][p] ||= []).push({ from: null, aa: d }); continue; }
            for (const [id, v] of Object.entries(w)) cell(id, p)[i] += (d * v) / total;
        }
        for (const id of Object.keys(x)) {
            const load = used(id, i), lim = limit(id, i);
            if (load <= lim + EPS) continue;
            const keep = lim / load;
            for (const [p, months] of Object.entries(x[id])) {
                const cut = months[i] * (1 - keep);
                if (cut <= EPS) continue;
                months[i] -= cut;
                (overflow[i][p] ||= []).push({ from: id, aa: cut });
            }
        }
    }
    // Alıcı sırası yıl boyunca sabit (yıllık ortalama boşluğa göre): kaydırmalar az sayıda kişide toplanır
    const avgSpare = (id: string) => { let s = 0; for (let i = 0; i < 12; i++) s += Math.max(0, limit(id, i) - used(id, i)); return s / 12; };
    const rank = new Map([...team, ...candidates].map(id => [id, avgSpare(id)]));
    const byRank = (ids: string[]) => [...ids].sort((a, b) => (rank.get(b) || 0) - (rank.get(a) || 0) || a.localeCompare(b));
    // Geçiş 3: boşluğu olana kaydır (önce aynı projedekiler, sonra ekip, sonra bölüm adayları)
    for (let i = 0; i < 12; i++) {
        for (const p of projects) {
            const queue = overflow[i][p];
            if (!queue?.length) continue;
            const members = [...Object.keys(weights[p]), ...(o.preferred?.[p] || []).filter(id => o.capacity[id] && !weights[p][id])];
            const groups = [byRank(members), byRank(team.filter(id => !members.includes(id))), byRank(candidates)];
            for (const group of groups) {
                for (const id of group) {
                    let spare = limit(id, i) - used(id, i);
                    while (queue.length && spare > EPS) {
                        const head = queue[0];
                        const aa = Math.min(head.aa, spare);
                        cell(id, p)[i] += aa;
                        spare -= aa;
                        head.aa -= aa;
                        if (head.from !== id) moves.push({ from: head.from, to: id, projectId: p, month: i + 1, aa });
                        if (group === groups[2]) newPeople.add(id);
                        if (head.aa <= EPS) queue.shift();
                    }
                    if (!queue.length) break;
                }
                if (!queue.length) break;
            }
            for (const left of queue) gap[p][i] += left.aa;
        }
    }

    // Kişi-ay toplamı korunarak kuruşa yuvarla (en büyük kalan): projeler ayrı yuvarlanınca toplam sınırı aşmasın
    for (const byProject of Object.values(x)) {
        const list = Object.values(byProject);
        for (let i = 0; i < 12; i++) {
            const cents = list.map(a => a[i] * 100);
            const floors = cents.map(c => Math.floor(c + 1e-9));
            let extra = Math.round(cents.reduce((s, c) => s + c, 0)) - floors.reduce((s, f) => s + f, 0);
            const order = cents.map((c, k) => [c - floors[k], k]).sort((a, b) => b[0] - a[0]);
            for (const [, k] of order) { if (extra <= 0) break; floors[k]++; extra--; }
            list.forEach((a, k) => { a[i] = floors[k] / 100; });
        }
    }
    const rows = Object.entries(x).flatMap(([personId, byProject]) => Object.entries(byProject)
        .map(([projectId, months]) => ({ personId, projectId, months }))
        .filter(r => sum(r.months) > EPS));
    const load: Record<string, number[]> = {};
    for (const r of rows) { const l = (load[r.personId] ||= zeros()); r.months.forEach((v, i) => { l[i] = r2(l[i] + v); }); }
    const roundedGap = Object.fromEntries(Object.entries(gap).map(([p, a]) => [p, a.map(r2)]));
    return {
        rows,
        moves: moves.filter(m => m.aa > EPS).map(m => ({ ...m, aa: r2(m.aa) })),
        gap: roundedGap,
        totalGap: r2(Object.values(roundedGap).reduce((s, a) => s + sum(a), 0)),
        load,
        newPeople: [...newPeople],
    };
};

export interface MoveSummary {
    from: string | null;
    to: string;
    projectId: string;
    months: number[];
    /** Aylık ortalama AA */
    aa: number;
    total: number;
}

/** Kaydırmaları kişi → kişi × proje olarak toplar */
export const summarizeMoves = (moves: PlanMove[]): MoveSummary[] => {
    const map = new Map<string, MoveSummary>();
    for (const m of moves) {
        const key = `${m.from || ''}>${m.to}>${m.projectId}`;
        const cur = map.get(key) || { from: m.from, to: m.to, projectId: m.projectId, months: [], aa: 0, total: 0 };
        if (!cur.months.includes(m.month)) cur.months.push(m.month);
        cur.total += m.aa;
        map.set(key, cur);
    }
    return [...map.values()].map(s => ({ ...s, months: s.months.sort((a, b) => a - b), total: r2(s.total), aa: r2(s.total / s.months.length) })).sort((a, b) => b.total - a.total);
};

/** Ay listesini aralıklara çevirir: [3,4,5,9] → "Mar–May, Eyl" */
export const monthRanges = (months: number[], names: string[]): string => {
    const out: string[] = [];
    let start = months[0], prev = months[0];
    for (let k = 1; k <= months.length; k++) {
        const m = months[k];
        if (m === prev + 1) { prev = m; continue; }
        out.push(start === prev ? names[start - 1] : `${names[start - 1]}–${names[prev - 1]}`);
        start = prev = m;
    }
    return out.join(', ');
};

/** Önerinin bir projesi, tahsise yazılacak biçimde (fill: boş aylar; overwrite: önerideki kişilerin 12 ayı) */
export const toAllocationSuggestions = (s: PlanSuggestion, projectId: string, people: Person[], mode: 'fill' | 'overwrite'): AllocationSuggestion[] => {
    const byId = new Map(people.map(p => [p.id, p]));
    return s.rows.filter(r => r.projectId === projectId).flatMap(r => {
        const p = byId.get(r.personId);
        if (!p) return [];
        const months: Record<number, number> = {};
        r.months.forEach((v, i) => { if (mode === 'overwrite' || v > EPS) months[i + 1] = v; });
        const label = `${p.firstName} ${p.lastName}`.trim();
        return [{ resourceName: label, personId: p.id, personLabel: label, months, totalAA: r2(sum(r.months)), matched: true }];
    });
};
