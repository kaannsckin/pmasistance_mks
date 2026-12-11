import React, { useEffect, useMemo, useState } from 'react';
import { WorkspaceData } from '../../types';
import { Identity, visibleProjectIds } from '../../utils/rbac';
import { buildTeamScope, DEFAULT_TEAM_FILTER, homeDepartment, projectsByBranch, teamGroupCounts, TeamFilter } from '../../utils/teamScope';
import { uniq } from './taskMeta';
import ModernAllocation, { AllocationSection } from './ModernAllocation';
import ModernCalendar from './ModernCalendar';
import TeamFilterBar from './TeamFilterBar';

/**
 * Ekip ve kapasite: eski "Ekip ve tahsis" ile "Takvim" tek çatıda. Sekmeler
 * Takvim, Tahsis, Gerçekleşen ve Araçlar; yıl ve ortak süzgeç (kişi grubu,
 * proje dalı, proje, bölüm, iş paketi, arama) Takvim ile Tahsis'te aynıdır.
 * Kişi ve proje kapsamı rol görünürlüğüyle sınırlıdır (utils/teamScope.ts).
 */

export type TeamTab = 'calendar' | AllocationSection;

const TABS: { id: TeamTab; label: string }[] = [
    { id: 'calendar', label: 'Takvim' },
    { id: 'allocation', label: 'Tahsis' },
    { id: 'actuals', label: 'Gerçekleşen' },
    { id: 'tools', label: 'Araçlar' },
];

type AllocationProps = Omit<React.ComponentProps<typeof ModernAllocation>, 'section' | 'team'>;

interface Props extends AllocationProps {
    workspace: WorkspaceData;
    /** Açılış sekmesi (menüden ya da bağlantıdan); değişince sekme de değişir */
    initialTab: TeamTab;
    onTabChange?: (tab: TeamTab) => void;
    onOpenProject: (projectId: string) => void;
}

const ModernTeamCapacity: React.FC<Props> = ({ workspace, initialTab, onTabChange, onOpenProject, ...allocationProps }) => {
    const identity: Identity = allocationProps.identity;
    const thisYear = new Date().getFullYear();
    const [tab, setTab] = useState<TeamTab>(initialTab);
    const [year, setYear] = useState(thisYear);
    const [filter, setFilter] = useState<TeamFilter>(DEFAULT_TEAM_FILTER);
    useEffect(() => { setTab(initialTab); }, [initialTab]);

    const branches = useMemo(() => projectsByBranch(workspace, identity), [workspace, identity]);
    const homeDept = useMemo(() => homeDepartment(workspace, identity), [workspace, identity]);
    const departments = useMemo(() => uniq<string>(workspace.people.map(p => p.departmentCode).filter(Boolean)).sort((a, b) => a.localeCompare(b, 'tr')), [workspace.people]);
    const scope = useMemo(() => buildTeamScope(workspace, identity, year, filter), [workspace, identity, year, filter]);
    const counts = useMemo(() => teamGroupCounts(workspace, identity, year, filter), [workspace, identity, year, filter]);
    const visible = useMemo(() => visibleProjectIds(workspace, identity), [workspace, identity]);
    const years = [thisYear - 1, thisYear, thisYear + 1, thisYear + 2];

    const go = (next: TeamTab) => { setTab(next); onTabChange?.(next); };
    const filterBar = <TeamFilterBar filter={filter} onChange={setFilter} branches={branches} departments={departments} homeDept={homeDept} counts={counts} />;

    return (
        <div className="flex flex-col gap-5 min-w-0">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="m-0 text-[15px] m-text-3">Tahsis, takvim ve Jira'daki gerçekleşen bir arada</p>
                    <h1 className="m-0 mt-0.5 text-[34px] leading-tight font-bold tracking-[-0.02em] m-text">Ekip ve kapasite</h1>
                </div>
                {tab !== 'actuals' && (
                    <div className="m-segmented" role="group" aria-label="Yıl">
                        {years.map(y => <button key={y} type="button" className="m-segment" aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>)}
                    </div>
                )}
            </header>
            <div className="m-segmented self-start" role="tablist" aria-label="Ekip ve kapasite sekmeleri">
                {TABS.map(t => (
                    <button key={t.id} type="button" role="tab" className="m-segment" aria-selected={tab === t.id} onClick={() => go(t.id)}>{t.label}</button>
                ))}
            </div>
            {tab === 'calendar' ? (
                <ModernCalendar
                    embedded
                    workspace={workspace}
                    identity={identity}
                    year={year}
                    teamPeopleIds={scope.people.map(p => p.id)}
                    projectId={filter.projectId}
                    filterBar={filterBar}
                    onViewPerson={id => allocationProps.onViewPerson?.(id)}
                    onOpenProject={onOpenProject}
                />
            ) : (
                <>
                    {tab === 'allocation' && filterBar}
                    <ModernAllocation
                        key={tab}
                        {...allocationProps}
                        section={tab}
                        team={{ year, onYearChange: setYear, scope, projectId: filter.projectId, visibleProjectIds: visible }}
                    />
                </>
            )}
        </div>
    );
};

export default ModernTeamCapacity;
