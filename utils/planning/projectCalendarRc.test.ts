import { describe, expect, it } from 'vitest';
import { PlanRules, Project, Resource, Task, TaskStatus } from '../../types';
import { buildProjectCalendar, parentLinks } from './projectCalendar';
import { calendarIcs, weekKind } from './calendarExport';

const res = (name: string, unit: string): Resource => ({ id: name, name, unit, participation: 100, title: '' });
let n = 0;
const task = (p: Partial<Task> & { days: number }): Task => ({
    id: p.id || `t${++n}`, name: p.name || `Görev ${n}`, availability: true, priority: 'Medium', version: p.version ?? 0, predecessor: null,
    unit: p.unit || 'EMS', resourceName: p.resourceName ?? 'Ali', time: { best: p.days, avg: p.days, worst: p.days }, jiraId: p.jiraId || '',
    notes: '', status: p.status || TaskStatus.ToDo, labels: p.labels, jiraStatus: p.jiraStatus, jiraLinks: p.jiraLinks, includeInSprints: p.includeInSprints,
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
        const ics = calendarIcs(cal, 'GİB');
        expect(ics).toContain('SUMMARY:GİB · RC3 yayını (Sprint 3)');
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

    it('üst kayıt: bağlı kayıtlar genel takvimde tek satırda, kişi yükleri kendi RC haftasında', () => {
        const parent = task({ id: 'p', jiraId: 'MPS-6881', name: 'Test Bulguları', days: 0, unit: 'Destek', resourceName: 'Vedat',
            jiraLinks: [{ type: 'Aktiviteler', dir: 'out', key: 'MPS-1' }, { type: 'Child-Issue', dir: 'out', key: 'MPS-2' }, { type: 'Blocks', dir: 'out', key: 'MPS-3' }] });
        const a = task({ id: 'a', jiraId: 'MPS-1', days: 0.5, version: 3, labels: ['RC3'], resourceName: 'Ayşe' });
        const b = task({ id: 'b', jiraId: 'MPS-2', days: 1, version: 4, labels: ['RC4'] });
        const c = task({ id: 'c', jiraId: 'MPS-3', days: 1, version: 4 });
        const { parents, parentOf } = parentLinks([parent, a, b, c]);
        expect(parents.map(p => p.key)).toEqual(['MPS-6881']);
        expect(parentOf.get('a')?.children).toEqual({ a: 'Aktiviteler', b: 'Child-Issue' }); // Blocks üst-alt değil
        const cal = buildProjectCalendar({ project: project([parent, a, b, c]), today });
        const row = cal.groups.find(g => g.parent)!;
        expect(row.key).toBe('MPS-6881 · Test Bulguları');
        expect(row.items.map(i => i.task.id).sort()).toEqual(['a', 'b']);
        expect([row.start, row.end]).toEqual([0, 1]);
        expect(cal.groups.some(g => !g.parent && g.items.some(i => i.task.id === 'a'))).toBe(false);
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
            task({ id: 'x', days: 1, version: 3, labels: ['RC3'], jiraId: 'MPS-1' }),
            task({ id: 'y', days: 1, version: 4, labels: ['RC4'], jiraId: 'MPS-2' }),
        ]);
        p.tasks[0].components = ['İstemci']; p.tasks[0].jiraEpicKey = 'MPS-6386';
        p.tasks[1].workPackageId = 'ep2';
        p.workPackages = [{ id: 'ep1', name: 'EP-01 · Kimlik', description: 'x · Jira: MPS-6386' }, { id: 'ep2', name: 'EP-02 · Mesaj', description: '' }];
        const keys = (g: 'pkg' | 'epic' | 'ms') => buildProjectCalendar({ project: p, today, groupBy: g }).groups.map(x => x.key).sort();
        expect(keys('pkg')).toEqual(['EMS', 'İstemci']);
        expect(keys('epic')).toEqual(['EP-01 · Kimlik', 'EP-02 · Mesaj']);
        expect(keys('ms')).toEqual(['RC3', 'RC4']);
    });

    it('Jira epic bağlantısı görevin epic\'ine yazılır', async () => {
        const { linkEpics } = await import('../workPackages');
        const t = task({ days: 1 }); t.jiraEpicKey = 'MPS-6386';
        const wps = [{ id: 'ep1', name: 'EP-01', description: 'Jira: MPS-6386' }];
        expect(linkEpics([t], wps)[0].workPackageId).toBe('ep1');
        const u = task({ days: 1 }); u.jiraEpicKey = 'MPS-9999';
        expect(linkEpics([u], wps)[0]).toBe(u);
    });
});
