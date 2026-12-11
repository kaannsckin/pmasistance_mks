import { describe, expect, it } from 'vitest';
import { Allocation, Person, Project } from '../types';
import { planningSettingsOf } from './planning/planningSettings';
import { PersonWorkItem } from './personWorklog';
import { createProject } from './workspace';
import {
    baseProfile, defaultDemand, demandMonths, marginRates, monthRanges, parsePastedMonths, personCapacity, scaleDemand,
    setDemandRange, suggestPlan, summarizeMoves, toAllocationSuggestions, withDemand,
} from './yearPlan';

const person = (id: string, availableAA = 1): Person => ({ id, firstName: id, lastName: 'Test', departmentCode: 'U310', availableAA, roles: [], email: `${id}@kurum.example` });
const months = (v: number, from = 1, to = 12) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [from + i, v]));
const alloc = (personId: string, projectId: string, year: number, plan: Record<number, number>, actual: Record<number, number> = {}): Allocation =>
    ({ id: `${personId}-${projectId}-${year}`, personId, projectId, year, plan, actual });

const people = [person('ayse'), person('cem'), person('deniz'), person('irem')];
const msg: Project = { ...createProject('Anlık Mesaj', { id: 'p1', pmPersonId: 'murat' }), squeezeScores: [{ year: 2026, month: 3, score: 4 }, { year: 2026, month: 4, score: 5 }] };
const other = createProject('Başka', { id: 'p2', pmPersonId: 'zeynep' });
const allocations = [
    alloc('ayse', 'p1', 2026, months(0.5), months(0.6, 1, 11)),
    alloc('cem', 'p1', 2026, months(0.5), months(0.4, 1, 11)),
    alloc('cem', 'p2', 2026, months(0.4)),
    alloc('deniz', 'p2', 2027, months(0.5)),
];
const ws = { people, projects: [msg, other], allocations, leaves: [{ id: 'l1', personId: 'ayse', year: 2026, month: 8, aa: 0.96 }], externalLoads: [] };
const settings = planningSettingsOf({});

describe('Yıl planı · proje talebi', () => {
    it('taban profil: tamamlanmış aylar gerçekleşen, kalanı plan', () => {
        const p = baseProfile(ws, 'p1', 2026, 11);
        expect(p.source).toBe('actual');
        expect(p.months[0]).toBe(1);
        expect(p.months[11]).toBe(1); // Aralık plandan
        expect(p.total).toBe(12);
        expect(defaultDemand(p, 2027)).toMatchObject({ target: 12, rule: 'profile', applyMargin: true });
    });

    it('dağıtım kuralları ve sıkışma payı (4 → +%10, 5 → +%20)', () => {
        const p = baseProfile(ws, 'p1', 2026, 11);
        const rates = marginRates(msg, ws, 2026, settings);
        expect(rates.rate[2]).toBe(0.1);
        expect(rates.rate[3]).toBe(0.2);
        expect(rates.score[0]).toBeNull();
        const d = demandMonths({ year: 2027, target: 24, rule: 'profile', applyMargin: true }, p, rates);
        expect(d.base[0]).toBe(2);
        expect(d.months[2]).toBe(2.2);
        expect(d.months[3]).toBe(2.4);
        expect(d.marginTotal).toBe(0.6);
        expect(demandMonths({ year: 2027, target: 24, rule: 'equal', applyMargin: false }, p, rates).months.every(v => v === 2)).toBe(true);
    });

    it('hızlı ayarlar: oran, ay aralığı, Excel yapıştırma', () => {
        expect(scaleDemand({ year: 2027, target: 10, rule: 'profile', applyMargin: true }, 1.1).target).toBe(11);
        const cur = Array.from({ length: 12 }, () => 1);
        const r = setDemandRange({ year: 2027, target: 12, rule: 'profile', applyMargin: true }, cur, 3, 6, 2.5);
        expect(r.rule).toBe('manual');
        expect(r.months![3]).toBe(2.5);
        expect(r.months![7]).toBe(1);
        expect(r.target).toBe(18);
        expect(parsePastedMonths('1,5\t2\t2\t2\t2\t2\t2\t2\t2\t2\t2\t1')?.[0]).toBe(1.5);
        expect(parsePastedMonths('1 2 3')).toBeNull();
        expect(withDemand([{ year: 2027, target: 1, rule: 'equal', applyMargin: true }], null, 2027)).toEqual([]);
    });
});

describe('Yıl planı · kapasite', () => {
    it('kullanılabilir − izin − başka projeler − dış yük', () => {
        const items: PersonWorkItem[] = [{ personId: 'cem', date: '2026-03-10', hours: 44, branch: 'external' }];
        const cem = personCapacity(ws, people[1], { year: 2027, base: 2026, through: 11, planned: new Set(['p1']), items });
        // p2'nin 2027 planı var (deniz) → cem için 2027'de p2 satırı yok: başka proje yükü 0
        expect(cem.months[0].other).toBe(0);
        expect(cem.externalSource).toBe('worklog');
        expect(cem.months[0].external).toBeGreaterThan(0);
        const ayse = personCapacity(ws, people[0], { year: 2027, base: 2026, through: 11, planned: new Set(['p1']), items: [] });
        expect(ayse.leaveEstimated).toBe(true);
        expect(ayse.months[0].leave).toBe(0.08);
        expect(ayse.months[0].remaining).toBe(0.92);
    });

    it('başka projenin yeni yıl planı yoksa taban yıl planı sürer; elle dış yük önce gelir', () => {
        const ws2 = { ...ws, allocations: allocations.filter(a => a.year === 2026), externalLoads: [{ personId: 'cem', year: 2027, aa: 0.1 }] };
        const cem = personCapacity(ws2, people[1], { year: 2027, base: 2026, through: 11, planned: new Set(['p1']), items: [] });
        expect(cem.otherFromBase).toBe(true);
        expect(cem.months[0]).toMatchObject({ other: 0.4, external: 0.1, remaining: 0.5 });
        expect(cem.externalSource).toBe('manual');
    });
});

describe('Yıl planı · dağılım önerisi', () => {
    const capOf = (id: string, remaining: number, squeezed = false) => ({ personId: id, months: Array.from({ length: 12 }, () => ({ available: 1, leave: 0, other: 0, external: 0, remaining })), leaveEstimated: false, otherFromBase: false, externalSource: 'none' as const, squeezed });

    it('taban oranlarıyla dağıtır, fazlayı boşluğu olana kaydırır, kalan açık olur', () => {
        const capacity = { ayse: capOf('ayse', 0.5), cem: capOf('cem', 0.3), deniz: capOf('deniz', 0.2), irem: capOf('irem', 1) };
        const demand = { p1: Array.from({ length: 12 }, () => 1.2) };
        const s = suggestPlan(ws, { base: 2026, through: 11, demand, capacity, team: ['ayse', 'cem', 'deniz'] });
        // Ayşe 0,6 isterdi (tavan 0,5), Cem 0,6 (tavan 0,3) → 0,4 fazla → Deniz 0,2, kalan 0,2 açık
        const jan = (id: string) => s.rows.find(r => r.personId === id)?.months[0] || 0;
        expect(jan('ayse')).toBe(0.5);
        expect(jan('cem')).toBe(0.3);
        expect(jan('deniz')).toBe(0.2);
        expect(s.gap.p1[0]).toBe(0.2);
        expect(s.totalGap).toBe(2.4);
        // Bölümden aday eklenince açık kapanır
        const withDept = suggestPlan(ws, { base: 2026, through: 11, demand, capacity, team: ['ayse', 'cem', 'deniz'], candidates: ['irem'] });
        expect(withDept.totalGap).toBe(0);
        expect(withDept.newPeople).toEqual(['irem']);
        const sum = summarizeMoves(withDept.moves);
        expect(sum.find(m => m.to === 'deniz')).toMatchObject({ from: 'ayse', months: Array.from({ length: 12 }, (_, i) => i + 1) });
    });

    it('sıkışık kişinin tavanı %90; yeni projede üye yoksa ekibe dağılır', () => {
        const capacity = { ayse: capOf('ayse', 1, true), cem: capOf('cem', 1) };
        const s = suggestPlan(ws, { base: 2026, through: 11, demand: { p1: Array.from({ length: 12 }, () => 2) }, capacity, team: ['ayse', 'cem'] });
        expect(s.load.ayse[0]).toBe(0.9);
        expect(s.load.cem[0]).toBe(1);
        const fresh = suggestPlan(ws, { base: 2026, through: 11, demand: { pNew: Array.from({ length: 12 }, () => 0.5) }, capacity, team: ['ayse', 'cem'] });
        expect(fresh.moves[0]).toMatchObject({ from: null, projectId: 'pNew' });
        expect(fresh.totalGap).toBe(0);
    });

    it('iki projeye bölünen kişinin yuvarlanmış toplamı tavanı aşmaz', () => {
        const capacity = { ayse: capOf('ayse', 0.9), cem: capOf('cem', 0.9) };
        // ayse iki projede eşit pay: 0,455 + 0,455 ayrı yuvarlansa 0,92 olurdu
        const s = suggestPlan(ws, { base: 2026, through: 11, demand: { pA: Array.from({ length: 12 }, () => 0.455), pB: Array.from({ length: 12 }, () => 0.455) }, capacity, team: ['ayse'] });
        for (let i = 0; i < 12; i++) {
            const total = s.rows.filter(r => r.personId === 'ayse').reduce((t, r) => t + r.months[i], 0);
            expect(total).toBeLessThanOrEqual(0.9 + 1e-9);
        }
        expect(s.totalGap).toBeCloseTo(0.12, 2);
    });

    it('tahsise yazma biçimi ve ay aralığı metni', () => {
        const capacity = { ayse: capOf('ayse', 1), cem: capOf('cem', 1) };
        const s = suggestPlan(ws, { base: 2026, through: 11, demand: { p1: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, capacity, team: ['ayse', 'cem'] });
        const fill = toAllocationSuggestions(s, 'p1', people, 'fill');
        expect(Object.keys(fill[0].months)).toEqual(['1', '2']);
        const over = toAllocationSuggestions(s, 'p1', people, 'overwrite');
        expect(Object.keys(over[0].months)).toHaveLength(12);
        expect(monthRanges([3, 4, 5, 9], ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'])).toBe('Mar–May, Eyl');
    });
});
