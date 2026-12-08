import { describe, expect, it } from 'vitest';
import type { Project, Task, WorkspaceData } from '../types';
import { canonicalImportId, IMPORT_ID_PREFIX, legacyImportId, LEGACY_PROJECT_LABEL, sameImportId } from './legacyIds';
import { applyPocImport, findImportedProject, parsePocWorkbook, WorkbookMatrices } from './pocFindings';
import { computePocScores, testTaskIds } from './pocProject';
import { findPocKpi, POC_KPI_IDS, withPocKpis } from './pocKpi';
import { packageLabelsOf } from './planning/projectCalendar';
import { createEmptyWorkspace, createProject } from './workspace';

// Eski sürümlerin kaydettiği veri: aktarım kimlikleri eski önekle
const NOW = '2026-11-06T09:00:00.000Z';
const HEAD = ['Test No', 'Başlık', 'Durum', 'Atanan (kişi)', 'Jira / CR No', 'EMS (gün)', 'İstemci (gün)', 'Test (gün)', 'Dizin (gün)'];
const ROWS = [
    ['I-01', 'Parola', 'Geliştirmede', 'Ayşe', 'DEMO-1', 2, 0, 0, 0],
    ['I-02', 'Kilit', '', 'Ayşe', 'DEMO-2', 1, 0, 0, 0],
];
const workbook = (rows: unknown[][]): WorkbookMatrices => ({
    'Genel Liste': [HEAD, ...rows],
    'Test Kalemleri': [['Test No', 'Önem', 'Ağırlık', 'PoC Sonucu'], ['I-01', 'Zorunlu', 3, 'Karşılanmadı'], ['I-02', 'Zorunlu', 3, 'Kısmen karşılandı']],
    'EMS Çalışması': [['Test No', 'Öncül iş', 'Neyin öncülü (Test No)'], ['I-01', 'Önce parola', 'I-02']],
});

/** Projeyi eski sürümün yazacağı biçime çevirir (görev, öncül ve gösterge kimlikleri eski önekli) */
const asLegacy = (p: Project): Project => ({
    ...p,
    tasks: p.tasks.map(t => ({ ...t, id: legacyImportId(t.id), predecessor: t.predecessor ? legacyImportId(t.predecessor) : t.predecessor })),
    kpis: (p.kpis || []).map(k => ({ ...k, id: legacyImportId(k.id) })),
});

const legacyWorkspace = (): { ws: WorkspaceData; project: Project } => {
    const first = applyPocImport(createEmptyWorkspace(), parsePocWorkbook(workbook(ROWS), { now: NOW }), { projectName: 'Örnek', now: new Date(NOW) });
    const project = asLegacy(first.workspace.projects.find(p => p.id === first.projectId)!);
    return { ws: { ...first.workspace, projects: [project] }, project };
};

describe('eski içe aktarım öneki', () => {
    it('kimlik çevirisi: eski önek bugünküne, bugünkü eskiye; başka kimlikler aynen', () => {
        const old = legacyImportId(`${IMPORT_ID_PREFIX}-I-09`);
        expect(old).not.toBe(`${IMPORT_ID_PREFIX}-I-09`);
        expect(canonicalImportId(old)).toBe(`${IMPORT_ID_PREFIX}-I-09`);
        expect(canonicalImportId(legacyImportId(`${IMPORT_ID_PREFIX}req-toplanti`))).toBe(`${IMPORT_ID_PREFIX}req-toplanti`);
        expect(sameImportId(old, `${IMPORT_ID_PREFIX}-I-09`)).toBe(true);
        expect(canonicalImportId('task-12')).toBe('task-12');
        expect(legacyImportId('jira-demo-1')).toBe('jira-demo-1');
    });

    it('yeni aktarım bugünkü öneki kullanır', () => {
        const pkg = parsePocWorkbook(workbook(ROWS), { now: NOW });
        expect(pkg.tasks.map(t => t.id)).toEqual([`${IMPORT_ID_PREFIX}-I-01`, `${IMPORT_ID_PREFIX}-I-02`]);
    });

    it('yeniden aktarım eski önekli görevlerle eşleşir; kimlikler ve bağlar korunur, yinelenen görev açılmaz', () => {
        const { ws, project } = legacyWorkspace();
        const oldIds = project.tasks.map(t => t.id);
        expect(oldIds.every(id => !id.startsWith(`${IMPORT_ID_PREFIX}-`))).toBe(true);

        const pkg = parsePocWorkbook(workbook([...ROWS.map(r => (r[0] === 'I-01' ? [r[0], 'Parola politikası', ...r.slice(2)] : r)), ['I-03', 'Yeni madde', '', 'Ayşe', 'DEMO-3', 1, 0, 0, 0]]), { now: NOW });
        expect(findImportedProject(ws.projects, pkg)?.id).toBe(project.id);

        const res = applyPocImport(ws, pkg, { projectId: project.id, projectName: 'Örnek', now: new Date(NOW) });
        const after = res.workspace.projects.find(p => p.id === project.id)!;
        expect([res.added, res.updated, res.kept]).toEqual([1, 2, 0]);
        expect(after.tasks.map(t => t.id)).toEqual([...oldIds, `${IMPORT_ID_PREFIX}-I-03`]);
        const byId = new Map<string, Task>(after.tasks.map(t => [t.id, t]));
        expect(byId.get(oldIds[0])!.name).toBe('I-01 · Parola politikası');
        expect(byId.get(oldIds[1])!.predecessor).toBe(oldIds[0]);

        // PoC skoru eski önekli görevleri bulur
        expect(testTaskIds({ testNo: 'I-01' })).toContain(oldIds[0]);
        const scores = computePocScores(after)!;
        const fresh = computePocScores({ ...after, tasks: after.tasks.map(t => ({ ...t, id: canonicalImportId(t.id) })) })!;
        expect(scores.today).toBeCloseTo(fresh.today);
        expect(scores.today).toBeGreaterThan(scores.verified);

        // Eski önekli gösterge yerinde güncellenir, ikinci gösterge açılmaz
        const kpis = (after.kpis || []).filter(k => canonicalImportId(k.id) === POC_KPI_IDS.score);
        expect(kpis).toHaveLength(1);
        expect(kpis[0].id).toBe(legacyImportId(POC_KPI_IDS.score));
        expect(withPocKpis(after, '2026-11-07').kpis!.filter(k => sameImportId(k.id, POC_KPI_IDS.score))).toHaveLength(1);
    });

    it('eski proje etiketi iş paketi sayılmaz', () => {
        const p = createProject('Örnek');
        const t = (labels: string[], i: number): Task => ({
            id: `t${i}`, name: `t${i}`, availability: true, priority: 'Medium', version: 1, predecessor: null, unit: 'EMS', resourceName: 'Ali',
            time: { best: 1, avg: 1, worst: 1 }, jiraId: '', notes: '', status: 'ToDo' as Task['status'], labels,
        });
        p.tasks = [t([LEGACY_PROJECT_LABEL.toUpperCase(), 'smtp'], 0), ...Array.from({ length: 7 }, (_, i) => t([`paket${i}`], i + 1))];
        const { labels } = packageLabelsOf(p);
        expect(labels).toContain('smtp');
        expect(labels.map(l => l.toLowerCase())).not.toContain(LEGACY_PROJECT_LABEL);
    });
});
