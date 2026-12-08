import { describe, expect, it } from 'vitest';
import { DEVELOPER, PLAN_DAY, demoWorkspace } from '../../tests/fixtures/rc-plan/scenario';
import { TaskStatus } from '../../types';
import { WORKSPACE_SCHEMA_VERSION } from '../workspace';
import { buildProjectCalendar } from './projectCalendar';
import { rcWeeksOf } from './rcWeeks';
import { applyPlanChanges } from './planOptimizer';
import { applyJiraSync } from './jiraSync';
import { lockTasks } from './planLock';
import type { JiraIssueRecord } from '../integrations';
import { capacityModel } from './capacity';
import { buildSprintWindows } from '../taskToAllocation';

describe('Eski çalışma alanı sürümünde RC planı', () => {
    it('şema geçişinde RC etiketleri sprint başlangıcı ve süresiyle hizalanır', () => {
        const ws = demoWorkspace();
        const project = ws.projects[0];
        expect(ws.schemaVersion).toBe(WORKSPACE_SCHEMA_VERSION);
        expect([...rcWeeksOf(project).keys()]).toEqual(['RC1', 'RC2', 'RC3', 'RC4', 'RC5', 'RC6']);
        expect(project.tasks.map(t => [t.version, t.sprintSpan])).toEqual([[3, 4], [3, undefined], [2, 4]]);
        expect(ws.leaves).toHaveLength(1);
        const calendar = buildProjectCalendar({ project, people: ws.people!, leaves: ws.leaves || [], today: PLAN_DAY });
        expect(calendar.sprints).toHaveLength(6);
        expect(calendar.groups.length).toBeGreaterThan(0);
    });

    it('takvimde sprint değişince RC etiketi yeni bitişe taşınır', () => {
        const project = demoWorkspace().projects[0];
        const next = applyPlanChanges(project, [{ taskId: 'demo-task-2', from: 3, to: 4, reason: 'takvim' }]);
        expect(next.tasks.find(t => t.jiraId === 'DEMO-2')?.labels).toEqual(['RC4']);
    });

    it('plan kilidi Jira eşitlemesinde etiketi, sorumluyu ve eforu korur', () => {
        const project = demoWorkspace().projects[0];
        const locked = lockTasks(project.tasks, ['DEMO-1'], undefined, 'import:ornek', PLAN_DAY.toISOString());
        const issue: JiraIssueRecord = { key: 'DEMO-1', summary: 'Örnek iş 1', description: '', status: 'Open', statusCategory: 'new',
            issueType: 'Task', priority: 'Medium', assignee: 'Başka Örnek', labels: ['RC4'], components: ['Geliştirme'],
            fixVersions: [], blockedBy: [], transitions: [], created: '2030-02-01T00:00:00Z', resolved: null,
            originalEstimateSeconds: 30 * 8 * 3600, remainingEstimateSeconds: 30 * 8 * 3600, timeSpentSeconds: null, storyPoints: null };
        const result = applyJiraSync(locked, [issue], { defaultUnit: 'Geliştirme' } as never, false);
        const after = result.tasks[0];
        expect(after.labels).toEqual(project.tasks[0].labels);
        expect(after.resourceName).toBe(DEVELOPER);
        expect(after.time).toEqual(project.tasks[0].time);
        expect(after.jiraPlanDiff?.labels?.jira).toBe('RC4');
        expect(after.jiraPlanDiff?.resourceName?.jira).toBe('Başka Örnek');
        expect(result.planDiffKeys?.[0]).toMatch(/^DEMO-1: /);
        const free = applyJiraSync(project.tasks, [issue], { defaultUnit: 'Geliştirme' } as never, false).tasks[0];
        expect(free.resourceName).toBe('Başka Örnek');
        expect(free.status).toBe(TaskStatus.ToDo);
    });

    it('paralel test ayrı ekibe verildiğinde geliştirme kapasitesini tüketmez', () => {
        const project = demoWorkspace().projects[0];
        const sprint = buildSprintWindows(project, 4)[3];
        expect(capacityModel({ project })(sprint, DEVELOPER).full).toBe(5);
        const withSharedTest = { ...project, settings: { ...project.settings, planRules: { testUnit: '' } } };
        expect(capacityModel({ project: withSharedTest })(sprint, DEVELOPER).full).toBe(0);
    });
});
