import { PersonCapacity, PlanSuggestion } from './yearPlan';

/**
 * Yıl planı › Senaryo: kaydedilmiş plana dokunmadan "X projesi %20 büyürse",
 * "Y kişisi Haziran'da ayrılırsa", "Eylül'de bir kişi alınırsa" gibi
 * denemeler. Değişiklikler talep ve kapasite girdisine uygulanır, öneri yeniden
 * hesaplanır ve mevcut planla karşılaştırılır. Senaryolar kişiye özeldir ve bu
 * tarayıcıda saklanır (ayrılık varsayımları paylaşılan çalışma alanına yazılmaz).
 */

export type ScenarioChange =
    /** Projenin talebi seçili aylarda yüzde değişir */
    | { id: string; kind: 'demand'; projectId: string; pct: number; from: number; to: number }
    /** Kişi bu aydan itibaren ayrılır */
    | { id: string; kind: 'leave'; personId: string; from: number }
    /** Kişinin kullanılabilir AA'sı seçili aylarda değişir (yarı zaman, uzun izin) */
    | { id: string; kind: 'capacity'; personId: string; aa: number; from: number; to: number }
    /** Bu aydan itibaren yeni kişi; projesi seçilirse önce o projeye dağıtılır */
    | { id: string; kind: 'hire'; label: string; aa: number; from: number; projectId?: string };

export type ScenarioKind = ScenarioChange['kind'];

export interface YearScenario {
    id: string;
    name: string;
    year: number;
    changes: ScenarioChange[];
    updatedAt: string;
}

export interface PlanInput {
    demand: Record<string, number[]>;
    capacity: Record<string, PersonCapacity>;
    team: string[];
    candidates: string[];
}

export interface ScenarioInput extends PlanInput {
    preferred: Record<string, string[]>;
    /** Senaryoda ayrılan kişiler */
    leavers: { personId: string; from: number }[];
    /** Sanal işe alımların etiketi (kimlik → ad) */
    hires: Record<string, string>;
}

export const HIRE_PREFIX = 'hire:';
export const isHire = (id: string) => id.startsWith(HIRE_PREFIX);

const r2 = (v: number) => Math.round(v * 100) / 100;
const inRange = (i: number, from: number, to = 12) => i + 1 >= from && i + 1 <= to;

const emptyCapacity = (personId: string, aaOf: (i: number) => number): PersonCapacity => ({
    personId,
    months: Array.from({ length: 12 }, (_, i) => { const a = aaOf(i); return { available: a, leave: 0, other: 0, external: 0, remaining: a }; }),
    leaveEstimated: false,
    otherFromBase: false,
    externalSource: 'none',
    squeezed: false,
});

/** Değişiklikleri sırayla uygular; geçersiz (projesi ya da kişisi olmayan) değişiklik atlanır */
export const applyScenario = (input: PlanInput, changes: ScenarioChange[]): ScenarioInput => {
    const demand = Object.fromEntries(Object.entries(input.demand).map(([p, m]) => [p, [...m]]));
    const capacity: Record<string, PersonCapacity> = Object.fromEntries(Object.entries(input.capacity).map(([id, c]) => [id, { ...c, months: c.months.map(m => ({ ...m })) }]));
    const team = [...input.team];
    const preferred: Record<string, string[]> = {};
    const leavers: ScenarioInput['leavers'] = [];
    const hires: Record<string, string> = {};
    for (const ch of changes) {
        if (ch.kind === 'demand') {
            const m = demand[ch.projectId];
            if (!m) continue;
            for (let i = 0; i < 12; i++) if (inRange(i, ch.from, ch.to)) m[i] = r2(Math.max(0, m[i] * (1 + ch.pct / 100)));
        } else if (ch.kind === 'leave') {
            const c = capacity[ch.personId];
            if (!c) continue;
            c.months.forEach((m, i) => { if (inRange(i, ch.from)) Object.assign(m, { available: 0, leave: 0, other: 0, external: 0, remaining: 0 }); });
            leavers.push({ personId: ch.personId, from: ch.from });
        } else if (ch.kind === 'capacity') {
            const c = capacity[ch.personId];
            if (!c) continue;
            c.months.forEach((m, i) => { if (inRange(i, ch.from, ch.to)) { m.available = r2(ch.aa); m.remaining = r2(Math.max(0, ch.aa - m.leave - m.other - m.external)); } });
        } else {
            const id = `${HIRE_PREFIX}${ch.id}`;
            capacity[id] = emptyCapacity(id, i => (inRange(i, ch.from) ? r2(ch.aa) : 0));
            team.push(id);
            hires[id] = ch.label;
            if (ch.projectId && demand[ch.projectId]) (preferred[ch.projectId] ||= []).push(id);
        }
    }
    return { demand, capacity, team, candidates: input.candidates.filter(id => !team.includes(id)), preferred, leavers, hires };
};

export interface PlanSummary {
    demand: number;
    /** Ekibin kalan kapasitesi (yıl, AA) */
    capacity: number;
    assigned: number;
    gap: number;
    /** Bölümden önerilen kişi sayısı ve aldıkları AA */
    deptPeople: number;
    deptAA: number;
    /** Sanal işe alımlara düşen AA */
    hireAA: number;
    /** Kapasitesinin %95'inden fazlası dolu kişi-ay sayısı */
    busyMonths: number;
}

export const summarizePlan = (input: PlanInput, s: PlanSuggestion): PlanSummary => {
    const total = (a: number[]) => a.reduce((x, v) => x + v, 0);
    const loadOf = (id: string) => s.load[id] || [];
    let busyMonths = 0;
    for (const [id, l] of Object.entries(s.load)) {
        const c = input.capacity[id];
        if (!c) continue;
        l.forEach((v, i) => {
            const m = c.months[i];
            const den = m.available - m.leave;
            if (v > 0.004 && den > 0.004 && (m.other + m.external + v) / den >= 0.95) busyMonths++;
        });
    }
    return {
        demand: r2(Object.values(input.demand).reduce((x, m) => x + total(m), 0)),
        capacity: r2(input.team.reduce((x, id) => x + (input.capacity[id]?.months.reduce((a, m) => a + m.remaining, 0) || 0), 0)),
        assigned: r2(s.rows.reduce((x, r) => x + total(r.months), 0)),
        gap: s.totalGap,
        deptPeople: s.newPeople.length,
        deptAA: r2(s.newPeople.reduce((x, id) => x + total(loadOf(id)), 0)),
        hireAA: r2(Object.keys(s.load).filter(isHire).reduce((x, id) => x + total(loadOf(id)), 0)),
        busyMonths,
    };
};

export interface PersonDelta { personId: string; base: number; scenario: number; delta: number }

/** Kişi başına yıllık önerilen AA farkı (değişenler, büyükten küçüğe) */
export const personDeltas = (base: PlanSuggestion, scenario: PlanSuggestion): PersonDelta[] => {
    const total = (s: PlanSuggestion, id: string) => (s.load[id] || []).reduce((x, v) => x + v, 0);
    const ids = new Set([...Object.keys(base.load), ...Object.keys(scenario.load)]);
    return [...ids].map(id => { const b = r2(total(base, id)), sc = r2(total(scenario, id)); return { personId: id, base: b, scenario: sc, delta: r2(sc - b) }; })
        .filter(d => Math.abs(d.delta) > 0.004)
        .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.personId.localeCompare(b.personId));
};

/**
 * Ayrılan kişinin önerisi tümüyle başkasına geçtiyse öneride satırı kalmaz;
 * "üzerine yaz" eski satırını sıfırlasın diye boş satır eklenir.
 */
export const withLeaverRows = (s: PlanSuggestion, leavers: ScenarioInput['leavers'], had: (personId: string, projectId: string) => boolean, projectIds: string[]): PlanSuggestion => {
    const extra = leavers.flatMap(l => projectIds
        .filter(p => had(l.personId, p) && !s.rows.some(r => r.personId === l.personId && r.projectId === p))
        .map(p => ({ personId: l.personId, projectId: p, months: Array.from({ length: 12 }, () => 0) })));
    return extra.length ? { ...s, rows: [...s.rows, ...extra] } : s;
};

// ---------------------------------------------------------------------------
// Saklama (tarayıcı, kişi ve çalışma alanı başına)
// ---------------------------------------------------------------------------

export const scenarioStorageKey = (workspaceKey: string, personKey: string) => `planasistan.yearScenarios.v1:${workspaceKey}:${personKey}`;

const isChange = (c: unknown): c is ScenarioChange => {
    if (!c || typeof c !== 'object') return false;
    const o = c as Record<string, unknown>;
    const month = (v: unknown) => typeof v === 'number' && v >= 1 && v <= 12;
    if (typeof o.id !== 'string') return false;
    if (o.kind === 'demand') return typeof o.projectId === 'string' && typeof o.pct === 'number' && month(o.from) && month(o.to);
    if (o.kind === 'leave') return typeof o.personId === 'string' && month(o.from);
    if (o.kind === 'capacity') return typeof o.personId === 'string' && typeof o.aa === 'number' && o.aa >= 0 && month(o.from) && month(o.to);
    if (o.kind === 'hire') return typeof o.label === 'string' && typeof o.aa === 'number' && o.aa > 0 && month(o.from);
    return false;
};

export const parseScenarios = (raw: string | null): YearScenario[] => {
    try {
        const v: unknown = JSON.parse(raw || '[]');
        if (!Array.isArray(v)) return [];
        return v.flatMap(s => (s && typeof s === 'object' && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.year === 'number' && Array.isArray(s.changes)
            ? [{ id: s.id, name: s.name, year: s.year, changes: s.changes.filter(isChange), updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : '' }]
            : []));
    } catch {
        return [];
    }
};
