import { describe, expect, it } from 'vitest';
import { normalizeWorkspace } from '../../workspace';
import projectFx from '../../../tests/fixtures/gib/project-v79.json';
import wsFx from '../../../tests/fixtures/gib/workspace-v7.json';
import type { Leave, Person, Project } from '../../../types';
import { buildGibModel, currentPocScore, loadMatrix } from './model';

const load = () => {
    const ws = normalizeWorkspace({ projects: [projectFx.project as unknown as Project], ...(wsFx.core as object) });
    const project = ws.projects[0];
    return { project, model: buildGibModel(project, { today: new Date(2026, 10, 30), people: ws.people as Person[], leaves: (ws.leaves || []) as Leave[] }) };
};

describe('GİB Aralık modeli (v79)', () => {
    it('güncel PoC skoru ≈ %55,7', () => {
        const { model } = load();
        expect(currentPocScore(model)).toBeCloseTo(0.557, 2);
    });
    it('Berat RC3–RC5 doluluğu ≈ %391', () => {
        const { model } = load();
        const m = loadMatrix(model);
        const p = 'Berat DALSUNA';
        const l = ['RC3', 'RC4', 'RC5'].reduce((s, w) => s + m.load(p, w), 0);
        const c = ['RC3', 'RC4', 'RC5'].reduce((s, w) => s + m.cap(p, w), 0);
        expect(l / c).toBeCloseTo(3.91, 1);
    });
    it('İlker BALTACI RC4 izinli, final test haftası %80', () => {
        const { model } = load();
        expect(model.avail.get('İlker BALTACI|RC4')).toBe(0);
        expect(model.weeks.find(w => w.code === 'TEST')!.factor).toBe(0.8);
        expect(model.cur).toBe('RC3');
    });
});
