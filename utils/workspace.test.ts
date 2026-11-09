import { describe, it, expect } from 'vitest';
import {
    createProject,
    legacyToProject,
    migrateLegacyWorkspace,
    normalizeTask,
    normalizeWorkspace,
    parseImportedJson,
    resolveWorkspaceFromStorage,
    WORKSPACE_SCHEMA_VERSION,
} from './workspace';
import { ProjectData, TaskStatus } from '../types';
import { rawStoreDump, storageDiff } from './workspaceStore';

const legacySample = (): ProjectData => ({
    tasks: [{
        id: 't1', name: 'Eski görev', availability: true, priority: 'High', version: 1,
        predecessor: null, unit: 'Yazılım', resourceName: 'Kaan',
        time: { best: 1, avg: 2, worst: 3 }, jiraId: '', notes: '', status: TaskStatus.ToDo,
    }],
    resources: [{ id: 'r1', name: 'Kaan', participation: 100, unit: 'Yazılım', title: 'Uzman' }],
    notes: [],
    customerRequests: [],
    objectives: [],
    settings: {
        sprintDuration: 4,
        projectStartDate: '2026-01-05',
        isLocalPersistenceEnabled: true,
        isAIEnabled: false,
        theme: 'emerald',
        isDarkMode: true,
        titleCosts: { Uzman: 100 },
        globalTestDays: 6,
    },
    appVersion: '1.9.0',
    exportDate: '2026-01-01T00:00:00.000Z',
});

describe('legacy migration', () => {
    it('v1 verisini tek projeli workspace’e dönüştürür, veri kaybetmez', () => {
        const ws = migrateLegacyWorkspace(legacySample(), 'DEMO');
        expect(ws.schemaVersion).toBe(WORKSPACE_SCHEMA_VERSION);
        expect(ws.projects).toHaveLength(1);
        const p = ws.projects[0];
        expect(p.name).toBe('DEMO');
        expect(p.tasks).toHaveLength(1);
        expect(p.resources[0].name).toBe('Kaan');
        expect(p.settings.sprintDuration).toBe(4);
        expect(p.settings.globalTestDays).toBe(6);
        expect(ws.activeProjectId).toBe(p.id);
    });

    it('uygulama geneli ayarları workspace seviyesine taşır', () => {
        const ws = migrateLegacyWorkspace(legacySample());
        expect(ws.settings.theme).toBe('emerald');
        expect(ws.settings.isDarkMode).toBe(true);
        expect(ws.settings.isAIEnabled).toBe(false);
        expect(ws.settings.isLocalPersistenceEnabled).toBe(true);
    });

    it('bozuk/eksik ayarlarla çökmez, varsayılanları uygular', () => {
        const broken = { tasks: [], resources: [] } as unknown as ProjectData;
        const p = legacyToProject(broken, 'Bozuk');
        expect(p.settings.sprintDuration).toBe(3);
        expect(p.workPackages).toEqual([]);
    });
});

describe('resolveWorkspaceFromStorage', () => {
    it('v2 anahtarı öncelikli', () => {
        const v2 = JSON.stringify({
            schemaVersion: 2,
            projects: [createProject('P1')],
            activeProjectId: null,
            settings: {},
        });
        const legacy = JSON.stringify(legacySample());
        const { workspace, migratedFromLegacy } = resolveWorkspaceFromStorage(v2, legacy);
        expect(migratedFromLegacy).toBe(false);
        expect(workspace!.projects[0].name).toBe('P1');
    });

    it('v2 yoksa v1’den migration yapar', () => {
        const { workspace, migratedFromLegacy } = resolveWorkspaceFromStorage(null, JSON.stringify(legacySample()));
        expect(migratedFromLegacy).toBe(true);
        expect(workspace!.projects).toHaveLength(1);
    });

    it('ikisi de yoksa null döner', () => {
        const { workspace } = resolveWorkspaceFromStorage(null, null);
        expect(workspace).toBeNull();
    });

    it('bozuk v2 JSON’unda v1’e düşer', () => {
        const { workspace, migratedFromLegacy } = resolveWorkspaceFromStorage('{bozuk', JSON.stringify(legacySample()));
        expect(migratedFromLegacy).toBe(true);
        expect(workspace).not.toBeNull();
    });
});

describe('parseImportedJson', () => {
    it('workspace yedeğini tanır', () => {
        const ws = migrateLegacyWorkspace(legacySample());
        const res = parseImportedJson(JSON.stringify(ws));
        expect(res.kind).toBe('workspace');
        if (res.kind === 'workspace') expect(res.workspace.projects).toHaveLength(1);
    });

    it('v1 tek proje yedeğini proje olarak tanır', () => {
        const res = parseImportedJson(JSON.stringify(legacySample()), 'Aktarılan');
        expect(res.kind).toBe('legacyProject');
        if (res.kind === 'legacyProject') {
            expect(res.project.name).toBe('Aktarılan');
            expect(res.project.tasks).toHaveLength(1);
        }
    });

    it('kurtarma ekranının ham veri dosyasını geri yükler; bozuk alanları söyler (UI-KRC-20, UI-KRC-08)', () => {
        const ws = { ...migrateLegacyWorkspace(legacySample()), people: [{ id: 'k1', firstName: 'Ayşe', lastName: 'Y', departmentCode: 'U310', availableAA: 1, roles: [] }] };
        const records = new Map<string, unknown>(storageDiff(null, ws).puts);
        // Açılışı kilitleyen bozuk alan: tahsisler metin
        const meta = records.get('meta') as { workspace: Record<string, unknown> };
        records.set('meta', { ...meta, workspace: { ...meta.workspace, allocations: 'metin' } });
        const res = parseImportedJson(rawStoreDump(records));
        expect(res.kind).toBe('workspace');
        if (res.kind !== 'workspace') return;
        expect(res.workspace.projects.map(p => p.name)).toEqual(ws.projects.map(p => p.name));
        expect(res.workspace.people).toHaveLength(1);
        expect(res.workspace.allocations).toEqual([]);
        expect(res.warnings).toEqual(['"allocations" alanı okunamadı, boş alındı.']);
    });

    it('yedek ve ham veri dosyası bulut üyeliğini ve çalışma alanı bağını taşımaz (yetki dosyayla gelmez)', () => {
        const cloud = { cloudWorkspaceId: 'ws-1', cloudMembership: { allRoles: true } } as unknown as Partial<ReturnType<typeof migrateLegacyWorkspace>>;
        const ws = { ...migrateLegacyWorkspace(legacySample()), ...cloud };
        const yedek = parseImportedJson(JSON.stringify(ws));
        const ham = parseImportedJson(rawStoreDump(new Map<string, unknown>(storageDiff(null, ws).puts)));
        for (const res of [yedek, ham]) {
            expect(res.kind).toBe('workspace');
            if (res.kind !== 'workspace') continue;
            expect(res.workspace.cloudWorkspaceId).toBeUndefined();
            expect(res.workspace.cloudMembership).toBeUndefined();
            expect(res.workspace.projects).toHaveLength(ws.projects.length);
        }
    });

    it('daha yeni sürümün ham verisi ve meta olmadan ham veri anlaşılır hatayla reddedilir', () => {
        const yeni = parseImportedJson(rawStoreDump(new Map<string, unknown>([['meta', { format: 2, workspace: {}, projectIds: [] }]])));
        expect(yeni).toMatchObject({ kind: 'invalid' });
        if (yeni.kind === 'invalid') expect(yeni.error).toMatch(/daha yeni bir sürüm/);
        const metasiz = parseImportedJson(rawStoreDump(new Map<string, unknown>([['project:p1', { id: 'p1' }]])));
        if (metasiz.kind === 'invalid') expect(metasiz.error).toMatch(/meta/); else throw new Error('reddedilmeliydi');
    });

    it('yedekte bozuk proje ve dizi olmayan alan yüklemeyi durdurmaz, uyarıyla alınmaz', () => {
        const ws = migrateLegacyWorkspace(legacySample());
        const res = parseImportedJson(JSON.stringify({ ...ws, people: null, titles: 'x', projects: [...ws.projects, 'bozuk'] }));
        expect(res.kind).toBe('workspace');
        if (res.kind !== 'workspace') return;
        expect(res.workspace.projects).toHaveLength(1);
        expect(res.workspace.people).toEqual([]);
        expect(res.warnings).toEqual(['"Adsız" projesinin kaydı okunamadı, alınmadı.', '"titles" alanı okunamadı, boş alındı.']);
    });

    it('geçersiz JSON’da anlamlı hata döner', () => {
        expect(parseImportedJson('%%%').kind).toBe('invalid');
        expect(parseImportedJson('{"foo":1}').kind).toBe('invalid');
    });
});

describe('normalizeWorkspace', () => {
    it('aktif proje id’si geçersizse ilk projeye düşer', () => {
        const ws = normalizeWorkspace({
            projects: [createProject('A'), createProject('B')],
            activeProjectId: 'olmayan-id',
        });
        expect(ws.activeProjectId).toBe(ws.projects[0].id);
    });

    it('eski kayıtlardaki eksik workPackages/status alanlarını tamamlar', () => {
        const p = createProject('Eksik');
        delete (p as Partial<typeof p>).workPackages;
        delete (p as Partial<typeof p>).status;
        const ws = normalizeWorkspace({ projects: [p] });
        expect(ws.projects[0].workPackages).toEqual([]);
        expect(ws.projects[0].status).toBe('devam');
    });
});

describe('normalizeTask (UI-KRC-06: bozuk yedek beyaz ekran)', () => {
    it('boş görev nesnesi çizilebilir bir göreve onarılır', () => {
        const t = normalizeTask({}, 0);
        expect(t.name).toBe('Adsız görev');
        expect(t.time).toEqual({ best: 0, avg: 0, worst: 0 });
        expect(typeof t.id).toBe('string');
        expect(t.predecessor).toBeNull();
    });
    it('geçerli görev aynı nesne olarak döner', () => {
        const ok = { id: 't1', name: 'A', status: 'ToDo', priority: 'High', version: 2, predecessor: null, unit: 'U310', resourceName: 'K', jiraId: '', notes: '', availability: true, time: { best: 1, avg: 2, worst: 3 } };
        expect(normalizeTask(ok)).toBe(ok);
    });
    it('eski proje yedeğinde ve çalışma alanında görevler onarılır', () => {
        const r = parseImportedJson(JSON.stringify({ name: 'Bozuk', tasks: [{}] }), 'Bozuk');
        expect(r.kind).toBe('legacyProject');
        if (r.kind === 'legacyProject') expect(r.project.tasks[0].name).toBe('Adsız görev');
        const ws = normalizeWorkspace({ projects: [{ id: 'p', name: 'P', tasks: [{ name: 'Yarım' }] } as never] });
        expect(ws.projects[0].tasks[0].time.avg).toBe(0);
    });
});
