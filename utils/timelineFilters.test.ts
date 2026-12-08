import { describe, expect, it } from 'vitest';
import { Task, TaskStatus } from '../types';
import { buildSwimlanes, EMPTY_FILTER, filterCount, filterOptions, matchesFilter } from './timelineFilters';

const t = (o: Partial<Task>): Task => ({
    id: o.id || Math.random().toString(36), name: 'İş', availability: true, priority: 'Medium', version: 1, predecessor: null, unit: 'EMS', resourceName: 'Ali',
    time: { best: 1, avg: 1, worst: 1 }, jiraId: '', notes: '', status: TaskStatus.ToDo, ...o,
});

describe('zaman çizelgesi filtre ve kulvarları', () => {
    const tasks = [
        t({ id: 'a', jiraId: 'ORNEK-1', resourceName: 'Ali', unit: 'EMS', jiraIssueType: 'Bug', jiraStatus: 'IN PROGRESS', labels: ['RC3', 'spam'], jiraEpicKey: 'DEMO-100', jiraParentKey: 'ORNEK-50' }),
        t({ id: 'b', jiraId: 'ORNEK-2', resourceName: 'Ayşe', unit: 'İstemci', issueType: 'task', status: TaskStatus.Done }),
        t({ id: 'c', jiraId: 'ORNEK-3', resourceName: '', unit: 'EMS', jiraIssueType: 'Task', labels: ['RC4'] }),
    ];
    it('seçenekler görevlerden gelir; durum Jira adı ya da uygulama durumu', () => {
        const o = filterOptions(tasks);
        expect(o.people.map(x => x.value)).toEqual(['Ali', 'Atanmamış', 'Ayşe']);
        expect(o.statuses.map(x => x.value).sort()).toEqual(['In Progress', 'Tamamlandı', 'Yapılacak']);
        expect(o.types.map(x => x.value).sort()).toEqual(['Bug', 'Task', 'İş']);
    });
    it('filtreler VE ile birleşir', () => {
        expect(tasks.filter(x => matchesFilter(x, { ...EMPTY_FILTER, units: ['EMS'] })).map(x => x.id)).toEqual(['a', 'c']);
        expect(tasks.filter(x => matchesFilter(x, { ...EMPTY_FILTER, units: ['EMS'], types: ['Bug'] })).map(x => x.id)).toEqual(['a']);
        expect(tasks.filter(x => matchesFilter(x, { ...EMPTY_FILTER, openOnly: true })).map(x => x.id)).toEqual(['a', 'c']);
        expect(tasks.filter(x => matchesFilter(x, { ...EMPTY_FILTER, text: 'ornek-3' })).map(x => x.id)).toEqual(['c']);
        expect(tasks.filter(x => matchesFilter(x, { ...EMPTY_FILTER, labels: ['spam', 'RC4'] })).map(x => x.id)).toEqual(['a', 'c']);
        expect(filterCount({ ...EMPTY_FILTER, people: ['Ali'], openOnly: true })).toBe(2);
    });
    it('kulvarlar: kişi, epic, üst kayıt, etiket', () => {
        expect(buildSwimlanes(tasks, 'assignee').map(l => l.label)).toEqual(['Ali', 'Ayşe', 'Atanmamış']);
        expect(buildSwimlanes(tasks, 'epic', { epics: [{ id: 'wp1', name: 'EP-01 Kimlik', description: '', jiraKey: 'DEMO-100' }] }).map(l => l.label)).toEqual(['EP-01 Kimlik', 'Epic yok']);
        expect(buildSwimlanes(tasks, 'parent', { parents: new Map([['ORNEK-50', 'Test bulguları']]) })[0].label).toBe('ORNEK-50 · Test bulguları');
        const byLabel = buildSwimlanes(tasks, 'label');
        expect(byLabel.find(l => l.key === 'RC3')!.tasks.map(x => x.id)).toEqual(['a']);
        expect(byLabel[byLabel.length - 1].label).toBe('Etiketsiz');
    });
});
