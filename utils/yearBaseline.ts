import { WorkspaceData, YearBaseline, YearBaselineRow } from '../types';
import { monthLeaveAA } from './availability';
import { PersonWorkItem, personYearLoad } from './personWorklog';

/**
 * Yıl kapanışı: seçili yılın kişi × ay plan, gerçekleşen, izin ve Jira saatleri
 * dondurulur; bir sonraki yılın planlaması bu sabit tabana dayanır. Aynı yıl
 * yeniden dondurulursa eski kopyanın yerini alır.
 */

const r2 = (v: number) => Math.round(v * 100) / 100;

type Ws = Pick<WorkspaceData, 'people' | 'allocations' | 'leaves'>;

/** Dondurulacak satırlar: o yıl tahsisi, izni ya da Jira saati olan kişiler */
export const buildYearBaselineRows = (ws: Ws, year: number, items: PersonWorkItem[]): YearBaselineRow[] => {
    const leaves = ws.leaves || [];
    const people = new Set<string>();
    ws.allocations.filter(a => a.year === year).forEach(a => people.add(a.personId));
    leaves.filter(l => l.year === year && l.aa > 0).forEach(l => people.add(l.personId));
    items.filter(i => i.date.startsWith(`${year}-`)).forEach(i => people.add(i.personId));
    const known = new Set(ws.people.map(p => p.id));
    const rows: YearBaselineRow[] = [];
    [...people].filter(id => known.has(id)).sort().forEach(personId => {
        const allocs = ws.allocations.filter(a => a.year === year && a.personId === personId);
        const load = personYearLoad(items, personId, year);
        for (let month = 1; month <= 12; month++) {
            const planAA = r2(allocs.reduce((s, a) => s + (a.plan[month] || 0), 0));
            const actualAA = r2(allocs.reduce((s, a) => s + (a.actual[month] || 0), 0));
            const leaveAA = r2(monthLeaveAA(leaves, personId, year, month));
            const m = load[month - 1];
            if (!planAA && !actualAA && !leaveAA && !m.hours) continue;
            rows.push({
                personId, month, planAA, actualAA, leaveAA,
                jiraHours: m.hours,
                hoursByProject: m.byProject,
                otherHours: r2(m.byBranch.external + m.byBranch.hidden),
            });
        }
    });
    return rows;
};

export const freezeYearBaseline = (ws: Ws, year: number, items: PersonWorkItem[], o: { now?: Date; by?: string; personQuery: boolean }): YearBaseline => ({
    year,
    frozenAt: (o.now || new Date()).toISOString(),
    ...(o.by ? { frozenBy: o.by } : {}),
    personQuery: o.personQuery,
    rows: buildYearBaselineRows(ws, year, items),
});

/** Kopyayı çalışma alanına yazar (aynı yılın eskisinin yerine) */
export const withYearBaseline = (baselines: YearBaseline[] | undefined, next: YearBaseline): YearBaseline[] =>
    [...(baselines || []).filter(b => b.year !== next.year), next].sort((a, b) => a.year - b.year);

export const yearBaselineOf = (baselines: YearBaseline[] | undefined, year: number): YearBaseline | undefined =>
    (baselines || []).find(b => b.year === year);

/** Kopyanın özeti: kişi sayısı ve yıllık toplamlar */
export const yearBaselineSummary = (b: YearBaseline) => {
    const sum = (f: (r: YearBaselineRow) => number) => r2(b.rows.reduce((s, r) => s + f(r), 0));
    return {
        people: new Set(b.rows.map(r => r.personId)).size,
        planAA: sum(r => r.planAA),
        actualAA: sum(r => r.actualAA),
        leaveAA: sum(r => r.leaveAA),
        jiraHours: sum(r => r.jiraHours),
        otherHours: sum(r => r.otherHours),
    };
};
