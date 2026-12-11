import React, { useEffect, useMemo, useState } from 'react';
import { PlanningSettings, SqueezeEntry, WorkspaceData, YearBaseline } from '../../types';
import { collectPersonWork } from '../../utils/personWorklog';
import { can } from '../../utils/permissions';
import { canEditPlanningSettings, planningSettingsOf } from '../../utils/planning/planningSettings';
import { canEditProjectContent, Identity, visiblePersonIds, visibleProjectIds } from '../../utils/rbac';
import { freezeYearBaseline, yearBaselineOf } from '../../utils/yearBaseline';
import { buildTeamScope, DEFAULT_TEAM_FILTER, homeDepartment, projectsByBranch, teamGroupCounts, TeamFilter } from '../../utils/teamScope';
import { uniq } from './taskMeta';
import ModernAllocation, { ActualsPage, AllocationSection } from './ModernAllocation';
import ModernCalendar from './ModernCalendar';
import ActualsOverview from './ActualsOverview';
import { Icon } from './icons';
import PersonLoadPanel from './PersonLoadPanel';
import PlanningSettingsSheet from './PlanningSettingsSheet';
import SqueezePanel from './SqueezePanel';
import TeamFilterBar from './TeamFilterBar';
import { loadPersonWorklogs, usePersonWorklogs } from './usePersonWorklogs';

/**
 * Ekip ve kapasite: eski "Ekip ve tahsis" ile "Takvim" tek çatıda. Sekmeler
 * Takvim, Tahsis, Gerçekleşen ve Araçlar; yıl ve ortak süzgeç (kişi grubu,
 * proje dalı, proje, bölüm, iş paketi, arama) Takvim ile Tahsis'te aynıdır.
 * Kişi ve proje kapsamı rol görünürlüğüyle sınırlıdır (utils/teamScope.ts).
 * Gerçekleşen › Kişi yükü ve Takvim'in haftalık iş paneli kişi bazlı Jira
 * worklog'larını (oturumda, bellekte) paylaşır; yıl kopyası buradan dondurulur.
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
    onOpenTask?: (projectId: string, taskId: string) => void;
    /** Yıl kopyasını yazar (yalnız tahsis planını onaylayan) */
    onSaveYearBaseline?: (baseline: YearBaseline) => void;
    /** Projenin sıkışma puanlarını yazar (projenin PY'si) */
    onSaveSqueeze?: (projectId: string, entries: SqueezeEntry[]) => void;
    /** Planlama ayarlarını yazar */
    onSavePlanningSettings?: (settings: PlanningSettings) => void;
}

const ModernTeamCapacity: React.FC<Props> = ({ workspace, initialTab, onTabChange, onOpenProject, onOpenTask, onSaveYearBaseline, onSaveSqueeze, onSavePlanningSettings, ...allocationProps }) => {
    const identity: Identity = allocationProps.identity;
    const thisYear = new Date().getFullYear();
    const [tab, setTab] = useState<TeamTab>(initialTab);
    const [year, setYear] = useState(thisYear);
    const [filter, setFilter] = useState<TeamFilter>(DEFAULT_TEAM_FILTER);
    const [actualsPage, setActualsPage] = useState<ActualsPage>('summary');
    const [settingsOpen, setSettingsOpen] = useState(false);
    const settings = useMemo(() => planningSettingsOf(workspace.planningSettings), [workspace.planningSettings]);
    const canEditSettings = !!onSavePlanningSettings && canEditPlanningSettings(identity);
    useEffect(() => { setTab(initialTab); }, [initialTab]);
    const { remote, load } = usePersonWorklogs(year);

    const branches = useMemo(() => projectsByBranch(workspace, identity), [workspace, identity]);
    const homeDept = useMemo(() => homeDepartment(workspace, identity), [workspace, identity]);
    const departments = useMemo(() => uniq<string>(workspace.people.map(p => p.departmentCode).filter(Boolean)).sort((a, b) => a.localeCompare(b, 'tr')), [workspace.people]);
    const scope = useMemo(() => buildTeamScope(workspace, identity, year, filter), [workspace, identity, year, filter]);
    const counts = useMemo(() => teamGroupCounts(workspace, identity, year, filter), [workspace, identity, year, filter]);
    const visible = useMemo(() => visibleProjectIds(workspace, identity), [workspace, identity]);
    const years = [thisYear - 1, thisYear, thisYear + 1, thisYear + 2];

    const go = (next: TeamTab) => { setTab(next); onTabChange?.(next); };
    const yearPage = actualsPage === 'load' || actualsPage === 'summary' || actualsPage === 'squeeze';
    const showYear = tab !== 'actuals' || yearPage;
    const canFreeze = !!onSaveYearBaseline && can(identity, 'plan.approve');
    const me = workspace.people.find(p => p.id === identity.personId);
    const freeze = () => {
        const existing = yearBaselineOf(workspace.yearBaselines, year);
        if (!window.confirm(`${year} yılı dondurulsun mu? Görebildiğin bütün kişilerin plan, gerçekleşen, izin ve Jira saatleri ${year + 1} planlamasının tabanı olarak saklanır.${existing ? ' Önceki kopyanın yerini alır.' : ''}`)) return;
        const ids = [...visiblePersonIds(workspace, identity)];
        const items = collectPersonWork(workspace, identity, ids, `${year}-01-01`, `${year}-12-31`, remote, projectId => canEditProjectContent(workspace, identity, projectId));
        onSaveYearBaseline!(freezeYearBaseline(workspace, year, items, { by: me ? `${me.firstName} ${me.lastName}` : undefined, personQuery: !!remote?.personIds.length }));
    };
    const summary = (
        <ActualsOverview
            workspace={workspace}
            identity={identity}
            year={year}
            people={scope.people}
            remote={remote}
            onLoad={load}
            onOpenProject={onOpenProject}
            settings={settings}
            onOpenSqueeze={() => setActualsPage('squeeze')}
            onOpenSettings={() => setSettingsOpen(true)}
        />
    );
    const squeeze = (
        <SqueezePanel
            workspace={workspace}
            identity={identity}
            year={year}
            people={scope.people}
            remote={remote}
            settings={settings}
            onSave={onSaveSqueeze}
            onOpenSettings={() => setSettingsOpen(true)}
        />
    );
    const personLoad = (
        <PersonLoadPanel
            workspace={workspace}
            identity={identity}
            year={year}
            people={scope.people}
            remote={remote}
            onLoad={load}
            baseline={yearBaselineOf(workspace.yearBaselines, year)}
            onFreeze={canFreeze ? freeze : undefined}
            onViewPerson={allocationProps.onViewPerson}
        />
    );
    const filterBar = <TeamFilterBar filter={filter} onChange={setFilter} branches={branches} departments={departments} homeDept={homeDept} counts={counts} />;

    return (
        <div className="flex flex-col gap-5 min-w-0">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="m-0 text-[15px] m-text-3">Tahsis, takvim ve Jira'daki gerçekleşen bir arada</p>
                    <h1 className="m-0 mt-0.5 text-[34px] leading-tight font-bold tracking-[-0.02em] m-text">Ekip ve kapasite</h1>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {tab === 'actuals' && (
                        <button type="button" className="m-btn m-btn-gray" onClick={() => setSettingsOpen(true)}>
                            <Icon name="sliders" size={16} />Planlama ayarları
                        </button>
                    )}
                    {showYear && (
                        <div className="m-segmented" role="group" aria-label="Yıl">
                            {years.map(y => <button key={y} type="button" className="m-segment" aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>)}
                        </div>
                    )}
                </div>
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
                    onOpenTask={onOpenTask}
                    personWorklogs={remote}
                    onLoadPersonWorklogs={personId => {
                        const p = workspace.people.find(x => x.id === personId);
                        return p ? loadPersonWorklogs([p], year) : Promise.reject(new Error('Kişi bulunamadı.'));
                    }}
                />
            ) : (
                <>
                    {(tab === 'allocation' || (tab === 'actuals' && yearPage)) && filterBar}
                    <ModernAllocation
                        key={tab}
                        {...allocationProps}
                        section={tab}
                        team={{ year, onYearChange: setYear, scope, projectId: filter.projectId, visibleProjectIds: visible, actualsPage, onActualsPage: setActualsPage, personLoad, summary, squeeze }}
                    />
                </>
            )}
            {settingsOpen && (
                <PlanningSettingsSheet
                    settings={settings}
                    canEdit={canEditSettings}
                    onSave={next => onSavePlanningSettings?.(next)}
                    onClose={() => setSettingsOpen(false)}
                />
            )}
        </div>
    );
};

export default ModernTeamCapacity;
