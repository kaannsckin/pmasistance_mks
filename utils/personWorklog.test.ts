import { describe, expect, it } from 'vitest';
import { Allocation, JiraWorklogDetail, Leave, Person, Task } from '../types';
import { collectPersonWork, hoursToAA, isoWeek, monthWeeks, personMonthWeeks, personYearLoad, RemotePersonWorklogs } from './personWorklog';
import { identityFor } from './rbac';
import { createProject } from './workspace';
import { buildYearBaselineRows, freezeYearBaseline, withYearBaseline, yearBaselineSummary } from './yearBaseline';

const person = (id: string, dept: string, extra: Partial<Person> = {}): Person => ({ id, firstName: id, lastName: 'Test', departmentCode: dept, availableAA: 1, roles: [], email: `${id}@kurum.example`, ...extra });
const log = (author: string, date: string, hours: number, id?: string): JiraWorklogDetail => ({ author: `${author} Test`, email: `${author}@kurum.example`, date, hours, ...(id ? { id } : {}) });
const task = (id: string, jiraId: string, entries: JiraWorklogDetail[]): Task => ({ id, name: `${jiraId} işi`, jiraId, jiraWorklog: { at: '2026-04-01T00:00:00Z', forHours: 0, entries } } as unknown as Task);

const people = [person('murat', 'U310'), person('ayse', 'U310'), person('hakan', 'U310'), person('zeynep', 'U330')];
const mine = createProject('Anlık Mesaj', { id: 'p-mine', pmPersonId: 'murat', jiraProjectKey: 'MSG', tasks: [task('t1', 'MSG-1', [log('ayse', '2026-03-02', 3, 'w1'), log('ayse', '2026-03-10', 2, 'w2')])] });
const other = createProject('Başka Birim', { id: 'p-other', pmPersonId: 'zeynep', jiraProjectKey: 'BB', tasks: [task('t2', 'BB-4', [log('ayse', '2026-03-03', 4, 'w3')])] });
const ws = { people, projects: [mine, other], allocations: [] as Allocation[] };
const py = identityFor({}, 'py', 'murat');
const pyb = identityFor({}, 'pyb_sorumlu', 'murat');

describe('kişi bazlı iş kayıtları', () => {
    it('görünür proje ayrıntılı; görünmeyen projenin saati kırılımsız sayılır', () => {
        const items = collectPersonWork(ws, py, ['ayse'], '2026-03-01', '2026-03-31');
        expect(items.map(i => [i.date, i.branch, i.issueKey, i.hours])).toEqual([
            ['2026-03-02', 'mine', 'MSG-1', 3],
            ['2026-03-03', 'hidden', undefined, 4],
            ['2026-03-10', 'mine', 'MSG-1', 2],
        ]);
        expect(items.find(i => i.branch === 'hidden')).not.toHaveProperty('summary');
    });

    it('worklog ayrıntısı kapalı projede başkasının kaydı proje düzeyinde, kendi kaydı ayrıntılı', () => {
        const items = collectPersonWork(ws, pyb, ['ayse'], '2026-03-01', '2026-03-31', undefined, pid => pid !== 'p-other');
        const row = items.find(i => i.date === '2026-03-03')!;
        expect(row).toMatchObject({ branch: 'other', projectId: 'p-other', hours: 4 });
        expect(row.issueKey).toBeUndefined();
        expect(row.summary).toBeUndefined();
        const week = personMonthWeeks(items, [], people[1], 2026, 3).find(w => w.week === 10)!;
        expect(week.groups.map(g => g.key)).toEqual(['project:p-other', 'MSG-1']);
        const self = collectPersonWork(ws, identityFor({}, 'pyb_sorumlu', 'ayse'), ['ayse'], '2026-03-01', '2026-03-31', undefined, () => false);
        expect(self.every(i => i.branch !== 'hidden')).toBe(true);
    });

    it('her şeyi gören rolde başka bölümün projesi "diğer" dalıdır', () => {
        const items = collectPersonWork(ws, pyb, ['ayse'], '2026-03-01', '2026-03-31');
        expect(items.find(i => i.issueKey === 'BB-4')?.branch).toBe('other');
    });

    it('uzak sorgu: tekrar yok, dış proje, sunucunun gizlediği toplam; görünmeyen proje uzaktan gelir', () => {
        const remote: RemotePersonWorklogs = {
            personIds: ['ayse'],
            entries: [
                { requested: 'ayse@kurum.example', issueKey: 'MSG-1', author: 'Ayşe', date: '2026-03-02', hours: 3, id: 'w1' }, // görevdeki ile aynı
                { requested: 'ayse@kurum.example', issueKey: 'MSG-9', author: 'Ayşe', date: '2026-03-04', hours: 1, id: 'w9', summary: 'Eşitlenmemiş' },
                { requested: 'ayse@kurum.example', issueKey: 'DIS-7', author: 'Ayşe', date: '2026-03-05', hours: 6, id: 'w7', summary: 'Başka kurum' },
                { requested: 'ayse@kurum.example', issueKey: 'BB-4', author: 'Ayşe', date: '2026-03-03', hours: 4, id: 'w3' },
            ],
            hidden: [{ author: 'ayse@kurum.example', date: '2026-03-06', hours: 2.5 }],
        };
        const items = collectPersonWork(ws, py, ['ayse'], '2026-03-01', '2026-03-31', remote);
        expect(items.map(i => [i.date, i.branch, i.issueKey || '-', i.hours])).toEqual([
            ['2026-03-02', 'mine', 'MSG-1', 3],
            ['2026-03-03', 'hidden', '-', 4],
            ['2026-03-04', 'mine', 'MSG-9', 1],
            ['2026-03-05', 'external', 'DIS-7', 6],
            ['2026-03-06', 'hidden', '-', 2.5],
            ['2026-03-10', 'mine', 'MSG-1', 2],
        ]);
    });

    it('aylık yük: dallara göre saat ve AA', () => {
        const items = collectPersonWork(ws, py, ['ayse'], '2026-01-01', '2026-12-31');
        const march = personYearLoad(items, 'ayse', 2026)[2];
        expect(march.hours).toBe(9);
        expect(march.byBranch).toMatchObject({ mine: 5, hidden: 4 });
        expect(march.byProject).toEqual({ 'p-mine': 5 });
        expect(march.aa).toBeCloseTo(hoursToAA(9, 2026, 3), 2);
    });
});

describe('haftalık döküm', () => {
    it('ayın haftaları Pazartesi başlar ve ay sınırında kırpılır', () => {
        expect(monthWeeks(2026, 3)).toEqual([
            { start: '2026-03-01', end: '2026-03-01', week: 9 },
            { start: '2026-03-02', end: '2026-03-08', week: 10 },
            { start: '2026-03-09', end: '2026-03-15', week: 11 },
            { start: '2026-03-16', end: '2026-03-22', week: 12 },
            { start: '2026-03-23', end: '2026-03-29', week: 13 },
            { start: '2026-03-30', end: '2026-03-31', week: 14 },
        ]);
        expect(isoWeek('2027-01-01')).toBe(53);
    });

    it('hafta başına kayıtlar, izin günleri ve kapasite', () => {
        const items = collectPersonWork(ws, py, ['ayse'], '2026-03-01', '2026-03-31');
        const leaves: Leave[] = [{ id: 'l1', personId: 'ayse', year: 2026, month: 3, aa: 0.1, ranges: [{ start: '2026-03-05', end: '2026-03-06' }] }];
        const weeks = personMonthWeeks(items, leaves, people[1], 2026, 3);
        const w10 = weeks.find(w => w.week === 10)!;
        expect(w10).toMatchObject({ hours: 7, workdays: 5, leaveDays: 2, capacityHours: 24 });
        expect(w10.groups.map(g => [g.key, g.hours])).toEqual([['MSG-1', 3], ['hidden', 4]]);
        expect(weeks.find(w => w.week === 11)!.groups.map(g => g.key)).toEqual(['MSG-1']);
        expect(weeks[0]).toMatchObject({ workdays: 0, hours: 0, capacityHours: 0 });
    });
});

describe('yıl kopyası', () => {
    const allocations: Allocation[] = [{ id: 'a1', personId: 'ayse', projectId: 'p-mine', year: 2026, plan: { 3: 0.5, 4: 0.5 }, actual: { 3: 0.4 } }];
    const base = { ...ws, allocations, leaves: [{ id: 'l2', personId: 'ayse', year: 2026, month: 4, aa: 0.2 }] as Leave[] };

    it('kişi × ay plan, gerçekleşen, izin ve saat; boş aylar yazılmaz; kayıt bilgisi yok', () => {
        const items = collectPersonWork(base, py, ['ayse'], '2026-01-01', '2026-12-31');
        const rows = buildYearBaselineRows(base, 2026, items);
        expect(rows).toEqual([
            { personId: 'ayse', month: 3, planAA: 0.5, actualAA: 0.4, leaveAA: 0, jiraHours: 9, hoursByProject: { 'p-mine': 5 }, otherHours: 4 },
            { personId: 'ayse', month: 4, planAA: 0.5, actualAA: 0, leaveAA: 0.2, jiraHours: 0, hoursByProject: {}, otherHours: 0 },
        ]);
        expect(JSON.stringify(rows)).not.toContain('MSG-1');
    });

    it('aynı yıl yeniden dondurulursa eskisinin yerini alır', () => {
        const b1 = freezeYearBaseline(base, 2026, [], { now: new Date('2026-12-01T00:00:00Z'), personQuery: false });
        const b2 = freezeYearBaseline(base, 2026, [], { now: new Date('2026-12-31T00:00:00Z'), by: 'Murat', personQuery: true });
        const list = withYearBaseline(withYearBaseline(undefined, b1), b2);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ frozenAt: '2026-12-31T00:00:00.000Z', frozenBy: 'Murat', personQuery: true });
        expect(yearBaselineSummary(list[0])).toMatchObject({ people: 1, planAA: 1, actualAA: 0.4, leaveAA: 0.2 });
    });
});
