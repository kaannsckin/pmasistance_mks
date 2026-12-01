import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { readFileSync } from 'fs';
import projectFx from '../../../tests/fixtures/gib/project-v79.json';
import wsFx from '../../../tests/fixtures/gib/workspace-v7.json';
import type { Person, Project } from '../../../types';
import { normalizeWorkspace } from '../../workspace';
import { lastPlannedSprint } from '../../timelinePlan';
import { planGibImport, readGibPlanWorkbook } from './importPlan';

export const loadFinal = async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(readFileSync('tests/fixtures/gib/plan-final-2026-12-01.xlsx') as unknown as ArrayBuffer);
    return readGibPlanWorkbook(wb);
};
export const importedProject = async () => {
    const ws = normalizeWorkspace({ projects: [projectFx.project as unknown as Project], ...(wsFx.core as object) });
    const parsed = await loadFinal();
    // fixture'da e-postalar çıkarıldı; PY'nin Jira kullanıcısı eşlemesi için yerel e-posta
    const people = (ws.people as Person[]).map(p => p.id === 'person-mwna7x6e-sgrpa8' ? { ...p, email: 'murat.seckin@ornek.local' } : p);
    return { ws, parsed, r: planGibImport(ws.projects[0], people, parsed, { source: 'GIB-Aralik-plani-final-2026-12-01_3.xlsx', now: new Date('2026-12-01T08:00:00Z') }) };
};

describe('GİB plan Excel içe aktarma (final 01.12)', () => {
    it('Excel okunur: 210 görev, 23 kişi, yük, 238 PoC kalemi', async () => {
        const p = await loadFinal();
        expect(p.tasks).toHaveLength(210);
        expect(p.people).toHaveLength(23);
        expect(p.loads.length).toBe(214);
        expect(p.poc).toHaveLength(238);
        expect(p.target).toBeCloseTo(0.872);
        expect(p.people.find(x => x.name === 'Tulay AVAN')!.availability).toEqual({ RC3: 0.6, RC4: 0.6 });
    });
    it('fark: 9 yeni görev, 5 yeni kaynak (3 yeni kişi + DSS), Murat → uygulamadaki kaynak adı', async () => {
        const { r } = await importedProject();
        expect(r.added.sort()).toEqual(['MPS-5851', 'MPS-6829', 'MPS-6830', 'MPS-6834', 'MPS-6865', 'MPS-6871', 'MPS-6872', 'MPS-6873', 'MPS-6879']);
        expect(r.newPeople.sort()).toEqual(['Asiye BOZKURT', 'Erdem NAYİN', 'Hakan ADALİ', 'Sedat ÇİFTÇİ', 'Zeynep YEDİYILDIZ']);
        expect(r.aliases['Murat SEÇKİN']).toBe('mkss s');
        const t = (k: string) => r.project.tasks.find(x => x.jiraId === k)!;
        expect(t('MPS-6692').labels).toContain('RC6');
        expect(t('MPS-6621').includeInSprints).toBe(false);
        expect(t('MPS-6586').resourceName).toBe('Yasin KAYA');
        expect(t('MPS-6686').planLock?.labels).toBe(true);
        // Sprint 7 hayaleti yok: son planlı sprint RC6
        expect(lastPlannedSprint(r.project)).toBe(6);
        expect(r.project.rcPlan!.loads.filter(l => l.person === 'mkss s').length).toBeGreaterThan(0);
        expect(r.warnings).toEqual(expect.arrayContaining([expect.stringMatching(/MPS-6876: RC "Open"/)]));
    });
});

describe('İçe aktarılan planla model (final 01.12 değerleri)', () => {
    it('Kişi yükü ve PoC skoru Excel ile aynı', async () => {
        const { buildGibModel, currentPocScore, loadMatrix } = await import('./model');
        const { ws, r } = await importedProject();
        const m = buildGibModel(r.project, { today: new Date(2026, 10, 30), people: ws.people, leaves: ws.leaves || [] });
        const lm = loadMatrix(m);
        expect(['RC3', 'RC4', 'RC5', 'RC6'].map(w => lm.load('Berat DALSUNA', w))).toEqual([5.95, 7.5, 7.5, 5.1]);
        expect(['RC3', 'RC4', 'RC5', 'RC6'].map(w => lm.load('Salih OKUR', w))).toEqual([2.1, 8, 15, 10]);
        expect(lm.cap('Tulay AVAN', 'RC3')).toBe(3);
        expect(lm.cap('İlker BALTACI', 'RC4')).toBe(0);
        expect(currentPocScore(m)).toBeCloseTo(0.5605, 3);
        expect(m.tasks).toHaveLength(210);
    });
});
