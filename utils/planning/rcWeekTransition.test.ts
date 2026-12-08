import { describe, expect, it } from 'vitest';
import type { Project, Task } from '../../types';
import type { JiraIssueRecord } from '../integrations';
import { buildPocPlanModel } from '../export/pocPlan/model';
import { weeklyCalendar } from '../export/pocPlan/calendar';
import { createProject } from '../workspace';
import { issueToTask } from './jiraImport';
import { alignRcVersions } from './rcPlan';
import type { RcPlan } from './rcPlanStore';
import { analyzeWeek, finishWeek, finishWeeks, jiraWorkState, makeDecision, MODEL_PLAN_SOURCE, rcPlanFromModel, transitionWeeks, weekOverdue, weekReportMarkdown } from './rcWeekTransition';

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

const input = (p: Project, now: Date, weeks?: { from: string; to: string }) => ({
    project: p, model: buildPocPlanModel(p, { today: now }), ...weeks,
    records: jira().filter(r => !filter().some(f => f.key === r.key)), filterRecords: filter(), filterName: 'test-filtresi', now, by: 'PY',
});
const run = (p = project(), now = TODAY, opts = {}, weeks?: { from: string; to: string }) => {
    const i = input(p, now, weeks);
    return finishWeek(i, analyzeWeek(i), opts);
};
const keys = (l: { key: string }[]) => l.map(i => i.key);

describe('RC planı · haftayı bitir', () => {
    it('Jira durumu: Closed tamamlandı, Testing test sürüyor, Resolved test bekliyor', () => {
        expect(jiraWorkState({ status: 'Closed', statusCategory: 'done' })).toBe('closed');
        expect(jiraWorkState({ status: 'TESTING', statusCategory: 'indeterminate' })).toBe('testing');
        expect(jiraWorkState({ status: 'Resolved', statusCategory: 'done' })).toBe('resolved');
        expect(jiraWorkState({ status: 'Done', statusCategory: 'done' })).toBe('closed');
        expect(jiraWorkState({ status: 'In Progress', statusCategory: 'indeterminate' })).toBe('open');
        expect(jiraWorkState({ status: 'KAPATILDI', statusCategory: 'done' })).toBe('closed');
    });

    it('bitirilecek hafta: ilk kullanımda bugünden önceki hafta, sonra başlatılan hafta', () => {
        const m = buildPocPlanModel(project(), { today: TODAY });
        expect(transitionWeeks(m)).toEqual({ from: 'RC3', to: 'RC4' });
        expect(finishWeeks(undefined, m, TODAY)).toEqual({ from: 'RC3', to: 'RC4' });
        expect(finishWeeks({ activeWeek: 'RC4' }, m, new Date(2026, 11, 16))).toEqual({ from: 'RC4', to: 'RC5' });
        expect(weekOverdue({ activeWeek: 'RC4' }, m, new Date(2026, 11, 9))).toBe(false);
        expect(weekOverdue({ activeWeek: 'RC4' }, m, new Date(2026, 11, 15))).toBe(true);
        expect(finishWeeks(undefined, m, new Date(2026, 10, 17))).toBeNull();
    });

    it('etiketlere ve duruma göre varsayılan kararlar', () => {
        const a = analyzeWeek(input(project(), TODAY));
        const d = (k: string) => a.items.find(i => i.key === k)!;
        expect(d('ABC-1').decision).toEqual({ outcome: 'closed' });
        expect(d('ABC-2').decision).toEqual({ outcome: 'testing' });
        expect(d('ABC-8').decision).toEqual({ outcome: 'resolved' });
        // RC3 duruyor + RC4 eklendi; RC3 duruyor + başka etiket eklendi → sarktı, devrediyor
        expect([d('ABC-3').change, d('ABC-3').decision]).toEqual(['spilled', { outcome: 'carry', startRc: 'RC3', rc: 'RC4' }]);
        expect([d('ABC-6').change, d('ABC-6').addedLabels, d('ABC-6').decision.rc]).toEqual(['spilled', ['devam-ediyor'], 'RC4']);
        // RC3 yerine RC5 → planlama değişti
        expect([d('ABC-4').change, d('ABC-4').decision]).toEqual(['replanned', { outcome: 'replan', startRc: 'RC5', rc: 'RC5' }]);
        // yalnız RC3, açık → etiketi güncellenmemiş, yeni haftaya devreder
        expect([d('ABC-5').change, d('ABC-5').decision]).toEqual(['stale', { outcome: 'carry', startRc: 'RC3', rc: 'RC4' }]);
        expect(d('ABC-7').decision).toEqual({ outcome: 'keep' });
        expect(keys(a.added)).toEqual(['ABC-9', 'ABC-10']);
    });

    it('uygulanınca: RC etiketi, yayılım, durum; plan kilidi korunur; yeni hafta başlar', () => {
        const r = run();
        const t = (k: string) => r.project.tasks.find(x => x.jiraId === k)!;
        expect(t('ABC-3')).toMatchObject({ labels: ['RC3', 'RC4'], sprintSpan: 2, version: 3, status: 'InProgress', jiraStatus: 'In Progress' });
        expect(t('ABC-6').labels).toEqual(['RC3', 'RC4']);
        expect(t('ABC-5')).toMatchObject({ labels: ['RC3', 'RC4'], sprintSpan: 2 });
        expect(t('ABC-4')).toMatchObject({ labels: ['RC5'], version: 5 });
        expect(t('ABC-4').sprintSpan).toBeUndefined();
        expect(t('ABC-1')).toMatchObject({ status: 'Done', jiraStatus: 'Closed' });
        expect(t('ABC-3').planLock).toMatchObject({ labels: true, source: 'hafta-bitir:RC3-RC4' });
        expect(t('ABC-3').planLock?.status).toBeUndefined();
        const plan = r.project.rcPlan!;
        expect(plan.activeWeek).toBe('RC4');
        expect(plan.spills).toEqual({ 'ABC-5': 'RC4', 'ABC-6': 'RC4' });
        expect(plan.tasks['ABC-2']).toMatchObject({ status: 'Testte', jiraStatus: 'Testing', jiraRc: 'RC3' });
        expect(plan.transitions![0]).toMatchObject({ from: 'RC3', to: 'RC4', by: 'PY', counts: { closed: 1, testing: 1, resolved: 1, carried: 3, replanned: 1, pool: 0, added: 2, edited: 0 } });
        expect(buildPocPlanModel(r.project, { today: new Date(2026, 11, 16) }).cur).toBe('RC4'); // takvim başlatılan haftada kalır
    });

    it('yük: kapananın sonraki yükü silinir, devreden ve planı değişenin kalanı yeni haftalarına', () => {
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

    it('elle düzeltme: karar Jira\'dan farklıysa durum kilitlenir, yeni kayıt dışarıda bırakılabilir', () => {
        const a = analyzeWeek(input(project(), TODAY));
        const item = (k: string) => a.items.find(i => i.key === k)!;
        const decisions = {
            'ABC-5': makeDecision(item('ABC-5'), 'closed'),             // Jira'da açık ama tamamlandı
            'ABC-3': makeDecision(item('ABC-3'), 'carry', 'RC5'),       // RC5'e kadar sürecek
            'ABC-7': makeDecision(item('ABC-7'), 'pool'),               // Havuz'a
        };
        expect(decisions['ABC-3']).toEqual({ outcome: 'carry', startRc: 'RC3', rc: 'RC5' });
        const r = finishWeek(input(project(), TODAY), a, { decisions, exclude: ['ABC-10'], note: 'Kurulum gecikti.' });
        const t = (k: string) => r.project.tasks.find(x => x.jiraId === k);
        expect(t('ABC-5')).toMatchObject({ status: 'Done', jiraStatus: 'Closed', planLock: { status: true } });
        expect(r.project.rcPlan!.tasks['ABC-5']).toMatchObject({ status: 'Tamamlandı', jiraStatus: 'Closed' });
        expect(t('ABC-3')).toMatchObject({ labels: ['RC3', 'RC4', 'RC5'], sprintSpan: 3 });
        expect(t('ABC-7')).toMatchObject({ labels: [], version: 0 });
        expect(t('ABC-10')).toBeUndefined();
        expect(r.report).toMatchObject({ week: 'RC3', next: 'RC4', edited: 3, note: 'Kurulum gecikti.' });
        expect(keys(r.report.groups.closed)).toEqual(['ABC-1', 'ABC-5']);
        expect(keys(r.report.groups.pool)).toEqual(['ABC-7']);
        expect(keys(r.report.added)).toEqual(['ABC-9']);
        const loads = r.project.rcPlan!.loads;
        expect(loads.filter(l => l.ref === 'ABC-3' && l.week !== 'RC3').map(l => [l.week, l.days])).toEqual([['RC4', 1], ['RC5', 1]]);
        expect(loads.some(l => l.ref === 'ABC-7' && l.week === 'RC4')).toBe(false);
    });

    it('rapor: gruplar, yeni kayıtlar, yeni haftanın yükü ve Markdown metni', () => {
        const r = run();
        expect(r.report.planned).toBe(7);
        expect(keys(r.report.groups.carried)).toEqual(['ABC-3', 'ABC-5', 'ABC-6']);
        expect(r.report.groups.carried.find(x => x.key === 'ABC-6')!.note).toBe('yeni etiket: devam-ediyor');
        expect(r.report.tests).toEqual({ testing: 1, closed: 1, resolved: 0, open: 0 });
        expect(r.report.nextLoad[0]).toMatchObject({ person: DEV, cap: 5 });
        expect(r.project.rcPlan!.reports!.map(x => x.week)).toEqual(['RC3']);
        const md = weekReportMarkdown(r.report, 'Deneme');
        expect(md).toMatch(/^# Deneme · RC3 haftası raporu/);
        expect(md).toMatch(/## Yeni haftaya devredenler \(3\)/);
        expect(md).toMatch(/\| ABC-3 \| ABC-3 özeti \| Geliştirici A \| RC3–RC4 \| In Progress \|/);
    });

    it('test filtresi: planda olmayan kayıt eklenir, sorumlu Jira kullanıcısından eşlenir', () => {
        const r = run();
        expect(r.added.map(x => [x.key, x.rc, x.recent, x.assignee])).toEqual([['ABC-9', 'RC4', true, DEV], ['ABC-10', null, true, '']]);
        expect(keys(r.tests.testing)).toEqual(['ABC-2']);
        expect(keys(r.tests.closed)).toEqual(['ABC-1']);
        const t9 = r.project.tasks.find(x => x.jiraId === 'ABC-9')!;
        expect(t9).toMatchObject({ resourceName: DEV, labels: ['RC4'], version: 4, includeInSprints: true });
        expect(r.project.rcPlan!.tasks['ABC-9']).toMatchObject({ type: 'Hata', source: 'Jira filtresi: test-filtresi' });
        expect(r.project.rcPlan!.loads.some(l => l.ref === 'ABC-9' && l.week === 'RC4' && l.person === DEV)).toBe(true);
    });

    it('takvim yeni haftaya geçer: devreden RC3→RC4, testteki iş devretmez, yeni kayıt RC4 hücresinde', () => {
        const r = run();
        const cal = weeklyCalendar(buildPocPlanModel(r.project, { today: TODAY }));
        const row = cal.teams.flatMap(t => t.rows).find(x => x.person === DEV)!;
        const cell = (w: string) => row.cells.find(c => c.week === w)!.lines.map(l => l[0]).join('\n');
        expect(cell('RC3')).toMatch(/→ ABC-3/);
        expect(cell('RC4')).toMatch(/• ABC-3/);
        expect(cell('RC4')).toMatch(/• ABC-9/);
        expect(cell('RC3')).toMatch(/✓ ABC-2 .* · testte/);
        expect(cell('RC4')).not.toMatch(/ABC-2/);
        expect(cell('RC5')).toMatch(/• ABC-4/);
    });

    it('aynı hafta yeniden çalışınca değişiklik yok; sonraki hafta varsayılan sarkma "planı değişti" sayılmaz', () => {
        const first = run().project;
        const again = analyzeWeek(input(first, TODAY, { from: 'RC3', to: 'RC4' }));
        expect(again.items.filter(i => i.decision.outcome === 'replan')).toEqual([]);
        expect(again.items.find(i => i.key === 'ABC-3')!.change).toBe('same');
        expect(again.items.find(i => i.key === 'ABC-6')!.change).toBe('same');
        // RC4 bitirilirken kayıtlar hâlâ açıksa (Jira'da yalnız RC3) RC5'e devreder
        const next = analyzeWeek(input(first, new Date(2026, 11, 14, 10), { from: 'RC4', to: 'RC5' }));
        const d = (k: string) => next.items.find(i => i.key === k)!;
        expect([d('ABC-6').change, d('ABC-6').decision]).toEqual(['stale', { outcome: 'carry', startRc: 'RC3', rc: 'RC5' }]);
        expect(d('ABC-5').decision.outcome).toBe('carry');
    });

    it('plan Excel\'i olmadan: plan ekrandaki takvimden kurulur ve hafta bitirilir', () => {
        const bare: Project = { ...project(), rcPlan: undefined };
        const model = buildPocPlanModel(bare, { today: TODAY });
        expect(finishWeeks(undefined, model, TODAY)).toEqual({ from: 'RC3', to: 'RC4' });
        const plan = rcPlanFromModel(model, '2026-12-07T08:00:00.000Z');
        expect(plan.source).toBe(MODEL_PLAN_SOURCE);
        expect(Object.keys(plan.tasks)).toEqual(expect.arrayContaining(['ABC-1', 'ABC-3', 'ABC-7']));
        expect(plan.people.map(x => x.name)).toContain(DEV);
        expect(plan.loads.length).toBe(model.load.length);
        // plan kurulunca takvim aynı kalır
        const p: Project = { ...bare, rcPlan: plan };
        const same = buildPocPlanModel(p, { today: TODAY });
        expect(same.tasks.map(t => [t.key, t.startRc, t.rc])).toEqual(model.tasks.map(t => [t.key, t.startRc, t.rc]));
        expect(same.load.length).toBe(model.load.length);
        expect(same.tasks.map(t => [t.status, t.done])).toEqual(model.tasks.map(t => [t.status, t.done]));

        const i = { ...input(p, TODAY), model };
        const a = analyzeWeek(i);
        const out = (k: string) => a.items.find(x => x.key === k)!.decision.outcome;
        expect(['ABC-1', 'ABC-2', 'ABC-3', 'ABC-4'].map(out)).toEqual(['closed', 'testing', 'carry', 'replan']);
        const r = finishWeek(i, a);
        expect(r.project.rcPlan!.activeWeek).toBe('RC4');
        expect(r.project.rcPlan!.source).toBe(MODEL_PLAN_SOURCE);
        expect([r.report.week, r.report.next]).toEqual(['RC3', 'RC4']);
        expect(buildPocPlanModel(r.project, { today: TODAY }).cur).toBe('RC4');
    });
});
