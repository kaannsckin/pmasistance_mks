import { describe, expect, it } from 'vitest';
import projectFx from '../../tests/fixtures/gib/project-v79.json';
import wsFx from '../../tests/fixtures/gib/workspace-v7.json';
import type { Project, WorkspaceData } from '../../types';
import { normalizeWorkspace } from '../../utils/workspace';
import { createPlanAsistanMcp } from './planasistan';
import { BackupStore } from './planTools';
import { memorySource } from './testUtils';

const PID = 'prj-mwna8dkx-341ym1';
const memBackups = () => {
    const m = new Map<string, unknown>();
    const store: BackupStore = { label: 'bellek', put: async (id, d) => { m.set(id, structuredClone(d)); }, get: async id => m.get(id) ?? null, list: async (p = 'backup:') => [...m.keys()].filter(k => k.startsWith(p)).map(id => ({ id })) };
    return { m, store };
};
const setup = (o: { allowWrite?: boolean } = {}) => {
    const ws = normalizeWorkspace({ projects: [projectFx.project as unknown as Project], ...(wsFx.core as object) }) as WorkspaceData;
    const mem = memorySource(ws);
    const bk = memBackups();
    const exports: { name: string; size: number }[] = [];
    const mcp = createPlanAsistanMcp({
        source: mem.source, allowWrite: o.allowWrite ?? true, role: 'py', person: 'person-mwna7x6e-sgrpa8', now: () => new Date(2026, 10, 30, 10, 0), backups: bk.store,
        saveExport: async (name, bytes) => { exports.push({ name, size: bytes.length }); return `file:///tmp/${name}`; },
    });
    const call = async (name: string, args: Record<string, unknown> = {}) => {
        const res = await mcp.callTool(name, args);
        return { ...res, json: JSON.parse(res.content[0].text) };
    };
    return { mcp, mem, bk, exports, call };
};
const task = (ws: WorkspaceData, key: string) => ws.projects[0].tasks.find(t => t.jiraId === key)!;

describe('MCP plan araçları (v79)', () => {
    it('araç listesi; yazma kapalıyken yalnız okuyanlar', async () => {
        const names = async (allowWrite: boolean) => (await setup({ allowWrite }).mcp.listTools()).map(t => t.name);
        expect(await names(true)).toEqual(expect.arrayContaining(['get_project', 'apply_plan_patch', 'set_resource_capacity', 'add_leave', 'export_excel', 'restore_backup']));
        const ro = await names(false);
        expect(ro).toEqual(expect.arrayContaining(['get_project', 'export_excel']));
        expect(ro).not.toContain('apply_plan_patch');
    });
    it('get_project özeti', async () => {
        const { call } = setup();
        const r = await call('get_project', { projectId: PID });
        expect(r.isError).toBeFalsy();
        expect(r.json.gorev_sayisi).toBe(226);
        expect(r.json.gorevler.find((t: { jira: string }) => t.jira === 'MPS-6686')).toMatchObject({ sprint: 3, sprint_sayisi: 4, efor_gun: 20 });
    });
    it('apply_plan_patch: dryRun fark listesi, onayla yedek + kilit + yazım', async () => {
        const { call, mem, bk } = setup();
        const patch = { P: { 'MPS-6686': [null, 25, null, null, null, 'keep', ['RC5']] } };
        const dry = await call('apply_plan_patch', { projectId: PID, patch });
        expect(dry.json.dryRun).toBe(true);
        expect(dry.json.farklar.map((d: { alan: string }) => d.alan)).toEqual(expect.arrayContaining(['time', 'labels', 'version (RC etiketinden)']));
        expect(mem.saved).toHaveLength(0);
        const noConfirm = await call('apply_plan_patch', { projectId: PID, patch, dryRun: false });
        expect(noConfirm.json.dryRun).toBe(true);
        const ok = await call('apply_plan_patch', { projectId: PID, patch, dryRun: false, confirm: true });
        expect(ok.json.yazildi).toBe(true);
        expect(mem.saved).toHaveLength(1);
        expect([...bk.m.keys()][0]).toMatch(/^backup:prj-mwna8dkx-341ym1:v/);
        const t = task(mem.saved[0].after, 'MPS-6686');
        expect(t.labels).toContain('RC5'); expect(t.labels).not.toContain('RC6');
        expect([t.version, t.sprintSpan, t.time.avg]).toEqual([2, 4, 25]);
        expect(t.planLock).toMatchObject({ labels: true, resourceName: true, time: true, sprintSpan: true });
        // geri yükleme: önce liste, sonra onaylı geri yükleme
        const list = await call('restore_backup', {});
        expect(list.json.yedekler).toHaveLength(1);
        const back = await call('restore_backup', { backupId: list.json.yedekler[0].id, dryRun: false, confirm: true });
        expect(back.json.yazildi).toBe(true);
        expect(task(mem.saved[1].after, 'MPS-6686').time.avg).toBe(20);
    });
    it('import:gib-plan yamasını yeniden uygulamak yalnız kilit koyar (v79 zaten uygulanmış)', async () => {
        const { call } = setup();
        const imp = (await import('../../tests/fixtures/gib/import-gib-plan-20261201.json')).default;
        const dry = await call('apply_plan_patch', { projectId: PID, patch: imp });
        expect(dry.json.bulunamayan).toEqual([]);
        expect(dry.json.atlanan).toHaveLength(13);
        expect(dry.json.farklar.filter((d: { alan: string }) => !d.alan.startsWith('version')).length).toBe(0);
    });
    it('set_resource_capacity ayı 0 tabanlı yazar; add_leave izin ekler', async () => {
        const { call, mem } = setup();
        const r = await call('set_resource_capacity', { projectId: PID, person: 'Fatma AKARSU', participation: 60, month: 12, dryRun: false, confirm: true });
        expect(r.json.yazildi).toBe(true);
        expect(mem.saved[0].after.projects[0].resources.find(x => x.name === 'Fatma AKARSU')!.monthlyPlan![11]).toBe(60);
        const l = await call('add_leave', { person: 'Yasin KAYA', year: 2026, month: 12, aa: 0.1, reason: 'İzin (RC5 haftası)', dryRun: false, confirm: true });
        expect(l.json.yazildi).toBe(true);
        expect(mem.saved[1].after.leaves).toHaveLength(2);
    });
    it('export_excel dosyayı üretir, güncel PoC skorunu döndürür', async () => {
        const { call, exports } = setup({ allowWrite: false });
        const r = await call('export_excel', { projectId: PID, today: '2026-11-30' });
        expect(r.isError).toBeFalsy();
        expect(r.json.guncel_poc_skoru).toBe('%55.7');
        expect(r.json.indirme).toMatch(/^file:\/\/\/tmp\/GİB-Aralik-plani-2026-11-30\.xlsx$/);
        expect(exports[0].size).toBeGreaterThan(50_000);
    });
    it('yazma kapalıyken yazılmaz', async () => {
        const { call, mem } = setup({ allowWrite: false });
        const r = await call('apply_plan_patch', { projectId: PID, patch: { P: { 'MPS-6686': [null, 25, null, null, null, null, null] } }, dryRun: false, confirm: true });
        expect(r.isError).toBe(true);
        expect(mem.saved).toHaveLength(0);
    });
});
