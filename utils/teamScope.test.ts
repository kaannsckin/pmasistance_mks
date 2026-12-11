import { describe, expect, it } from 'vitest';
import { Allocation, Person } from '../types';
import { identityFor } from './rbac';
import { buildTeamScope, DEFAULT_TEAM_FILTER, projectBranch, projectsByBranch, splitByVisibility, teamGroupCounts, TeamFilter } from './teamScope';
import { createProject } from './workspace';

const person = (id: string, dept: string, extra: Partial<Person> = {}): Person => ({ id, firstName: id, lastName: 'Test', departmentCode: dept, availableAA: 1, roles: [], ...extra });
const alloc = (personId: string, projectId: string, year = 2026, workPackageId?: string): Allocation => ({ id: `${personId}-${projectId}-${year}`, personId, projectId, year, plan: { 1: 0.5 }, actual: {}, ...(workPackageId ? { workPackageId } : {}) });

const people = [
    person('murat', 'U310'), // PY
    person('ayse', 'U310'), person('burak', 'U320'), // benim projemde
    person('gul', 'U310'), // bölüm projesinde
    person('irem', 'U310', { email: 'irem@kurum.example' }), // projesiz
    person('hakan', 'U310'), // bölüm projesinin PY'si
    person('zeynep', 'U330'), // başka bölüm, başka proje
];
const mine = createProject('Anlık Mesaj', { id: 'p-mine', pmPersonId: 'murat' });
const dept = createProject('Mesaj Arşivi', { id: 'p-dept', pmPersonId: 'hakan' });
const other = createProject('Başka Birim', { id: 'p-other', pmPersonId: 'zeynep' });
const ws = {
    people,
    projects: [mine, dept, other],
    allocations: [alloc('ayse', 'p-mine', 2026, 'wp-mobil'), alloc('burak', 'p-mine'), alloc('gul', 'p-dept'), alloc('zeynep', 'p-other'), alloc('irem', 'p-mine', 2025)],
};
const pmb = identityFor({}, 'pyb_sorumlu', 'murat');
const py = identityFor({}, 'py', 'murat');
const f = (patch: Partial<TeamFilter> = {}): TeamFilter => ({ ...DEFAULT_TEAM_FILTER, ...patch });
const ids = (list: { id: string }[]) => list.map(p => p.id);

describe('proje dalları', () => {
    it('PY\'si ben → benim; PY\'si bölümümde → bölüm; diğerleri → diğer', () => {
        expect(projectBranch(mine, ws, py)).toBe('mine');
        expect(projectBranch(dept, ws, py)).toBe('dept');
        expect(projectBranch(other, ws, py)).toBe('other');
    });

    it('yalnız görünür projeler listelenir; PY yalnız kendi projesini görür', () => {
        expect(projectsByBranch(ws, py).map(g => [g.branch, ids(g.projects)])).toEqual([['mine', ['p-mine']]]);
        expect(projectsByBranch(ws, pmb).map(g => g.branch)).toEqual(['mine', 'dept', 'other']);
    });
});

describe('kişi grupları', () => {
    it('proje çalışanları: benim projelerimde o yıl tahsisi olanlar, bölüm farkı gözetmeden', () => {
        const scope = buildTeamScope(ws, py, 2026, f());
        expect(scope.sections.map(s => s.id)).toEqual(['project']);
        expect(ids(scope.people)).toEqual(['ayse', 'burak']);
    });

    it('bölüm çalışanları: bölümüm, proje çalışanları ve diğerleri olarak iki kısımda', () => {
        const scope = buildTeamScope(ws, py, 2026, f({ group: 'department' }));
        expect(scope.sections.map(s => [s.id, ids(s.people)])).toEqual([
            ['project', ['ayse']],
            ['rest', ['gul', 'hakan', 'irem', 'murat']],
        ]);
        expect(scope.dept).toBe('U310');
    });

    it('proje, dal, iş paketi ve arama süzer', () => {
        expect(ids(buildTeamScope(ws, pmb, 2026, f({ projectId: 'p-dept' })).people)).toEqual(['gul']);
        expect(ids(buildTeamScope(ws, pmb, 2026, f({ branch: 'other' })).people)).toEqual(['zeynep']);
        expect(ids(buildTeamScope(ws, py, 2026, f({ workPackageId: 'wp-mobil' })).people)).toEqual(['ayse']);
        expect(ids(buildTeamScope(ws, py, 2026, f({ group: 'department', query: 'KURUM.example' })).people)).toEqual(['irem']);
        expect(ids(buildTeamScope(ws, py, 2026, f({ dept: 'U320' })).people)).toEqual(['burak']);
    });

    it('yıl değişince proje çalışanları da değişir; sayılar arama ve iş paketinden bağımsızdır', () => {
        expect(ids(buildTeamScope(ws, py, 2025, f()).people)).toEqual(['irem']);
        expect(teamGroupCounts(ws, py, 2026, f({ query: 'yok', workPackageId: 'wp-mobil' }))).toEqual({ project: 2, department: 5 });
    });

    it('bölüm sorumlusu yalnız kendi bölümünün kişilerini görür', () => {
        const lead = identityFor({}, 'bolum_sorumlu', 'hakan');
        expect(buildTeamScope(ws, lead, 2026, f({ group: 'department', dept: 'all' })).people.every(p => p.departmentCode === 'U310')).toBe(true);
    });
});

describe('yetkiye göre kırılım', () => {
    it('görünmeyen projeler ayrılır', () => {
        const rows = [{ projectId: 'p-mine', aa: 0.5 }, { projectId: 'p-dept', aa: 0.2 }];
        expect(splitByVisibility(rows, new Set(['p-mine']))).toEqual({ shown: [rows[0]], hidden: [rows[1]] });
    });
});
