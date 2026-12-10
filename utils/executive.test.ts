import { describe, it, expect } from 'vitest';
import { attentionItems, executiveSummary, portfolioHealth, projectHealth } from './executive';
import { createEmptyWorkspace, createProject } from './workspace';
import { Allocation, Person, Task, TaskStatus, WorkspaceData } from '../types';

const NOW = new Date('2026-07-15T00:00:00Z');
const person = (id: string, availableAA = 1): Person => ({ id, firstName: id, lastName: 'T', departmentCode: 'U310', availableAA, roles: [] });
const overdueTask = (id: string): Task => ({
    id, name: id, availability: true, priority: 'High', version: 1, predecessor: null, unit: '',
    resourceName: '', time: { best: 1, avg: 1, worst: 1 }, jiraId: '', notes: '', status: TaskStatus.ToDo, dueDate: '2026-05-01',
});

const buildWs = (): WorkspaceData => {
    const red = createProject('Kırmızı'); red.id = 'red'; red.rag = 'red';
    red.risks = [{ id: 'r', title: 'Kritik risk', probability: 5, impact: 5, status: 'open', createdAt: '' }]; // skor 25
    red.tasks = [overdueTask('t1')];
    const green = createProject('Yeşil'); green.id = 'green'; green.rag = 'green';
    return {
        ...createEmptyWorkspace(),
        projects: [red, green],
        people: [person('a')],
        allocations: [
            { id: 'x', personId: 'a', projectId: 'red', year: 2026, plan: { 1: 1.5 }, actual: {} } as Allocation, // aşırı
            { id: 'orphan', personId: 'ghost', projectId: 'red', year: 2026, plan: { 2: 0.5 }, actual: {} } as Allocation, // veri hatası
        ],
    };
};

describe('projectHealth', () => {
    it('kırmızı RAG + yüksek risk + geciken iş skoru düşürür; yeşil 100', () => {
        const ws = buildWs();
        const red = projectHealth(ws, ws.projects[0], 2026, 7, NOW);
        // Verisi olan girdiler: RAG 0 (w .08), risk 0,6 (.13), geciken 0 (.13), beklenti 1 (.05)
        // 100 × (0 + .078 + 0 + .05) / .39 = 33
        expect(red.score).toBe(33);
        expect(red.band).toBe('bad');
        expect(red.reasons).toContain('Kritik RAG');
        expect(red.reasons[0]).toBe('1 geciken görev'); // en büyük kayıp başta
        expect(red.highRisks).toBe(1);
        expect(red.coverage).toBe(0.39);
        const green = projectHealth(ws, ws.projects[1], 2026, 7, NOW);
        expect(green.score).toBe(100);
        expect(green.band).toBe('good');
        expect(green.confidence).toBe('low'); // yalnız RAG, risk ve beklenti verisi var
    });
});

describe('portfolioHealth', () => {
    it('org skoru proje ortalaması, en düşük önce sıralı', () => {
        const h = portfolioHealth(buildWs(), 2026, 7, NOW);
        expect(h.projects[0].projectId).toBe('red'); // en düşük başta
        expect(h.orgScore).toBe(67); // (33+100)/2 = 66,5 → 67
        expect(h.unscored).toEqual([]);
    });

    it('teklif aşamasındaki proje skorlanmaz: listede ve ortalamada yok (BL-11)', () => {
        const ws = buildWs();
        const bid = createProject('Teklif'); bid.id = 'bid'; bid.status = 'teklif';
        const h = portfolioHealth({ ...ws, projects: [...ws.projects, bid] }, 2026, 7, NOW);
        expect(h.projects.map(p => p.projectId)).not.toContain('bid');
        expect(h.orgScore).toBe(67); // teklif (100) ortalamayı şişirmez
        expect(h.unscored).toEqual([{ projectId: 'bid', name: 'Teklif' }]);
    });
});

describe('attentionItems', () => {
    it('kritik RAG, geciken görev, yüksek risk, aşırı tahsis, veri hatası bir listede', () => {
        const items = attentionItems(buildWs(), 2026, NOW, 7);
        const cats = items.map(i => i.category);
        expect(cats).toContain('rag');
        expect(cats).toContain('overdue');
        expect(cats).toContain('risk');
        expect(cats).toContain('overalloc');
        expect(cats).toContain('data');
        // hatalar önce
        expect(items[0].severity).toBe('error');
        // kırmızı RAG error ve projeye bağlı
        const rag = items.find(i => i.category === 'rag')!;
        expect(rag.severity).toBe('error');
        expect(rag.projectId).toBe('red');
    });

    it('yeşil proje için uyarı üretmez', () => {
        const items = attentionItems(buildWs(), 2026, NOW, 7);
        expect(items.some(i => i.projectId === 'green')).toBe(false);
    });
});

describe('executiveSummary', () => {
    it('proje sayısı, kritik ve sağlık yüzdesi içerir', () => {
        const s = executiveSummary(buildWs(), 2026, NOW);
        expect(s).toContain('2 proje');
        expect(s).toContain('Haftalık durum: 1 kritik');
        expect(s).toMatch(/Portföy sağlığı %\d+ \((\d+ (sorunlu|izlemede|sağlıklı)(, )?)+\)\./);
        // Sağlık sayıları hesaplanan bantlardan; elle verilen durum ondan sonra ve adıyla
        const h = portfolioHealth(buildWs(), 2026, undefined, NOW);
        const bad = h.projects.filter(p => p.band === 'bad').length;
        if (bad) expect(s).toContain(`${bad} sorunlu`);
        expect(s.indexOf('Portföy sağlığı')).toBeLessThan(s.indexOf('Haftalık durum'));
        expect(s).toContain('aşırı tahsis');
    });
});
