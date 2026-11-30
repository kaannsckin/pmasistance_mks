import { describe, expect, it } from 'vitest';
import { Task, TaskStatus, WorkspaceData } from '../../types';
import { createEmptyWorkspace, createProject } from '../workspace';
import { applyAction, validateAction } from './actions';
import { buildToolContext } from './scope';
import { executeTool, toolSpecsFor } from './tools';

const NOW = new Date('2026-11-20T09:00:00Z');
const task = (id: string, version: number, extra: Partial<Task> = {}): Task => ({
    id, name: `Görev ${id}`, availability: true, priority: 'Medium', version, predecessor: null, unit: 'U310', resourceName: 'Ayşe Kaya',
    time: { best: 2, avg: 4, worst: 8 }, jiraId: `ATL-${id}`, notes: '', status: TaskStatus.ToDo, ...extra,
});

const buildWs = (role: 'py' | 'mudur' = 'py'): WorkspaceData => {
    const p = createProject('ATLAS', { code: 'ATL' });
    p.id = 'atlas';
    p.pmPersonId = 'p1';
    p.settings = { ...p.settings, sprintNames: { 2: 'Entegrasyon', 3: 'Sprint 3' } };
    p.tasks = [task('1', 1), task('2', 2, { status: TaskStatus.InProgress }), task('3', 3), task('4', 0)];
    return {
        ...createEmptyWorkspace(), currentRole: role, currentPersonId: role === 'py' ? 'p1' : undefined, projects: [p],
        people: [{ id: 'p1', firstName: 'Ayşe', lastName: 'Kaya', departmentCode: 'U310', availableAA: 1, roles: [] }],
    };
};

const run = async (ws: WorkspaceData, args: Record<string, unknown>) => {
    const ctx = buildToolContext(ws, NOW);
    const out = JSON.parse((await executeTool({ name: 'oner_sprint', arguments: { proje: 'ATLAS', ...args } }, ctx)).content);
    return { out, proposal: ctx.proposals[0] };
};

describe('asistan: sprint ekle / sil (oner_sprint)', () => {
    it('PY\'ye sunulur, yönetici rolüne sunulmaz', () => {
        expect(toolSpecsFor(buildToolContext(buildWs(), NOW)).map(s => s.name)).toContain('oner_sprint');
        expect(toolSpecsFor(buildToolContext(buildWs('mudur'), NOW)).map(s => s.name)).not.toContain('oner_sprint');
    });

    it('sona ekler: adıyla kalıcı, görev kaymaz', async () => {
        const ws = buildWs();
        const { proposal } = await run(ws, { islem: 'ekle', ad: 'Sertleştirme' });
        expect(proposal.action).toEqual({ type: 'sprint_ekle', projectId: 'atlas', name: 'Sertleştirme' });
        expect(proposal.title).toBe('Sprint ekle: Sertleştirme · ATLAS');
        const p = applyAction(ws, proposal.action).ws.projects[0];
        expect(p.settings.sprintNames).toEqual({ 2: 'Entegrasyon', 3: 'Sprint 3', 4: 'Sertleştirme' });
        expect(p.tasks.map(t => t.version)).toEqual([1, 2, 3, 0]);
    });

    it('ada göre bulunan sprintin önüne ekler; o ve sonrakiler kayar, varsayılan ad yeni numarayı alır', async () => {
        const ws = buildWs();
        const { proposal } = await run(ws, { islem: 'ekle', sprint: 'entegrasyon' });
        expect(proposal.action).toMatchObject({ type: 'sprint_ekle', before: 2 });
        expect(proposal.details.map(d => d.value)).toContain('Entegrasyon ve sonraki sprintler bir ileri kayar (2 görev)');
        const p = applyAction(ws, proposal.action).ws.projects[0];
        expect(p.tasks.map(t => t.version)).toEqual([1, 3, 4, 0]);
        expect(p.settings.sprintNames).toEqual({ 3: 'Entegrasyon', 4: 'Sprint 4' });
    });

    it('siler: görevleri Havuz\'a döner (Bekleyen), sonrakiler öne kayar', async () => {
        const ws = buildWs();
        const { proposal } = await run(ws, { islem: 'sil', sprint: 'Sprint 2', gerekce: 'birleştirildi' });
        expect(proposal.action).toEqual({ type: 'sprint_sil', projectId: 'atlas', sprint: 2, label: 'Entegrasyon', reason: 'birleştirildi' });
        expect(proposal.details[0].value).toBe('1 görev Havuz\'a döner (durum: Bekleyen)');
        const p = applyAction(ws, proposal.action).ws.projects[0];
        expect(p.tasks.map(t => [t.version, t.status])).toEqual([[1, TaskStatus.ToDo], [0, TaskStatus.Backlog], [2, TaskStatus.ToDo], [0, TaskStatus.ToDo]]);
        expect(p.settings.sprintNames).toEqual({ 2: 'Sprint 2' });
    });

    it('olmayan sprint, bayat öneri ve yetkisiz kişi reddedilir', async () => {
        const ws = buildWs();
        const { out } = await run(ws, { islem: 'sil', sprint: 9 });
        expect(JSON.stringify(out)).toMatch(/eşleşmedi/);
        expect(validateAction(ws, { type: 'sprint_sil', projectId: 'atlas', sprint: 2, label: 'Eski ad' })).toMatch(/değişmiş/);
        expect(validateAction(ws, { type: 'sprint_ekle', projectId: 'atlas', before: 7 })).toMatch(/Sprint 1-3/);
        expect(validateAction(buildWs('mudur'), { type: 'sprint_ekle', projectId: 'atlas' })).toMatch(/yetkiniz yok/);
    });
});
