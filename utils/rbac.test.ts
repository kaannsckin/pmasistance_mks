import { describe, it, expect } from 'vitest';
import {
    canAddAllocationRow, canAddAllocationToProject, canApplyProjectChange, canChangePlanLock, canCreateProject, canDeleteAllocationRow, canWriteAllocationCell, canEditActualCell, canEditAllocationCell,
    canEditPlanCell, canEditProjectContent, Identity, identityNeedsPerson, identityOf, keepScopedWorkspaceEdits,
    managesPerson, ownsProject, seesAllProjects, visiblePersonIds, visibleProjectIds,
} from './rbac';
import { createEmptyWorkspace, createProject } from './workspace';
import { Person, WorkspaceData } from '../types';

const person = (id: string, dept: string): Person => ({
    id, firstName: id, lastName: 'T', departmentCode: dept, availableAA: 1, roles: [],
});

const buildWs = (): WorkspaceData => {
    const pA = createProject('Proje A'); pA.pmPersonId = 'pm1';
    const pB = createProject('Proje B'); pB.pmPersonId = 'pm2';
    return {
        ...createEmptyWorkspace(),
        projects: [pA, pB],
        people: [person('pm1', 'U310'), person('pm2', 'U320'), person('worker', 'U310')],
        allocations: [
            { id: 'a1', personId: 'worker', projectId: pB.id, year: 2026, plan: { 1: 0.5 }, actual: {} },
        ],
    };
};

const py = (personId?: string): Identity => ({ role: 'py', personId });
const bolum = (personId?: string): Identity => ({ role: 'bolum_sorumlu', personId });

describe('bulut üyeliği', () => {
    it('yerel rolü ve kişiyi kullanmadan, yöneticinin verdiği projeyi salt okunur gösterir', () => {
        const ws = buildWs();
        ws.currentRole = 'admin';
        ws.currentPersonId = 'pm2';
        ws.cloudMembership = { role: 'py', personId: 'pm1', projectIds: [ws.projects[1].id], accessAdmin: false };
        const id = identityOf(ws);
        expect(id).toMatchObject({ role: 'py', personId: 'pm1' });
        expect([...visibleProjectIds(ws, id)]).toEqual([ws.projects[1].id]);
        expect(canEditProjectContent(ws, id, ws.projects[0].id)).toBe(false);
        expect(canEditProjectContent(ws, id, ws.projects[1].id)).toBe(false);
        expect(canCreateProject(id)).toBe(false);
    });

    it('kapsamlı PY düzenlemesini kendi projesinde tutar, ortak belgeyi korur', () => {
        const ws = buildWs();
        ws.cloudMembership = { role: 'py', personId: 'pm1', projectIds: [ws.projects[0].id, ws.projects[1].id], accessAdmin: false };
        const result = keepScopedWorkspaceEdits(ws, {
            ...ws, allocations: [], projects: ws.projects.map(project => ({ ...project, name: 'Düzenleme' })),
        });
        expect(result.projects.map(project => project.name)).toEqual(['Düzenleme', 'Proje B']);
        expect(result.allocations).toEqual(ws.allocations);
        expect(canEditAllocationCell(ws, identityOf(ws), ws.projects[0].id, 'pm1')).toBe(false);
    });
});

describe('görünürlük kapsamı', () => {
    it('müdür/pyb her projeyi görür; py yalnız sahip olduğunu', () => {
        const ws = buildWs();
        expect(seesAllProjects('mudur')).toBe(true);
        expect(visibleProjectIds(ws, { role: 'mudur' }).size).toBe(2);
        const pmScope = visibleProjectIds(ws, py('pm1'));
        expect(pmScope.size).toBe(1);
        expect(pmScope.has(ws.projects[0].id)).toBe(true);
        expect(pmScope.has(ws.projects[1].id)).toBe(false);
    });

    it('bölüm sorumlusu, bölümü personelinin çalıştığı projeleri görür', () => {
        const ws = buildWs();
        // worker (U310) Proje B'de çalışıyor → U310 bölüm sorumlusu Proje B'yi görür
        const scope = visibleProjectIds(ws, bolum('pm1')); // pm1 U310
        expect(scope.has(ws.projects[1].id)).toBe(true);
        expect(scope.size).toBe(1);
    });

    it('kişi seçilmemiş py hiçbir proje görmez ve uyarı gerektirir', () => {
        const ws = buildWs();
        expect(visibleProjectIds(ws, py(undefined)).size).toBe(0);
        expect(identityNeedsPerson(py(undefined))).toBe(true);
        expect(identityNeedsPerson(py('pm1'))).toBe(false);
        expect(identityNeedsPerson({ role: 'mudur' })).toBe(false);
    });

    it('bölüm sorumlusu yalnız kendi bölümü kişilerini görür', () => {
        const ws = buildWs();
        const ids = visiblePersonIds(ws, bolum('pm1')); // U310
        expect(ids.has('pm1')).toBe(true);
        expect(ids.has('worker')).toBe(true);
        expect(ids.has('pm2')).toBe(false); // U320
    });
});

describe('proje içerik düzenleme (sahip PM)', () => {
    it('yalnız sahip PM projesini düzenler', () => {
        const ws = buildWs();
        expect(ownsProject(ws.projects[0], py('pm1'))).toBe(true);
        expect(ownsProject(ws.projects[0], py('pm2'))).toBe(false);
        expect(canEditProjectContent(ws, py('pm1'), ws.projects[0].id)).toBe(true);
        expect(canEditProjectContent(ws, py('pm2'), ws.projects[0].id)).toBe(false);
        expect(canEditProjectContent(ws, { role: 'mudur' }, ws.projects[0].id)).toBe(false);
    });

    it('proje oluşturmayı py ve pyb_destek yapar', () => {
        expect(canCreateProject(py('x'))).toBe(true);
        expect(canCreateProject({ role: 'pyb_destek' })).toBe(true);
        expect(canCreateProject({ role: 'mudur' })).toBe(false);
        expect(canCreateProject(bolum('x'))).toBe(false);
    });
});

describe('tahsis hücresi düzenleme', () => {
    it('proje sahibi PM, projesindeki herkesin tahsisini düzenler', () => {
        const ws = buildWs();
        expect(canEditAllocationCell(ws, py('pm2'), ws.projects[1].id, 'worker')).toBe(true); // pm2 owns B
        expect(canEditAllocationCell(ws, py('pm2'), ws.projects[0].id, 'worker')).toBe(false); // A değil
    });

    it('bölüm sorumlusu, bölümü personelinin tahsisini her projede düzenler', () => {
        const ws = buildWs();
        // U310 sorumlusu → worker (U310) tahsisini Proje B'de düzenler
        expect(canEditAllocationCell(ws, bolum('pm1'), ws.projects[1].id, 'worker')).toBe(true);
        expect(managesPerson(ws, bolum('pm1'), 'worker')).toBe(true);
        expect(managesPerson(ws, bolum('pm1'), 'pm2')).toBe(false); // U320
        // pm2 (U320) tahsisini U310 sorumlusu düzenleyemez
        expect(canEditAllocationCell(ws, bolum('pm1'), ws.projects[1].id, 'pm2')).toBe(false);
    });

    it('yönetici rolleri hiçbir hücreyi düzenleyemez', () => {
        const ws = buildWs();
        expect(canEditAllocationCell(ws, { role: 'mudur' }, ws.projects[0].id, 'worker')).toBe(false);
        expect(canEditActualCell(ws, { role: 'pyb_sorumlu' }, ws.projects[0].id, 'worker')).toBe(false);
    });

    it('plan hücresi kilitliyken düzenlenemez, gerçekleşen düzenlenebilir', () => {
        const ws = buildWs();
        const locks = [{ projectId: ws.projects[1].id, year: 2026, status: 'locked' as const }];
        expect(canEditPlanCell(ws, py('pm2'), locks, ws.projects[1].id, 'worker', 2026)).toBe(false);
        expect(canEditActualCell(ws, py('pm2'), ws.projects[1].id, 'worker')).toBe(true);
        // Taslak yılda plan açık
        expect(canEditPlanCell(ws, py('pm2'), locks, ws.projects[1].id, 'worker', 2027)).toBe(true);
    });

    it('canAddAllocationToProject: sahip PM veya bölüm sorumlusu', () => {
        const ws = buildWs();
        expect(canAddAllocationToProject(ws, py('pm1'), ws.projects[0].id)).toBe(true);
        expect(canAddAllocationToProject(ws, py('pm1'), ws.projects[1].id)).toBe(false);
        expect(canAddAllocationToProject(ws, bolum('pm1'), ws.projects[0].id)).toBe(true);
        expect(canAddAllocationToProject(ws, { role: 'mudur' }, ws.projects[0].id)).toBe(false);
    });
});


describe('demo hesabı (tüm roller)', () => {
    const base = { ...createEmptyWorkspace(), currentRole: 'mudur' as const, currentPersonId: 'k9' };
    it('kimlik cihazdaki profil seçiminden gelir ve tam bulut erişimlidir', () => {
        const ws = { ...base, cloudMembership: { role: 'pyb_destek' as const, personId: null, projectIds: null, accessAdmin: true, allRoles: true } };
        expect(identityOf(ws)).toMatchObject({ role: 'mudur', personId: 'k9', fullCloudProjectAccess: true });
        expect(identityOf(ws).projectIds).toBeUndefined();
    });
    it('demo değilse rol ve kişi üyelikten gelir', () => {
        const ws = { ...base, cloudMembership: { role: 'pyb_destek' as const, personId: 'k1', projectIds: null, accessAdmin: true } };
        expect(identityOf(ws)).toMatchObject({ role: 'pyb_destek', personId: 'k1' });
    });
});

describe('başkasının projesi', () => {
    it('bulutta "Tüm projeler" kapsamlı PY yalnız kendi projelerini görür ve düzenler', () => {
        const ws = buildWs();
        ws.cloudMembership = { role: 'py', personId: 'pm1', projectIds: null, accessAdmin: true };
        const id = identityOf(ws);
        expect([...visibleProjectIds(ws, id)]).toEqual([ws.projects[0].id]);
        expect(canEditProjectContent(ws, id, ws.projects[1].id)).toBe(false);
    });
    it('admin PY rolüne "Tüm projeleri görür" verirse portföyü salt okunur görür', () => {
        const ws = buildWs();
        ws.rolePermissions = { py: ['portfolio.viewAll', 'project.create', 'notes.private', 'ai.use'] };
        ws.cloudMembership = { role: 'py', personId: 'pm1', projectIds: null, accessAdmin: false };
        const id = identityOf(ws);
        expect(visibleProjectIds(ws, id).size).toBe(2);
        expect(canEditProjectContent(ws, id, ws.projects[1].id)).toBe(false);
    });
    it('son kontrol: sahibi olmayan içerik değiştiremez, panolar kendi kuralıyla açık kalır', () => {
        const ws = buildWs();
        const other = ws.projects[1];
        expect(canApplyProjectChange(ws, py('pm1'), other, { ...other, tasks: [] , name: 'x' })).toBe(false);
        expect(canApplyProjectChange(ws, py('pm1'), other, { ...other, risks: [] })).toBe(false);
        expect(canApplyProjectChange(ws, py('pm1'), other, { ...other, whiteboards: [], updatedAt: 'now' })).toBe(true);
        expect(canApplyProjectChange(ws, py('pm2'), other, { ...other, name: 'x' })).toBe(true);
        expect(canApplyProjectChange(ws, { role: 'pyb_destek' }, other, { ...other, name: 'x' })).toBe(false);
    });
});

describe('tahsis yazma kuralları veri katmanında', () => {
    const lockWs = (status: 'draft' | 'submitted' | 'locked') => {
        const ws = buildWs();
        if (status !== 'draft') ws.planLocks = [{ projectId: ws.projects[1].id, year: 2026, status }];
        return ws;
    };

    it('kilitli ya da onaydaki plana satır eklenmez, hücresi yazılmaz, satırı silinmez; gerçekleşen yazılır (UI-KRC-28)', () => {
        for (const status of ['submitted', 'locked'] as const) {
            const ws = lockWs(status);
            const row = ws.allocations[0];
            expect(canAddAllocationRow(ws, py('pm2'), ws.projects[1].id, 'pm1', 2026)).toBe(false);
            expect(canWriteAllocationCell(ws, py('pm2'), row, 'plan')).toBe(false);
            expect(canWriteAllocationCell(ws, py('pm2'), row, 'actual')).toBe(true);
            expect(canDeleteAllocationRow(ws, py('pm2'), row)).toBe(false);
        }
        const ws = lockWs('draft');
        expect(canAddAllocationRow(ws, py('pm2'), ws.projects[1].id, 'pm1', 2026)).toBe(true);
        expect(canWriteAllocationCell(ws, py('pm2'), ws.allocations[0], 'plan')).toBe(true);
        expect(canDeleteAllocationRow(ws, py('pm2'), ws.allocations[0])).toBe(true);
    });

    it('başka PY\'nin projesine ve salt okunur rollere tahsis yazılmaz', () => {
        const ws = lockWs('draft');
        const row = ws.allocations[0];
        for (const id of [py('pm1'), { role: 'mudur' } as Identity, { role: 'pyb_destek' } as Identity]) {
            expect(canWriteAllocationCell(ws, id, row, 'plan')).toBe(false);
            expect(canWriteAllocationCell(ws, id, row, 'actual')).toBe(false);
            expect(canDeleteAllocationRow(ws, id, row)).toBe(false);
            expect(canAddAllocationRow(ws, id, ws.projects[1].id, 'worker', 2026)).toBe(false);
        }
    });

    it('projesi silinmiş satırı tahsis giren roller temizler, salt okunur roller temizleyemez (UI-KRC-29)', () => {
        const ws = buildWs();
        const orphan = { ...ws.allocations[0], id: 'o1', projectId: 'silinmis' };
        expect(canDeleteAllocationRow(ws, py('pm1'), orphan)).toBe(true);
        expect(canDeleteAllocationRow(ws, { role: 'mudur' }, orphan)).toBe(false);
    });

    it('plan kilidi geçişi sırayı ve yetkiyi korur', () => {
        const pB = (ws: WorkspaceData) => ws.projects[1].id;
        const draft = lockWs('draft');
        expect(canChangePlanLock(draft, py('pm2'), pB(draft), 2026, 'submitted')).toBe(true);
        expect(canChangePlanLock(draft, py('pm1'), pB(draft), 2026, 'submitted')).toBe(false); // başka PY
        expect(canChangePlanLock(draft, { role: 'mudur' }, pB(draft), 2026, 'locked')).toBe(false); // onaya gönderilmeden kilit yok
        const sub = lockWs('submitted');
        expect(canChangePlanLock(sub, { role: 'mudur' }, pB(sub), 2026, 'locked')).toBe(true);
        expect(canChangePlanLock(sub, { role: 'mudur' }, pB(sub), 2026, 'draft')).toBe(true); // ret
        expect(canChangePlanLock(sub, py('pm2'), pB(sub), 2026, 'locked')).toBe(false); // PY kendi planını onaylayamaz
        expect(canChangePlanLock(sub, py('pm2'), pB(sub), 2026, 'draft')).toBe(false);
        const locked = lockWs('locked');
        expect(canChangePlanLock(locked, { role: 'mudur' }, pB(locked), 2026, 'draft')).toBe(true); // kilit açma
        expect(canChangePlanLock(locked, py('pm2'), pB(locked), 2026, 'draft')).toBe(false);
        expect(canChangePlanLock(locked, { role: 'mudur' }, 'yok', 2026, 'draft')).toBe(false);
    });
});
