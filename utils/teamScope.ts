import { Person, Project, WorkspaceData } from '../types.js';
import { Identity, managedDepartmentCode, visiblePersonIds, visibleProjectIds } from './rbac.js';

/**
 * Ekip ve kapasite › ortak süzgeç: Takvim ve Tahsis sekmeleri aynı kişi ve
 * proje kapsamını kullanır.
 *
 *  - Proje dalı: "Benim projelerim" (PY'si oturumdaki kişi), "Bölüm projeleri"
 *    (PY'si oturumdaki kişinin bölümünde) ve "Diğer projeler".
 *  - Kişi grubu: "Proje çalışanları" yalnız seçili projelerde (varsayılan:
 *    benim projelerim) o yıl tahsisi olanlar; "Bölüm çalışanları" bölümün
 *    tamamı, proje çalışanları ve "bölümün diğer çalışanları" diye iki kısımda.
 *
 * Kişi listesi rol görünürlüğüyle sınırlıdır (visiblePersonIds); proje
 * seçenekleri yalnız görünür projelerdir.
 */

export type ProjectBranch = 'mine' | 'dept' | 'other';
export type PeopleGroup = 'project' | 'department';

export const PROJECT_BRANCH_LABEL: Record<ProjectBranch, string> = {
    mine: 'Benim projelerim',
    dept: 'Bölüm projeleri',
    other: 'Diğer projeler',
};

export interface TeamFilter {
    group: PeopleGroup;
    branch: 'all' | ProjectBranch;
    projectId: 'all' | string;
    /** Bölüm kodu; 'home' = oturumdaki kişinin bölümü */
    dept: 'all' | 'home' | string;
    workPackageId: 'all' | string;
    query: string;
}

export const DEFAULT_TEAM_FILTER: TeamFilter = { group: 'project', branch: 'all', projectId: 'all', dept: 'home', workPackageId: 'all', query: '' };

type Ws = Pick<WorkspaceData, 'people' | 'projects' | 'allocations'>;

const nameKey = (s: string) => s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
const fullName = (p: Person) => `${p.firstName} ${p.lastName}`.trim();

/** Oturumdaki kişinin bölümü (bölüm sorumlusunda yönettiği bölüm) */
export const homeDepartment = (ws: Ws, id: Identity): string | undefined =>
    managedDepartmentCode(ws, id) || (id.personId ? ws.people.find(p => p.id === id.personId)?.departmentCode || undefined : undefined);

/** Projenin bölümü: PY'nin bölümü */
export const projectDepartment = (project: Pick<Project, 'pmPersonId'>, people: Person[]): string | undefined =>
    project.pmPersonId ? people.find(p => p.id === project.pmPersonId)?.departmentCode || undefined : undefined;

export const projectBranch = (project: Pick<Project, 'pmPersonId'>, ws: Ws, id: Identity, home = homeDepartment(ws, id)): ProjectBranch => {
    if (id.personId && project.pmPersonId === id.personId) return 'mine';
    const dept = projectDepartment(project, ws.people);
    return home && dept === home ? 'dept' : 'other';
};

export interface BranchedProjects {
    branch: ProjectBranch;
    projects: Project[];
}

/** Görünür projeler, dallara ayrılmış (boş dal listelenmez) */
export const projectsByBranch = (ws: Ws, id: Identity): BranchedProjects[] => {
    const visible = visibleProjectIds(ws, id);
    const home = homeDepartment(ws, id);
    const groups: Record<ProjectBranch, Project[]> = { mine: [], dept: [], other: [] };
    ws.projects
        .filter(p => visible.has(p.id))
        .forEach(p => groups[projectBranch(p, ws, id, home)].push(p));
    return (['mine', 'dept', 'other'] as ProjectBranch[])
        .map(branch => ({ branch, projects: groups[branch].sort((a, b) => a.name.localeCompare(b.name, 'tr')) }))
        .filter(g => g.projects.length > 0);
};

/** Süzgecin kapsadığı projeler: seçili proje, yoksa dal, yoksa benim projelerim (hiç yoksa görünür tümü) */
export const scopeProjectIds = (ws: Ws, id: Identity, filter: TeamFilter): Set<string> => {
    const branched = projectsByBranch(ws, id);
    const all = branched.flatMap(g => g.projects);
    if (filter.projectId !== 'all' && all.some(p => p.id === filter.projectId)) return new Set([filter.projectId]);
    if (filter.branch !== 'all') return new Set(branched.find(g => g.branch === filter.branch)?.projects.map(p => p.id) || []);
    const mine = branched.find(g => g.branch === 'mine');
    return new Set((mine ? mine.projects : all).map(p => p.id));
};

export interface TeamSection {
    id: 'project' | 'rest';
    label: string;
    hint: string;
    people: Person[];
}

export interface TeamScope {
    sections: TeamSection[];
    /** Bütün kısımlardaki kişiler, sırayla */
    people: Person[];
    projectIds: Set<string>;
    /** Uygulanan bölüm kodu (yoksa tüm bölümler) */
    dept?: string;
}

/**
 * Süzgece göre gösterilecek kişiler. İş paketi süzgeci yalnız o iş paketine
 * o yıl tahsisi olanları bırakır; arama ad, soyad ya da e-postada geçer.
 */
export const buildTeamScope = (ws: Ws, id: Identity, year: number, filter: TeamFilter): TeamScope => {
    const visiblePeople = visiblePersonIds(ws, id);
    const projectIds = scopeProjectIds(ws, id, filter);
    // Proje çalışanlarında bölüm yalnız açıkça seçilince süzer; bölüm görünümünde "home" oturumdaki kişinin bölümüdür
    const explicitDept = filter.dept !== 'home' && filter.dept !== 'all' ? filter.dept : undefined;
    const dept = filter.group === 'department' && filter.dept === 'home' ? homeDepartment(ws, id) : explicitDept;
    const yearAllocs = ws.allocations.filter(a => a.year === year && projectIds.has(a.projectId));
    const inProjects = new Set(yearAllocs.map(a => a.personId));
    const inWp = filter.workPackageId === 'all' ? null : new Set(yearAllocs.filter(a => a.workPackageId === filter.workPackageId).map(a => a.personId));
    const q = nameKey(filter.query);
    const keep = (p: Person) =>
        visiblePeople.has(p.id)
        && (!dept || p.departmentCode === dept)
        && (!inWp || inWp.has(p.id))
        && (!q || nameKey(fullName(p)).includes(q) || (p.email || '').toLowerCase().includes(q));
    const sorted = ws.people.filter(keep).sort((a, b) => fullName(a).localeCompare(fullName(b), 'tr'));

    const sections: TeamSection[] = [{ id: 'project', label: 'Proje çalışanları', hint: 'Seçili projelerde bu yıl tahsisi olanlar', people: sorted.filter(p => inProjects.has(p.id)) }];
    if (filter.group === 'department') {
        sections.push({ id: 'rest', label: 'Bölümün diğer çalışanları', hint: dept ? `${dept} bölümünde olup bu projelerde çalışmayanlar` : 'Bu projelerde çalışmayanlar', people: sorted.filter(p => !inProjects.has(p.id)) });
    }
    return { sections, people: sections.flatMap(s => s.people), projectIds, dept };
};

/** Süzgeç çubuğundaki kişi sayıları (arama ve iş paketi hariç) */
export const teamGroupCounts = (ws: Ws, id: Identity, year: number, filter: TeamFilter): Record<PeopleGroup, number> => {
    const base = { ...filter, query: '', workPackageId: 'all' };
    return {
        project: buildTeamScope(ws, id, year, { ...base, group: 'project' }).people.length,
        department: buildTeamScope(ws, id, year, { ...base, group: 'department' }).people.length,
    };
};

/** Kişinin bir aydaki tahsisinde görme yetkisi olmayan projeler: kırılım yerine toplam gösterilir */
export const splitByVisibility = <T extends { projectId: string }>(rows: T[], visible: Set<string>): { shown: T[]; hidden: T[] } => ({
    shown: rows.filter(r => visible.has(r.projectId)),
    hidden: rows.filter(r => !visible.has(r.projectId)),
});
