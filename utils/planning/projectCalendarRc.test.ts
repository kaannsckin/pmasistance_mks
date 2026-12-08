import { describe, expect, it } from 'vitest';
import { PlanRules, Project, Resource, Task, TaskStatus } from '../../types';
import { buildProjectCalendar, parentLinks } from './projectCalendar';
import { calendarIcs, weekKind } from './calendarExport';

const res = (name: string, unit: string): Resource => ({ id: name, name, unit, participation: 100, title: '' });
let n = 0;
const task = (p: Partial<Task> & { days: number }): Task => ({
    id: p.id || `t${++n}`, name: p.name || `Görev ${n}`, availability: true, priority: 'Medium', version: p.version ?? 0, predecessor: null,
    unit: p.unit || 'EMS', resourceName: p.resourceName ?? 'Ali', time: { best: p.days, avg: p.days, worst: p.days }, jiraId: p.jiraId || '',
    notes: '', status: p.status || TaskStatus.ToDo, labels: p.labels, jiraStatus: p.jiraStatus, jiraLinks: p.jiraLinks, includeInSprints: p.includeInSprints, sprintSpan: p.sprintSpan,
});
const team = [res('Ali', 'EMS'), res('Ayşe', 'EMS'), res('Osman', 'EMS'), res('Vedat', 'Destek'), res('Fatma', 'Destek')];
// Sprint 1 = RC1 (16 Kas); bugün 30 Kas = Sprint 3 (RC3)
const project = (tasks: Task[], rules: PlanRules = {}) => ({
    tasks, resources: team, workPackages: [], progressModel: undefined,
    settings: {
        projectStartDate: '2026-11-16', sprintDuration: 1, globalTestDays: 5, parallelTest: true,
        sprintNames: { 1: 'RC1', 2: 'RC2', 3: 'RC3', 4: 'RC4', 5: 'RC5', 6: 'RC6' },
        planRules: { targetDate: '2026-12-31', testUnit: 'Destek', fixers: { EMS: 'Osman' }, focus: 1, maxLoad: 120, testRatio: 0.25, testProportional: true, ...rules },
    },
} as unknown as Project);
const today = new Date(2026, 10, 30);

describe('proje takvimi: RC, test haftası, üst kayıt', () => {
    it('RC sprintleri adıyla; yayın kilometre taşı cuma–pazar, ICS olayı', () => {
        const cal = buildProjectCalendar({ project: project([]), today });
        expect(cal.sprints[0]).toMatchObject({ version: 3, name: 'RC3' });
        expect([cal.sprints[0].releaseFrom.getDate(), cal.sprints[0].releaseTo.getDate()]).toEqual([4, 6]);
        expect(weekKind(cal, 0)).toBe('◆ RC3 4–6 Ara');
        const ics = calendarIcs(cal, 'ORN');
        expect(ics).toContain('SUMMARY:ORN · RC3 yayını (Sprint 3)');
        expect(ics).toContain('DTSTART;VALUE=DATE:20261204');
        expect(ics).toContain('DTEND;VALUE=DATE:20261207');
    });

    it('geçen haftanın (RC2) testteki işleri bu hafta yalnız test yükü olarak Destek\'e düşer; oran orantılı %25', () => {
        const t = task({ days: 2, version: 2, labels: ['RC2'], status: TaskStatus.InProgress, jiraStatus: 'Testing' });
        const resolved = task({ days: 4, version: 2, status: TaskStatus.Done, jiraStatus: 'Resolved', resourceName: 'Vedat', unit: 'Destek' });
        const oldResolved = task({ days: 4, version: 1, status: TaskStatus.Done, jiraStatus: 'Resolved' });
        const cal = buildProjectCalendar({ project: project([t, resolved, oldResolved]), today });
        const items = cal.groups.flatMap(g => g.items);
        expect(items.map(i => [i.task.id, i.start, i.testing])).toEqual(expect.arrayContaining([[t.id, 0, true], [resolved.id, 0, true]]));
        expect(items.some(i => i.task.id === oldResolved.id)).toBe(false); // RC1'in testi geçti
        const ali = cal.people.find(p => p.name === 'Ali')!;
        expect(ali.load.dev[0]).toBe(0);
        const testLoad = cal.people.filter(p => p.unit === 'Destek').reduce((s, p) => s + p.load.test[0], 0);
        expect(testLoad).toBe(0.5 + 1); // 2 g × %25 + 4 g × %25
        const vedat = cal.people.find(p => p.name === 'Vedat')!;
        expect(vedat.cells[0].find(c => c.taskId === resolved.id && c.kind === 'test')?.days).toBe(1); // atanan test ekibindeyse o
        expect(cal.people.find(p => p.name === 'Osman')!.load.fix[0]).toBe(0.5); // bulgu sorumlusu
    });

    it('üst kayıt: bağlı kayıtları üst kaydın iş paketinde (takımında), kişi yükleri kendi RC haftasında', () => {
        const parent = task({ id: 'p', jiraId: 'DEMO-6881', name: 'Test Bulguları', days: 0, unit: 'Destek', resourceName: 'Vedat',
            jiraLinks: [{ type: 'Aktiviteler', dir: 'out', key: 'ORNEK-1' }, { type: 'Child-Issue', dir: 'out', key: 'ORNEK-2' }, { type: 'Blocks', dir: 'out', key: 'ORNEK-3' }] });
        const a = task({ id: 'a', jiraId: 'ORNEK-1', days: 0.5, version: 3, labels: ['RC3'], resourceName: 'Ayşe' });
        const b = task({ id: 'b', jiraId: 'ORNEK-2', days: 1, version: 4, labels: ['RC4'] });
        const c = task({ id: 'c', jiraId: 'ORNEK-3', days: 1, version: 4 });
        const { parents, parentOf } = parentLinks([parent, a, b, c]);
        expect(parents.map(p => p.key)).toEqual(['DEMO-6881']);
        expect(parentOf.get('a')?.children).toEqual({ a: 'Aktiviteler', b: 'Child-Issue' }); // Blocks üst-alt değil
        const cal = buildProjectCalendar({ project: project([parent, a, b, c]), today });
        // Bağlı kayıtlar üst kaydın iş paketinde (takımında: Destek); bağsız iş kendi takımında
        const row = cal.groups.find(g => g.key === 'Destek')!;
        expect(row.items.map(i => i.task.id).sort()).toEqual(['a', 'b']);
        expect([row.start, row.end]).toEqual([0, 1]);
        expect(cal.groups.find(g => g.key === 'EMS')!.items.map(i => i.task.id)).toEqual(['c']);
        // Hata kaydı satırı "Hata" yapmaz, sayılır
        expect(row.priority).toBeUndefined();
        expect(cal.people.find(p => p.name === 'Ayşe')!.load.dev[0]).toBe(0.5);
        expect(cal.people.find(p => p.name === 'Ali')!.load.dev[1]).toBe(2); // b ve c
    });

    it('en yüksek yükün üstündeki haftalar uyarı listesinde', () => {
        const heavy = task({ days: 9, version: 4, labels: ['RC4'] }); // Ali: 5 g × %120 = 6 g sınır
        const cal = buildProjectCalendar({ project: project([heavy]), today });
        expect(cal.overloads).toEqual([{ col: 1, people: [{ name: 'Ali', load: 9, limit: 6 }] }]);
    });
});

describe('paket tahmini', () => {
    it('sprint adları (RC3) iş paketi sayılmaz', async () => {
        const { packageLabelsOf } = await import('./projectCalendar');
        const tasks = [task({ days: 1, labels: ['RC3', 'smtp'] }), task({ days: 1, labels: ['RC3', 'imap'] }), task({ days: 1, labels: ['smtp'] }), task({ days: 1 }), task({ days: 1 }), task({ days: 1 }), task({ days: 1 }), task({ days: 1 })];
        expect(packageLabelsOf(project(tasks)).labels).toEqual(['imap', 'smtp']);
    });
});

describe('iş paketi = bileşen, epic = epic, milestone = RC', () => {
    it('gruplar Jira bileşeni, epic ve RC sprintine göre', async () => {
        const { componentOf } = await import('./projectCalendar');
        expect(componentOf({ components: ['Destek', 'İstemci'], unit: 'Destek' }, 'Destek')).toBe('İstemci');
        expect(componentOf({ components: [], unit: 'Genel' }, 'Destek')).toBeUndefined();
        const p = project([
            task({ id: 'x', days: 1, version: 3, labels: ['RC3'], jiraId: 'ORNEK-1' }),
            task({ id: 'y', days: 1, version: 4, labels: ['RC4'], jiraId: 'ORNEK-2' }),
        ]);
        p.tasks[0].components = ['İstemci']; p.tasks[0].jiraEpicKey = 'DEMO-6386';
        p.tasks[1].workPackageId = 'ep2';
        p.workPackages = [{ id: 'ep1', name: 'EP-01 · Kimlik', description: 'x · Jira: DEMO-6386' }, { id: 'ep2', name: 'EP-02 · Mesaj', description: '' }];
        const keys = (g: 'pkg' | 'epic' | 'ms') => buildProjectCalendar({ project: p, today, groupBy: g }).groups.map(x => x.key).sort();
        expect(keys('pkg')).toEqual(['EMS', 'İstemci']);
        expect(keys('epic')).toEqual(['EP-01 · Kimlik', 'EP-02 · Mesaj']);
        expect(keys('ms')).toEqual(['RC3', 'RC4']);
    });

    it('Jira epic bağlantısı görevin epic\'ine yazılır', async () => {
        const { linkEpics } = await import('../workPackages');
        const t = task({ days: 1 }); t.jiraEpicKey = 'DEMO-6386';
        const wps = [{ id: 'ep1', name: 'EP-01', description: 'Jira: DEMO-6386' }];
        expect(linkEpics([t], wps)[0].workPackageId).toBe('ep1');
        const u = task({ days: 1 }); u.jiraEpicKey = 'DEMO-9999';
        expect(linkEpics([u], wps)[0]).toBe(u);
    });
});

describe('Gantt düzenleme (MS Project tarzı)', () => {
    it('taşı, başlangıç ve bitiş: süre 1–4 sprint, sınırlar içinde', async () => {
        const { resizeTask, taskWindow, calendarChanges } = await import('./projectCalendar');
        const t = task({ id: 'a', days: 2, version: 4 });
        let e = resizeTask(t, 'end', 2, {});
        expect(taskWindow(t, e)).toEqual({ start: 4, end: 6 });
        e = resizeTask(t, 'start', -1, e);
        expect(taskWindow(t, e)).toEqual({ start: 3, end: 6 });
        expect(resizeTask(t, 'end', 3, e)).toBe(e); // 4 sprintten uzun olamaz
        e = resizeTask(t, 'move', -5, e, { min: 3 });
        expect(taskWindow(t, e)).toEqual({ start: 3, end: 6 }); // bugünün sprintinden geriye gidemez
        e = resizeTask(t, 'start', 5, e);
        expect(taskWindow(t, e)).toEqual({ start: 6, end: 6 });
        expect(calendarChanges([t], e)).toEqual([{ taskId: 'a', from: 4, to: 6, reason: 'takvim' }]);
        expect(calendarChanges([t], { a: { version: 4, sprintSpan: 2 } })).toEqual([{ taskId: 'a', from: 4, to: 4, fromSpan: 1, toSpan: 2, reason: 'takvim' }]);
    });

    it('otomatik planlama: ardıllar öncül bitince başlar; çakışmalar bulunur', async () => {
        const { cascadeSuccessors, dependencyConflicts, resizeTask, taskWindow } = await import('./projectCalendar');
        const a = task({ id: 'a', days: 1, version: 3 });
        const b = { ...task({ id: 'b', days: 1, version: 4 }), predecessor: 'a' };
        const c = { ...task({ id: 'c', days: 1, version: 5, sprintSpan: 2 }), predecessor: 'b' };
        const done = { ...task({ id: 'd', days: 1, version: 4, status: TaskStatus.Done }), predecessor: 'a' };
        const all = [a, b, c, done];
        expect(dependencyConflicts(all).size).toBe(0);
        let e = resizeTask(a, 'end', 1, {}); // a: 3–4 → b ile çakışır
        expect([...dependencyConflicts(all, e)]).toEqual([['b', 'a']]);
        e = cascadeSuccessors(all, e, 'a');
        expect([taskWindow(b, e), taskWindow(c, e), taskWindow(done, e)]).toEqual([{ start: 5, end: 5 }, { start: 6, end: 7 }, { start: 4, end: 4 }]);
        expect(dependencyConflicts(all, e).size).toBe(0);
    });

    it('milestone görünümü yalnız RC: Milestone etiketi kilometre taşı değil', () => {
        const t1 = task({ days: 1, version: 3, labels: ['Milestone-0'] });
        const t2 = task({ days: 1, version: 7, labels: ['Milestone-1'] });
        const keys = buildProjectCalendar({ project: project([t1, t2]), today, groupBy: 'ms' }).groups.map(g => g.key).sort();
        expect(keys).toEqual(['RC dışı', 'RC3']);
    });
});

describe('iş paketi satırı = takım', () => {
    it('hata kaydı satırı "Hata" yapmaz; hata sayısı ve öncelik etiketi ayrı', () => {
        const bug = task({ days: 1, version: 3, components: undefined }); bug.issueType = 'bug';
        const p7 = task({ days: 1, version: 3, labels: ['Öncelik: 7'] });
        const cal = buildProjectCalendar({ project: project([bug, p7]), today });
        expect(cal.groups[0]).toMatchObject({ key: 'EMS', bugs: 1, priority: 7 });
    });
});

describe('özet görev (MS Project summary task)', () => {
    it('alt görevler özetin altında, özet kendi takımında; tek parça da yeter', () => {
        const sum = task({ id: 's', name: 'Spam', days: 0, unit: 'EMS', resourceName: 'Ali' });
        const a = { ...task({ id: 'a', jiraId: 'ORNEK-1', days: 2, version: 3 }), outlineParentId: 's' };
        const b = { ...task({ id: 'b', jiraId: 'ORNEK-2', days: 2, version: 5 }), outlineParentId: 's' };
        const { parents, parentOf } = parentLinks([sum, a, b]);
        expect(parents).toEqual([{ taskId: 's', key: 'Özet', name: 'Spam', children: { a: 'Özet görev', b: 'Özet görev' } }]);
        expect(parentOf.get('b')?.taskId).toBe('s');
        expect(parentLinks([sum, a]).parents.length).toBe(1);
        const cal = buildProjectCalendar({ project: project([sum, a, b]), today });
        const ems = cal.groups.find(g => g.key === 'EMS')!;
        expect([ems.start, ems.end]).toEqual([0, 2]);
    });
});
