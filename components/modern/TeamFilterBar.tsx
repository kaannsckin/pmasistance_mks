import React from 'react';
import { Project } from '../../types';
import { BranchedProjects, DEFAULT_TEAM_FILTER, PeopleGroup, PROJECT_BRANCH_LABEL, ProjectBranch, TeamFilter } from '../../utils/teamScope';
import { Icon } from './icons';

/**
 * Ekip ve kapasite › ortak süzgeç çubuğu: kişi grubu (proje / bölüm
 * çalışanları), proje dalı, proje, bölüm, iş paketi ve kişi araması. Takvim ve
 * Tahsis sekmeleri aynı seçimi kullanır.
 */

interface Props {
    filter: TeamFilter;
    onChange: (next: TeamFilter) => void;
    branches: BranchedProjects[];
    departments: string[];
    homeDept?: string;
    counts: Record<PeopleGroup, number>;
    /** Kişi grubu seçimi gösterilmesin (ör. Takvimim) */
    hideGroup?: boolean;
}

const GROUPS: { id: PeopleGroup; label: string }[] = [
    { id: 'project', label: 'Proje çalışanları' },
    { id: 'department', label: 'Bölüm çalışanları' },
];

const TeamFilterBar: React.FC<Props> = ({ filter, onChange, branches, departments, homeDept, counts, hideGroup }) => {
    const set = (patch: Partial<TeamFilter>) => onChange({ ...filter, ...patch });
    const shownBranches = filter.branch === 'all' ? branches : branches.filter(b => b.branch === filter.branch);
    const project: Project | undefined = filter.projectId === 'all' ? undefined : branches.flatMap(b => b.projects).find(p => p.id === filter.projectId);
    const workPackages = project?.workPackages || [];
    // Proje çalışanlarında bölüm yalnız açıkça seçilince süzer: "Bölümüm" varsayılanı orada "Tüm bölümler" demektir
    const byProject = filter.group === 'project';
    const deptValue = byProject && filter.dept === 'home' ? 'all' : filter.dept;
    const deptDefault = byProject ? 'all' : 'home';
    const norm = (f: TeamFilter) => ({ ...f, group: DEFAULT_TEAM_FILTER.group, dept: byProject && f.dept === 'all' ? 'home' : f.dept });
    const dirty = JSON.stringify(norm(filter)) !== JSON.stringify(DEFAULT_TEAM_FILTER);
    const hasMine = branches.some(b => b.branch === 'mine');
    const active = (on: boolean) => `m-pill ${on ? 'is-active' : ''}`;

    return (
        <div className="m-surface rounded-2xl px-3 py-2.5 flex flex-wrap items-center gap-2" role="group" aria-label="Ekip süzgeci">
            {!hideGroup && (
                <div className="m-segmented" role="group" aria-label="Kişiler">
                    {GROUPS.map(g => (
                        <button key={g.id} type="button" className="m-segment" aria-pressed={filter.group === g.id} onClick={() => set({ group: g.id })}>
                            {g.label}<span className="ml-1.5 font-medium opacity-75 m-tabular">{counts[g.id]}</span>
                        </button>
                    ))}
                </div>
            )}
            <select aria-label="Proje dalı" className={active(filter.branch !== 'all')} value={filter.branch}
                onChange={e => set({ branch: e.target.value as TeamFilter['branch'], projectId: 'all', workPackageId: 'all' })}>
                <option value="all">Tüm dallar</option>
                {branches.map(b => <option key={b.branch} value={b.branch}>{PROJECT_BRANCH_LABEL[b.branch as ProjectBranch]}</option>)}
            </select>
            <select aria-label="Proje" className={active(filter.projectId !== 'all')} value={filter.projectId}
                onChange={e => set({ projectId: e.target.value, workPackageId: 'all' })}>
                <option value="all">{filter.branch === 'all' ? (hasMine ? 'Benim projelerim' : 'Görebildiğim projeler') : `Tüm ${PROJECT_BRANCH_LABEL[filter.branch].toLocaleLowerCase('tr-TR')}`}</option>
                {shownBranches.map(b => (
                    <optgroup key={b.branch} label={PROJECT_BRANCH_LABEL[b.branch]}>
                        {b.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </optgroup>
                ))}
            </select>
            <select aria-label="Bölüm" className={active(deptValue !== deptDefault)} value={deptValue} onChange={e => set({ dept: e.target.value })}>
                {byProject ? (
                    <>
                        <option value="all">Tüm bölümler</option>
                        {homeDept && <option value={homeDept}>{`Bölümüm (${homeDept})`}</option>}
                    </>
                ) : (
                    <>
                        <option value="home">{homeDept ? `Bölümüm (${homeDept})` : 'Bölümüm'}</option>
                        <option value="all">Tüm bölümler</option>
                    </>
                )}
                {departments.filter(d => d !== homeDept).map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <select aria-label="İş paketi" className={active(filter.workPackageId !== 'all')} value={filter.workPackageId} disabled={!workPackages.length}
                title={project ? undefined : 'Önce bir proje seçin'} onChange={e => set({ workPackageId: e.target.value })}>
                <option value="all">{project ? 'Tüm iş paketleri' : 'İş paketi (proje seçin)'}</option>
                {workPackages.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <label className="flex items-center gap-2 flex-1 min-w-[180px] max-w-[320px] min-h-[40px] px-3 rounded-full m-fill-2 m-text-3">
                <Icon name="search" size={16} />
                <span className="sr-only">Kişi ara</span>
                <input type="search" value={filter.query} placeholder="Kişi ara" onChange={e => set({ query: e.target.value })}
                    className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[15px] m-text" style={{ font: 'inherit' }} />
            </label>
            {dirty && (
                <button type="button" className="m-btn m-btn-plain !min-h-[40px] !px-3 text-[14px]" onClick={() => onChange({ ...DEFAULT_TEAM_FILTER, group: filter.group })}>Süzgeçleri temizle</button>
            )}
        </div>
    );
};

export default TeamFilterBar;
