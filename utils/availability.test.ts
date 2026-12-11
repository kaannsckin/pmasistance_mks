import { describe, it, expect } from 'vitest';
import {
    addLeaveRange, applyLeaveRange, leaveDaysInRange, leaveFromRange, mergeRanges, personLeaveRanges,
    removeLeaveRange, undatedLeaveDays, weekdaysBetween,
    annualEffectiveCapacity, annualLeaveAA, effectiveCapacity,
    monthlyEffectiveCapacity, monthLeaveAA, upsertLeave,
} from './availability';
import { findOverAllocations } from './allocations';
import { buildRoleAnalysis } from './roleAnalysis';
import { Allocation, Leave, Person, Project } from '../types';
import { createProject } from './workspace';

const person = (id: string, availableAA = 1, roles: string[] = []): Person => ({
    id, firstName: id, lastName: 'T', departmentCode: 'U310', availableAA, roles,
});

describe('availability — efektif kapasite', () => {
    it('izin o ayın kapasitesini düşürür, diğer aylar etkilenmez', () => {
        const p = person('a', 1);
        const leaves: Leave[] = [{ id: 'l1', personId: 'a', year: 2026, month: 6, aa: 0.5 }];
        expect(effectiveCapacity(p, leaves, 2026, 6)).toBe(0.5);
        expect(effectiveCapacity(p, leaves, 2026, 7)).toBe(1);
        expect(monthLeaveAA(leaves, 'a', 2026, 6)).toBe(0.5);
    });

    it('kapasite negatif olmaz', () => {
        const p = person('a', 1);
        const leaves: Leave[] = [{ id: 'l1', personId: 'a', year: 2026, month: 3, aa: 1.5 }];
        expect(effectiveCapacity(p, leaves, 2026, 3)).toBe(0);
    });

    it('yıllık efektif kapasite ve izin toplamı', () => {
        const p = person('a', 1);
        const leaves: Leave[] = [
            { id: 'l1', personId: 'a', year: 2026, month: 1, aa: 1 },
            { id: 'l2', personId: 'a', year: 2026, month: 8, aa: 0.5 },
        ];
        expect(annualEffectiveCapacity(p, leaves, 2026)).toBe(10.5); // 12 - 1.5
        expect(annualLeaveAA(leaves, 'a', 2026)).toBe(1.5);
        expect(monthlyEffectiveCapacity(p, leaves, 2026)[0]).toBe(0); // Ocak tam izin
    });

    it('upsertLeave ekler, günceller, sıfırda kaldırır, 1 ile sınırlar', () => {
        let leaves: Leave[] = [];
        leaves = upsertLeave(leaves, 'a', 2026, 5, 0.5);
        expect(leaves).toHaveLength(1);
        leaves = upsertLeave(leaves, 'a', 2026, 5, 1); // güncelle
        expect(leaves).toHaveLength(1);
        expect(leaves[0].aa).toBe(1);
        leaves = upsertLeave(leaves, 'a', 2026, 5, 2); // 1'e sınırlanır
        expect(leaves[0].aa).toBe(1);
        leaves = upsertLeave(leaves, 'a', 2026, 5, 0); // kaldır
        expect(leaves).toHaveLength(0);
    });
});

describe('izin, aşırı-tahsis ve rol açığına yansır', () => {
    it('izinli ayda daha düşük planla bile aşırı-tahsis oluşur', () => {
        const people = [person('a', 1)];
        const allocs: Allocation[] = [
            { id: 'x', personId: 'a', projectId: 'p1', year: 2026, plan: { 6: 0.7 }, actual: {} },
        ];
        // İzinsiz: 0.7 < 1 → aşırı yok
        expect(findOverAllocations(allocs, people, 2026, 'plan', [])).toHaveLength(0);
        // Haziran yarım izin → kapasite 0.5 < 0.7 → aşırı
        const leaves: Leave[] = [{ id: 'l', personId: 'a', year: 2026, month: 6, aa: 0.5 }];
        const over = findOverAllocations(allocs, people, 2026, 'plan', leaves);
        expect(over).toHaveLength(1);
        expect(over[0].month).toBe(6);
        expect(over[0].capacity).toBe(0.5);
    });

    it('rol açığı izinli ayda büyür (kapasite düşer)', () => {
        const people = [person('a', 1, ['Yazılım'])];
        const projects: Project[] = [Object.assign(createProject('P'), { id: 'p1', status: 'devam' as const })];
        const allocs: Allocation[] = [
            { id: 'x', personId: 'a', projectId: 'p1', role: 'Yazılım', year: 2026, plan: { 2: 1 }, actual: {} },
        ];
        const leaves: Leave[] = [{ id: 'l', personId: 'a', year: 2026, month: 2, aa: 0.5 }];
        const rows = buildRoleAnalysis(allocs, people, projects, 2026, leaves);
        const row = rows.find(r => r.role === 'Yazılım')!;
        // Şubat: planlı 1, kapasite 0.5 → açık 0.5
        expect(row.capacity[1]).toBe(0.5);
        expect(row.gap[1]).toBe(0.5);
    });
});

describe('takvimden izin aralığı', () => {
    it('hafta içi günleri aylara böler ve AA değerine çevirir', () => {
        // 27 Temmuz (Pzt) – 7 Ağustos 2026 (Cum): Temmuz 5 gün / 23, Ağustos 5 gün / 21
        expect(leaveFromRange('2026-07-27', '2026-08-07')).toEqual([
            { year: 2026, month: 7, days: 5, aa: 0.22 },
            { year: 2026, month: 8, days: 5, aa: 0.24 },
        ]);
        expect(leaveFromRange('2026-10-10', '2026-10-11')).toEqual([]); // yalnız hafta sonu
        expect(leaveFromRange('2026-08-07', '2026-07-27')).toHaveLength(2); // ters sıra
        expect(leaveFromRange('2026-12-31', '2027-01-01').map(r => `${r.year}-${r.month}`)).toEqual(['2026-12', '2027-1']);
    });

    it('mevcut izne eklenir, ay başına en fazla 1 AA', () => {
        const leaves: Leave[] = [{ id: 'l', personId: 'p', year: 2026, month: 8, aa: 0.9 }];
        expect(addLeaveRange(leaves, 'p', '2026-08-03', '2026-08-07')).toEqual([{ year: 2026, month: 8, added: 0.24, aa: 1, ranges: [{ start: '2026-08-03', end: '2026-08-07' }] }]);
        expect(addLeaveRange(leaves, 'q', '2026-08-03', '2026-08-07')[0].aa).toBe(0.24);
    });
});


describe('tarihli izin günleri', () => {
    it('aralık aylara kırpılarak tarihleriyle yazılır', () => {
        const out = applyLeaveRange([], 'p', '2026-07-27', '2026-08-07', 'Yıllık İzin');
        expect(out.map(l => [l.month, l.aa, l.ranges, l.reason])).toEqual([
            [7, 0.22, [{ start: '2026-07-27', end: '2026-07-31' }], 'Yıllık İzin'],
            [8, 0.24, [{ start: '2026-08-01', end: '2026-08-07' }], 'Yıllık İzin'],
        ]);
    });

    it('aynı günler ikinci kez seçilince yeniden sayılmaz, bitişik aralıklar birleşir', () => {
        let leaves = applyLeaveRange([], 'p', '2026-03-16', '2026-03-17');
        leaves = applyLeaveRange(leaves, 'p', '2026-03-16', '2026-03-18');
        expect(leaves).toHaveLength(1);
        expect(leaves[0].ranges).toEqual([{ start: '2026-03-16', end: '2026-03-18' }]);
        expect(leaves[0].aa).toBe(round(3 / 22));
        expect(mergeRanges([{ start: '2026-03-19', end: '2026-03-20' }, { start: '2026-03-16', end: '2026-03-18' }])).toEqual([{ start: '2026-03-16', end: '2026-03-20' }]);
    });

    it('elle AA değişince tarihli günler korunur; aralık silinince AA düşer', () => {
        let leaves = applyLeaveRange([], 'p', '2026-03-16', '2026-03-17');
        leaves = upsertLeave(leaves, 'p', 2026, 3, 0.25);
        expect(leaves[0].ranges).toEqual([{ start: '2026-03-16', end: '2026-03-17' }]);
        expect(undatedLeaveDays(leaves[0])).toBe(Math.round(0.25 * 22) - 2);
        leaves = removeLeaveRange(leaves, 'p', 2026, 3, { start: '2026-03-16', end: '2026-03-17' });
        expect(leaves[0].ranges).toBeUndefined();
        expect(leaves[0].aa).toBe(round(0.25 - 2 / 22));
        expect(removeLeaveRange(applyLeaveRange([], 'p', '2026-03-16', '2026-03-17'), 'p', 2026, 3, { start: '2026-03-16', end: '2026-03-17' })).toEqual([]);
    });

    it('bir hafta içindeki tarihli izin günleri sayılır', () => {
        const leaves = applyLeaveRange([], 'p', '2026-03-13', '2026-03-17'); // Cum – Sal
        expect(weekdaysBetween('2026-03-13', '2026-03-17')).toBe(3);
        expect(leaveDaysInRange(leaves, 'p', '2026-03-16', '2026-03-20')).toBe(2);
        expect(leaveDaysInRange(leaves, 'q', '2026-03-16', '2026-03-20')).toBe(0);
        expect(personLeaveRanges(leaves, 'p', 2026)).toEqual([{ month: 3, range: { start: '2026-03-13', end: '2026-03-17' }, days: 3 }]);
    });
});

const round = (v: number) => Math.round(v * 100) / 100;
