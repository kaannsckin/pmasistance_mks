import React, { useMemo, useState } from 'react';
import { EstimateLogEntry, JiraSyncSettings, PlanRules, Project, ReleasePlan, Task, WorkspaceData } from '../../types';
import { CommitResult } from '../../utils/planning/releasePlan';
import { JiraIssueRecord } from '../../utils/integrations';
import type { DayRange } from '../../utils/calendarRange';
import { JiraImportOptions } from '../../utils/planning/jiraImport';
import { JiraPushOutcome } from '../../utils/planning/jiraSync';
import type { JiraSprintTransfer } from '../../utils/planning/jiraSprintImport';
import { aiPolicyOf } from '../../utils/ai/policy';
import { calibrator } from '../../utils/planning/history';
import { GuideButton, GuideTour, useGuide } from './GuideTour';
import { SelectionStrip } from './ui';
import { Icon } from './icons';
import { startStepFor } from '../../utils/guides';
import JiraExport from './planning/JiraExport';
import JiraHistoryImport from './planning/JiraHistoryImport';
import JiraSync from './planning/JiraSync';
import JiraUpdateButton from './JiraUpdateButton';
import JiraSprintPlan from './planning/JiraSprintPlan';
import NewRecordPlanner from './planning/NewRecordPlanner';
import PlanSimulator from './planning/PlanSimulator';
import ReleasePlanner from './planning/ReleasePlanner';
import { usePlanningContext } from './planning/usePlanningContext';
import PlanBoard from './planning/PlanBoard';
import RcPlanView from './planning/RcPlanView';
import { pocPlanTemplateApplicable } from '../../utils/export/pocPlan/download';
import type { RcPlan } from '../../utils/planning/rcPlanStore';
import ProjectCalendarSheet from './planning/ProjectCalendarSheet';
import type { SprintChange } from '../../utils/planning/planBoard';
import type { CalendarSettings } from './ModernTimeline';

/**
 * Planlama asistanı (proje yöneticisi): geçmiş kayıtların ölçülmüş kapanma
 * sürelerinden yeni kayıt için tahmin, sürüm planlama sihirbazı ve plan için
 * olasılıklı teslim tarihi.
 * Geçmiş tüm projelerin eğitime uygun kapanmış kayıtlarından kurulur; başka
 * projelerin kayıt adları kanıt listesinde gösterilmez.
 */

interface Props {
    project: Project;
    workspace: WorkspaceData;
    me?: string;
    visibleProjectIds: ReadonlySet<string>;
    canEdit: boolean;
    onAddTask: (task: Task, log: EstimateLogEntry) => void;
    onViewTask: (task: Task) => void;
    onOpenList: () => void;
    onOpenFilteredList: (query: string) => void;
    onTransferJiraSprint: (transfer: JiraSprintTransfer) => void;
    onOpenLocalSprint: (sprint: number) => void;
    period: DayRange | null;
    initialJiraPeriod?: DayRange;
    initialReleaseTasks?: string[];
    onSaveReleasePlan: (projectId: string, plan: ReleasePlan) => void;
    onDeleteReleasePlan: (projectId: string, id: string) => void;
    onCommitReleasePlan: (result: CommitResult) => void;
    onOpenGoals: () => void;
    /** Jira'dan kayıt geçmişi aktarımı (yalnız düzenleyebilen) */
    onImportJira?: (key: string, issues: JiraIssueRecord[], opts: JiraImportOptions, label: string) => void;
    /** Jira'da açılan kayıtların anahtarlarını görevlere yazar (yalnız düzenleyebilen) */
    onLinkJira?: (key: string, links: Record<string, string>) => void;
    /** Jira'dan güncelle: projenin kayıtlı Jira ayarıyla eşitler, özet döner (yalnız düzenleyebilen) */
    onJiraUpdate?: () => Promise<string>;
    /** Proje ayarları › Jira */
    onOpenJiraSettings?: () => void;
    /** Termin aralığı eşitlemesinde çekilen kayıtları görevlere uygular (yalnız düzenleyebilen) */
    onApplyJiraSync?: (issues: JiraIssueRecord[], opts: JiraImportOptions, addNew: boolean, label: string, pushed?: JiraPushOutcome, settings?: JiraSyncSettings) => void;
    /** Plan ekranı: görevlerin sprintini değiştirir (sürükle-bırak, otomatik dağıt, devir) */
    onSetSprints: (changes: SprintChange[], label: string) => void;
    /** Sprint takvimi (yol haritası ve otomatik planla ortak) */
    onUpdateCalendar: (c: CalendarSettings) => void;
    /** Proje plan kuralları (takvimde iş paketi etiketleri) */
    onUpdatePlanRules?: (rules: PlanRules) => void;
    /** Tahminli yeni kayıt ekranı Görevler'de açılsın diye ilk kip */
    initialMode?: Mode;
    /** RC planı: plan Excel'i içe aktarımını projeye uygular */
    onApplyRcImport?: (project: Project, label: string) => void;
    /** RC planı: anlık görüntüleri kaydeder */
    onSaveRcPlan?: (plan: RcPlan, label: string) => void;
    /** Sprintleri adlandırır (RC planı kurulumu) */
    onNameSprints?: (names: Record<number, string>, label: string) => void;
}

export type Mode = 'plan' | 'record' | 'release' | 'simulate' | 'jira-sprints' | 'rc';

const num = (v: number) => v.toLocaleString('tr-TR', { maximumFractionDigits: 1 });

const ModernPlanning: React.FC<Props> = ({ project, workspace, me, visibleProjectIds, canEdit, onAddTask, onViewTask, onOpenList, onOpenFilteredList, onTransferJiraSprint, onOpenLocalSprint, period, initialJiraPeriod, initialReleaseTasks, onSaveReleasePlan, onDeleteReleasePlan, onCommitReleasePlan, onOpenGoals, onImportJira, onLinkJira, onJiraUpdate, onOpenJiraSettings, onApplyJiraSync, onSetSprints, onUpdateCalendar, onUpdatePlanRules, initialMode, onApplyRcImport, onSaveRcPlan, onNameSprints }) => {
    const [mode, setMode] = useState<Mode>(initialMode || 'plan');
    const [releaseTasks] = useState(initialReleaseTasks);
    const [jiraOpen, setJiraOpen] = useState(false);
    const [syncOpen, setSyncOpen] = useState(!!initialJiraPeriod);
    const [syncPeriod, setSyncPeriod] = useState(initialJiraPeriod);
    const [autoGuide] = useState(!initialJiraPeriod && !initialReleaseTasks);
    const [calendarOpen, setCalendarOpen] = useState(false);
    // Jira'ya gönder paneli; açıkken önceden seçili görevler
    const [exportOpen, setExportOpen] = useState<{ preselect: string[] } | null>(null);
    const sendToJira = canEdit && onLinkJira ? (ids: string[]) => { setJiraOpen(false); setSyncOpen(false); setExportOpen({ preselect: ids }); } : undefined;
    // Rehber: sayfa ilk açıldığında bir kez; sonra "?" ile (açık kipin adımından)
    const guide = useGuide('planning', autoGuide);
    const { history, leaves, aiBlocked, ml } = usePlanningContext(workspace);
    const overall = useMemo(() => calibrator(history)({}), [history]);
    // Plan optimizasyonu: görev başına geçmiş sapma (birim + tür, yoksa genel) — gerçekleşen ÷ tahmin ortancası
    const calibrate = useMemo(() => {
        const fn = calibrator(history);
        return (t: Task) => fn({ unit: t.unit, issueType: t.issueType })?.median;
    }, [history]);
    const people = workspace.people;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="m-0 text-[22px] font-bold m-text">Planlama asistanı</h2>
                    <p className="m-0 mt-0.5 text-[15px] m-text-3">
                        Eğitime uygun kapanmış kayıt: {num(history.records.length)} / {num(history.report.closed)}
                        {overall ? ` · gerçekleşen efor tahminin medyan ${num(overall.median)} katı` : ''}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="m-btn m-btn-primary" onClick={() => setCalendarOpen(true)} title="Sprint planını haftalık proje takvimine aktarır: iş paketleri, sürümler, ekip yoğunluğu"><Icon name="calendar" size={18} />Takvime aktar</button>
                    {canEdit && onJiraUpdate && <JiraUpdateButton onUpdate={onJiraUpdate} onOpenSettings={onOpenJiraSettings} />}
                    {period && canEdit && onApplyJiraSync && (
                        <button type="button" className="m-btn m-btn-gray" onClick={() => { setExportOpen(null); setJiraOpen(false); setSyncPeriod(period); setSyncOpen(true); }}><Icon name="calendar" size={18} />Aralığı eşitle</button>
                    )}
                    {canEdit && onImportJira && (
                        <button type="button" className="m-btn m-btn-gray" aria-expanded={jiraOpen} onClick={() => { setExportOpen(null); setSyncOpen(false); setJiraOpen(v => !v); }}><Icon name="download" size={18} />Jira'dan geçmiş</button>
                    )}
                    {sendToJira && (
                        <button type="button" className="m-btn m-btn-gray" aria-expanded={!!exportOpen} onClick={() => (exportOpen ? setExportOpen(null) : sendToJira([]))}><Icon name="send" size={18} />Jira'ya gönder</button>
                    )}
                    <SelectionStrip className="m-segmented" role="tablist" label="Planlama kipi" selection={mode}>
                        <button type="button" role="tab" className="m-segment" aria-selected={mode === 'plan'} onClick={() => setMode('plan')}>Plan</button>
                        {/* RC planı her zaman görünür; RC takvimi yoksa sekme nedenini ve kurulumunu gösterir (UI-AKS-03) */}
                        <button type="button" role="tab" className="m-segment" aria-selected={mode === 'rc'} onClick={() => setMode('rc')}
                            title={pocPlanTemplateApplicable(project) ? undefined : 'RC adlı sprint yok: sekme sprintleri RC1, RC2 … olarak adlandırmayı önerir'}>RC planı</button>
                        <button type="button" role="tab" className="m-segment" aria-selected={mode === 'release'} onClick={() => setMode('release')}>Sürüm sihirbazı</button>
                        <button type="button" role="tab" className="m-segment" aria-selected={mode === 'simulate'} onClick={() => setMode('simulate')}>Plan simülasyonu</button>
                        <button type="button" role="tab" className="m-segment" aria-selected={mode === 'jira-sprints'} onClick={() => setMode('jira-sprints')}>Jira sprintleri</button>
                    </SelectionStrip>
                    <GuideButton onClick={() => guide.show(startStepFor(guide.guide, mode))} />
                </div>
            </div>
            {guide.open && <GuideTour guide={guide.guide} start={guide.start} onClose={guide.close} />}
            {calendarOpen && (
                <ProjectCalendarSheet project={project} people={people} leaves={leaves} canEdit={canEdit} onClose={() => setCalendarOpen(false)} onViewTask={onViewTask}
                    onSetSprints={canEdit ? onSetSprints : undefined} onSaveRules={canEdit ? onUpdatePlanRules : undefined} />
            )}
            {syncOpen && syncPeriod && canEdit && onApplyJiraSync && (
                <JiraSync key={`jira-sync-${project.id}-${syncPeriod.start}-${syncPeriod.end}`} project={project} period={syncPeriod} onApply={onApplyJiraSync} onOpenSettings={onOpenJiraSettings} onClose={() => setSyncOpen(false)} />
            )}
            {jiraOpen && canEdit && onImportJira && (
                <JiraHistoryImport key={`jira-${project.id}`} project={project} onImport={onImportJira} onOpenList={onOpenList} onOpenSettings={onOpenJiraSettings} onClose={() => setJiraOpen(false)} />
            )}
            {exportOpen && canEdit && onLinkJira && (
                <JiraExport key={`jira-out-${project.id}`} project={project} preselect={exportOpen.preselect} onLinked={onLinkJira} onClose={() => setExportOpen(null)} />
            )}
            {mode === 'plan' ? (
                <PlanBoard key={project.id} project={project} canEdit={canEdit} me={me} initialTaskIds={releaseTasks}
                    onSavePlan={plan => onSaveReleasePlan(project.id, plan)} onSetSprints={onSetSprints} onUpdateCalendar={onUpdateCalendar}
                    onViewTask={onViewTask} onOpenSimulation={() => setMode('simulate')}
                    people={people} leaves={leaves} calibrate={overall ? calibrate : undefined} calibrationHint={overall?.median} />
            ) : mode === 'record' ? (
                <NewRecordPlanner key={project.id} project={project} history={history} people={people} leaves={leaves} visibleProjectIds={visibleProjectIds} canEdit={canEdit} blindEstimate={aiPolicyOf(workspace).blindEstimate} aiBlocked={aiBlocked} ml={ml} onAddTask={onAddTask} onOpenList={onOpenList} onSendToJira={sendToJira} />
            ) : mode === 'release' ? (
                <ReleasePlanner key={project.id} project={project} me={me} history={history} people={people} leaves={leaves} visibleProjectIds={visibleProjectIds} canEdit={canEdit} blindEstimate={aiPolicyOf(workspace).blindEstimate} aiBlocked={aiBlocked} ml={ml}
                    initialPeriod={period} onViewTask={onViewTask} onOpenFilteredList={onOpenFilteredList}
                    onSavePlan={onSaveReleasePlan} onDeletePlan={onDeleteReleasePlan} onCommit={onCommitReleasePlan} onOpenGoals={onOpenGoals} onSendToJira={sendToJira} />
            ) : mode === 'rc' ? (
                <RcPlanView key={project.id} project={project} workspace={workspace} canEdit={canEdit} me={me} onViewTask={onViewTask} onApplyImport={canEdit ? onApplyRcImport : undefined} onSaveRcPlan={canEdit ? onSaveRcPlan : undefined} onOpenJiraSettings={onOpenJiraSettings} onNameSprints={canEdit ? onNameSprints : undefined} />
            ) : mode === 'jira-sprints' ? (
                <JiraSprintPlan project={project} onTransfer={canEdit ? onTransferJiraSprint : undefined} onOpenLocalSprint={onOpenLocalSprint} />
            ) : (
                <PlanSimulator key={project.id} project={project} history={history} people={people} leaves={leaves} visibleProjectIds={visibleProjectIds} onViewTask={onViewTask} />
            )}
        </div>
    );
};

export default ModernPlanning;
