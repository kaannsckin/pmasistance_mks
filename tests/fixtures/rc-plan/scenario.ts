import type { Person, Task } from '../../../types';
import { TaskStatus } from '../../../types';
import { createProject, defaultProjectSettings, normalizeWorkspace } from '../../../utils/workspace';

export const PROJECT_ID = 'prj-demo-project';
export const MANAGER_ID = 'demo-manager';
export const PLAN_DAY = new Date(2030, 1, 18);
export const DEVELOPER = 'Örnek Geliştirici';
export const TESTER = 'Örnek Testçi';

const people: Person[] = [
    { id: MANAGER_ID, firstName: 'Örnek', lastName: 'Geliştirici', email: 'developer@example.org', departmentCode: 'DEMO', availableAA: 1, roles: [] },
    { id: 'demo-tester', firstName: 'Örnek', lastName: 'Testçi', departmentCode: 'TEST', availableAA: 1, roles: [] },
];

const task = (number: number, extra: Partial<Task>): Task => ({
    id: `demo-task-${number}`, jiraId: `DEMO-${number}`, name: `Örnek iş ${number}`, availability: true,
    priority: 'Medium', version: 1, predecessor: null, unit: 'Geliştirme', resourceName: DEVELOPER,
    time: { best: 5, avg: 5, worst: 5 }, notes: '', status: TaskStatus.InProgress, ...extra,
});

export const demoWorkspace = () => normalizeWorkspace({
    schemaVersion: 7, people,
    leaves: [{ id: 'demo-leave', personId: 'demo-tester', year: 2030, month: 2, aa: 0.25, reason: 'İzin (RC4)' }],
    projects: [createProject('Örnek Plan', {
        id: PROJECT_ID, pmPersonId: MANAGER_ID, jiraProjectKey: 'DEMO',
        settings: { ...defaultProjectSettings(), projectStartDate: '2030-02-04', sprintDuration: 1, globalTestDays: 5, parallelTest: true,
            sprintNames: { 1: 'RC1', 2: 'RC2', 3: 'RC3', 4: 'RC4', 5: 'RC5', 6: 'RC6' }, planRules: { testUnit: 'Test' } },
        resources: [
            { id: 'demo-dev', name: DEVELOPER, participation: 100, unit: 'Geliştirme', title: 'Geliştirici' },
            { id: 'demo-test', name: TESTER, participation: 100, unit: 'Test', title: 'Testçi' },
        ],
        tasks: [
            task(1, { labels: ['RC6', 'ornek-faz'], sprintSpan: 4, time: { best: 20, avg: 20, worst: 20 } }),
            task(2, { labels: ['RC3'], status: TaskStatus.Done, jiraStatus: 'Closed' }),
            task(3, { labels: ['RC5'], sprintSpan: 4 }),
        ],
    })],
});
