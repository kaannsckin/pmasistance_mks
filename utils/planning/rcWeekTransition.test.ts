import { describe, expect, it } from 'vitest';
import type { Project, Task } from '../../types';
import type { JiraIssueRecord } from '../integrations';
import { buildGibModel } from '../export/gibAralik/model';
import { weeklyCalendar } from '../export/gibAralik/calendar';
import { createProject } from '../workspace';
import { issueToTask } from './jiraImport';
import { alignRcVersions } from './rcPlan';
import type { RcPlan } from './rcPlanStore';
import { buildWeekTransition, jiraWorkState, transitionWeeks } from './rcWeekTransition';

// Kurgusal proje: kişi adları, anahtarlar ve özetler uydurmadır.
const DEV = 'Geliştirici A', TESTER = 'Testçi B';

const rec = (key: string, o: Partial<JiraIssueRecord> = {}): JiraIssueRecord => ({
    key, summary: `${key} özeti`, description: '', issueType: 'Task', status: 'Open', statusCategory: 'new', priority: 'Medium',
    created: '2026-11-20T10:00:00.000+0300', resolved: null, components: [], labels: ['RC3'], fixVersions: [],
    originalEstimateSeconds: null, timeSpentSeconds: null, storyPoints: null, assignee: DEV, blockedBy: [], transitions: [], ...o,
});
const inProgress = { status: 'In Progress', statusCategory: 'indeterminate' as const };
const closed = { status: 'Closed', statusCategory: 'done' as const, resolved: '2026-12-03T10:00:00.000+0300' };

const task = (key: string, labels: string[], o: Partial<Task> = {}): Task => ({
    ...issueToTask(rec(key, { labels }), { importedAt: '2026-11-25T08:00:00Z', defaultUnit: 'EMS' }),
    resourceName: DEV, labels, includeInSprints: true, time: { best: 4, avg: 4, worst: 4 }, progressPct: 50,
    planLock: { labels: true, resourceName: true, time: true, sprintSpan: true, at: '2026-12-01T08:00:00Z', source: 'excel:plan.xlsx' }, ...o,
});

const project = (): Project => {
    const p = createProject('Deneme');
    p.settings = { ...p.settings, projectStartDate: '2026-11-16', sprintDuration: 1, globalTestDays: 5, parallelTest: true, sprintNames: { 1: 'RC1', 2: 'RC2', 3: 'RC3', 4: 'RC4', 5: 'RC5', 6: 'RC6' } };
    p.tasks = ['ABC-1', 'ABC-2', 'ABC-3', 'ABC-4', 'ABC-5', 'ABC-6', 'ABC-8'].map(k => task(k, ['RC3'])).concat(task('ABC-7', ['RC4']));
    const rcPlan: RcPlan = {
        source: 'plan.xlsx', importedAt: '2026-12-01T08:00:00Z', target: 0.8, poc: [],
        people: [{ name: DEV, team: 'EMS', role: 'Geliştirici', weeklyDays: 5, jiraUser: 'gelistirici.a', availability: {} }, { name: TESTER, team: 'Destek', role: 'Test', weeklyDays: 5, availability: {} }],
        loads: [
            { person: DEV, team: 'EMS', week: 'RC3', kind: 'Geliştirme', ref: 'ABC-3', days: 2 },
            { person: DEV, team: 'EMS', week: 'RC4', kind: 'Geliştirme', ref: 'ABC-1', days: 1 },
            { person: DEV, team: 'EMS', week: 'RC3', kind: 'Geliştirme', ref: 'ABC-4', days: 2 },
            { person: DEV, team: 'EMS', week: 'RC4', kind: 'Geliştirme', ref: 'ABC-7', days: 2 },
            { person: TESTER, team: 'Destek', week: 'RC4', kind: 'Test', ref: 'ABC-2', days: 0.5 },
        ],
        tests: [{ key: 'ABC-2', week: 'RC4', testedRc: 'RC3', tester: TESTER, days: 0.5 }],
        tasks: Object.fromEntries(['ABC-1', 'ABC-2', 'ABC-3', 'ABC-4', 'ABC-5', 'ABC-6', 'ABC-7', 'ABC-8'].map(k => [k, { type: 'İş', team: 'EMS', status: 'Devam ediyor', jiraStatus: 'In Progress' }])),
    };
    return alignRcVersions({ ...p, rcPlan });
};

const TODAY = new Date(2026, 11, 7, 10); // RC4 haftasının pazartesisi

const jira = () => [
    rec('ABC-1', { ...closed }),
    rec('ABC-2', { status: 'Testing', statusCategory: 'indeterminate' }),
    rec('ABC-3', { ...inProgress, labels: ['RC3', 'RC4'] }),
    rec('ABC-4', { labels: ['RC5'] }),
    rec('ABC-5', { ...inProgress }),
    rec('ABC-6', { ...inProgress, labels: ['RC3', 'devam-ediyor'] }),
    rec('ABC-7', { labels: ['RC4'] }),
    rec('ABC-8', { status: 'Resolved', statusCategory: 'done', resolved: '2026-12-04T10:00:00.000+0300' }),
];
const filter = () => [
    rec('ABC-1', { ...closed }),
    rec('ABC-2', { status: 'Testing', statusCategory: 'indeterminate' }),
    rec('ABC-9', { issueType: 'Bug', labels: ['RC4'], created: '2026-12-03T11:00:00.000+0300', assignee: 'Görünen Ad', assigneeEmail: 'gelistirici.a@ornek.local', originalEstimateSeconds: 8 * 3600 }),
    rec('ABC-10', { issueType: 'Bug', labels: [], created: '2026-12-04T11:00:00.000+0300', assignee: '' }),
];

const run = (p = project(), now = TODAY) => {
    const model = buildGibModel(p, { today: now });
    return buildWeekTransition({ project: p, model, records: jira().filter(r => !filter().some(f => f.key === r.key)), filterRecords: filter(), filterName: 'test-filtresi', now, by: 'PY' });
};

describe('RC planı · hafta geçişi', () => {
    it('Jira durumu: Closed tamamlandı, Testing test sürüyor, Resolved test bekliyor', () => {
        expect(jiraWorkState({ status: 'Closed', statusCategory: 'done' })).toBe('closed');
        expect(jiraWorkState({ status: 'TESTING', statusCategory: 'indeterminate' })).toBe('testing');
        expect(jiraWorkState({ status: 'Resolved', statusCategory: 'done' })).toBe('resolved');
        expect(jiraWorkState({ status: 'Done', statusCategory: 'done' })).toBe('closed');
        expect(jiraWorkState({ status: 'In Progress', statusCategory: 'indeterminate' })).toBe('open');
        expect(jiraWorkState({ status: 'KAPATILDI', statusCategory: 'done' })).toBe('closed');
    });

    it('geçiş bugüne göre: RC3 haftasından RC4 haftasına', () => {
        expect(transitionWeeks(buildGibModel(project(), { today: TODAY }))).toEqual({ from: 'RC3', to: 'RC4' });
        expect(transitionWeeks(buildGibModel(project(), { today: new Date(2026, 10, 17) }))).toBeNull();
    });

    it('etiketlere ve duruma göre sınıflandırma', () => {
        const r = run();
        const keys = (l: { key: string }[]) => l.map(i => i.key);
        expect(keys(r.closed)).toEqual(['ABC-1']);
        expect(keys(r.testing)).toEqual(['ABC-2']);
        expect(keys(r.resolved)).toEqual(['ABC-8']);
        // RC3 duruyor + RC4 eklendi; RC3 duruyor + başka etiket eklendi → sarktı
        expect(keys(r.spilled)).toEqual(['ABC-3', 'ABC-6']);
        expect(r.spilled.map(i => [i.newStartRc, i.newRc])).toEqual([['RC3', 'RC4'], ['RC3', 'RC4']]);
        expect(r.spilled[1].addedLabels).toEqual(['devam-ediyor']);
        // RC3 yerine RC5 → planlama değişti
        expect(keys(r.replanned)).toEqual(['ABC-4']);
        expect(r.replanned[0]).toMatchObject({ planRc: 'RC3', newRc: 'RC5', newStartRc: 'RC5' });
        // yalnız RC3, açık → etiketi güncellenmemiş, bu haftaya devreder
        expect(keys(r.stale)).toEqual(['ABC-5']);
        expect(r.items.find(i => i.key === 'ABC-7')!.change).toBe('same');
    });

    it('görevlere uygulanır: RC etiketi, yayılım, durum; plan kilidi korunur', () => {
        const r = run();
        const t = (k: string) => r.project.tasks.find(x => x.jiraId === k)!;
        expect(t('ABC-3')).toMatchObject({ labels: ['RC3', 'RC4'], sprintSpan: 2, version: 3, status: 'InProgress', jiraStatus: 'In Progress' });
        expect(t('ABC-6').labels).toEqual(['RC3', 'RC4']);
        expect(t('ABC-4')).toMatchObject({ labels: ['RC5'], version: 5 });
        expect(t('ABC-4').sprintSpan).toBeUndefined();
        expect(t('ABC-1')).toMatchObject({ status: 'Done', jiraStatus: 'Closed' });
        expect(t('ABC-3').planLock).toMatchObject({ labels: true, source: 'hafta-gecisi:RC3-RC4' });
        expect(r.project.rcPlan!.spills).toEqual({ 'ABC-6': 'RC4' });
        expect(r.project.rcPlan!.tasks['ABC-2']).toMatchObject({ status: 'Testte', jiraStatus: 'Testing', jiraRc: 'RC3' });
        expect(r.project.rcPlan!.transitions![0]).toMatchObject({ from: 'RC3', to: 'RC4', by: 'PY', counts: { closed: 1, testing: 1, resolved: 1, spilled: 2, replanned: 1, stale: 1, added: 2 } });
    });

    it('yük: kapananın sonraki yükü silinir, sarkan ve devredenin kalanı bu haftaya taşınır', () => {
        const loads = run().project.rcPlan!.loads;
        const at = (ref: string, week: string) => loads.filter(l => l.ref === ref && l.week === week && l.kind === 'Geliştirme').reduce((a, l) => a + l.days, 0);
        expect(at('ABC-1', 'RC4')).toBe(0);
        expect(at('ABC-3', 'RC3')).toBe(2); // geçmiş hafta olduğu gibi kalır
        expect(at('ABC-3', 'RC4')).toBe(2); // efor 4 g × %50 kalan
        expect(at('ABC-5', 'RC4')).toBe(2);
        expect(at('ABC-4', 'RC4')).toBe(0);
        expect(at('ABC-4', 'RC5')).toBe(2);
        expect(at('ABC-7', 'RC4')).toBe(2); // plana uygun iş değişmez
        expect(loads.some(l => l.ref === 'ABC-2' && l.kind === 'Test')).toBe(true);
    });

    it('test filtresi: planda olmayan kayıtlar eklenir, plan kayıtları test durumuna göre ayrılır', () => {
        const r = run();
        expect(r.added.map(x => [x.key, x.rc, x.recent, x.assignee])).toEqual([['ABC-9', 'RC4', true, DEV], ['ABC-10', null, true, '']]);
        expect(r.tests.testing.map(x => x.key)).toEqual(['ABC-2']);
        expect(r.tests.closed.map(x => x.key)).toEqual(['ABC-1']);
        const t9 = r.project.tasks.find(x => x.jiraId === 'ABC-9')!;
        expect(t9).toMatchObject({ resourceName: DEV, labels: ['RC4'], version: 4, includeInSprints: true });
        expect(r.project.rcPlan!.tasks['ABC-9']).toMatchObject({ type: 'Hata', source: 'Jira filtresi: test-filtresi' });
        expect(r.project.rcPlan!.loads.some(l => l.ref === 'ABC-9' && l.week === 'RC4' && l.person === DEV)).toBe(true);
    });

    it('takvim bu haftaya geçer: sarkan RC3→RC4, testteki iş devretmez, yeni kayıt RC4 hücresinde', () => {
        const r = run();
        const cal = weeklyCalendar(buildGibModel(r.project, { today: TODAY }));
        const row = cal.teams.flatMap(t => t.rows).find(x => x.person === DEV)!;
        const cell = (w: string) => row.cells.find(c => c.week === w)!.lines.map(l => l[0]).join('\n');
        expect(cell('RC3')).toMatch(/→ ABC-3/);
        expect(cell('RC4')).toMatch(/• ABC-3/);
        expect(cell('RC4')).toMatch(/• ABC-9/);
        expect(cell('RC3')).toMatch(/✓ ABC-2 .* · testte/);
        expect(cell('RC4')).not.toMatch(/ABC-2/);
        expect(cell('RC5')).toMatch(/• ABC-4/);
    });

    it('ikinci geçişte varsayılan sarkma "planı değişti" sayılmaz; yeni etiket yoksa tekrar sarkma olmaz', () => {
        const first = run().project;
        const again = run(first);
        // aynı hafta yeniden: uygulanmış geçiş değişiklik üretmez
        expect(again.replanned.map(i => i.key)).toEqual([]);
        expect(again.spilled.map(i => i.key)).toEqual([]);
        expect(again.items.find(i => i.key === 'ABC-3')!.change).toBe('same');
        expect(again.items.find(i => i.key === 'ABC-6')!.change).toBe('same');
        // bir hafta sonra (RC4 → RC5) kayıt hâlâ açıksa bu haftaya devreder
        const next = run(first, new Date(2026, 11, 14, 10));
        expect(next.from).toBe('RC4');
        expect(next.stale.map(i => i.key)).toEqual(expect.arrayContaining(['ABC-6']));
        expect(next.replanned.map(i => i.key)).not.toContain('ABC-6');
    });
});
