import { describe, expect, it } from 'vitest';
import type { Project } from '../../types';
import { pocPlanTemplateApplicable } from '../export/pocPlan/download';
import { suggestRcNames } from './rcNaming';

// Üç haftalık sprint, 4 gün ardışık test: Sprint 13 17 Kas – 7 Ara (test 8–11 Ara), Sprint 14 14 Ara – 1 Oca
const project = (sprintNames: Record<number, string> = {}) => ({
    settings: { projectStartDate: '2026-01-01', sprintDuration: 3, globalTestDays: 4, sprintNames },
} as unknown as Project);

describe('RC adı önerisi (UI-AKS-03)', () => {
    it('geliştirmesi süren sprintten başlar', () => {
        const s = suggestRcNames(project(), new Date(2026, 10, 25), 3);
        expect(s.map(x => [x.version, x.name])).toEqual([[13, 'RC1'], [14, 'RC2'], [15, 'RC3']]);
    });
    it('sprintin test haftasındaysa sonraki sprintten başlar (proje takvimiyle aynı)', () => {
        expect(suggestRcNames(project(), new Date(2026, 11, 9), 2).map(x => x.version)).toEqual([14, 15]);
    });
    it('şimdiki adı söyler; önerilen adlar RC planını açar', () => {
        const s = suggestRcNames(project({ 14: 'Kış sürümü' }), new Date(2026, 11, 9), 2);
        expect(s[0]).toMatchObject({ version: 14, name: 'RC1', previous: 'Kış sürümü' });
        const names = Object.fromEntries(s.map(x => [x.version, x.name]));
        expect(pocPlanTemplateApplicable(project())).toBe(false);
        expect(pocPlanTemplateApplicable(project(names))).toBe(true);
    });
    it('adet 1–12 arasına sıkıştırılır', () => {
        expect(suggestRcNames(project(), new Date(2026, 11, 9), 0)).toHaveLength(1);
        expect(suggestRcNames(project(), new Date(2026, 11, 9), 40)).toHaveLength(12);
    });
});
