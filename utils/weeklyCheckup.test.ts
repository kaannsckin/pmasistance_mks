import { describe, expect, it } from 'vitest';
import { createProject } from './workspace';
import type { JiraIssueRecord } from './integrations';
import { buildCheckup, checkupStatus, checkupWeeks, doneDay, isCheckupTime, previousWeek } from './weeklyCheckup';

const project = () => {
    const p = createProject('ORN');
    p.settings = { ...p.settings, projectStartDate: '2026-11-16', sprintDuration: 1, globalTestDays: 5, parallelTest: true, sprintNames: { 1: 'RC1', 2: 'RC2', 3: 'RC3', 4: 'RC4' } };
    return p;
};

const rec = (key: string, o: Partial<JiraIssueRecord>): JiraIssueRecord => ({
    key, summary: `${key} özeti`, description: '', issueType: 'Task', status: 'Yapılacak', statusCategory: 'new', priority: 'Medium',
    created: '2026-11-20T10:00:00.000+0300', resolved: null, components: [], labels: ['RC3'], fixVersions: [],
    originalEstimateSeconds: null, timeSpentSeconds: null, storyPoints: null, assignee: 'Ayşe', blockedBy: [], transitions: [], ...o,
});

describe('weeklyCheckup', () => {
    it('pazartesi 09.00–12.00 arası', () => {
        expect(isCheckupTime(new Date(2026, 11, 7, 9, 0))).toBe(true);
        expect(isCheckupTime(new Date(2026, 11, 7, 11, 59))).toBe(true);
        expect(isCheckupTime(new Date(2026, 11, 7, 12, 0))).toBe(false);
        expect(isCheckupTime(new Date(2026, 11, 7, 8, 59))).toBe(false);
        expect(isCheckupTime(new Date(2026, 11, 8, 10, 0))).toBe(false);
    });

    it('geçen hafta pazartesi–pazar; haftanın hangi günü olursa olsun', () => {
        expect(previousWeek(new Date(2026, 11, 7))).toEqual({ start: '2026-11-30', end: '2026-12-06' });
        expect(previousWeek(new Date(2026, 11, 13))).toEqual({ start: '2026-11-30', end: '2026-12-06' });
    });

    it("raporun RC'si geçen haftayı kapsayan sprint; bu haftanınki ayrı", () => {
        const w = checkupWeeks(project(), new Date(2026, 11, 7, 10));
        expect(w.rc?.name).toBe('RC3');
        expect(w.current?.name).toBe('RC4');
    });

    it('kapanma günü: resolved, yoksa Done kategorisine son geçiş', () => {
        expect(doneDay({ statusCategory: 'done', resolved: '2026-12-02T09:00:00.000+0300', transitions: [] })).toBe('2026-12-02');
        expect(doneDay({ statusCategory: 'done', resolved: null, transitions: [{ at: '2026-12-03T09:00:00Z', from: 'A', to: 'B', fromCategory: 'indeterminate', toCategory: 'done' }] })).toBe('2026-12-03');
        expect(doneDay({ statusCategory: 'indeterminate', resolved: '2026-12-02', transitions: [] })).toBeUndefined();
    });

    it('planlı, kapanan, plan dışı yeni ve açık kalanlar', () => {
        const { rc, week } = checkupWeeks(project(), new Date(2026, 11, 7, 10));
        const c = buildCheckup([
            rec('DEMO-1', { statusCategory: 'done', status: 'Bitti', resolved: '2026-12-02T10:00:00.000+0300' }),
            rec('DEMO-2', { statusCategory: 'done', status: 'Bitti', resolved: '2026-11-27T10:00:00.000+0300' }),
            rec('DEMO-3', { statusCategory: 'indeterminate', status: 'Geliştiriliyor' }),
            rec('DEMO-4', {}),
            rec('DEMO-10', { created: '2026-12-01T11:00:00.000+0300', statusCategory: 'done', resolved: '2026-12-04T10:00:00.000+0300' }),
            rec('DEMO-11', { created: '2026-12-03T11:00:00.000+0300' }),
            rec('demo-4', {}), // yinelenen kayıt bir kez sayılır
        ], rc!, week);
        expect(c).toMatchObject({ rc: 'RC3', total: 6, planned: 4, done: 3, inProgress: 1, notStarted: 2, rcEnded: true });
        expect(c.closedLastWeek.map(i => i.key)).toEqual(['DEMO-1', 'DEMO-10']);
        expect(c.unplanned.map(i => i.key)).toEqual(['DEMO-10', 'DEMO-11']);
        expect(c.open.map(i => i.key)).toEqual(['DEMO-3', 'DEMO-4', 'DEMO-11']);
        expect(checkupStatus(c)).toBe('RC3 bitti: 3 açık kayıt devrediyor (1 kayıt sürüyor, 2 kayıt başlamadı).');
        expect(checkupStatus({ ...c, rcEnded: false })).toBe('RC3 sürüyor: 3 kayıt açık (1 kayıt sürüyor, 2 kayıt başlamadı).');
        expect(checkupStatus({ ...c, done: 6 })).toBe('RC3 tamamlandı: bütün kayıtlar kapandı.');
    });

    it('etiketli kayıt yoksa bunu söyler', () => {
        const { rc, week } = checkupWeeks(project(), new Date(2026, 11, 7, 10));
        expect(checkupStatus(buildCheckup([], rc!, week))).toBe('RC3 etiketli kayıt yok.');
    });
});
