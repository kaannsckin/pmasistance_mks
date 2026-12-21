import { describe, expect, it } from 'vitest';
import { Allocation, Person, Project } from '../types';
import { buildActualsSummary, closedWeight } from './actualsSummary';
import { canEditPlanningSettings, DEFAULT_PLANNING_SETTINGS, normalizedWeights, planningSettingsOf } from './planning/planningSettings';
import { PersonWorkItem } from './personWorklog';
import { identityFor } from './rbac';
import {
    closedScore, copyFromPrevious, deviationMatrix, fillEmpty, nextSqueeze, personIntensity, personMonthSqueeze,
    projectMonthSqueeze, setSqueeze, squeezeOf, squeezeRows, worklogScore,
} from './squeeze';
import { createProject } from './workspace';

const person = (id: string): Person => ({ id, firstName: id, lastName: 'Test', departmentCode: 'U310', availableAA: 1, roles: [], email: `${id}@kurum.example` });
const alloc = (personId: string, projectId: string, plan: Record<number, number>, workPackageId?: string, actual: Record<number, number> = {}): Allocation =>
    ({ id: `${personId}-${projectId}-${workPackageId || ''}`, personId, projectId, workPackageId, year: 2026, plan, actual });

const people = [person('murat'), person('ayse'), person('hakan')];
const base = createProject('Anlık Mesaj', {
    id: 'p1', pmPersonId: 'murat',
    workPackages: [{ id: 'wp-mobil', name: 'Mobil istemci', description: '' }, { id: 'wp-sunucu', name: 'Sunucu', description: '' }],
});
const project: Project = {
    ...base,
    squeezeScores: [
        { year: 2026, month: 1, workPackageId: 'wp-mobil', score: 5 },
        { year: 2026, month: 1, score: 4 },
        { year: 2026, month: 2, workPackageId: 'wp-mobil', score: 2 },
        { year: 2026, month: 2, score: 2 },
    ],
};
const other = createProject('Başka Birim', { id: 'p2', pmPersonId: 'zeynep', squeezeScores: [{ year: 2026, month: 1, score: 3 }] });
const allocations = [
    alloc('ayse', 'p1', { 1: 0.4, 2: 0.4 }, 'wp-mobil', { 1: 0.6, 2: 0.2 }),
    alloc('ayse', 'p1', { 1: 0.2, 2: 0.2 }, undefined, { 1: 0.3, 2: 0.1 }),
    alloc('ayse', 'p2', { 1: 0.2 }, undefined, { 1: 0.2 }),
    alloc('hakan', 'p1', { 1: 0.5 }, 'wp-sunucu', { 1: 0.5 }),
];
const ws = { people, projects: [project, other], allocations, leaves: [] };
const py = identityFor({}, 'py', 'murat');

describe('Sıkışma puanı', () => {
    it('hücre yazılır, silinir; döngü boş → 3 → 4 → 5 → 1', () => {
        let e = setSqueeze([], 2026, 3, 'wp-mobil', 4);
        expect(squeezeOf({ squeezeScores: e }, 2026, 3, 'wp-mobil')).toBe(4);
        expect(squeezeOf({ squeezeScores: e }, 2026, 3)).toBeUndefined();
        e = setSqueeze(e, 2026, 3, 'wp-mobil', null);
        expect(e).toEqual([]);
        expect([nextSqueeze(undefined), nextSqueeze(3), nextSqueeze(5), nextSqueeze(1)]).toEqual([3, 4, 1, 2]);
    });

    it('satırlar: Genel ve iş paketleri, süzgeçteki kişi sayısı ve ortalama', () => {
        const rows = squeezeRows(project, allocations, 2026, new Set(['ayse', 'hakan']));
        expect(rows.map(r => r.label)).toEqual(['Genel', 'Mobil istemci', 'Sunucu']);
        expect(rows.map(r => r.people)).toEqual([1, 1, 1]);
        expect(rows[1].average).toBe(3.5);
        expect(rows[2].average).toBeNull();
    });

    it('boş ayları doldurma ve önceki aydan kopyalama', () => {
        const filled = fillEmpty(project.squeezeScores, 2026, 'wp-mobil', 3);
        expect(squeezeOf({ squeezeScores: filled }, 2026, 1, 'wp-mobil')).toBe(5); // dolu ay değişmez
        expect(squeezeOf({ squeezeScores: filled }, 2026, 3, 'wp-mobil')).toBe(3);
        const copied = copyFromPrevious(project, 2026, 3);
        expect(squeezeOf({ squeezeScores: copied }, 2026, 3, 'wp-mobil')).toBe(2);
        expect(squeezeOf({ squeezeScores: copied }, 2026, 3, 'wp-sunucu')).toBeUndefined();
    });

    it('kişinin puanı plan AA ile ağırlıklı; görünmeyen proje tek satır', () => {
        const visible = new Set(['p1']);
        const s = personMonthSqueeze(ws, 'ayse', 2026, 1, visible)!;
        // Mobil 5 × 0,4 + Genel 4 × 0,2 + diğer 3 × 0,2 = 3,4 / 0,8 = 4,25
        expect(s.score).toBe(4.25);
        expect(s.parts.map(p => p.label)).toEqual(['Mobil istemci', 'Genel', 'kırılım yetkine kapalı']);
        expect(s.parts[2]).toMatchObject({ hidden: true, projectName: 'Diğer projeler' });
        expect(personMonthSqueeze(ws, 'ayse', 2026, 5)).toBeNull();
    });

    it('projenin puanı: puan girilmemiş iş paketi 3 sayılır', () => {
        // Mobil 5 × 0,4 + Genel 4 × 0,2 + Sunucu (boş → 3) × 0,5 = 4,3 / 1,1
        expect(projectMonthSqueeze(project, allocations, 2026, 1)).toEqual({ score: 3.91, scored: true });
        expect(projectMonthSqueeze(project, allocations, 2026, 1, new Set(['hakan']))).toEqual({ score: 3, scored: false });
    });
});

describe('Birleşik yoğunluk', () => {
    it('sinyal ölçekleri', () => {
        expect(worklogScore(0.75)).toBe(3);
        expect(worklogScore(1.12)).toBe(4.48);
        expect(worklogScore(2)).toBe(5);
        expect(closedScore(1)).toBe(3);
        expect(closedScore(0)).toBe(1);
        expect(closedScore(2)).toBe(5);
    });

    it('verisi olmayan sinyalin payı dağılır; düşük kayıtta worklog payı sıkışmaya kayar', () => {
        const settings = planningSettingsOf({});
        const items: PersonWorkItem[] = [{ personId: 'ayse', date: '2026-01-05', hours: 8, branch: 'mine', projectId: 'p1' }];
        const months = personIntensity(ws, { year: 2026, person: people[1], items, settings, leaves: [], through: 2, closed: { personUnits: { ayse: [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } } });
        const jan = months[0];
        expect(jan.worklog!.recordShare).toBeLessThan(0.7);
        expect(jan.shifted).toBe(true);
        expect(jan.weights).toEqual({ squeeze: 0.85, worklog: 0, closed: 0.15 });
        expect(jan.closed!.ratio).toBe(2); // 2 ÷ ortalama 1
        const noClosed = personIntensity(ws, { year: 2026, person: people[1], items: [], settings: { ...settings, useClosed: false }, leaves: [], through: 1 });
        expect(noClosed[0].weights).toEqual({ squeeze: 1, worklog: 0, closed: 0 });
        expect(noClosed[0].combined).toBe(noClosed[0].squeeze!.score);
    });
});

describe('Plan sapması × sıkışma', () => {
    it('sapan puanlı aylar dörde ayrılır, puansızlar sayılır', () => {
        const NOW = new Date('2026-03-15T12:00:00');
        const s = buildActualsSummary(ws, py, { year: 2026, people: people.slice(1), items: [], source: 'allocation', now: NOW });
        const m = deviationMatrix(s, ws, people.slice(1), 0.15);
        // Ocak: plan 1,1, gerçekleşen 1,4 (+%27), puan 3,91 → üstünde ve sıkışık
        expect(m.cells.overHigh.map(x => x.month)).toEqual([1]);
        // Şubat: plan 0,6, gerçekleşen 0,3 (−%50), puan 2 → altında ve rahat
        expect(m.cells.underLow.map(x => x.month)).toEqual([2]);
        expect(m.unscored).toBe(0);
    });
});

describe('Planlama ayarları', () => {
    it('eksik ya da bozuk kayıt varsayılanlarla tamamlanır', () => {
        const s = planningSettingsOf({ weights: { squeeze: -1, worklog: 2, closed: Number.NaN } } as never);
        expect(s.weights).toEqual({ squeeze: 0, worklog: 1, closed: 0.15 });
        expect(s.squeezeMargin[5]).toBe(0.2);
        expect(planningSettingsOf(null)).toEqual(DEFAULT_PLANNING_SETTINGS);
    });

    it('ağırlıklar ölçeklenir; kapanan iş kapalıysa payı dağılır', () => {
        expect(normalizedWeights(DEFAULT_PLANNING_SETTINGS)).toEqual({ squeeze: 0.5, worklog: 0.35, closed: 0.15 });
        const w = normalizedWeights({ ...DEFAULT_PLANNING_SETTINGS, useClosed: false });
        expect(w.closed).toBe(0);
        expect(w.squeeze + w.worklog).toBeCloseTo(1, 6);
    });

    it('kapanan iş kaynağı kapatılınca sonraki adıma geçilir', () => {
        const t = { originalEstimateHours: 16, actualHours: 5, issueType: 'bug' as const, time: { best: 0, avg: 0, worst: 0 } };
        expect(closedWeight(t).source).toBe('estimate');
        expect(closedWeight(t, undefined, { estimate: false, spent: true, type: true })).toEqual({ hours: 5, source: 'spent' });
        expect(closedWeight(t, { feature: 8, improvement: 6, task: 4, bug: 2, other: 4 }, { estimate: false, spent: false, type: true })).toEqual({ hours: 2, source: 'type' });
        expect(closedWeight(t, undefined, { estimate: false, spent: false, type: false }).source).toBe('count');
    });

    it('düzenleme yetkisi: PY, bölüm sorumlusu ve plan onaylayan', () => {
        expect(canEditPlanningSettings(identityFor({}, 'py', 'murat'))).toBe(true);
        expect(canEditPlanningSettings(identityFor({}, 'bolum_sorumlu', 'x'))).toBe(true);
        expect(canEditPlanningSettings(identityFor({}, 'mudur', 'x'))).toBe(true);
        expect(canEditPlanningSettings(identityFor({}, 'pyb_destek', 'x'))).toBe(false);
    });
});
