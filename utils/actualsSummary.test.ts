import { describe, expect, it } from 'vitest';
import { Allocation, JiraWorklogDetail, Leave, Person, Task, TaskStatus } from '../types';
import { buildActualsSummary, closedWeight, closedWorkOf, deviatingMonths, elapsedMonths, reliabilityOf } from './actualsSummary';
import { collectPersonWork, hoursToAA, RemotePersonWorklogs } from './personWorklog';
import { identityFor } from './rbac';
import { createProject } from './workspace';

const person = (id: string, dept: string): Person => ({ id, firstName: id, lastName: 'Test', departmentCode: dept, availableAA: 1, roles: [], email: `${id}@kurum.example` });
const log = (author: string, date: string, hours: number, id: string): JiraWorklogDetail => ({ author: `${author} Test`, email: `${author}@kurum.example`, date, hours, id });
const task = (id: string, jiraId: string, extra: Partial<Task> = {}): Task => ({ id, name: `${jiraId} işi`, jiraId, status: TaskStatus.ToDo, resourceName: '', time: { best: 0, avg: 0, worst: 0 }, ...extra } as unknown as Task);
const alloc = (personId: string, projectId: string, plan: Record<number, number>, actual: Record<number, number> = {}): Allocation => ({ id: `${personId}-${projectId}`, personId, projectId, year: 2026, plan, actual });

const people = [person('murat', 'U310'), person('ayse', 'U310'), person('hakan', 'U310'), person('zeynep', 'U330')];
const mine = createProject('Anlık Mesaj', {
    id: 'p-mine', pmPersonId: 'murat', jiraProjectKey: 'MSG',
    tasks: [
        task('t1', 'MSG-1', { jiraWorklog: { at: '', forHours: 0, entries: [log('ayse', '2026-01-12', 84, 'w1'), log('ayse', '2026-02-10', 40, 'w2')] }, status: TaskStatus.Done, resolvedAt: '2026-02-11T10:00:00Z', resourceName: 'ayse Test', originalEstimateHours: 16 }),
        task('t2', 'MSG-2', { status: TaskStatus.Done, resolvedAt: '2026-02-20T10:00:00Z', resourceName: 'ayse Test', actualHours: 12 }),
        task('t3', 'MSG-3', { status: TaskStatus.Done, resolvedAt: '2026-03-02T10:00:00Z', resourceName: 'ayse Test', issueType: 'bug' }),
        task('t4', 'MSG-4', { status: TaskStatus.Done, resolvedAt: '2026-03-03T10:00:00Z', resourceName: 'ayse Test' }),
        task('t5', 'MSG-5', { status: TaskStatus.Done, resolvedAt: '2026-03-03T10:00:00Z', resourceName: 'zeynep Test' }), // kapsam dışı kişi
        task('t6', 'MSG-6', { status: TaskStatus.InProgress, resourceName: 'ayse Test' }),
    ],
});
const other = createProject('Başka Birim', { id: 'p-other', pmPersonId: 'zeynep', jiraProjectKey: 'BB', tasks: [task('t9', 'BB-1', { jiraWorklog: { at: '', forHours: 0, entries: [log('ayse', '2026-01-14', 16, 'w9')] } })] });
const ws = {
    people, projects: [mine, other],
    allocations: [alloc('ayse', 'p-mine', { 1: 0.5, 2: 0.5, 3: 0.5, 12: 0.5 }, { 1: 0.6, 2: 0.4 }), alloc('ayse', 'p-other', { 1: 0.2, 2: 0.2 }, { 1: 0.1 })],
    leaves: [{ id: 'l1', personId: 'ayse', year: 2026, month: 2, aa: 0.1 }] as Leave[],
};
const py = identityFor({}, 'py', 'murat');
const ayse = [people[1]];
const NOW = new Date('2026-03-15T12:00:00');

describe('Gerçekleşen özeti', () => {
    it('tamamlanmış aylar: içinde bulunulan ay kıyasa girmez', () => {
        expect(elapsedMonths(2026, NOW)).toBe(2);
        expect(elapsedMonths(2025, NOW)).toBe(12);
        expect(elapsedMonths(2027, NOW)).toBe(0);
    });

    it('worklog kaynağı: proje × ay gerçekleşen ve plan; görünmeyen proje tek satır', () => {
        const items = collectPersonWork(ws, py, ['ayse'], '2026-01-01', '2026-12-31');
        const s = buildActualsSummary(ws, py, { year: 2026, people: ayse, items, source: 'worklog', now: NOW });
        expect(s.through).toBe(2);
        expect(s.partialMonth).toBe(3);
        expect(s.groups.map(g => g.id)).toEqual(['mine', 'outside']);
        const msg = s.groups[0].rows[0];
        expect(msg.actual[0]).toBeCloseTo(hoursToAA(84, 2026, 1), 2);
        expect(msg.planTotal).toBe(1);
        expect(msg.planYear).toBe(2);
        const hidden = s.groups[1].rows[0];
        expect(hidden).toMatchObject({ kind: 'hiddenProjects', count: 1, planTotal: 0.4 });
        expect(hidden.label).not.toContain('Başka');
        expect(s.recordRate).toBeGreaterThan(0);
        expect(s.outsideAA).toBe(hidden.actualTotal);
    });

    it('tahsis kaynağı: tahsis tablosundaki gerçekleşen AA', () => {
        const s = buildActualsSummary(ws, py, { year: 2026, people: ayse, items: [], source: 'allocation', now: NOW });
        expect(s.planAA).toBe(1.4);
        expect(s.actualAA).toBe(1.1);
        expect(s.deviation).toBeCloseTo(-0.214, 3);
        expect(s.recordRate).toBeNull();
    });

    it('dış Jira projesi kendi satırında, planı yok', () => {
        const remote: RemotePersonWorklogs = { personIds: ['ayse'], hidden: [], entries: [{ requested: 'ayse@kurum.example', issueKey: 'DIS-3', author: 'A', date: '2026-02-03', hours: 8, id: 'x1' }] };
        const items = collectPersonWork(ws, py, ['ayse'], '2026-01-01', '2026-12-31', remote);
        const s = buildActualsSummary(ws, py, { year: 2026, people: ayse, items, source: 'worklog', now: NOW });
        const ext = s.groups.find(g => g.id === 'outside')!.rows.find(r => r.kind === 'external')!;
        expect(ext).toMatchObject({ label: 'DIS', planTotal: 0, deviation: null });
    });

    it('kişi dağılımı: benim, dış, izin ve boş aylık ortalaması', () => {
        const s = buildActualsSummary(ws, py, { year: 2026, people: ayse, items: [], source: 'allocation', now: NOW });
        expect(s.people[0]).toMatchObject({ mine: 0.5, outside: 0.05, leave: 0.05, capacity: 1 });
        expect(s.people[0].idle).toBeCloseTo(0.4, 5);
    });

    it('sapan aylar eşik üstünde ve büyükten küçüğe', () => {
        const s = buildActualsSummary(ws, py, { year: 2026, people: ayse, items: [], source: 'allocation', now: NOW });
        expect(deviatingMonths(s).map(d => [d.row.projectId, d.month, Math.round(d.deviation * 100)])).toEqual([['p-mine', 1, 20], ['p-mine', 2, -20]]);
    });
});

describe('kapanan işler', () => {
    it('ağırlık sırası: tahmin → harcanan → iş türü → sayım', () => {
        expect(closedWeight(mine.tasks[0])).toEqual({ hours: 16, source: 'estimate' });
        expect(closedWeight(mine.tasks[1])).toEqual({ hours: 12, source: 'spent' });
        expect(closedWeight(mine.tasks[2])).toEqual({ hours: 3, source: 'type' });
        expect(closedWeight(mine.tasks[3])).toEqual({ hours: 4, source: 'count' });
        expect(closedWeight(task('x', 'X-1', { estimateSource: 'ai', time: { best: 1, avg: 2, worst: 3 } }))).toEqual({ hours: 4, source: 'count' });
        expect(closedWeight(task('x', 'X-1', { estimateSource: 'user', time: { best: 1, avg: 2, worst: 3 } }))).toEqual({ hours: 16, source: 'estimate' });
    });

    it('kapsamdaki kişinin kapattığı kayıtlar, aylara ve kaynaklara göre', () => {
        const c = closedWorkOf(ws, py, ayse, 2026);
        expect(c.count).toBe(4);
        expect(c.monthlyCount.slice(0, 3)).toEqual([0, 2, 2]);
        expect(c.units).toBe(4.38); // (16 + 12 + 3 + 4) / 8
        expect(c.bySource).toEqual({ estimate: 1, spent: 1, type: 1, count: 1 });
        expect(c.reliability).toBe('orta');
        expect(closedWorkOf(ws, py, ayse, 2026, 2).count).toBe(2);
    });

    it('güvenilirlik eşikleri', () => {
        expect(reliabilityOf(0.7, 10)).toBe('yüksek');
        expect(reliabilityOf(0.2, 10)).toBe('düşük');
        expect(reliabilityOf(0, 0)).toBe('veri yok');
    });
});
