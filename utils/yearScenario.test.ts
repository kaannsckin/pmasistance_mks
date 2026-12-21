import { describe, expect, it } from 'vitest';
import { Allocation } from '../types';
import { PersonCapacity, suggestPlan, toAllocationSuggestions } from './yearPlan';
import { applyScenario, parseScenarios, personDeltas, PlanInput, summarizePlan, withLeaverRows } from './yearScenario';

const months = (v: number) => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, v]));
const alloc = (personId: string, projectId: string): Allocation => ({ id: `${personId}-${projectId}`, personId, projectId, year: 2026, plan: months(0.5), actual: {} });
const ws = { allocations: [alloc('ayse', 'p1'), alloc('cem', 'p1'), alloc('cem', 'p2')] };
const cap = (id: string, remaining: number): PersonCapacity => ({
    personId: id, months: Array.from({ length: 12 }, () => ({ available: 1, leave: 0, other: 1 - remaining, external: 0, remaining })),
    leaveEstimated: false, otherFromBase: false, externalSource: 'none', squeezed: false,
});
const input: PlanInput = {
    demand: { p1: Array.from({ length: 12 }, () => 1), p2: Array.from({ length: 12 }, () => 0.4) },
    capacity: { ayse: cap('ayse', 0.8), cem: cap('cem', 0.9) },
    team: ['ayse', 'cem'],
    candidates: [],
};
const run = (i: PlanInput & { preferred?: Record<string, string[]> }) => suggestPlan(ws, { base: 2026, through: 11, ...i });

describe('Yıl planı · senaryo', () => {
    it('talep yüzdesi yalnız seçili aylara uygulanır, girdi değişmez', () => {
        const s = applyScenario(input, [{ id: 'a', kind: 'demand', projectId: 'p1', pct: 20, from: 6, to: 12 }, { id: 'b', kind: 'demand', projectId: 'yok', pct: 50, from: 1, to: 12 }]);
        expect(s.demand.p1[4]).toBe(1);
        expect(s.demand.p1[5]).toBe(1.2);
        expect(input.demand.p1[5]).toBe(1);
        expect(s.demand.yok).toBeUndefined();
    });

    it('ayrılan kişinin payı başkasına geçer ya da açık olur; üzerine yazma eski satırı sıfırlar', () => {
        const base = run(input);
        expect(base.totalGap).toBe(0); // ayda 1,4 talep, 1,7 kapasite
        const s = applyScenario(input, [{ id: 'l', kind: 'leave', personId: 'ayse', from: 6 }]);
        expect(s.capacity.ayse.months[4].remaining).toBe(0.8);
        expect(s.capacity.ayse.months[5].remaining).toBe(0);
        const sc = run(s);
        expect(sc.load.ayse[5]).toBe(0);
        expect(sc.totalGap).toBe(3.5); // Haziran–Aralık: 1,4 talep, Cem 0,9
        const deltas = personDeltas(base, sc);
        expect(deltas[0]).toMatchObject({ personId: 'ayse' });
        expect(deltas[0].delta).toBeLessThan(0);

        // Ocak'tan ayrılırsa öneride satırı kalmaz; üzerine yazma için boş satır eklenir
        const gone = applyScenario(input, [{ id: 'l', kind: 'leave', personId: 'ayse', from: 1 }]);
        const rows = withLeaverRows(run(gone), gone.leavers, (pid, p) => ws.allocations.some(a => a.personId === pid && a.projectId === p), ['p1', 'p2']);
        const sug = toAllocationSuggestions(rows, 'p1', [{ id: 'ayse', firstName: 'Ayşe', lastName: 'T', departmentCode: 'U310', availableAA: 1, roles: [], email: 'a@k.example' }], 'overwrite');
        expect(sug[0].months[1]).toBe(0);
        expect(Object.keys(sug[0].months)).toHaveLength(12);
    });

    it('işe alım seçili projeye önce dağılır, açığı kapatır; kapasite değişikliği tavanı değiştirir', () => {
        const leave = { id: 'l', kind: 'leave' as const, personId: 'ayse', from: 6 };
        const s = applyScenario(input, [leave, { id: 'h', kind: 'hire', label: 'Yeni geliştirici', aa: 1, from: 9, projectId: 'p1' }]);
        expect(s.team).toContain('hire:h');
        expect(s.hires['hire:h']).toBe('Yeni geliştirici');
        const sc = run(s);
        expect(sc.load['hire:h'][7]).toBe(0);
        expect(sc.load['hire:h'][8]).toBeGreaterThan(0);
        const sum = summarizePlan(s, sc);
        expect(sum.hireAA).toBeGreaterThan(0);
        expect(sum.gap).toBe(1.5); // Eylül'den itibaren açık kapanır, Haziran–Ağustos kalır

        const half = applyScenario(input, [{ id: 'c', kind: 'capacity', personId: 'cem', aa: 0.5, from: 1, to: 3 }]);
        expect(half.capacity.cem.months[0]).toMatchObject({ available: 0.5, remaining: 0.4 });
        expect(half.capacity.cem.months[3].remaining).toBe(0.9);
    });

    it('saklanan senaryolar doğrulanır; bozuk kayıt atlanır', () => {
        const raw = JSON.stringify([
            { id: 's1', name: 'Büyüme', year: 2027, updatedAt: 'x', changes: [{ id: 'a', kind: 'demand', projectId: 'p1', pct: 20, from: 1, to: 12 }, { id: 'b', kind: 'leave', personId: 'ayse', from: 13 }] },
            { id: 2, name: 'bozuk' },
        ]);
        const list = parseScenarios(raw);
        expect(list).toHaveLength(1);
        expect(list[0].changes).toHaveLength(1);
        expect(parseScenarios('{')).toEqual([]);
    });
});
