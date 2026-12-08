import { describe, expect, it } from 'vitest';
import { DEVELOPER, PLAN_DAY, TESTER, demoWorkspace } from '../../../tests/fixtures/rc-plan/scenario';
import { buildPocPlanModel, currentPocScore, loadMatrix } from './model';

describe('RC plan modeli', () => {
    it('projede plan yoksa başka projeden PoC, kişi veya görev verisi almaz', () => {
        const ws = demoWorkspace();
        const model = buildPocPlanModel(ws.projects[0], { today: PLAN_DAY, people: ws.people, leaves: ws.leaves });
        expect(model.poc).toEqual([]);
        expect(model.target).toBe(0);
        expect(model.tasks.map(t => t.key).sort()).toEqual(['DEMO-1', 'DEMO-2', 'DEMO-3']);
        expect(model.resources.map(x => x[0]).sort()).toEqual([DEVELOPER, TESTER].sort());
        expect(loadMatrix(model).load(DEVELOPER, 'RC3')).toBeGreaterThan(0);
    });

    it('proje planındaki yükü, müsaitliği, hedefi ve PoC skorunu kullanır', () => {
        const ws = demoWorkspace();
        const project = ws.projects[0];
        project.rcPlan = {
            source: 'ornek-plan.xlsx', importedAt: '2030-02-20T00:00:00Z', target: 0.8, testWeekFactor: 0.75,
            people: [{ name: DEVELOPER, team: 'Geliştirme', role: 'Geliştirici', weeklyDays: 5, availability: { RC4: 0 } }],
            loads: [{ person: DEVELOPER, team: 'Geliştirme', week: 'RC3', kind: 'Geliştirme', ref: 'DEMO-2', days: 5 }],
            tests: [], tasks: { 'DEMO-2': { group: 'Örnek faz', status: 'Kapalı', jiraStatus: 'Closed' } },
            poc: [['P-1', 'Örnek', 'Yüksek', 1, '', 'DEMO-2', false, 'Örnek doğrulama']],
        };
        const model = buildPocPlanModel(project, { today: PLAN_DAY });
        const matrix = loadMatrix(model);
        expect(matrix.load(DEVELOPER, 'RC3')).toBe(5);
        expect(matrix.cap(DEVELOPER, 'RC4')).toBe(0);
        expect(model.target).toBe(0.8);
        expect(model.weeks.find(w => w.code === 'TEST')?.factor).toBe(0.75);
        expect(model.tasks.find(t => t.key === 'DEMO-2')?.group).toBe('Örnek faz');
        expect(currentPocScore(model)).toBe(1);
        expect(buildPocPlanModel(demoWorkspace().projects[0], { today: PLAN_DAY }).poc).toEqual([]);
    });
});
