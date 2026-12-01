import { describe, expect, it } from 'vitest';
import projectFx from '../../tests/fixtures/gib/project-v79.json';
import wsFx from '../../tests/fixtures/gib/workspace-v7.json';
import importFx from '../../tests/fixtures/gib/import-gib-plan-20261201.json';
import type { Leave, Person, Project, Task } from '../../types';
import { TaskStatus } from '../../types';
import { normalizeWorkspace, WORKSPACE_SCHEMA_VERSION } from '../workspace';
import { buildProjectCalendar } from './projectCalendar';
import { buildPlanBoard } from './planBoard';
import { rcWeeksOf } from './rcWeeks';
import { applyPlanChanges } from './planOptimizer';
import { applyJiraSync } from './jiraSync';
import { lockTasks } from './planLock';
import type { JiraIssueRecord } from '../integrations';

const load = () => normalizeWorkspace({ projects: [projectFx.project as unknown as Project], ...(wsFx.core as object) });
const byKey = (p: Project, k: string) => p.tasks.find(t => t.jiraId === k)!;

describe('GİB v79 + çalışma alanı v7 uygulamanın yükleyicisiyle', () => {
    it('şema geçişi hatasız; 226 görev, RC1–RC6 takvimi', () => {
        const ws = load();
        expect(ws.schemaVersion).toBe(WORKSPACE_SCHEMA_VERSION);
        const p = ws.projects[0];
        expect(p.tasks).toHaveLength(226);
        expect([...rcWeeksOf(p).keys()]).toEqual(['RC1', 'RC2', 'RC3', 'RC4', 'RC5', 'RC6']);
        expect(ws.leaves).toHaveLength(1);
    });
    it('RC etiketi + sprintSpan → version (bitişten geriye)', () => {
        const p = load().projects[0];
        const t = byKey(p, 'MPS-6686'); // RC6, 4 hafta → RC3–RC6
        expect([t.version, t.sprintSpan]).toEqual([3, 4]);
        const s = byKey(p, 'MPS-6648'); // RC5, 4 hafta → RC2–RC5
        expect([s.version, s.sprintSpan]).toEqual([2, 4]);
        const one = byKey(p, 'MPS-6383'); // RC3, tek hafta (v79'da version 1 idi)
        expect([one.version, one.sprintSpan]).toEqual([3, undefined]);
        const akt = p.tasks.find(x => x.id === 'akt-test-faaliyetlerine-destek-ve-destek-eki-vedat-gokoglu')!; // RC6, 3 hafta
        expect([akt.version, akt.sprintSpan]).toEqual([4, 3]);
        // etiketsiz kayıtlar olduğu gibi
        expect(byKey(p, 'MPS-6670').version).toBe((projectFx.project.tasks as Task[]).find(x => x.jiraId === 'MPS-6670')!.version);
    });
    it('Gantt, sürüm panosu ve takvim hesapları hatasız', () => {
        const ws = load();
        const p = ws.projects[0];
        const cal = buildProjectCalendar({ project: p, people: ws.people as Person[], leaves: (ws.leaves || []) as Leave[], today: new Date(2026, 10, 30) });
        expect(cal.sprints.length).toBeGreaterThanOrEqual(6);
        expect(cal.groups.length).toBeGreaterThan(0);
        for (const plan of p.releasePlans || []) expect(() => buildPlanBoard(p, plan, new Date(2026, 10, 30), { people: ws.people, leaves: ws.leaves })).not.toThrow();
    });
    it('takvimde sprint değişince RC etiketi yeni bitişe taşınır', () => {
        const p = load().projects[0];
        const t = byKey(p, 'MPS-6383');
        const next = applyPlanChanges(p, [{ taskId: t.id, from: 3, to: 4, reason: 'takvim' }]);
        expect(byKey(next, 'MPS-6383').labels).toEqual(expect.arrayContaining(['RC4', 'imap']));
        expect(byKey(next, 'MPS-6383').labels).not.toContain('RC3');
    });
    it('plan kilidi: Jira eşitlemesi RC etiketini, sorumluyu ve eforu ezmez, farkı işaretler', () => {
        const p = load().projects[0];
        const keys = [...Object.keys(importFx.P), ...importFx.N.map(n => n.id)];
        const tasks = lockTasks(p.tasks, keys, undefined, 'import:gib-plan:20261201', '2026-12-01T00:00:00Z');
        expect(tasks.filter(t => t.planLock).length).toBe(164);
        const t = tasks.find(x => x.jiraId === 'MPS-6686')!;
        const issue: JiraIssueRecord = { key: 'MPS-6686', summary: t.name, description: '', status: 'Open', statusCategory: 'new', issueType: 'Task', priority: 'Medium', assignee: 'Umur KAYALI',
            labels: ['RC4'], components: ['EMS'], fixVersions: [], blockedBy: [], transitions: [], created: '2026-11-01T00:00:00Z', resolved: null,
            originalEstimateSeconds: 30 * 8 * 3600, remainingEstimateSeconds: 30 * 8 * 3600, timeSpentSeconds: null, storyPoints: null };
        const r = applyJiraSync(tasks, [issue], { defaultUnit: 'EMS' } as never, false);
        const after = r.tasks.find(x => x.jiraId === 'MPS-6686')!;
        expect(after.labels).toEqual(t.labels);
        expect(after.resourceName).toBe('Berat DALSUNA');
        expect(after.time).toEqual(t.time);
        expect(after.jiraPlanDiff?.labels?.jira).toBe('RC4');
        expect(after.jiraPlanDiff?.resourceName?.jira).toBe('Umur KAYALI');
        expect(r.planDiffKeys?.[0]).toMatch(/^MPS-6686: /);
        // kilitsiz kayıt Jira'yı alır
        const free = applyJiraSync(p.tasks, [issue], { defaultUnit: 'EMS' } as never, false).tasks.find(x => x.jiraId === 'MPS-6686')!;
        expect(free.resourceName).toBe('Umur KAYALI');
        expect(free.status).toBe(TaskStatus.ToDo);
    });
});

describe('GİB kapasite: paralel test ayrı test ekibinde', () => {
    it('1 haftalık sprint + 5 gün paralel test + testUnit → geliştirici kapasitesi 0 değil', async () => {
        const { capacityModel } = await import('./capacity');
        const { buildSprintWindows } = await import('../taskToAllocation');
        const { unitCapacities } = await import('../timelinePlan');
        const p = load().projects[0];
        const w = buildSprintWindows(p, 4)[3]; // RC4
        const cap = capacityModel({ project: p })(w, 'Berat DALSUNA');
        expect(cap.full).toBe(5);
        expect(unitCapacities(p).get('EMS')).toBeGreaterThan(30);
        // test ekibi tanımlı değilse eski davranış (test günleri düşülür)
        const q = { ...p, settings: { ...p.settings, planRules: { ...p.settings.planRules!, testUnit: '' } } };
        expect(capacityModel({ project: q })(w, 'Berat DALSUNA').full).toBe(0);
    });
});
