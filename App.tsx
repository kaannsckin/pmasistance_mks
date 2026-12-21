
import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { View, Task, Resource, TaskStatus, Note, CustomerRequest, Objective, Project, Person, WorkspaceData, RagStatus, ProjectStatus, UserRole, PlanLockStatus, WorkPackage, UiStyle, ModernTheme, ColorMode, PermissionKey, EstimateLogEntry, JiraSyncSettings, ReleasePlan, GoldenItem, EvalRun, ModelEvalRun, BoardConfig, ProjectScheme, WorkflowConfig, TransitionRule, ProjectComponent, ProjectVersion, ProjectRoleDef, AutomationRule, ReportSchedule, PocScoreSettings, WrappedSongsConfig, WrappedSlidesConfig } from './types';
import { INITIAL_TASKS, INITIAL_RESOURCES, INITIAL_OBJECTIVES } from './constants';
import {
  WORKSPACE_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  createEmptyWorkspace,
  createProject,
  parseImportedJson,
  normalizeWorkspace,
  sanitizeLists,
  resolveWorkspaceFromStorage,
  serializeWorkspace,
} from './utils/workspace';
import { canEditPool, createAllocation, EffortField, getPlanLockStatus, ROLE_LABELS, setAllocationCell, upsertPlanLock } from './utils/allocations';
import { applyPoolImport, PoolImportResult } from './utils/poolImporter';
import { canAddAllocationRow, canAddAllocationToProject, canApplyProjectChange, canAssignProjectOwner, canChangePlanLock, canCreateProject, canDeleteAllocationRow, canWriteAllocationCell, canEditProjectContent, identityFor, identityOf, identityNeedsPerson as computeNeedsPerson, keepScopedWorkspaceEdits, managedDepartmentCode, ownsProject, visibleProjectIds } from './utils/rbac';
import { can, isConsoleRole, isManagementRole, PERMISSION_BY_KEY, resetRolePermissions, setRolePermission } from './utils/permissions';
import { applyPreset, projectPassesView, resetRoleView, roleViewOf, sectionOfView, taskPassesView, updateRoleView, VIEW_PRESETS, ViewPresetKey } from './utils/viewConfig';
import { AdminSection, ADMIN_SECTIONS } from './components/modern/adminSections';
import { portfolioHealth } from './utils/executive';
import { addSnapshot, buildSnapshot, ensureMonthlySnapshot } from './utils/snapshots';
import { cleanHealthConfig, ensureWeeklyHealthSnapshot, pmoRatingFor, setPmoRating } from './utils/healthModel';
import { aiPolicyOf, updateAiPolicy } from './utils/ai/policy';
import { cleanWrappedSongs } from './utils/wrappedSongs';
import { cleanWrappedSlides } from './utils/wrappedSlides';
import { appendReportAiLog, submitLogEntry } from './utils/ai/reportAiStats';
import { addReportGolden, appendReportEvalRun, removeReportGolden } from './utils/ai/reportEval';
import { VARIANT_META } from './utils/ai/reportVariants';
import { setProjectProfile } from './utils/ai/projectProfile';
import { resetReportGuide, saveDepartmentGuide, saveReportGuide } from './utils/ai/reportGuide';
import { setReportExemplar } from './utils/ai/reportExamples';
import { applyRuleAction, RuleAction, ruleActionLabel } from './utils/ai/reportRules';
import { stampLifecycle } from './utils/planning/lifecycle';
import { AutomationEffect, recordAutomation, runAutomation, runRuleNow, runScheduledAutomation } from './utils/automation';
import AutomationRulesSheet from './components/modern/AutomationRulesSheet';
import ReportSchedulesSheet from './components/modern/ReportSchedulesSheet';
import { buildReport, isReportDue, previousSnapshot, progressSnapshot, trClock, withSnapshot } from './utils/reportAutomation';
import { canTransition, DEFAULT_WORKFLOW, resolveTransition, taskStatusLabel, taskWorkflow, workflowKey, workflowOptions, WorkflowStatus } from './utils/workflow';
import { applyTransition, conditionProblem, needsInput, ruleFor, TransitionActor, TransitionEffect, TransitionInput, TransitionNeeds, transitionNeeds } from './utils/transitions';
import TransitionDialog from './components/modern/TransitionDialog';
import { describeNotify, fetchIntegrationHealth, fetchJiraBrowseBase, fetchJiraSyncPage, JiraIssueRecord, JiraIssueWorklog, sendNotification, updateJiraIssue } from './utils/integrations';
import { JiraBrowseContext } from './utils/jiraLink';
import { boardForProject, DEFAULT_SCHEME_ID, effectiveScheme, migrateTasksToWorkflow, schemeOf, schemeUsage, validateProjectWorkflow, validateScheme } from './utils/projectScheme';
import ProjectWorkflowSheet from './components/modern/ProjectWorkflowSheet';
import ProjectListsSheet, { ProjectSettingsTab } from './components/modern/ProjectListsSheet';
import { applyJiraSettings, JiraProjectSettings, jiraSettingsSummary } from './utils/planning/jiraProjectSettings';
import { linkEpics } from './utils/workPackages';
import ModernWhiteboard from './components/modern/whiteboard/ModernWhiteboard';
import ModernTests from './components/modern/tests/ModernTests';
import { useTestSnapshots } from './components/modern/tests/useTestSnapshots';
import { makeSnapshot as makeTestSnapshot, ruleContext as testRuleContext, snapshotDue as testSnapshotDue, withSnapshot as withTestSnapshot } from './utils/testBoard';
import { cleanRoleMembers, projectRolesOf } from './utils/projectRoles';
import { listId } from './utils/projectLists';
import { BulkTaskPatch, previewBulkTaskEdit } from './utils/bulkTaskEdit';
import { describeTaskDelete, previewTaskDelete, removeTasks } from './utils/taskDelete';
import { SprintChange } from './utils/planning/planBoard';
import { applyPlanChanges } from './utils/planning/planOptimizer';
import type { DayRange } from './utils/calendarRange';
import { moveSprintTasks } from './utils/planning/period';
import { applyJiraSprintTransfer, JiraSprintTransfer } from './utils/planning/jiraSprintImport';
import { deleteSprint as deleteSprintInProject, insertSprint as insertSprintInProject } from './utils/timelinePlan';
import { buildDeliveries, detectTaskEvents, NotificationDelivery } from './utils/notifications';
import { AllocationSuggestion, ApplyMode, applyAllocationSuggestions } from './utils/taskToAllocation';
import { applyBilledHoursActuals, planBilledHoursPoolAdditions, suggestBilledHoursActuals, BilledApplyMode, BilledHoursOptions, BilledHoursRecord } from './utils/billedHours';
import { buildTodoItems, TodoItem } from './utils/todoItems';
import { applyCloudMembership, getCloudMembership, loadCloudConfig, markCachedCloudWorkspace, pullWorkspace, sameCloudMembership, scheduleAutoPush } from './utils/cloudSync';
import { isDarkResolved, resolveColorMode, resolveModernTheme } from './utils/theme';
import { inspectStored, KvStore, openIndexedDbStore, rawStoreDump, requestPersistentStorage, WorkspacePersister } from './utils/workspaceStore';
import StoreRecovery, { StoreProblem } from './components/StoreRecovery';
import OtherTabNotice from './components/OtherTabNotice';
import { createTabLock, TabLock, TabRole } from './utils/tabLock';
import { confirmLeave, unsavedSummary } from './utils/unsavedGuard';
import { confirmDestructive } from './utils/confirmOnce';
import CloudSyncModal from './components/CloudSyncModal';
import Header from './components/Header';
import TaskGallery from './components/TaskGallery';
import ResourceManager from './components/ResourceManager';
import TaskFormModal from './components/TaskFormModal';
import TaskDetailModal from './components/TaskDetailModal';
import TeamsMessageModal from './components/TeamsMessageModal';
import KanbanView from './components/KanbanView';
import RoadmapView from './components/RoadmapView';
import SettingsModal from './components/SettingsModal';
import NotesView from './components/NotesView';
import AboutModal from './components/AboutModal';
import UserGuide from './components/UserGuide';
import AboutSheet from './components/modern/AboutSheet';
import CustomerRequestsView from './components/CustomerRequestsView';
import AIAssistant from './components/AIAssistant';
import GoalsView from './components/GoalsView';
import PortfolioView from './components/PortfolioView';
import DataPoolView from './components/DataPoolView';
import AllocationView from './components/AllocationView';
import ExecutiveView from './components/ExecutiveView';
import PersonDetailModal from './components/PersonDetailModal';
import RiskView from './components/RiskView';
import StatusReportModal from './components/StatusReportModal';
import DataHealthModal from './components/DataHealthModal';
import AuditLogModal from './components/AuditLogModal';
import PocImportModal, { PocImportChoice } from './components/PocImportModal';
import { applyPocImport, formatPercent, PocImportPackage } from './utils/pocFindings';
import { hasPocData } from './utils/pocProject';
import { refreshPocKpis } from './utils/pocKpi';
import { CommandItem } from './components/CommandPalette';
import { AssistantProvider } from './components/assistant/AssistantContext';
import { dialogProblem, DIALOGS, resolveScreen, SCREENS, UiCommand, UiEnv, UiResult } from './utils/ai/uiActions';
import AssistantPanel, { AssistantCommandPalette } from './components/assistant/AssistantPanel';
import { buildSuggestions, suggestionFacts } from './utils/ai/suggestions';
import { RagRef } from './utils/rag/sources';
import { AiAction, applyAction, validateAction } from './utils/ai/actions';
import WorkPackageManager from './components/WorkPackageManager';
import CalendarView from './components/CalendarView';
import { analyzeDataHealth, applyHealthFix, HealthFix } from './utils/dataHealth';
import { revertOwnerChange } from './utils/ownerChange';
import { appendAudit, AUDIT_ACTION_LABELS } from './utils/audit';
import { riskScore } from './utils/risks';
import { applyLeaveRange, LeaveDayRange, removeLeaveRange, upsertLeave } from './utils/availability';
import { withYearBaseline } from './utils/yearBaseline';
import { withDemand } from './utils/yearPlan';
import { AiReportAssessment, ProjectAiProfile, ReportAiLogEntry, ReportEvalRun, ReportGatePolicy, YearBaseline, SqueezeEntry, PlanningSettings, ProjectDemand, ExpectationStatus, ExpectationUrgency, HealthConfig, MeetingStatus, PestelItem, ReportFlow, ReportSettings, Risk, RoleViewConfig, SwotItem, WeeklyReport, PlanRules } from './types';
import ModernSidebar from './components/modern/ModernSidebar';
import MobileDock from './components/modern/MobileDock';
import ModernProjectHeader from './components/modern/ModernProjectHeader';
import ModernPlanning from './components/modern/ModernPlanning';
import NewRecordPanel from './components/modern/planning/NewRecordPanel';
import { appendEstimateLog } from './utils/planning/estimateLog';
import { applyCommit, CommitResult } from './utils/planning/releasePlan';
import { appendEvalRun } from './utils/planning/evaluation';
import { appendModelEval } from './utils/planning/ml/estimateModel';
import { JiraImportOptions, mergeJiraIssues } from './utils/planning/jiraImport';
import { linkJiraKeys } from './utils/planning/jiraExport';
import { departmentLeadIds } from './utils/staffing';
import { applyJiraSync, hasSyncWork, JiraPushOutcome, pullIssueIntoTasks, readSyncState, runFullSync, SOURCE_MANUAL_LIMIT, SyncProgress, writeSyncState } from './utils/planning/jiraSync';
import { syncProjectNow } from './components/modern/planning/syncNow';
import JiraSyncProgressPanel from './components/modern/JiraSyncProgress';
import { relativeTime } from './utils/recentChanges';
import { markPushed } from './utils/planning/jiraFieldSync';
import { ensureJiraPeople } from './utils/planning/jiraPeople';
import { reportEvmSnapshot } from './utils/evm';
import { useJiraAutoSync } from './components/modern/planning/useJiraAutoSync';
import { refreshWorklogsNow, useJiraWorklogRefresh } from './components/modern/planning/useJiraWorklogRefresh';
import { applyIssueWorklogs, scopedWorklogProject } from './utils/workforce';
import ModernPortfolio from './components/modern/ModernPortfolio';
import ProjectBoard from './components/modern/ProjectBoard';
import ModernProjectOverview from './components/modern/ModernProjectOverview';
import ModernTaskList from './components/modern/ModernTaskList';
import { useAppUpdate } from './utils/appUpdate';
import { downloadPocPlanWorkbook, pocPlanTemplateApplicable } from './utils/export/pocPlan/download';
import type { RcPlan } from './utils/planning/rcPlanStore';
import ModernExecutive from './components/modern/ModernExecutive';
import ModernRisks from './components/modern/ModernRisks';
import ModernRiskReport from './components/modern/ModernRiskReport';
import ModernExpectations from './components/modern/ModernExpectations';
import ModernGoals from './components/modern/ModernGoals';
import ModernRequests from './components/modern/ModernRequests';
import TaskFormSheet from './components/modern/TaskFormSheet';
import ModernTimeline, { CalendarSettings } from './components/modern/ModernTimeline';
import ModernTeam from './components/modern/ModernTeam';
import TaskDetailSheet from './components/modern/TaskDetailSheet';
import { markConverted, taskDraftFromRequest } from './utils/customerRequests';
import {
  canEditExpectation, canRespondExpectation, CATEGORY_LABELS, createExpectation, ExpectationDraft, isOwnExpectation,
  respondExpectation, setExpectationStatus, updateExpectationDraft, URGENCY_LABELS, urgencyCounts, visibleExpectations,
} from './utils/expectations';
import { AuroraSweep, Boing, BubblePop, Celebration, EggEvent, EggGuide, HyperdriveOverlay, ShipIt, SpaceMode, SprintCompletion } from './components/modern/Eggs';
import { sprintLabel } from './components/modern/taskMeta';
import { newlyCompletedSprints, sprintCompletionSummary } from './utils/sprintCompletion';
import ModernWeeklyReport from './components/modern/ModernWeeklyReport';
import ModernAdmin from './components/modern/ModernAdmin';
import ProfileSwitcherSheet from './components/modern/ProfileSwitcherSheet';
import { addProfile, initialsOf, removeProfile } from './utils/profiles';
import ModernMeetings from './components/modern/ModernMeetings';
import ModernWrapped from './components/modern/ModernWrapped';
import { AgentPanelArea, useAgentPanelConnected, useAgentPanelHashEntry } from './components/agentPanel/AgentPanelEntry';
import ModernNotes from './components/modern/ModernNotes';
import ModernTeamCapacity from './components/modern/ModernTeamCapacity';
import ModernDataPool from './components/modern/ModernDataPool';
import { ModernAssistantPanel, ModernChat } from './components/modern/ModernAssistant';
import WorkPackagesSheet from './components/modern/sheets/WorkPackagesSheet';
import PersonProfileSheet from './components/modern/sheets/PersonProfileSheet';
import ModernDashboard from './components/modern/dashboard/ModernDashboard';
import DataHealthSheet from './components/modern/sheets/DataHealthSheet';
import AuditLogSheet from './components/modern/sheets/AuditLogSheet';
import StatusReportSheet from './components/modern/sheets/StatusReportSheet';
import WeeklyCheckupSheet from './components/modern/sheets/WeeklyCheckupSheet';
import { jiraSettingsOf } from './utils/planning/jiraProjectSettings';
import { projectJiraKey } from './components/modern/useJiraTimesheet';
import { checkupWeeks, isCheckupTime, markCheckupSeen, wasCheckupSeen } from './utils/weeklyCheckup';
import {
  actorOf, canEditReport, isReportSteward, lintDictionary, markWeekEmailed, publishWeek, reportDictionary, reportFlowOf, reportSettingsOf, returnReportIn, saveReport, setReportAiAssessment, STAGE_LABELS, unpublishWeek, weekLabel,
} from './utils/weeklyReport';
import {
  canEditMeeting, canPlanMeeting, canReviewMeeting, createMeeting, isOwnMeeting, markHeld, MeetingDraft, reviewMeeting, setMeetingStatus, updateMeeting,
} from './utils/customerMeetings';
import { reportAttention } from './utils/reportAttention';
import { Icon } from './components/modern/icons';
import { createSequenceDetector, createWordDetector, EggTrigger, TYPED_EGGS } from './utils/easterEggs';
import { mergeImport } from './utils/importMerge';
import { cleanWorkspaceName, workspaceLabel } from './utils/branding';

const THEME_COLORS: Record<string, string> = {
  classic: '#2563eb',
  emerald: '#059669',
  purple: '#7c3aed',
  orange: '#ea580c',
};

// Denetim günlüğü RAG etiketleri ("Ne değişti?" akışı için)
const RAG_AUDIT_TR: Record<RagStatus, string> = { green: 'Yolunda', amber: 'Riskli', red: 'Kritik' };

const createSampleProject = (): Project =>
  createProject('Örnek Proje', {
    tasks: INITIAL_TASKS,
    resources: INITIAL_RESOURCES.map(r => ({ ...r, title: r.title || 'Uzman' })),
    objectives: INITIAL_OBJECTIVES,
  });

/** Modern arayüzde proje başlığının gösterildiği ekranlar */
const MODERN_PROJECT_VIEWS: View[] = [View.Dashboard, View.Whiteboard, View.Tests, View.Overview, View.Roadmap, View.Tasks, View.Kanban, View.Planning, View.Risks, View.Resources, View.Goals, View.Requests, View.Notes, View.AI];

const PROJECT_EDIT_DENIED = "Bu projeyi yalnız projenin PY'si düzenleyebilir; değişiklik kaydedilmedi.";

const App: React.FC = () => {
  const [currentView, setCurrentViewState] = useState<View>(View.Portfolio);
  // Ekran değişikliği kaydedilmemiş işi (haftalık rapor taslağı, görev formu) sormadan atmaz (UI-KRC-04)
  const setCurrentView = useCallback((v: React.SetStateAction<View>) => {
    if (!confirmLeave()) return;
    setCurrentViewState(v);
  }, []);
  // Ajan Paneli: menüde yalnız bu cihazda bağlantı varken; bağlantı yokken tek giriş #ajan-paneli adresi
  const agentPanelConnected = useAgentPanelConnected();
  useAgentPanelHashEntry(useCallback(() => setCurrentView(View.AgentPanel), [setCurrentView]));
  const [projectPeriods, setProjectPeriods] = useState(() => new Map<string, DayRange>());
  const [planningEntry, setPlanningEntry] = useState<{ projectId: string; query?: string; jiraPeriod?: DayRange; releaseTasks?: string[]; sprintTasks?: string[]; sprint?: number; planningMode?: 'plan' | 'record' | 'release' | 'simulate' | 'jira-sprints' } | null>(null);
  useEffect(() => { if (planningEntry) setPlanningEntry(null); }, [planningEntry]);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [jiraBrowse, setJiraBrowse] = useState<{ scope?: string; base: string }>();
  const [integrationRevision, setIntegrationRevision] = useState(0);
  const jiraBrowseScope = workspace?.cloudWorkspaceId;
  const workspaceReady = workspace !== null;
  useEffect(() => {
    if (!workspaceReady) return;
    const controller = new AbortController();
    setJiraBrowse(undefined);
    void fetchJiraBrowseBase(controller.signal).then(base => {
      if (base && !controller.signal.aborted) setJiraBrowse({ scope: jiraBrowseScope, base });
    }).catch(() => undefined);
    return () => controller.abort();
  }, [workspaceReady, jiraBrowseScope, integrationRevision]);

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  // Müşteri isteğinden açılan görev formu: kaydedilince istek "dönüştü" işaretlenir
  const [convertingRequestId, setConvertingRequestId] = useState<string | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [viewingTask, setViewingTask] = useState<Task | null>(null);
  const [isTeamsModalOpen, setIsTeamsModalOpen] = useState(false);
  const [teamsTask, setTeamsTask] = useState<Task | null>(null);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isUserGuideOpen, setIsUserGuideOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [viewingPersonId, setViewingPersonId] = useState<string | null>(null);
  const [isStatusReportOpen, setIsStatusReportOpen] = useState(false);
  const [checkupProjectId, setCheckupProjectId] = useState<string | null>(null);
  const [isHealthModalOpen, setIsHealthModalOpen] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isWpManagerOpen, setIsWpManagerOpen] = useState(false);
  // Klasik arayüzde "Pano" sekmesi: Jira tarzı durum panosu ya da sprint planı
  const [classicBoardMode, setClassicBoardMode] = useState<'status' | 'sprint'>('status');
  const [isPocImportOpen, setIsPocImportOpen] = useState(false);
  // Modern arayüz: dar ekranda kenar çubuğu çekmecesi, "yeni proje" isteği, sürprizler
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // Görevler: tahminli yeni kayıt paneli (eski Planlama › Yeni kayıt)
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  // Geniş ekranda sol menünün dar (yalnız simge) hâli; tercih bu tarayıcıda saklanır
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => { try { return localStorage.getItem('pm-sidebar-collapsed') === '1'; } catch { return false; } });
  const toggleSidebarCollapsed = useCallback(() => setIsSidebarCollapsed(v => {
    try { localStorage.setItem('pm-sidebar-collapsed', v ? '0' : '1'); } catch { /* gizli pencere */ }
    return !v;
  }), []);
  const [newProjectRequest, setNewProjectRequest] = useState(0);
  const [egg, setEgg] = useState<EggEvent | null>(null);
  // Geri al yalnız kendi işlemini geri çevirir (UI-KRC-26): eskiden tüm çalışma alanının anlık görüntüsü
  // geri yazılıyor, aradaki 7 sn içinde yapılan başka değişiklikler sessizce siliniyordu.
  // revert null dönerse geri alma güvenli değildir (ör. AI önerisinden sonra başka değişiklik yapıldı).
  const [undo, setUndo] = useState<{ message: string; revert: (ws: WorkspaceData) => WorkspaceData | null } | null>(null);
  // İş akışı kuralı bildirimi (izin verilmeyen geçiş, eksik zorunlu alan)
  const [flowNotice, setFlowNotice] = useState<string | null>(null);
  // Projeye özel iş akışı penceresi (proje kimliği)
  const [workflowSheetProject, setWorkflowSheetProject] = useState<string | null>(null);
  // Bileşen ve sürüm listeleri penceresi (proje kimliği)
  const [listsSheetProject, setListsSheetProject] = useState<string | null>(null);
  const [listsSheetTab, setListsSheetTab] = useState<ProjectSettingsTab | undefined>(undefined);
  const openProjectSettings = useCallback((projectId: string, tab?: ProjectSettingsTab) => { setListsSheetTab(tab); setListsSheetProject(projectId); }, []);
  const [automationSheetProject, setAutomationSheetProject] = useState<string | null>(null);
  const [reportSheetProject, setReportSheetProject] = useState<string | null>(null);
  useEffect(() => { if (!flowNotice) return; const id = window.setTimeout(() => setFlowNotice(null), 6000); return () => window.clearTimeout(id); }, [flowNotice]);
  const [storageFull, setStorageFull] = useState(false);
  // Yerel kayıt kapalıyken depoya yazılan son hâl (UI-AKS-31)
  const lastPersisted = useRef<WorkspaceData | null>(null);
  const [storageWarnClosed, setStorageWarnClosed] = useState(false);
  const undoTimer = useRef<number | undefined>(undefined);
  const workspaceRef = useRef<WorkspaceData | null>(null);

  const [isInitialized, setIsInitialized] = useState(false);
  const [cloudStartupProblem, setCloudStartupProblem] = useState<string>();
  const persister = useRef<WorkspacePersister | null>(null);
  const cacheClearedWorkspace = useCallback((empty: WorkspaceData) => {
    if (persister.current) persister.current.save(empty);
    else {
      try { localStorage.setItem(WORKSPACE_STORAGE_KEY, serializeWorkspace(empty, false)); }
      catch { /* The browser may have disabled its local storage. */ }
    }
  }, []);
  const clearCloudViews = useCallback(() => {
    setUndo(null);
    setViewingTask(null);
    setEditingTask(null);
    setTeamsTask(null);
    setIsDetailModalOpen(false);
    setIsFormModalOpen(false);
    setIsTeamsModalOpen(false);
    setConvertingRequestId(null);
    setCurrentView(View.Portfolio);
  }, []);
  const clearCloudWorkspace = useCallback(() => {
    markCachedCloudWorkspace(null);
    clearCloudViews();
    const previous = workspaceRef.current;
    if (!previous) return;
    const empty = { ...createEmptyWorkspace(), settings: previous.settings };
    cacheClearedWorkspace(empty);
    setWorkspace(empty);
  }, [cacheClearedWorkspace, clearCloudViews]);
  const openProfile = useCallback(() => {
    // Bulutta rol üyelikten gelir; demo hesabı (tüm roller) profil seçer
    if (loadCloudConfig()?.workspaceId && !workspaceRef.current?.cloudMembership?.allRoles) setIsCloudModalOpen(true);
    else setIsProfileOpen(true);
  }, []);

  // ---- Açılış: IndexedDB → (taşıma) localStorage v2 → v1 migration → örnek proje ----
  // Kalıcı depo IndexedDB (parçalı, kota sorunu yok); yoksa localStorage
  // Açılamayan depo: uygulama hiçbir şey yazmaz, kurtarma ekranı gösterilir (UI-KRC-01).
  // Okunamayan veri "boş" sayılıp üzerine örnek çalışma alanı yazılırsa geri dönülmez biçimde kaybolur.
  const [storeProblem, setStoreProblem] = useState<StoreProblem | null>(null);
  // Okunamayan, açılmayan ama depoda korunan proje kayıtları (UI-KRC-21)
  const [damagedProjects, setDamagedProjects] = useState<{ id: string; name: string }[]>([]);
  // Okunamayıp boş alınan liste alanları (açılışta)
  const [storeWarnings, setStoreWarnings] = useState<string[]>([]);
  const rawStore = useRef<{ kv: KvStore | null; records: Map<string, unknown> | null }>({ kv: null, records: null });
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const fail = (problem: StoreProblem) => { if (!cancelled) setStoreProblem(problem); };
    const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
    (async () => {
      const kv = await openIndexedDbStore();
      rawStore.current.kv = kv;
      let stored: { workspace: WorkspaceData; orphans: string[]; damaged: { id: string; name: string }[] } | null = null;
      if (kv) {
        let records: Map<string, unknown>;
        try { records = await kv.readAll(); } catch (e) {
          console.error('Tarayıcı deposu okunamadı', e);
          fail({ reason: 'read', detail: message(e) });
          return;
        }
        rawStore.current.records = records;
        const state = inspectStored(records);
        if (state.kind === 'unreadable') {
          fail(state.reason === 'format' ? { reason: 'format', format: state.format } : { reason: 'meta' });
          return;
        }
        if (state.kind === 'ok') stored = state;
      }
      if (cancelled) return;
      try {
        // IndexedDB'de veri varsa o esastır; yarıda kalmış taşımadan kalan localStorage kopyası silinir
        if (stored) { try { localStorage.removeItem(WORKSPACE_STORAGE_KEY); localStorage.removeItem(LEGACY_STORAGE_KEY); } catch { /* yok */ } }
        const v2Json = stored ? null : localStorage.getItem(WORKSPACE_STORAGE_KEY);
        const legacyJson = stored ? null : localStorage.getItem(LEGACY_STORAGE_KEY);
        const fromLocal = stored ? null : resolveWorkspaceFromStorage(v2Json, legacyJson).workspace;
        // localStorage'da veri var ama okunamıyorsa üzerine yazılmaz
        if (!stored && !fromLocal && (v2Json || legacyJson)) {
          const local: [string, unknown][] = [];
          if (v2Json) local.push([WORKSPACE_STORAGE_KEY, v2Json]);
          if (legacyJson) local.push([LEGACY_STORAGE_KEY, legacyJson]);
          rawStore.current.records = new Map(local);
          fail({ reason: 'local' });
          return;
        }
        // Dizi olması gereken tek bir alanın bozuk olması (ör. kişiler null) bütün çalışma alanını
        // kilitlemesin: alan boş alınır, kullanıcıya söylenir; özgün kayıt "Ham veriyi indir"le alınabilir
        const listWarnings: string[] = [];
        const resolved = stored ? normalizeWorkspace(sanitizeLists(stored.workspace as unknown as Record<string, unknown>, listWarnings)) : fromLocal;
        if (listWarnings.length) setStoreWarnings(listWarnings);
        const cloudConfig = loadCloudConfig();
        let initial: WorkspaceData;
        let clearCachedAccess = false;
        if (cloudConfig?.workspaceId) {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
          const access = await getCloudMembership(cloudConfig.workspaceId, signal).catch(() => null);
          if (cancelled) return;
          if (access?.membership && cloudConfig.linkedUserId === access.userId && resolved?.cloudWorkspaceId === cloudConfig.workspaceId && resolved.settings.isLocalPersistenceEnabled !== false
            && sameCloudMembership(resolved.cloudMembership, access.membership) && sameCloudMembership(cloudConfig.membership, access.membership)) {
            markCachedCloudWorkspace(cloudConfig);
            initial = applyCloudMembership(resolved, access.membership, cloudConfig.workspaceId);
          } else {
            const retrySignal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
            const result = access?.membership ? await pullWorkspace(cloudConfig.workspaceId, retrySignal).catch(() => null) : null;
            if (cancelled) return;
            const empty = createEmptyWorkspace();
            const device = resolved ? { ...empty, settings: resolved.settings } : empty;
            if (result?.workspace) initial = result.workspace(device);
            else {
              initial = device;
              clearCachedAccess = !!access && !access.error && (access.userId !== cloudConfig.linkedUserId
                || !access.membership || !sameCloudMembership(access.membership, cloudConfig.membership));
              markCachedCloudWorkspace(null);
              setCloudStartupProblem(access?.error || result?.message || 'Çalışma alanı erişimi doğrulanamadı. Oturumunuzu veya yönetici atamanızı kontrol edin.');
              setIsCloudModalOpen(true);
            }
          }
        } else if (resolved) {
          // Ayın ilk açılışında otomatik baseline (plan kayması trendi için) ve
          // haftalık sağlık fotoğrafı (sağlık modelinin eğitim verisi)
          const local = resolved.cloudMembership ? { ...createEmptyWorkspace(), settings: resolved.settings } : resolved;
          const withBaseline = ensureMonthlySnapshot(local) || local;
          initial = ensureWeeklyHealthSnapshot(withBaseline) || withBaseline;
        } else {
          const sample = createSampleProject();
          initial = { ...createEmptyWorkspace(), projects: [sample], activeProjectId: sample.id };
        }
        if (kv) {
          // localStorage'daki veri ilk başarılı yazımdan sonra silinir (kotayı boşaltır, eski kopya kalmaz)
          let migrate = !stored;
          // Taban: depodaki hâlin normalize edilmiş biçimi (proje nesneleri aynı kalır; açılışta yeniden yazılmaz)
          persister.current = new WorkspacePersister(kv, stored ? resolved : null, ok => {
            setStorageFull(!ok);
            if (ok) {
              setStorageWarnClosed(false);
              if (migrate) { migrate = false; try { localStorage.removeItem(WORKSPACE_STORAGE_KEY); localStorage.removeItem(LEGACY_STORAGE_KEY); } catch { /* yok */ } }
            }
          }, stored?.orphans, stored?.damaged.map(d => d.id));
          requestPersistentStorage();
        }
        if (clearCachedAccess) cacheClearedWorkspace(initial);
        if (stored?.damaged.length) setDamagedProjects(stored.damaged);
        setWorkspace(initial);
        setIsInitialized(true);
      } catch (e) {
        // Bozuk alanlı kayıt ya da engellenmiş depo: sonsuz yükleme yerine kurtarma ekranı (UI-KRC-08)
        console.error('Çalışma alanı açılamadı', e);
        persister.current = null;
        fail({ reason: 'open', detail: message(e) });
      }
    })();
    return () => { cancelled = true; controller.abort(); };
  }, [cacheClearedWorkspace]);

  const activeCloudId = workspace?.cloudWorkspaceId;
  useEffect(() => {
    if (!activeCloudId) return;
    const controller = new AbortController();
    let checking = false;
    const check = async () => {
      if (checking || document.visibilityState === 'hidden') return;
      checking = true;
      try {
        const config = loadCloudConfig();
        const access = config?.workspaceId ? await getCloudMembership(config.workspaceId, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])) : null;
        if (controller.signal.aborted || access?.error) return;
        if (!access?.membership || access.userId !== config?.linkedUserId) {
          markCachedCloudWorkspace(null);
          clearCloudWorkspace();
          setCloudStartupProblem('Çalışma alanına erişiminiz değişti. Erişimi bulut penceresinden kontrol edin.');
          setIsCloudModalOpen(true);
        } else if (config?.workspaceId && (config.workspaceId !== activeCloudId || !sameCloudMembership(config.membership, access.membership))) {
          markCachedCloudWorkspace(null);
          const result = await pullWorkspace(config.workspaceId, AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]));
          if (controller.signal.aborted) return;
          clearCloudViews();
          const update = result.workspace;
          if (update) setWorkspace(prev => prev ? update(prev) : prev);
          else {
            clearCloudWorkspace();
            setCloudStartupProblem(result.message || 'Yeni çalışma alanı kapsamı yüklenemedi.');
            setIsCloudModalOpen(true);
          }
        }
      } catch { /* A temporary connection problem does not confirm a permission change. */ }
      finally { checking = false; }
    };
    const timer = window.setInterval(() => void check(), 30_000);
    const recheck = () => { void check(); };
    window.addEventListener('focus', recheck);
    window.addEventListener('storage', recheck);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', recheck);
      window.removeEventListener('storage', recheck);
    };
  }, [activeCloudId, clearCloudViews, clearCloudWorkspace]);

  // ---- Tek etkin sekme (UI-KRC-02, UI-KRC-13): yalnız kilidi tutan sekme depoya yazar ----
  const [tabRole, setTabRole] = useState<TabRole>('checking');
  const tabLock = useRef<TabLock | null>(null);
  const releasedUnsaved = useRef<string | null>(null);
  useEffect(() => {
    // Sayfa ömründe bir kez: StrictMode'un deneme amaçlı söküp yeniden kurması kilidi bırakıp
    // sekmeyi yanlışlıkla edilgen yapmasın. Sayfa kapanınca tarayıcı kilidi kendisi bırakır.
    if (tabLock.current) return;
    tabLock.current = createTabLock({
      onRole: setTabRole,
      // Devirden önce bekleyen yazımlar biter; bu sekme bir daha yazmaz. Kaydedilmemiş iş (form,
      // rapor taslağı) depoya hiç girmemiştir: devreden sekme bunu "kaydedildi" diye geçmez (UI-KRC-19)
      beforeRelease: async () => { releasedUnsaved.current = unsavedSummary(); await persister.current?.pause(); },
      unsaved: unsavedSummary,
    });
    tabLock.current.start();
  }, []);

  const handleDownloadRawStore = useCallback(() => {
    const records = rawStore.current.records;
    if (!records || !records.size) return;
    const blob = new Blob([rawStoreDump(records)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `planasistan-ham-depo-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);
  // Yalnız kullanıcı açıkça onaylayınca: depoyu boşaltıp baştan açar
  const handleRecoveryReset = useCallback(async () => {
    try { await rawStore.current.kv?.clear(); } catch (e) { console.error('Tarayıcı deposu temizlenemedi', e); }
    try { localStorage.removeItem(WORKSPACE_STORAGE_KEY); localStorage.removeItem(LEGACY_STORAGE_KEY); } catch { /* yok */ }
    window.location.reload();
  }, []);

  const settings = workspace?.settings;
  // Aktif projenin admin yapılandırma şeması (iş akışı, kayıt türleri, zorunlu alanlar, pano)
  const activeScheme = useMemo(
    () => effectiveScheme({ projectSchemes: workspace?.projectSchemes }, workspace?.projects.find(p => p.id === workspace.activeProjectId)),
    [workspace?.projectSchemes, workspace?.projects, workspace?.activeProjectId]
  );
  // Açık proje yalnız kimliğin kapsamından seçilir (UI-AKS-02): PY başka PY'nin projesini (görevleri,
  // notları) hiçbir yoldan açamaz; kayıtlı ya da bir ekranın verdiği kapsam dışı activeProjectId yok sayılır
  const activeProject = useMemo(() => {
    if (!workspace?.activeProjectId) return null;
    const project = workspace.projects.find(p => p.id === workspace.activeProjectId);
    return project && visibleProjectIds(workspace, identityOf(workspace)).has(project.id) ? project : null;
  }, [workspace]);

  // Sprint tamamlama animasyonu: etkin projede bir sprintin son açık görevi hangi yoldan
  // (pano, liste, görev ayrıntısı, toplu düzenleme, eşitleme) biterse bitsin bir kez gösterilir.
  // Proje açılışı ya da proje değişimi tetiklemez; projenin tamamı bittiyse proje kutlaması yeterlidir.
  const sprintWatch = useRef<{ id: string; tasks: Task[] } | null>(null);
  useEffect(() => {
    const previous = sprintWatch.current;
    sprintWatch.current = activeProject ? { id: activeProject.id, tasks: activeProject.tasks } : null;
    if (!activeProject || !previous || previous.id !== activeProject.id || previous.tasks === activeProject.tasks) return;
    const completed = newlyCompletedSprints(previous.tasks, activeProject.tasks);
    if (!completed.length || activeProject.tasks.every(t => t.status === TaskStatus.Done)) return;
    const sprint = completed[completed.length - 1];
    setEgg({
      kind: 'sprint', title: `${sprintLabel(sprint, activeProject.settings.sprintNames)} tamamlandı!`,
      summary: sprintCompletionSummary(activeProject, sprint), more: completed.length - 1,
    });
  }, [activeProject]);

  // ---- Kimlik + kapsam ----
  const identity = useMemo(() => (workspace ? identityOf(workspace) : { role: 'py' as UserRole }), [workspace]);
  // Yazma hakkı biterse (kimlik ya da açık proje değişti) açık görev formu kapanır; hak geri
  // geldiğinde eski form kendiliğinden yeniden görünmez
  const canWriteActive = !!workspace && !!activeProject && canEditProjectContent(workspace, identity, activeProject.id);
  useEffect(() => { if (isFormModalOpen && !canWriteActive) setIsFormModalOpen(false); }, [isFormModalOpen, canWriteActive]);
  // Bölüm sorumluları uygun kişi aramasında aday sayılmaz (B-008)
  const departmentLeads = useMemo(() => departmentLeadIds(workspace?.departments), [workspace?.departments]);
  // Ekran yetkileri (admin değiştirebilir; not gizliliği kilitli)
  const canExecutive = can(identity, 'screen.executive');
  const canAdmin = can(identity, 'screen.admin');
  const canNotes = can(identity, 'notes.private');
  // Uygulama araçları (admin yetkileri): denetim günlüğü, yedek, veri sağlığı
  const canAudit = can(identity, 'app.audit');
  const canBackup = can(identity, 'app.backup');
  const canDataHealth = can(identity, 'app.dataHealth');
  // Admin rolü yalnız yönetici konsolunu kullanır (proje yönetimi ekranları yok)
  const consoleMode = !!workspace && isConsoleRole(identity.role);
  const [adminSection, setAdminSection] = useState<AdminSection>('permissions');
  // Rolün görünüm ayarı (admin): sekmeler, kartlar, kayıt süzgeçleri, sıralamalar
  const roleView = useMemo(() => roleViewOf({ viewConfig: workspace?.viewConfig, currentRole: identity.role }), [workspace?.viewConfig, identity.role]);
  const notesBlocked = !canNotes && (currentView === View.Notes || currentView === View.Requests);
  // Yetkisi olmayan ekrandan çık: notlar → yönetim (görebiliyorsa) ya da portföy; admin → konsol
  useEffect(() => {
    if (!workspace) return;
    if (consoleMode) { if (currentView !== View.Admin) setCurrentView(View.Admin); }
    else if (notesBlocked) setCurrentView(canExecutive ? View.Executive : View.Portfolio);
    else if ((currentView === View.Executive && !canExecutive) || (currentView === View.Admin && !canAdmin)) setCurrentView(View.Portfolio);
  }, [workspace, currentView, notesBlocked, canExecutive, canAdmin, consoleMode]);
  // Admin'in gizlediği proje sekmesinden genel bakışa dön (modern arayüz)
  useEffect(() => {
    const key = settings?.uiStyle === 'modern' ? sectionOfView(currentView) : undefined;
    if (key && !roleView.projectSections.has(key)) setCurrentView(View.Overview);
    // Planlama asistanı yalnız modern arayüzde var
    else if (settings && settings.uiStyle !== 'modern' && currentView === View.Planning) setCurrentView(View.Tasks);
  }, [currentView, roleView, settings?.uiStyle]);
  const visibleProjects = useMemo(() => {
    if (!workspace || consoleMode) return [];
    const ids = visibleProjectIds(workspace, identity);
    return workspace.projects.filter(p => ids.has(p.id) && projectPassesView(roleView, p));
  }, [workspace, identity, roleView, consoleMode]);
  // Portföy sağlığı: Yönetim ekranıyla aynı hesaplanan skor ve bant (UI-AKS-01).
  // Kenar çubuğu noktaları da buna dayanır (71 projede ~13 ms).
  const portfolioHealthById = useMemo(() => {
    if (!workspace || consoleMode) return undefined;
    return new Map(portfolioHealth(workspace, new Date().getFullYear()).projects.map(h => [h.projectId, { score: h.score, band: h.band }] as const));
  }, [workspace, consoleMode]);
  const needsPerson = useMemo(() => computeNeedsPerson(identity), [identity]);
  const visibleProjectIdSet = useMemo(() => new Set(visibleProjects.map(p => p.id)), [visibleProjects]);

  // ---- Yönetimden beklentiler (kapsam + rozet) ----
  const visibleExps = useMemo(() => (workspace ? visibleExpectations(workspace, identity) : []), [workspace, identity]);
  // Yönetim: yanıtlanmamışlar; açanlar: aktif beklentileri
  const expectationBadge = useMemo(() => {
    const c = urgencyCounts(visibleExps);
    return canRespondExpectation(identity) ? c.unanswered : c.total;
  }, [visibleExps, identity]);
  // Yönetim panelinden aciliyete göre açılınca sayfanın ilk süzgeci
  const [expectationUrgency, setExpectationUrgency] = useState<ExpectationUrgency | undefined>(undefined);
  useEffect(() => {
    if (currentView !== View.Expectations) setExpectationUrgency(undefined);
  }, [currentView]);

  // ---- Veri sağlığı (hata + uyarı sayısı rozet için) ----
  const healthAlerts = useMemo(() => {
    if (!workspace) return 0;
    const { counts } = analyzeDataHealth(workspace);
    return counts.error + counts.warn;
  }, [workspace]);

  // ---- Yapılacaklar (mevcut veriden türetilir, role göre filtreli) ----
  const todoItems = useMemo(() => (workspace ? buildTodoItems(workspace) : []), [workspace]);
  // Haftalık rapor / müşteri görüşmeleri rozetleri (kenar çubuğu)
  const attention = useMemo(() => (workspace ? reportAttention(workspace) : { reportBadge: 0, meetingBadge: 0, items: [] }), [workspace]);

  const handleTodoNavigate = useCallback((item: TodoItem) => {
    if (!confirmLeave()) return;
    // Proje bağlamı gerekiyorsa önce o projeyi aç, sonra ekrana geç
    if (item.projectId) {
      setWorkspace(prev => (prev && visibleProjectIds(prev, identityOf(prev)).has(item.projectId!) ? { ...prev, activeProjectId: item.projectId! } : prev));
    }
    setCurrentView(item.view);
  }, []);

  // ---- Tema / gece modu ----
  // Gündüz/Gece/Sistem tercihi <html class="dark"> ile uygulanır; Tailwind'in
  // dark: sınıfları ve modern.css aynı sinyali okur. 'Sistem' seçiliyken işletim
  // sistemi tercihi değiştikçe görünüm de anında değişir.
  const colorMode = resolveColorMode(settings);
  const modernTheme = resolveModernTheme(settings);
  const [systemDark, setSystemDark] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const isDark = isDarkResolved(colorMode, systemDark);
  useEffect(() => {
    // Çalışma alanı yüklenene dek index.html'deki erken karar geçerli kalsın
    if (!settings) return;
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    try { localStorage.setItem('pm-color-mode', colorMode); } catch { /* gizli pencere vb. */ }
    // Tema değişkenleri kök öğede değil uygulama kabında; tarayıcı çubuğu rengi oradan okunur
    const host = document.querySelector('.ui-modern') || document.documentElement;
    const themeColor = getComputedStyle(host).getPropertyValue(host === document.documentElement ? '--app-primary' : '--m-bg').trim();
    if (themeColor) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor);
  }, [settings, isDark, colorMode, modernTheme]);

  // Yerel kayıt kapalıyken kaydedilmemiş değişiklik varsa sayfa kapanırken tarayıcı sorar (UI-AKS-31)
  const persistenceOffDirty = !!workspace && !workspace.cloudWorkspaceId && workspace.settings.isLocalPersistenceEnabled === false && !!lastPersisted.current
    && Object.keys(workspace).some(k => k !== 'settings' && (workspace as unknown as Record<string, unknown>)[k] !== (lastPersisted.current as unknown as Record<string, unknown>)[k]);
  useEffect(() => {
    if (!persistenceOffDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [persistenceOffDirty]);

  // ---- Kalıcılık ----
  useEffect(() => {
    // Yalnız etkin sekme yazar; kilit durumu belli olana kadar ve devirden sonra yazılmaz
    if (!isInitialized || !workspace || cloudStartupProblem || tabRole !== 'active') return;
    // Yerel kayıt kapalıyken:
    // - Bulut çalışma alanında projelerin tarayıcıdaki kopyası tutulmaz (veri bulutta; paylaşılan
    //   bilgisayarda iz kalmaz).
    // - Yerel çalışma alanında depodaki veri silinmez, yalnız yeni değişiklikler yazılmaz (UI-AKS-31):
    //   eskiden boş proje listesi yazılıyor, kayıtlı bütün projeler uyarısız siliniyordu. Ayar
    //   değişikliği (kaydın kapalı olduğu bilgisi) yine yazılır; açılınca güncel hâl yazılır.
    let toPersist = workspace;
    if (workspace.settings.isLocalPersistenceEnabled === false) {
      if (workspace.cloudWorkspaceId) {
        toPersist = { ...workspace, projects: [], activeProjectId: null };
        lastPersisted.current = null;
      } else {
        if (!lastPersisted.current) lastPersisted.current = workspace;
        toPersist = { ...lastPersisted.current, settings: workspace.settings };
      }
    } else {
      lastPersisted.current = workspace;
    }
    if (persister.current) {
      // Yalnız değişen projeler ve meta yazılır; hata (kota) sonucu geri bildirimle gelir
      persister.current.save(toPersist);
    } else {
      // IndexedDB yok: localStorage. Kota aşılırsa uygulama çökmesin; kullanıcı uyarılır
      try {
        localStorage.setItem(WORKSPACE_STORAGE_KEY, serializeWorkspace(toPersist, false));
        setStorageFull(false);
        setStorageWarnClosed(false);
      } catch (e) {
        console.error('Çalışma alanı tarayıcıya kaydedilemedi', e);
        setStorageFull(true);
      }
    }
    // Bulut bağlıysa değişiklikleri gecikmeli gönder (yerel-öncelikli senkron)
    scheduleAutoPush(workspace);
  }, [workspace, isInitialized, cloudStartupProblem, tabRole]);

  // ---- Merkezi güncelleme yardımcıları ----
  const updateWorkspace = useCallback((updater: (ws: WorkspaceData) => WorkspaceData) => {
    setWorkspace(prev => (prev ? keepScopedWorkspaceEdits(prev, updater(prev)) : prev));
  }, []);

  const handleApplyHealthFix = useCallback((fix: HealthFix) => {
    updateWorkspace(ws => {
      if (!can(identityOf(ws), 'app.dataHealth')) return ws;
      const next = applyHealthFix(ws, fix);
      const summary = fix.kind === 'deleteAllocation' ? 'Yetim tahsis silindi'
        : fix.kind === 'addPersonFromName' ? `Havuza kişi eklendi: ${fix.name}`
        : 'Risk sahibi havuza bağlandı';
      return appendAudit(next, 'health.fix', summary);
    });
  }, [updateWorkspace]);

  // En güncel workspace'i ref'te tut (geri-al anlık görüntüsü için)
  useEffect(() => { workspaceRef.current = workspace; }, [workspace]);

  // Komut paleti kısayolu (Cmd/Ctrl+K)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setIsPaletteOpen(o => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Sürpriz: Konami kodu (↑↑↓↓←→←→BA) → uzay modu; modern arayüzde yazılan
  // kelimeler: "egg"/"yumurta" → rehber, "pop" · "aurora" · "ship" · "boing" → tema
  // sürprizleri (yazı alanlarında ve Ctrl/⌘ kısayollarında dinlenmez)
  const isModernRef = useRef(false);
  useEffect(() => {
    const feed = createSequenceDetector();
    const word = createWordDetector(TYPED_EGGS);
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (feed(e.key)) { setEgg({ kind: 'space' }); return; }
      const hit = word(e.key);
      if (!hit || !isModernRef.current) return;
      setEgg(hit === 'egg' || hit === 'yumurta' ? { kind: 'guide' } : { kind: hit });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Kısa bildirim ve ekran okuyucu duyurusu (geri al sonucu gibi)
  const [notice, setNotice] = useState<string | null>(null);
  const [liveText, setLiveText] = useState('');
  const noticeTimer = useRef<number | undefined>(undefined);
  const announce = useCallback((message: string, visual = true) => {
    setLiveText('');
    window.setTimeout(() => setLiveText(message), 50);
    if (!visual) return;
    window.clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);
  useEffect(() => () => { window.clearTimeout(noticeTimer.current); window.clearTimeout(undoTimer.current); }, []);

  // Geri-al bildirimi (silme gibi yıkıcı aksiyonlar için)
  const showUndo = useCallback((message: string, revert: (ws: WorkspaceData) => WorkspaceData | null) => {
    announce(message, false);
    window.clearTimeout(undoTimer.current);
    setUndo({ message, revert });
    undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
  }, [announce]);
  // Birden çok yeri değiştiren işlem (AI önerisi, Jira eşitlemesi): işlemden hemen sonraki hâl
  // kaydedilir; geri al yalnız o hâl hâlâ duruyorsa (arada başka değişiklik yoksa) öncekine döner.
  // İşlem durumu sonraki çizimde oturduğundan "sonraki hâl" bir etkiyle yakalanır.
  const undoApplied = useRef<WorkspaceData | null | undefined>(undefined);
  const showUndoSnapshot = useCallback((message: string, before: WorkspaceData) => {
    undoApplied.current = undefined;
    showUndo(message, ws => (undoApplied.current !== undefined && ws === undoApplied.current ? before : null));
  }, [showUndo]);
  useEffect(() => {
    if (undo && undoApplied.current === undefined) undoApplied.current = workspace;
  }, [undo, workspace]);
  const handleUndo = useCallback(() => {
    if (!undo) return;
    setUndo(null);
    const current = workspaceRef.current;
    const next = current ? undo.revert(current) : null;
    if (!next) { announce('Geri alınamadı: bu işlemden sonra başka değişiklik yapıldı.'); return; }
    workspaceRef.current = next;
    setWorkspace(next);
    announce('Geri alındı.');
  }, [undo, announce]);

  // ---- Bildirim şeması: yerel görev değişikliklerinden olay → alıcılar ----
  // Güncelleyici içinde kuyruğa alınır (anahtarla tekilleştirilir), çizimden sonra gönderilir.
  const notifyQueue = useRef<NotificationDelivery[]>([]);
  const notifySent = useRef<Set<string>>(new Set());
  const notifyWarned = useRef(false);
  const queueNotifications = (ws: WorkspaceData, project: Project, prev: Task[], next: Task[]) => {
    const scheme = effectiveScheme(ws, project);
    if (!scheme.notifications?.length) return;
    const events = detectTaskEvents(prev, next);
    if (!events.length) return;
    const id = identityOf(ws);
    const me = ws.people.find(x => x.id === id.personId);
    notifyQueue.current.push(...buildDeliveries(events, scheme.notifications, {
      project, people: ws.people, wf: scheme.workflow, roleDefs: projectRolesOf(ws), actorName: me ? `${me.firstName} ${me.lastName}`.trim() : undefined,
    }));
  };
  useEffect(() => {
    // Kuyruk içinde de tekilleştir (güncelleyici iki kez çalışabilir — React StrictMode)
    const pending: NotificationDelivery[] = [...new Map<string, NotificationDelivery>(notifyQueue.current.filter(d => !notifySent.current.has(d.key)).map(d => [d.key, d])).values()];
    notifyQueue.current = [];
    if (!pending.length) return;
    pending.forEach(d => notifySent.current.add(d.key));
    if (notifySent.current.size > 1000) notifySent.current = new Set([...notifySent.current].slice(-500));
    (async () => {
      let health;
      try { health = await fetchIntegrationHealth(); } catch { return; }
      for (const d of pending) {
        const emails: string[] = [...new Set<string>(d.recipients.map(r => r.email).filter((e): e is string => !!e))];
        const byEmail = health.email && emails.length > 0;
        const byTeams = d.teams && health.teams;
        if (!byEmail && !byTeams) {
          if (!notifyWarned.current) { notifyWarned.current = true; setFlowNotice(`Bildirim gönderilemedi (${d.recipients.map(r => r.name).join(', ') || 'Teams'}): ${!health.email && !health.teams ? 'e-posta/Teams sunucuda yapılandırılmadı' : 'alıcının e-posta adresi yok'}.`); }
          continue;
        }
        try {
          const r = await sendNotification({ subject: d.subject, text: d.text, ...(byEmail ? { email: { to: emails } } : {}), ...(byTeams ? { teams: true } : {}) }, health.authMode);
          const res = describeNotify(r);
          if (!res.ok) setFlowNotice(`Bildirim: ${res.text}`);
        } catch (e) { setFlowNotice(`Bildirim gönderilemedi: ${(e as Error).message}`); }
      }
    })();
  }, [workspace]);

  // Kural setleri (otomasyon): bildirim ve Jira'ya yazma yan etkileri; güncelleyici iki kez çalışabilir, anahtarla tekilleşir
  const automationQueue = useRef<AutomationEffect[]>([]);
  const automationSent = useRef<Set<string>>(new Set());
  useEffect(() => {
    const pending: AutomationEffect[] = [...new Map<string, AutomationEffect>(automationQueue.current.filter(e => !automationSent.current.has(e.key)).map(e => [e.key, e])).values()];
    automationQueue.current = [];
    if (!pending.length) return;
    pending.forEach(e => automationSent.current.add(e.key));
    if (automationSent.current.size > 1000) automationSent.current = new Set([...automationSent.current].slice(-500));
    (async () => {
      let health;
      try { health = await fetchIntegrationHealth(); } catch { return; }
      for (const e of pending) {
        const ws = workspaceRef.current;
        if (!ws) return;
        if (e.kind === 'notify') {
          const emails = [...new Set(e.to.map(n => ws.people.find(p => `${p.firstName} ${p.lastName}`.trim().toLocaleLowerCase('tr-TR') === n.trim().toLocaleLowerCase('tr-TR'))?.email).filter((x): x is string => !!x))];
          const byEmail = health.email && emails.length > 0;
          const byTeams = health.teams && (e.teams || !byEmail);
          if (!byEmail && !byTeams) { setFlowNotice(`Kural bildirimi gönderilemedi (${e.to.join(', ') || 'Teams'}): e-posta/Teams sunucuda yapılandırılmadı ya da alıcının e-postası yok.`); continue; }
          try {
            const r = await sendNotification({ subject: e.subject, text: e.text, ...(byEmail ? { email: { to: emails } } : {}), ...(byTeams ? { teams: true } : {}) }, health.authMode);
            const d = describeNotify(r);
            if (!d.ok) setFlowNotice(`Kural bildirimi: ${d.text}`);
          } catch (err) { setFlowNotice(`Kural bildirimi gönderilemedi: ${(err as Error).message}`); }
          continue;
        }
        if (!canEditProjectContent(ws, identityOf(ws), e.projectId)) continue;
        if (!health.jira || !health.jiraUpdate) { setFlowNotice(`${e.jiraId}: kural Jira'ya yazamadı (sunucuda Jira güncelleme kapalı).`); continue; }
        try {
          const st = e.status;
          const r = await updateJiraIssue(e.jiraId, {
            ...(st ? { status: st.category === TaskStatus.Done ? 'done' : st.category === TaskStatus.InProgress ? 'indeterminate' : 'new', statusName: st.key } : {}),
            ...(e.priority ? { priority: e.priority } : {}),
            ...(e.dueDate !== undefined ? { dueDate: e.dueDate } : {}),
            ...(e.resolution ? { resolution: e.resolution } : {}),
            ...(e.comment ? { comment: e.comment } : {}),
          }, health.authMode);
          if (r.errors.length) setFlowNotice(`Jira (${e.jiraId}, kural): ${r.errors.map(x => x.message).join('; ')}`);
          if (r.applied.length) updateWorkspace(w => appendAudit(w, 'data.export', `${e.jiraId} kuralla Jira'ya yazıldı: ${r.applied.join(', ')}`, e.projectId));
        } catch (err) { setFlowNotice(`${e.jiraId}: kural Jira'ya yazamadı: ${(err as Error).message}`); }
      }
    })();
  }, [workspace, updateWorkspace]);

  const storeProjectChange = useCallback((ws: WorkspaceData, previous: Project, input: Project, now = new Date()) => {
    if (previous === input) return ws;
    // Son kontrol: düzenleme düğmesi açık kalmış bir ekran da başkasının projesini değiştiremez
    if (!canApplyProjectChange(ws, identityOf(ws), previous, input)) {
      setFlowNotice(PROJECT_EDIT_DENIED);
      return ws;
    }
    let next = input;
    let raw = next.tasks;
    // Kural setleri: değişen görevlere olay kuralları (zincir ve döngü koruması motorda). Yaşam döngüsü
    // damgası kuralın sonucuna basılır: Çözüldü → (kural) Testte geçişi "kapandı" sayılmaz.
    if (raw !== previous.tasks && next.automationRules?.some(r => r.enabled)) {
      const r = runAutomation(next, previous.tasks, raw, { now, workflow: effectiveScheme(ws, next).workflow, people: ws.people, roleDefs: projectRolesOf(ws) });
      if (r.log.length) {
        raw = r.tasks;
        next = recordAutomation(next, r, now);
        automationQueue.current.push(...r.effects);
      }
    }
    // Yerel görev değişikliklerinde yaşam döngüsü damgaları ve bildirim şeması uygulanır.
    const tasks = raw !== previous.tasks ? stampLifecycle(previous.tasks, raw, now) : raw;
    const project = { ...next, tasks, updatedAt: now.toISOString() };
    if (tasks !== previous.tasks) queueNotifications(ws, project, previous.tasks, tasks);
    return { ...ws, projects: ws.projects.map(p => p.id === previous.id ? project : p) };
  }, []);

  // Belirli bir projeyi günceller (null → etkin proje)
  const updateProjectById = useCallback((id: string | null, updater: (p: Project) => Project) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === (id ?? ws.activeProjectId));
      return project ? storeProjectChange(ws, project, updater(project)) : ws;
    });
  }, [storeProjectChange, updateWorkspace]);
  const updateActiveProject = useCallback((updater: (p: Project) => Project) => updateProjectById(null, updater), [updateProjectById]);
  // Görev formu yalnız projeye yazabilene açılır: kaydı merkezi koruma zaten reddeder, ama
  // yazamayan kişi formu doldurup sonra reddedilmemeli (yazma koruması, UI-AKS-02)
  const openTaskForm = useCallback((task: Task | null): boolean => {
    const ws = workspaceRef.current;
    if (!ws?.activeProjectId || !canEditProjectContent(ws, identityOf(ws), ws.activeProjectId)) {
      setFlowNotice(PROJECT_EDIT_DENIED);
      return false;
    }
    setEditingTask(task);
    setIsFormModalOpen(true);
    return true;
  }, []);

  // Kural setleri: günlük (zamanlanmış) kurallar açılışta ve uygulama açıkken yarım saatte bir denetlenir
  const runDailyRules = useCallback(() => {
    const day = new Date().toISOString().slice(0, 10);
    const due = (ws: WorkspaceData, p: Project) => !!p.automationRules?.some(r => r.enabled && r.trigger.kind === 'schedule' && r.lastRunDay !== day) && canEditProjectContent(ws, identityOf(ws), p.id);
    const current = workspaceRef.current;
    if (!current || !current.projects.some(p => due(current, p))) return;
    updateWorkspace(ws => {
      let out = ws;
      for (const p of ws.projects) {
        if (!due(ws, p)) continue;
        const now = new Date();
        const r = runScheduledAutomation(p, { now, workflow: effectiveScheme(out, p).workflow, people: out.people, roleDefs: projectRolesOf(out) });
        if (!r) continue;
        automationQueue.current.push(...r.effects);
        out = storeProjectChange(out, p, recordAutomation({ ...p, tasks: r.tasks }, r, now, r.rules), now);
      }
      return out;
    });
  }, [updateWorkspace, storeProjectChange]);
  const hasWorkspace = !!workspace;
  useEffect(() => {
    if (!hasWorkspace) return;
    runDailyRules();
    const id = window.setInterval(runDailyRules, 30 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [hasWorkspace, runDailyRules]);

  // Risk güncellemesi + "Ne değişti?" günlüğü: eklenen/kapatılan riskleri yakalar
  const handleUpdateActiveRisks = useCallback((risks: Risk[]) => {
    updateWorkspace(ws => {
      const proj = ws.projects.find(p => p.id === ws.activeProjectId);
      if (proj && !canEditProjectContent(ws, identityOf(ws), proj.id)) { setFlowNotice(PROJECT_EDIT_DENIED); return ws; }
      let next: WorkspaceData = {
        ...ws,
        projects: ws.projects.map(p => p.id === ws.activeProjectId ? { ...p, risks, updatedAt: new Date().toISOString() } : p),
      };
      if (proj) {
        const oldById = new Map<string, Risk>();
        (proj.risks || []).forEach(r => oldById.set(r.id, r));
        risks.filter(r => !oldById.has(r.id)).forEach(r => {
          next = appendAudit(next, 'risk.add', `"${proj.name}" · risk eklendi: ${r.title} (skor ${riskScore(r)})`, proj.id);
        });
        risks.forEach(r => {
          const old = oldById.get(r.id);
          if (old && old.status !== 'closed' && r.status === 'closed') {
            next = appendAudit(next, 'risk.close', `"${proj.name}" · risk kapatıldı: ${r.title}`, proj.id);
          }
        });
      }
      return next;
    });
  }, [updateWorkspace]);

  type ListField = 'tasks' | 'resources' | 'notes' | 'customerRequests' | 'objectives' | 'workPackages';
  const makeListSetter = <T,>(field: ListField): React.Dispatch<React.SetStateAction<T[]>> =>
    ((action: React.SetStateAction<T[]>) => {
      updateActiveProject(p => ({
        ...p,
        [field]: typeof action === 'function'
          ? (action as (prev: T[]) => T[])((p[field] as unknown) as T[])
          : action,
      }));
    }) as React.Dispatch<React.SetStateAction<T[]>>;

  const setTasks = makeListSetter<Task>('tasks');
  const setResources = makeListSetter<Resource>('resources');
  // İçe aktarma: projede zaten olan görev yeniden eklenmez (UI-KRC-18); sonuç arayüzde özetlenir
  const handleDataImport = (nt: Task[], nr: Resource[]): { added: number; skipped: number } => {
    const ws0 = workspaceRef.current;
    if (!activeProject || !ws0 || !canEditProjectContent(ws0, identityOf(ws0), activeProject.id)) return { added: 0, skipped: nt.length };
    const m = mergeImport(activeProject.tasks, activeProject.resources || [], nt, nr);
    if (m.tasks.length) setTasks(prev => [...prev, ...m.tasks]);
    if (m.resources.length) setResources(prev => [...prev, ...m.resources]);
    return { added: m.tasks.length, skipped: m.skipped };
  };
  const setNotes = makeListSetter<Note>('notes');
  const setCustomerRequests = makeListSetter<CustomerRequest>('customerRequests');
  const setObjectives = makeListSetter<Objective>('objectives');
  const setWorkPackages = makeListSetter<WorkPackage>('workPackages');

  const makeProjectSettingSetter = <K extends keyof Project['settings']>(key: K): React.Dispatch<React.SetStateAction<Project['settings'][K]>> =>
    ((action: React.SetStateAction<Project['settings'][K]>) => {
      updateActiveProject(p => ({
        ...p,
        settings: {
          ...p.settings,
          [key]: typeof action === 'function'
            ? (action as (prev: Project['settings'][K]) => Project['settings'][K])(p.settings[key])
            : action,
        },
      }));
    }) as React.Dispatch<React.SetStateAction<Project['settings'][K]>>;

  const setTagColors = makeProjectSettingSetter('tagColors') as React.Dispatch<React.SetStateAction<Record<string, string>>>;
  const setTitleCosts = makeProjectSettingSetter('titleCosts') as React.Dispatch<React.SetStateAction<Record<string, number>>>;
  const setSprintNames = makeProjectSettingSetter('sprintNames') as React.Dispatch<React.SetStateAction<Record<number, string>>>;
  const setGlobalTestDays = makeProjectSettingSetter('globalTestDays') as React.Dispatch<React.SetStateAction<number | undefined>>;
  const setManMonthTableColor = makeProjectSettingSetter('manMonthTableColor');
  const setCostTableColor = makeProjectSettingSetter('costTableColor');

  // ---- Proje yaşam döngüsü ----
  // Modern arayüzde proje dashboard ile açılır; klasikte pano ile
  const projectHomeView = settings?.uiStyle === 'modern' ? View.Dashboard : View.Roadmap;
  const handleCreateProject = useCallback((name: string) => {
    updateWorkspace(ws => {
      const project = createProject(name);
      project.settings.manMonthTableColor = THEME_COLORS[ws.settings.theme || 'classic'];
      // Oluşturan PM ise projeyi ona sahiplendir (RBAC kapsamı; bulutta rol ve kişi üyelikten gelir)
      const me = identityOf(ws);
      if (me.role === 'py' && me.personId) project.pmPersonId = me.personId;
      const next = { ...ws, projects: [...ws.projects, project], activeProjectId: project.id };
      return appendAudit(next, 'project.create', `"${name}" projesi oluşturuldu`, project.id);
    });
    setCurrentView(projectHomeView);
  }, [updateWorkspace, projectHomeView]);

  const handleSetProjectOwner = useCallback((projectId: string, personId: string | undefined) => {
    // Geri dönülmesi zor değişiklikler onaysız yapılmaz (UI-KRC-14): PY kendi projesini devrederse
    // projeyi bir daha göremez; sahipsiz proje hiçbir PY'nin kapsamında değildir
    const ws0 = workspaceRef.current;
    const project0 = ws0?.projects.find(p => p.id === projectId);
    if (ws0 && project0 && project0.pmPersonId !== personId) {
      const me = identityOf(ws0);
      const name = personId ? (() => { const o = ws0.people.find(p => p.id === personId); return o ? `${o.firstName} ${o.lastName}`.trim() : personId; })() : '';
      const givingAway = me.role === 'py' && !!me.personId && project0.pmPersonId === me.personId;
      const message = givingAway
        ? (personId
          ? `"${project0.name}" projesini ${name} adlı kişiye devretmek üzeresiniz. Devrettikten sonra bu projeyi göremez ve düzenleyemezsiniz. Devam edilsin mi?`
          : `"${project0.name}" projesini sahipsiz bırakmak üzeresiniz. Sonra bu projeyi göremez ve düzenleyemezsiniz. Devam edilsin mi?`)
        : (!personId ? `"${project0.name}" projesi sahipsiz kalacak; hiçbir proje yöneticisi göremeyecek. Devam edilsin mi?` : null);
      if (message && !window.confirm(message)) return;
    }
    let changed: { name: string; previous: string | undefined; ownerName: string } | null = null;
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!canAssignProjectOwner(ws, identityOf(ws), projectId)) { setFlowNotice(PROJECT_EDIT_DENIED); return ws; }
      const ownerName = personId ? (() => { const o = ws.people.find(p => p.id === personId); return o ? `${o.firstName} ${o.lastName}`.trim() : personId; })() : 'boş';
      if (project && (project.pmPersonId || undefined) !== (personId || undefined)) changed = { name: project.name, previous: project.pmPersonId, ownerName };
      const next = {
        ...ws,
        projects: ws.projects.map(p => p.id === projectId ? { ...p, pmPersonId: personId, updatedAt: new Date().toISOString() } : p),
      };
      return appendAudit(next, 'project.owner', `"${project?.name || projectId}" sahibi: ${ownerName}`, projectId);
    });
    // Yanlışlıkla devredilen proje geri alınabilir (UI-KRC-13); proje hâlâ yeni sahibindeyse
    const c = changed as { name: string; previous: string | undefined; ownerName: string } | null;
    if (c) showUndo(personId ? `"${c.name}" sahibi: ${c.ownerName}` : `"${c.name}" sahipsiz bırakıldı`, revertOwnerChange(projectId, c.previous, personId));
  }, [updateWorkspace, showUndo]);

  // PoC Bulgu Takip Excel'i → proje (yeni ya da Test No eşleşmesiyle güncelleme); PY gerekirse havuza açılır
  const handleApplyPocImport = useCallback((pkg: PocImportPackage, choice: PocImportChoice) => {
    updateWorkspace(ws => {
      const who = identityOf(ws);
      // Yetki işlem anında yeniden doğrulanır
      if (choice.projectId ? !canEditProjectContent(ws, who, choice.projectId) : !canCreateProject(who)) return ws;
      const opts = { ...choice, ...(choice.newPmName && !canEditPool(who) ? { newPmName: undefined, pmPersonId: choice.pmPersonId || ws.currentPersonId } : {}) };
      const res = applyPocImport(ws, pkg, opts);
      const pm = res.workspace.people.find(p => p.id === res.pmPersonId);
      const pmName = pm ? `${pm.firstName} ${pm.lastName}`.trim() : 'atanmadı';
      const s = pkg.summary;
      const counts = res.createdProject
        ? `${res.added} bulgu`
        : `+${res.added} yeni, ${res.updated} güncellendi${res.kept ? `, ${res.kept} uygulama görevi korundu` : ''}`;
      const score = s.pocScore !== undefined ? ` · PoC skoru ${formatPercent(s.pocScore)}, zorunlu açık ${s.mandatoryOpen}` : '';
      let next = appendAudit(res.workspace, 'data.import',
        `PoC bulgu Excel'i → "${choice.projectName}": ${counts} · PY: ${pmName}${res.createdPerson ? ' (havuza eklendi)' : ''}${score}`, res.projectId);
      if (res.createdProject) next = appendAudit(next, 'project.create', `"${choice.projectName}" projesi Excel'den oluşturuldu`, res.projectId);
      return next;
    });
    setCurrentView(projectHomeView);
  }, [updateWorkspace, projectHomeView]);

  const handleOpenProject = useCallback((projectId: string) => {
    if (!confirmLeave()) return;
    updateWorkspace(ws => (visibleProjectIds(ws, identityOf(ws)).has(projectId) ? { ...ws, activeProjectId: projectId } : ws));
    setCurrentView(projectHomeView);
  }, [updateWorkspace, projectHomeView]);

  const handleSetLeave = useCallback((personId: string, year: number, month: number, aa: number, reason?: string) => {
    updateWorkspace(ws => ({ ...ws, leaves: upsertLeave(ws.leaves || [], personId, year, month, aa, reason) }));
  }, [updateWorkspace]);

  const handleAddLeaveRange = useCallback((personId: string, start: string, end: string) => {
    updateWorkspace(ws => ({ ...ws, leaves: applyLeaveRange(ws.leaves || [], personId, start, end) }));
  }, [updateWorkspace]);

  const handleRemoveLeaveRange = useCallback((personId: string, year: number, month: number, range: LeaveDayRange) => {
    updateWorkspace(ws => ({ ...ws, leaves: removeLeaveRange(ws.leaves || [], personId, year, month, range) }));
  }, [updateWorkspace]);

  const handleDeleteProject = useCallback((projectId: string) => {
    const snapshot = workspaceRef.current;
    const removed = snapshot?.projects.find(p => p.id === projectId);
    if (!snapshot || !canAssignProjectOwner(snapshot, identityOf(snapshot), projectId)) { setFlowNotice(PROJECT_EDIT_DENIED); return; }
    updateWorkspace(ws => {
      if (!canAssignProjectOwner(ws, identityOf(ws), projectId)) return ws;
      const projects = ws.projects.filter(p => p.id !== projectId);
      // Projenin tahsis satırları ve plan kilidi de gider (UI-KRC-29): kalınca "Bilinmeyen Proje" olarak
      // kişilerin doluluğuna ve aşım sayısına girmeye devam ediyor, hiçbir rolde silinemiyordu
      const next = {
        ...ws,
        projects,
        allocations: ws.allocations.filter(a => a.projectId !== projectId),
        planLocks: ws.planLocks.filter(l => l.projectId !== projectId),
        activeProjectId: ws.activeProjectId === projectId ? (projects[0]?.id ?? null) : ws.activeProjectId,
      };
      return appendAudit(next, 'project.delete', `"${removed?.name || projectId}" projesi silindi`);
    });
    if (removed) {
      const index = snapshot.projects.findIndex(p => p.id === projectId);
      const wasActive = snapshot.activeProjectId === projectId;
      showUndo(`"${removed.name}" silindi`, ws => {
        if (ws.projects.some(p => p.id === projectId)) return ws;
        const projects = [...ws.projects];
        projects.splice(Math.min(index, projects.length), 0, removed);
        const allocs = snapshot.allocations.filter(a => a.projectId === projectId && !ws.allocations.some(x => x.id === a.id));
        const locks = snapshot.planLocks.filter(l => l.projectId === projectId);
        return appendAudit({ ...ws, projects, allocations: [...ws.allocations, ...allocs], planLocks: [...ws.planLocks.filter(l => l.projectId !== projectId), ...locks], activeProjectId: wasActive ? projectId : ws.activeProjectId }, 'project.delete', `"${removed.name}" projesinin silinmesi geri alındı`);
      });
    }
  }, [updateWorkspace, showUndo]);

  const handleRenameProject = useCallback((projectId: string, name: string) => {
    updateWorkspace(ws => !canEditProjectContent(ws, identityOf(ws), projectId) ? ws : ({
      ...ws,
      projects: ws.projects.map(p => p.id === projectId ? { ...p, name, updatedAt: new Date().toISOString() } : p),
    }));
  }, [updateWorkspace]);

  const handleSetProjectRag = useCallback((projectId: string, rag: RagStatus | undefined, ragNote?: string) => {
    updateWorkspace(ws => {
      const prev = ws.projects.find(p => p.id === projectId);
      if (!canEditProjectContent(ws, identityOf(ws), projectId)) return ws;
      const next = {
        ...ws,
        projects: ws.projects.map(p => p.id === projectId ? { ...p, rag, ragNote: ragNote ?? p.ragNote, updatedAt: new Date().toISOString() } : p),
      };
      // RAG değişimini "Ne değişti?" akışı için günlüğe yaz
      if (prev && prev.rag !== rag) {
        const label = (r?: RagStatus) => (r ? RAG_AUDIT_TR[r] : 'Belirsiz');
        return appendAudit(next, 'project.rag', `"${prev.name}" RAG: ${label(prev.rag)} → ${label(rag)}`, projectId);
      }
      return next;
    });
  }, [updateWorkspace]);

  const handleSetProjectStatus = useCallback((projectId: string, status: ProjectStatus) => {
    updateWorkspace(ws => !canAssignProjectOwner(ws, identityOf(ws), projectId) ? ws : ({
      ...ws,
      projects: ws.projects.map(p => p.id === projectId ? { ...p, status, updatedAt: new Date().toISOString() } : p),
    }));
  }, [updateWorkspace]);

  // ---- Kimlik / RBAC ----
  const handleChangeIdentity = useCallback((role: UserRole, personId?: string) => {
    if (loadCloudConfig()?.workspaceId && !workspaceRef.current?.cloudMembership?.allRoles) return;
    if (!confirmLeave()) return;
    updateWorkspace(ws => {
      const next = { ...ws, currentRole: role, currentPersonId: personId };
      // Kapsam değişince görünmeyen bir proje aktifse ilk görünür projeye/portföye geç
      const visible = visibleProjectIds(next, identityFor(next, role, personId));
      if (next.activeProjectId && !visible.has(next.activeProjectId)) {
        next.activeProjectId = null;
      }
      const who = personId ? (() => { const p = next.people.find(x => x.id === personId); return p ? ` (${p.firstName} ${p.lastName})`.trimEnd() : ''; })() : '';
      return appendAudit(next, 'identity.change', `Kimlik: ${ROLE_LABELS[role]}${who}`);
    });
    // Yetkisi olmayan ekrandan çıkışı yukarıdaki etki yapar
  }, [updateWorkspace]);

  const handleSetAllocationCell = useCallback((allocationId: string, field: EffortField, month: number, value: number | undefined) => {
    updateWorkspace(ws => {
      const row = ws.allocations.find(a => a.id === allocationId);
      // Kilitli plan hücresi ve yetkisiz hücre yazılmaz (ekrandan bağımsız son kontrol)
      return row && canWriteAllocationCell(ws, identityOf(ws), row, field) ? setAllocationCell(ws, allocationId, field, month, value) : ws;
    });
  }, [updateWorkspace]);

  const handleAddAllocation = useCallback((personId: string, projectId: string, year: number, workPackageId?: string, role?: string) => {
    const ws0 = workspaceRef.current;
    const lockNow = ws0 ? getPlanLockStatus(ws0.planLocks, projectId, year) : 'draft';
    if (lockNow !== 'draft') {
      // Onaydaki ya da kilitli plana satır eklenmez (UI-KRC-28): ekleyen bile silemiyordu
      alert(`Bu projenin ${year} planı ${lockNow === 'locked' ? 'onaylanıp kilitlendi' : 'onay bekliyor'}; yeni satır eklenemez.`);
      return;
    }
    updateWorkspace(ws => {
      if (!canAddAllocationRow(ws, identityOf(ws), projectId, personId, year)) return ws;
      const created = createAllocation(ws.allocations, personId, projectId, year, workPackageId, role);
      if (!created) {
        alert('Bu kişi + proje + iş paketi + rol kombinasyonu için bu yılda zaten bir satır var.');
        return ws;
      }
      return { ...ws, allocations: [...ws.allocations, created] };
    });
  }, [updateWorkspace]);

  const handleDeleteAllocation = useCallback((allocationId: string) => {
    updateWorkspace(ws => {
      const row = ws.allocations.find(a => a.id === allocationId);
      // Kilitli ya da onaydaki planın satırı ve yetkisiz satır silinmez (ekrandan bağımsız son kontrol)
      if (!row || !canDeleteAllocationRow(ws, identityOf(ws), row)) return ws;
      return { ...ws, allocations: ws.allocations.filter(a => a.id !== allocationId) };
    });
  }, [updateWorkspace]);

  const handleLockAction = useCallback((projectId: string, year: number, status: PlanLockStatus, reason?: string) => {
    const ws0 = workspaceRef.current;
    if (!ws0 || !canChangePlanLock(ws0, identityOf(ws0), projectId, year, status)) return;
    updateWorkspace(ws => {
      // Geçiş işlem anında yeniden doğrulanır: onay yetkisi ve taslak → onayda → kilitli sırası
      if (!canChangePlanLock(ws, identityOf(ws), projectId, year, status)) return ws;
      const projectName = ws.projects.find(p => p.id === projectId)?.name || 'Proje';
      const prev = getPlanLockStatus(ws.planLocks, projectId, year);
      // Ret gerekçesi plan kaydında kalır; PY'nin yapılacaklarında ve tabloda görünür (UI-AKS-21)
      let next = { ...ws, planLocks: upsertPlanLock(ws.planLocks, projectId, year, status, ws.currentRole, { by: actorOf(ws).name, reason }) };
      if (status === 'locked') {
        // Onaylanan plan = baseline: kilit anında otomatik anlık görüntü al
        next = addSnapshot(next, buildSnapshot(next, year, `Onaylı plan — ${projectName}`, 'lock'));
      }
      // Denetim: geçişe göre aksiyon
      const action = status === 'submitted' ? 'plan.submit'
        : status === 'locked' ? 'plan.approve'
        : prev === 'submitted' ? 'plan.reject' // submitted → draft = ret
        : 'plan.unlock'; // locked → draft = kilit açma
      return appendAudit(next, action, `${projectName} · ${year} planı — ${AUDIT_ACTION_LABELS[action]}${reason ? `: ${reason}` : ''}`, projectId);
    });
    announce(status === 'submitted' ? `${year} planı onaya gönderildi` : status === 'locked' ? `${year} planı onaylandı ve kilitlendi` : `${year} planı taslağa döndü`);
  }, [updateWorkspace, announce]);

  const handleApplySuggestions = useCallback((projectId: string, year: number, suggestions: AllocationSuggestion[], mode: ApplyMode) => {
    const ws = workspaceRef.current;
    // Öneri yalnız taslak plana ve satır girebilen kişiye uygulanır
    const allowed = (w: WorkspaceData) => getPlanLockStatus(w.planLocks, projectId, year) === 'draft' && canAddAllocationToProject(w, identityOf(w), projectId);
    if (!ws || !allowed(ws)) return;
    // Mesaj gerçekte ne değiştiğini söyler (UI-KRC-31): kaç hücre, kaç dolu ay korundu, kaç yeni satır.
    // Sonuç önce hesaplanır (bildirim için), yazma merkezi güncellemeden geçer (kapsam süzgeci)
    const { changedCells, skippedCells, addedRows } = applyAllocationSuggestions(ws, projectId, year, suggestions, mode);
    if (!changedCells && !addedRows) { announce(`Görev planından tahsis: değişiklik yok${skippedCells ? `, ${skippedCells} dolu ay korundu` : ''}`); return; }
    const before = ws.allocations;
    let after: WorkspaceData['allocations'] | null = null;
    updateWorkspace(cur => {
      if (!allowed(cur)) return cur;
      const next = applyAllocationSuggestions(cur, projectId, year, suggestions, mode).workspace;
      after = next.allocations;
      return next;
    });
    const parts = [`${changedCells} hücre değişti`, skippedCells ? `${skippedCells} dolu ay korundu` : '', addedRows ? `${addedRows} kişiye yeni satır açıldı` : ''].filter(Boolean).join(', ');
    showUndo(`Görev planından tahsis: ${parts}`, cur => (after && cur.allocations === after ? { ...cur, allocations: before } : null));
  }, [updateWorkspace, showUndo, announce]);

  // Yıl planı önerisi: birden çok projeye tek seferde, tek geri alma. Yalnız taslak plana ve satır girebilene.
  const handleApplyYearPlan = useCallback((year: number, items: { projectId: string; suggestions: AllocationSuggestion[] }[], mode: ApplyMode) => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const allowed = (w: WorkspaceData, projectId: string) => getPlanLockStatus(w.planLocks, projectId, year) === 'draft' && canAddAllocationToProject(w, identityOf(w), projectId);
    const run = (w: WorkspaceData) => {
      let next = w, changed = 0, skipped = 0, added = 0, projects = 0;
      for (const item of items) {
        if (!allowed(next, item.projectId)) continue;
        const r = applyAllocationSuggestions(next, item.projectId, year, item.suggestions, mode);
        next = r.workspace; changed += r.changedCells; skipped += r.skippedCells; added += r.addedRows;
        if (r.changedCells || r.addedRows) projects++;
      }
      return { next, changed, skipped, added, projects };
    };
    const preview = run(ws);
    if (!preview.changed && !preview.added) { announce(`${year} planı: değişiklik yok${preview.skipped ? `, ${preview.skipped} dolu ay korundu` : ''}`); return; }
    const before = ws.allocations;
    let after: WorkspaceData['allocations'] | null = null;
    updateWorkspace(cur => {
      const { next, projects } = run(cur);
      after = next.allocations;
      return appendAudit(next, 'ai.apply', `${year} yıl planı önerisi tahsise yazıldı (${mode === 'fill' ? 'boş aylar' : 'üzerine'}): ${projects} proje`);
    });
    const parts = [`${preview.projects} projede ${preview.changed} hücre değişti`, preview.skipped ? `${preview.skipped} dolu ay korundu` : '', preview.added ? `${preview.added} yeni satır` : ''].filter(Boolean).join(', ');
    showUndo(`${year} planı tahsise yazıldı: ${parts}`, cur => (after && cur.allocations === after ? { ...cur, allocations: before } : null));
  }, [updateWorkspace, showUndo, announce]);

  const handleApplyBilledHours = useCallback((records: BilledHoursRecord[], options: BilledHoursOptions, mode: BilledApplyMode, autoCreate: boolean) => {
    updateWorkspace(ws => {
      let base = ws;
      let createdProjects = 0;
      let createdPeople = 0;
      // Eşleşmeyen proje/kişileri istenirse önce Veri Havuzu'na aç.
      if (autoCreate) {
        const plan = planBilledHoursPoolAdditions(suggestBilledHoursActuals(base, records, options));
        if (plan.projects.length || plan.people.length) {
          const newProjects: Project[] = plan.projects.map(p => createProject(p.name, { code: p.code }));
          const newPeople: Person[] = plan.people.map((p, i) => ({
            id: `person-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            firstName: p.firstName,
            lastName: p.lastName,
            departmentCode: 'Tanımsız',
            availableAA: 1,
            roles: [],
          }));
          base = { ...base, projects: [...base.projects, ...newProjects], people: [...base.people, ...newPeople] };
          createdProjects = newProjects.length;
          createdPeople = newPeople.length;
        }
      }
      const result = suggestBilledHoursActuals(base, records, options);
      const { workspace: next, summary } = applyBilledHoursActuals(base, result, mode);
      const lines: string[] = [];
      if (createdProjects || createdPeople) lines.push(`Havuza eklendi: ${createdProjects} proje, ${createdPeople} kişi`);
      lines.push(`${options.year} gerçekleşen: ${summary.rowsApplied} kişi×proje güncellendi (${summary.cellsWritten} ay)`);
      if (summary.cellsSkipped > 0) lines.push(`${summary.cellsSkipped} dolu ay korundu (doldur modu)`);
      if (result.unmatchedPeople.length) lines.push(`Hâlâ eşleşmeyen kişi: ${result.unmatchedPeople.length}`);
      if (result.unmatchedProjects.length) lines.push(`Hâlâ eşleşmeyen proje: ${result.unmatchedProjects.length}`);
      alert(`Jira Billed Hours içe aktarıldı.\n\n${lines.join('\n')}`);
      const auditExtra = createdProjects || createdPeople ? ` · +${createdProjects} proje, +${createdPeople} kişi (havuz)` : '';
      return appendAudit(next, 'data.import', `Jira Billed Hours → gerçekleşen: ${summary.rowsApplied} kişi×proje, ${summary.cellsWritten} ay (${options.year})${auditExtra}`);
    });
  }, [updateWorkspace]);

  const handleTakeSnapshot = useCallback((year: number) => {
    updateWorkspace(ws => {
      const label = `Manuel — ${new Date().toLocaleDateString('tr-TR')}`;
      return addSnapshot(ws, buildSnapshot(ws, year, label, 'manual'));
    });
  }, [updateWorkspace]);

  const handleApplyPoolImport = useCallback((imported: PoolImportResult) => {
    updateWorkspace(ws => {
      const { workspace: next, summary } = applyPoolImport(ws, imported);
      const lines = [
        `Personel: ${summary.peopleAdded} yeni, ${summary.peopleUpdated} güncellendi`,
        `Bölüm: ${summary.departmentsAdded} yeni · Rol: ${summary.rolesAdded} yeni · Ünvan: ${summary.titlesAdded} yeni`,
        `Proje: ${summary.projectsCreated} oluşturuldu, ${summary.projectsMatched} eşleşti · İP: ${summary.workPackagesAdded} yeni`,
        `Tahsis: ${summary.allocationsAdded} yeni, ${summary.allocationsUpdated} güncellendi`,
      ];
      if (summary.warnings.length) {
        lines.push('', `Uyarılar (${summary.warnings.length}):`, ...summary.warnings.slice(0, 6));
        if (summary.warnings.length > 6) lines.push(`… ve ${summary.warnings.length - 6} uyarı daha`);
      }
      alert(`Excel içe aktarma tamamlandı.\n\n${lines.join('\n')}`);
      return appendAudit(next, 'data.import', `Excel havuz içe aktarımı: ${summary.peopleAdded}+${summary.peopleUpdated} personel, ${summary.allocationsAdded}+${summary.allocationsUpdated} tahsis`);
    });
  }, [updateWorkspace]);

  // ---- Yedekleme / içe aktarma ----
  const handleSaveProject = useCallback(() => {
    if (!workspace || !can(identityOf(workspace), 'app.backup')) return;
    const jsonString = serializeWorkspace(workspace);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plan-asistan-calisma-alani-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [workspace]);

  const handleLoadProject = useCallback((file: File) => {
    const current = workspaceRef.current;
    if (!current || !can(identityOf(current), 'app.backup')) return;
    if (!file || (file.type !== 'application/json' && !/\.json$/i.test(file.name))) {
      alert('Lütfen geçerli bir JSON yedek dosyası seçin.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result;
      if (typeof text !== 'string') {
        alert('Dosya içeriği okunamadı.');
        return;
      }
      const result = parseImportedJson(text, file.name.replace(/\.json$/i, ''));
      if (result.kind === 'invalid') {
        alert(`Yedek yüklenemedi: ${result.error}`);
        return;
      }
      if (result.kind === 'workspace') {
        const incoming = result.workspace;
        const notes = result.warnings?.length ? `\n\nUyarılar:\n${result.warnings.slice(0, 6).join('\n')}` : '';
        const ok = window.confirm(
          `Bu dosya ${incoming.projects.length} proje ve ${incoming.people.length} kişi içeren bir çalışma alanı. Mevcut çalışma alanının TAMAMI bununla değiştirilecek. Devam edilsin mi?${notes}`
        );
        if (!ok) return;
        setWorkspace(prev => prev?.cloudMembership && prev.cloudWorkspaceId
          ? applyCloudMembership(incoming, prev.cloudMembership, prev.cloudWorkspaceId) : incoming);
        setCurrentView(View.Portfolio);
        return;
      }
      // Eski tek proje yedeği: mevcut çalışma alanına yeni proje olarak eklenir
      updateWorkspace(ws => appendAudit({
        ...ws,
        projects: [...ws.projects, result.project],
        activeProjectId: result.project.id,
      }, 'data.import', `JSON yedeğinden proje eklendi: "${result.project.name}"`, result.project.id));
      setCurrentView(View.Roadmap);
      alert(`"${result.project.name}" çalışma alanına yeni proje olarak eklendi.`);
    };
    reader.readAsText(file);
  }, [updateWorkspace]);

  const handleResetData = useCallback(async () => {
    try { await persister.current?.clear(); } catch (e) { console.error('Tarayıcı deposu temizlenemedi', e); }
    localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.location.reload();
  }, []);

  // ---- Yönetimden beklentiler: oluştur / düzenle / yanıtla (yetki işlem anında yeniden doğrulanır) ----
  const handleCreateExpectation = useCallback((draft: ExpectationDraft) => {
    updateWorkspace(ws => {
      const e = createExpectation(ws, draft);
      return appendAudit({ ...ws, expectations: [e, ...(ws.expectations || [])] }, 'expectation.create',
        `Yönetimden beklenti (${URGENCY_LABELS[e.urgency]} · ${CATEGORY_LABELS[e.category]}): ${e.title}`, e.projectId);
    });
  }, [updateWorkspace]);

  const handleUpdateExpectation = useCallback((id: string, draft: ExpectationDraft) => {
    updateWorkspace(ws => {
      const e = (ws.expectations || []).find(x => x.id === id);
      if (!e || !canEditExpectation(e, identityOf(ws))) return ws;
      return { ...ws, expectations: (ws.expectations || []).map(x => (x.id === id ? updateExpectationDraft(x, draft) : x)) };
    });
  }, [updateWorkspace]);

  const handleRespondExpectation = useCallback((id: string, status: 'acknowledged' | 'resolved', response: string) => {
    updateWorkspace(ws => {
      const e = (ws.expectations || []).find(x => x.id === id);
      if (!e || !canRespondExpectation(identityOf(ws))) return ws;
      const next = { ...ws, expectations: (ws.expectations || []).map(x => (x.id === id ? respondExpectation(ws, x, status, response) : x)) };
      return appendAudit(next, status === 'resolved' ? 'expectation.close' : 'expectation.respond',
        `Beklenti ${status === 'resolved' ? 'karşılandı' : 'inceleniyor'}: ${e.title}`, e.projectId);
    });
  }, [updateWorkspace]);

  const handleSetExpectationStatus = useCallback((id: string, status: ExpectationStatus) => {
    updateWorkspace(ws => {
      const e = (ws.expectations || []).find(x => x.id === id);
      if (!e || !isOwnExpectation(e, identityOf(ws))) return ws;
      const next = { ...ws, expectations: (ws.expectations || []).map(x => (x.id === id ? setExpectationStatus(x, status) : x)) };
      if (status === 'withdrawn') return appendAudit(next, 'expectation.close', `Beklenti geri çekildi: ${e.title}`, e.projectId);
      if (status === 'open') return appendAudit(next, 'expectation.create', `Beklenti yeniden açıldı: ${e.title}`, e.projectId);
      return next;
    });
  }, [updateWorkspace]);

  // ---- Haftalık rapor: yetki ve akış işlem anında güncel veriyle doğrulanır ----
  const commitWorkspace = useCallback((next: WorkspaceData) => {
    const previous = workspaceRef.current;
    const updated = previous ? keepScopedWorkspaceEdits(previous, next) : next;
    workspaceRef.current = updated;
    setWorkspace(updated);
  }, []);
  const reportLabel = (ws: WorkspaceData, r: WeeklyReport) => {
    const name = r.kind === 'department'
      ? `Bölüm eklemeleri (${ws.departments.find(d => d.code === r.departmentCode)?.name || r.departmentCode})`
      : `"${ws.projects.find(p => p.id === r.projectId)?.name || 'Proje'}"`;
    return `${name} · ${weekLabel(r.year, r.week)}`;
  };
  const handleSaveReport = useCallback((draft: WeeklyReport, advance = false): boolean => {
    const ws = workspaceRef.current;
    if (!ws) return false;
    const dictionary = lintDictionary(reportDictionary(reportSettingsOf(ws)), ws.projects);
    const fromDraft = (ws.weeklyReports || []).find(r => r.id === draft.id)?.stage ?? 'draft';
    const evm = advance && fromDraft === 'draft' && draft.kind === 'project' ? reportEvmSnapshot(ws, draft.projectId) : undefined;
    const res = saveReport(ws, identityOf(ws), draft, actorOf(ws), { advance, dictionary, evm });
    if (!res) return false;
    let next: WorkspaceData = { ...ws, weeklyReports: res.reports };
    // Taslaktan gönderimde AI maddelerinin akıbeti öneri günlüğüne (yalnız sayılar)
    const submitted = advance && res.from === 'draft' ? submitLogEntry(res.report, dictionary) : null;
    if (submitted) next = { ...next, reportAiLog: appendReportAiLog(next.reportAiLog, submitted) };
    if (advance) {
      next = res.from === 'draft'
        ? appendAudit(next, 'report.submit', `${reportLabel(ws, res.report)} raporu gönderildi → ${STAGE_LABELS[res.report.stage]}`, res.report.projectId)
        : appendAudit(next, 'report.approve', `${reportLabel(ws, res.report)} raporu onaylandı → ${STAGE_LABELS[res.report.stage]}`, res.report.projectId);
    }
    commitWorkspace(next);
    return true;
  }, [commitWorkspace]);

  // Rapor AI öneri günlüğü: raporu yazabilen (ya da yeni raporu açabilecek proje sahibi) yazar; metin yok
  const handleLogReportAi = useCallback((entry: ReportAiLogEntry) => {
    updateWorkspace(ws => {
      const who = identityOf(ws);
      const r = (ws.weeklyReports || []).find(x => x.id === entry.reportId);
      const allowed = r ? canEditReport(ws, who, r)
        : entry.projectId ? ws.projects.some(p => p.id === entry.projectId && ownsProject(p, who))
          : managedDepartmentCode(ws, who) === entry.departmentCode; // yeni bölüm eklemesi: bölüm sorumlusu
      return allowed ? { ...ws, reportAiLog: appendReportAiLog(ws.reportAiLog, entry) } : ws;
    });
  }, [updateWorkspace]);

  // ---- Rapor AI (PYB destek): altın set, değerlendirme koşuları ve kalite kapısı ----
  const handleAddReportGolden = useCallback((reportId: string): boolean => {
    const ws = workspaceRef.current;
    if (!ws) return false;
    const items = addReportGolden(ws, identityOf(ws), reportId, actorOf(ws).name, reportDictionary(reportSettingsOf(ws)));
    const r = (ws.weeklyReports || []).find(x => x.id === reportId);
    if (!items || !r) return false;
    commitWorkspace(appendAudit({ ...ws, reportGoldenSet: items }, 'report.ai', `Rapor altın setine eklendi: ${reportLabel(ws, r)}`, r.projectId));
    return true;
  }, [commitWorkspace]);
  const handleRemoveReportGolden = useCallback((reportId: string) => {
    updateWorkspace(ws => {
      const items = removeReportGolden(ws, identityOf(ws), reportId);
      if (!items) return ws;
      const r = (ws.weeklyReports || []).find(x => x.id === reportId);
      return appendAudit({ ...ws, reportGoldenSet: items }, 'report.ai', `Rapor altın setinden çıkarıldı${r ? `: ${reportLabel(ws, r)}` : ''}`, r?.projectId);
    });
  }, [updateWorkspace]);
  const handleAddReportEvalRun = useCallback((run: ReportEvalRun) => {
    updateWorkspace(ws => {
      if (!isReportSteward(identityOf(ws))) return ws;
      const verdict = run.passed === null ? 'karar yok' : run.passed ? 'geçti' : 'kaldı';
      return appendAudit({ ...ws, reportEvalRuns: appendReportEvalRun(ws.reportEvalRuns, run) }, 'report.ai',
        `Rapor AI değerlendirmesi (${VARIANT_META[run.variant].label}, ${run.promptVersion}, ${run.n} rapor): ${verdict}`);
    });
  }, [updateWorkspace]);
  const handleUpdateReportGate = useCallback((patch: Partial<ReportGatePolicy>, label: string) => {
    updateWorkspace(ws => (isReportSteward(identityOf(ws))
      ? appendAudit({ ...ws, aiPolicy: updateAiPolicy(ws.aiPolicy, { reportGate: patch }) }, 'report.ai', `Rapor AI: ${label}`)
      : ws));
  }, [updateWorkspace]);

  // ---- Rapor kılavuzu ve bölüm ekleri (PYB destek; her kayıt yeni sürüm) ----
  const commitReportSettings = useCallback((make: (ws: WorkspaceData) => ReportSettings | null, label: string): boolean => {
    const ws = workspaceRef.current;
    if (!ws) return false;
    const next = make(ws);
    if (!next) return false;
    commitWorkspace(appendAudit({ ...ws, reportSettings: next }, 'report.ai', label));
    return true;
  }, [commitWorkspace]);
  const handleSaveReportGuide = useCallback((patch: { institutionName?: string; text: string }) =>
    commitReportSettings(ws => saveReportGuide(reportSettingsOf(ws), identityOf(ws), patch, actorOf(ws).name), 'Rapor kılavuzu güncellendi'), [commitReportSettings]);
  const handleResetReportGuide = useCallback(() =>
    commitReportSettings(ws => resetReportGuide(reportSettingsOf(ws), identityOf(ws), actorOf(ws).name), 'Rapor kılavuzu varsayılana döndü'), [commitReportSettings]);
  const handleSaveDepartmentGuide = useCallback((code: string, text: string) =>
    commitReportSettings(ws => saveDepartmentGuide(reportSettingsOf(ws), identityOf(ws), code, text, actorOf(ws).name),
      `Rapor kılavuzu bölüm eki (${code}) ${text.trim() ? 'güncellendi' : 'kaldırıldı'}`), [commitReportSettings]);

  const handleReportRuleAction = useCallback((a: RuleAction) =>
    commitReportSettings(ws => applyRuleAction(reportSettingsOf(ws), ws, identityOf(ws), a, actorOf(ws).name), ruleActionLabel(a, workspaceRef.current?.reportSettings)), [commitReportSettings]);

  // "Örnek rapor" işareti: sistem alanı (yayın kilidinden bağımsız), yalnız PYB destek
  const handleSetReportExemplar = useCallback((reportId: string, on: boolean): boolean => {
    const ws = workspaceRef.current;
    if (!ws) return false;
    const reports = setReportExemplar(ws, identityOf(ws), reportId, on);
    const r = (ws.weeklyReports || []).find(x => x.id === reportId);
    if (!reports || !r) return false;
    commitWorkspace(appendAudit({ ...ws, weeklyReports: reports }, 'report.ai', `${reportLabel(ws, r)} raporu AI üslup örneği ${on ? 'olarak işaretlendi' : 'olmaktan çıkarıldı'}`, r.projectId));
    return true;
  }, [commitWorkspace]);

  // Proje kartı: yalnız proje sahibi PY (proje içeriği; denetim günlüğüne yazılmaz)
  const handleSaveProjectProfile = useCallback((projectId: string, profile: ProjectAiProfile | undefined): boolean => {
    const ws = workspaceRef.current;
    if (!ws) return false;
    const projects = setProjectProfile(ws, identityOf(ws), projectId, profile);
    if (!projects) return false;
    commitWorkspace({ ...ws, projects });
    return true;
  }, [commitWorkspace]);

  const handleReturnReport = useCallback((reportId: string, note: string): boolean => {
    const ws = workspaceRef.current;
    if (!ws) return false;
    const res = returnReportIn(ws, identityOf(ws), reportId, actorOf(ws), note);
    if (!res) return false;
    commitWorkspace(appendAudit({ ...ws, weeklyReports: res.reports }, 'report.return',
      `${reportLabel(ws, res.report)} raporu iade edildi → ${STAGE_LABELS[res.report.stage]}${note.trim() ? `: ${note.trim()}` : ''}`, res.report.projectId));
    return true;
  }, [commitWorkspace]);

  const handlePublishWeek = useCallback((year: number, week: number): boolean => {
    const ws = workspaceRef.current;
    if (!ws) return false;
    const pubs = publishWeek(ws, identityOf(ws), year, week, actorOf(ws).name);
    if (!pubs) return false;
    commitWorkspace(appendAudit({ ...ws, weeklyPublications: pubs }, 'report.publish', `${weekLabel(year, week)} enstitü haftalık raporu yayınlandı`));
    return true;
  }, [commitWorkspace]);

  const handleUnpublishWeek = useCallback((year: number, week: number): boolean => {
    const ws = workspaceRef.current;
    if (!ws) return false;
    const pubs = unpublishWeek(ws, identityOf(ws), year, week);
    if (!pubs) return false;
    commitWorkspace(appendAudit({ ...ws, weeklyPublications: pubs }, 'report.publish', `${weekLabel(year, week)} haftalık raporu yayından kaldırıldı`));
    return true;
  }, [commitWorkspace]);

  // PMO puanı: yalnız PYB rolleri; puan değişince denetim günlüğüne (değer yazılmadan) düşer
  // ---- Yönetici (admin): rol yetkileri ve profiller — işlem anında yetki yeniden doğrulanır ----
  const handleSetRolePermission = useCallback((role: UserRole, key: PermissionKey, on: boolean) => {
    updateWorkspace(ws => {
      if (!can(identityOf(ws), 'screen.admin')) return ws;
      const rolePermissions = setRolePermission(ws.rolePermissions, role, key, on);
      if (!rolePermissions) return ws;
      return appendAudit({ ...ws, rolePermissions }, 'access.update', `${ROLE_LABELS[role]}: "${PERMISSION_BY_KEY.get(key)?.label || key}" yetkisi ${on ? 'verildi' : 'kaldırıldı'}`);
    });
  }, [updateWorkspace]);
  const handleResetRolePermissions = useCallback((role: UserRole) => {
    updateWorkspace(ws => (can(identityOf(ws), 'screen.admin')
      ? appendAudit({ ...ws, rolePermissions: resetRolePermissions(ws.rolePermissions, role) }, 'access.update', `${ROLE_LABELS[role]} yetkileri varsayılana döndü`)
      : ws));
  }, [updateWorkspace]);
  const handleAddProfile = useCallback((role: UserRole, personId?: string): boolean => {
    const ws = workspaceRef.current;
    if (!ws || !can(identityOf(ws), 'screen.admin')) return false;
    const profiles = addProfile(ws.profiles, role, personId);
    if (!profiles) return false;
    const p = personId ? ws.people.find(x => x.id === personId) : undefined;
    commitWorkspace(appendAudit({ ...ws, profiles }, 'access.update', `Profil eklendi: ${p ? `${p.firstName} ${p.lastName}`.trim() : 'kişisiz'} · ${ROLE_LABELS[role]}`));
    return true;
  }, [commitWorkspace]);
  const handleRemoveProfile = useCallback((id: string) => {
    updateWorkspace(ws => {
      const prof = (ws.profiles || []).find(x => x.id === id);
      if (!prof || !can(identityOf(ws), 'screen.admin')) return ws;
      const p = prof.personId ? ws.people.find(x => x.id === prof.personId) : undefined;
      return appendAudit({ ...ws, profiles: removeProfile(ws.profiles, id) }, 'access.update', `Profil kaldırıldı: ${p ? `${p.firstName} ${p.lastName}`.trim() : 'kişisiz'} · ${ROLE_LABELS[prof.role]}`);
    });
  }, [updateWorkspace]);

  // ---- Yönetici: görünüm, sağlık puanı ve rapor akışı ayarları (config.update) ----
  const handleUpdateRoleView = useCallback((role: UserRole, patch: Partial<RoleViewConfig>, label: string) => {
    updateWorkspace(ws => (can(identityOf(ws), 'screen.admin')
      ? appendAudit({ ...ws, viewConfig: updateRoleView(ws.viewConfig, role, patch) }, 'config.update', `${ROLE_LABELS[role]} görünümü: ${label}`)
      : ws));
  }, [updateWorkspace]);
  // Çalışma alanı adı (sol üst): yalnız yönetici; boş ad varsayılana döner
  const handleSaveWorkspaceName = useCallback((name: string | undefined) => {
    updateWorkspace(ws => {
      if (!can(identityOf(ws), 'screen.admin')) return ws;
      const clean = cleanWorkspaceName(name);
      if (clean === cleanWorkspaceName(ws.branding?.workspaceName)) return ws;
      return appendAudit({ ...ws, branding: clean ? { ...ws.branding, workspaceName: clean } : undefined }, 'config.update',
        `Çalışma alanı adı: ${clean ? `"${clean}"` : 'varsayılan'}`);
    });
  }, [updateWorkspace]);
  const handleApplyViewPreset = useCallback((role: UserRole, key: ViewPresetKey) => {
    updateWorkspace(ws => (can(identityOf(ws), 'screen.admin')
      ? appendAudit({ ...ws, viewConfig: applyPreset(ws.viewConfig, role, key) }, 'config.update', `${ROLE_LABELS[role]} görünümü: "${VIEW_PRESETS.find(p => p.key === key)?.label}" uygulandı`)
      : ws));
  }, [updateWorkspace]);
  const handleResetRoleView = useCallback((role: UserRole) => {
    updateWorkspace(ws => (can(identityOf(ws), 'screen.admin')
      ? appendAudit({ ...ws, viewConfig: resetRoleView(ws.viewConfig, role) }, 'config.update', `${ROLE_LABELS[role]} görünümü varsayılana döndü`)
      : ws));
  }, [updateWorkspace]);
  const handleSaveHealthConfig = useCallback((draft: HealthConfig | undefined, label: string): boolean => {
    const ws = workspaceRef.current;
    if (!ws || !can(identityOf(ws), 'screen.admin')) return false;
    const next = cleanHealthConfig(draft);
    if (next === null) return false;
    commitWorkspace(appendAudit({ ...ws, healthConfig: next }, 'config.update', `Sağlık puanı yöntemi: ${label}`));
    return true;
  }, [commitWorkspace]);
  const handleUpdateAiPolicy = useCallback((patch: Parameters<typeof updateAiPolicy>[1], label: string) => {
    updateWorkspace(ws => (can(identityOf(ws), 'screen.admin')
      ? appendAudit({ ...ws, aiPolicy: updateAiPolicy(ws.aiPolicy, patch) }, 'config.update', `Yapay zekâ: ${label}`)
      : ws));
  }, [updateWorkspace]);
  // ---- Yönetici: AI bağlantısı panelden değişti (ayar sunucuda; burada yalnız denetim kaydı) ----
  const handleAiConnectionChanged = useCallback((label: string) => {
    setIntegrationRevision(revision => revision + 1);
    updateWorkspace(ws => (can(identityOf(ws), 'screen.admin') ? appendAudit(ws, 'config.update', label) : ws));
  }, [updateWorkspace]);
  // ---- Yönetici: tahmin kalitesi (altın set ve AI değerlendirme koşuları) ----
  const handleSetGolden = useCallback((items: GoldenItem[], label: string) => {
    updateWorkspace(ws => (can(identityOf(ws), 'screen.admin')
      ? appendAudit({ ...ws, goldenSet: items }, 'config.update', `Altın set: ${label}`)
      : ws));
  }, [updateWorkspace]);
  const handleAddEvalRun = useCallback((run: EvalRun) => {
    updateWorkspace(ws => {
      if (!can(identityOf(ws), 'screen.admin')) return ws;
      const verdict = run.passed === null ? 'karar yok' : run.passed ? 'geçti' : 'kaldı';
      return appendAudit({ ...ws, evalRuns: appendEvalRun(ws.evalRuns, run) }, 'config.update',
        `Tahmin değerlendirmesi (${run.promptVersion}, ${run.n} kayıt): ${verdict}`);
    });
  }, [updateWorkspace]);
  const handleAddModelEval = useCallback((run: ModelEvalRun) => {
    updateWorkspace(ws => {
      if (!can(identityOf(ws), 'screen.admin')) return ws;
      const verdict = run.better === null ? 'karar yok' : run.better ? 'geçmiş kayıt tahmininden isabetli' : 'daha isabetli değil';
      return appendAudit({ ...ws, modelEvals: appendModelEval(ws.modelEvals, run) }, 'config.update',
        `ML modeli sınandı (${run.nTrain} eğitim, ${run.nTest} sınama kaydı): ${verdict}`);
    });
  }, [updateWorkspace]);
  const handleUpdateReportFlow = useCallback((patch: Partial<ReportFlow> & { dueWeekday?: number }, label: string) => {
    updateWorkspace(ws => {
      if (!can(identityOf(ws), 'screen.admin')) return ws;
      const { dueWeekday, ...flowPatch } = patch;
      const current = reportSettingsOf(ws);
      const reportSettings: ReportSettings = { ...current, ...(dueWeekday !== undefined ? { dueWeekday } : {}), flow: { ...reportFlowOf(ws), ...flowPatch } };
      return appendAudit({ ...ws, reportSettings }, 'config.update', `Haftalık rapor akışı: ${label}`);
    });
  }, [updateWorkspace]);

  const handleRatePmo = useCallback((projectId: string, year: number, week: number, score: number | null, note?: string): boolean => {
    const ws = workspaceRef.current;
    if (!ws) return false;
    const prev = pmoRatingFor(ws.pmoRatings, projectId, year, week);
    const ratings = setPmoRating(ws.pmoRatings, { ...actorOf(ws), perms: identityOf(ws).perms }, { projectId, year, week, score, note });
    if (!ratings) return false;
    let next: WorkspaceData = { ...ws, pmoRatings: ratings };
    if ((prev?.score ?? null) !== score) {
      const name = ws.projects.find(p => p.id === projectId)?.name || 'Proje';
      next = appendAudit(next, 'health.rate', `"${name}" · ${weekLabel(year, week)} PMO değerlendirmesi ${score === null ? 'kaldırıldı' : 'kaydedildi'}`, projectId);
    }
    commitWorkspace(next);
    return true;
  }, [commitWorkspace]);

  // AI metin puanı: sistem alanı, yalnız PYB destek yazar (sıralı yazımlar birbirini ezmesin diye güncel durumdan)
  const handleSetAiAssessment = useCallback((reportId: string, assessment: AiReportAssessment) => {
    updateWorkspace(ws => {
      const reports = setReportAiAssessment(ws, identityOf(ws), reportId, assessment);
      return reports ? { ...ws, weeklyReports: reports } : ws;
    });
  }, [updateWorkspace]);

  const handleMarkReportEmailed = useCallback((year: number, week: number) => {
    updateWorkspace(ws => ({ ...ws, weeklyPublications: markWeekEmailed(ws.weeklyPublications || [], year, week) }));
  }, [updateWorkspace]);

  const handleUpdateReportSettings = useCallback((reportSettings: ReportSettings) => {
    // Onay akışı admin ayarıdır; rapor denetçisinin ayar paneli onu değiştiremez. Kılavuz ve
    // kurallar kendi işleyicilerinden (sürüm ve denetim kaydıyla) değişir; burada güncel hâli korunur
    updateWorkspace(ws => (isReportSteward(identityOf(ws)) ? {
      ...ws,
      reportSettings: { ...reportSettings, flow: ws.reportSettings?.flow, guide: ws.reportSettings?.guide, departmentGuides: ws.reportSettings?.departmentGuides, learnedRules: ws.reportSettings?.learnedRules },
    } : ws));
  }, [updateWorkspace]);

  // ---- Proje panosu yapılandırması (kolonlar, kurallar, hızlı filtreler, kulvarlar) ----
  const handleSaveBoardConfig = useCallback((projectId: string, boardConfig: BoardConfig | undefined) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project) return ws;
      const isAdmin = can(identityOf(ws), 'screen.admin');
      // Proje sahibi yalnız şema izin veriyorsa; admin her zaman
      if (!isAdmin && (!canEditProjectContent(ws, identityOf(ws), projectId) || !schemeOf(ws, project).allowProjectBoard)) return ws;
      const next = { ...ws, projects: ws.projects.map(p => (p.id === projectId ? { ...p, boardConfig, updatedAt: new Date().toISOString() } : p)) };
      return appendAudit(next, 'config.update', boardConfig
        ? `"${project.name}" panosu yapılandırıldı: ${boardConfig.columns.map(c => c.name).join(' → ')} · ${boardConfig.quickFilters.length} hızlı filtre`
        : `"${project.name}" panosu varsayılan ayarlara döndü`, projectId);
    });
  }, [updateWorkspace]);

  // ---- Proje yapılandırma şemaları (admin): kaydet / sil / projeye ata ----
  // İş akışı değişince yeni akışta olmayan durumdaki yerel görevler aynı kategorinin ilk durumuna taşınır
  const migrateProjects = (ws: WorkspaceData, ids: Set<string>): { ws: WorkspaceData; moved: number } => {
    let moved = 0;
    const projects = ws.projects.map(p => {
      if (!ids.has(p.id)) return p;
      const r = migrateTasksToWorkflow(p.tasks, effectiveScheme(ws, p).workflow);
      moved += r.moved;
      return r.moved ? { ...p, tasks: r.tasks, updatedAt: new Date().toISOString() } : p;
    });
    return { ws: moved ? { ...ws, projects } : ws, moved };
  };
  const handleSaveScheme = useCallback((scheme: ProjectScheme): string | null => {
    const problems = validateScheme(scheme);
    if (problems.length) return problems[0];
    let error: string | null = null;
    updateWorkspace(ws => {
      if (!can(identityOf(ws), 'screen.admin')) { error = 'Yalnız yönetici şema düzenleyebilir.'; return ws; }
      const list = ws.projectSchemes || [];
      const exists = list.some(x => x.id === scheme.id);
      const saved = { ...scheme, updatedAt: new Date().toISOString() };
      const next0 = { ...ws, projectSchemes: exists ? list.map(x => (x.id === scheme.id ? saved : x)) : [...list, saved] };
      const users = new Set(schemeUsage(next0, scheme.id).map(p => p.id));
      const { ws: next, moved } = migrateProjects(next0, users);
      return appendAudit(next, 'config.update', `Proje yapılandırması "${scheme.name}" ${exists || scheme.id === DEFAULT_SCHEME_ID ? 'güncellendi' : 'oluşturuldu'}: ${scheme.workflow.statuses.length} durum, geçişler ${scheme.workflow.transitions ? 'tanımlı' : 'serbest'}, ${users.size} proje${moved ? ` · ${moved} görev yeni iş akışına taşındı` : ''}`);
    });
    return error;
  }, [updateWorkspace]);
  const handleDeleteScheme = useCallback((schemeId: string) => {
    updateWorkspace(ws => {
      if (!can(identityOf(ws), 'screen.admin') || schemeId === DEFAULT_SCHEME_ID) return ws;
      const scheme = (ws.projectSchemes || []).find(x => x.id === schemeId);
      if (!scheme) return ws;
      const affected = new Set<string>(ws.projects.filter(p => p.schemeId === schemeId).map(p => p.id));
      const next0 = { ...ws, projectSchemes: (ws.projectSchemes || []).filter(x => x.id !== schemeId), projects: ws.projects.map(p => (affected.has(p.id) ? { ...p, schemeId: undefined } : p)) };
      const { ws: next, moved } = migrateProjects(next0, affected);
      return appendAudit(next, 'config.update', `Proje yapılandırması "${scheme.name}" silindi; ${affected.size} proje varsayılana döndü${moved ? ` · ${moved} görev taşındı` : ''}`);
    });
  }, [updateWorkspace]);
  // Projeye özel iş akışı: admin ya da (yapılandırma izin veriyorsa) proje sahibi
  const handleSaveProjectWorkflow = useCallback((projectId: string, wf: WorkflowConfig | undefined) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project) return ws;
      const scheme = schemeOf(ws, project);
      const who = identityOf(ws);
      if (!can(who, 'screen.admin') && !(scheme.allowProjectWorkflow && canEditProjectContent(ws, who, projectId))) return ws;
      if (wf && validateProjectWorkflow(scheme, wf).length) return ws;
      const next0 = { ...ws, projects: ws.projects.map(p => (p.id === projectId ? { ...p, workflowOverride: wf, updatedAt: new Date().toISOString() } : p)) };
      const { ws: next, moved } = migrateProjects(next0, new Set([projectId]));
      return appendAudit(next, 'config.update', wf
        ? `"${project.name}" projeye özel iş akışı kaydedildi: ${wf.statuses.length} durum, ${wf.transitions ? `${Object.values(wf.transitions).reduce((n, l) => n + l.length, 0)} geçiş` : 'serbest geçiş'}${moved ? ` · ${moved} görev taşındı` : ''}`
        : `"${project.name}" projeye özel iş akışı kaldırıldı ("${scheme.name}" akışına dönüldü)${moved ? ` · ${moved} görev taşındı` : ''}`, projectId);
    });
  }, [updateWorkspace]);
  // Projenin bileşen ve sürüm listeleri: proje sahibi ya da admin (görev başvurularıyla birlikte)
  const handleSaveProjectLists = useCallback((projectId: string, patch: { components: ProjectComponent[]; versions: ProjectVersion[]; tasks: Task[]; roleMembers?: Project['roleMembers']; progressModel?: Project['progressModel']; pocSettings?: PocScoreSettings | null; jira?: JiraProjectSettings }, summary: string) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      const who = identityOf(ws);
      if (!project || !(can(who, 'screen.admin') || canEditProjectContent(ws, who, projectId))) return ws;
      // Yalnız bileşen/sürüm başvuruları değişen görevler alınır (pencere açıkken yapılan diğer değişiklikler ezilmez)
      const byId = new Map(patch.tasks.map(t => [t.id, t]));
      const tasks = project.tasks.map(t => {
        const n = byId.get(t.id);
        return n && (JSON.stringify(n.components) !== JSON.stringify(t.components) || n.fixVersion !== t.fixVersion) ? { ...t, components: n.components, fixVersion: n.fixVersion } : t;
      });
      const now = new Date();
      const nextProject = (p: Project): Project => {
        let out: Project = { ...p, components: patch.components, versions: patch.versions, roleMembers: patch.roleMembers, progressModel: patch.progressModel, tasks, updatedAt: now.toISOString() };
        // PoC skor modeli (katsayı, kapsam) değişince gösterge yeni katsayıyla ölçülür
        if (patch.pocSettings !== undefined && out.poc) {
          const { settings: _old, ...rest } = out.poc;
          out = refreshPocKpis({ ...out, poc: { ...rest, ...(patch.pocSettings ? { settings: patch.pocSettings } : {}) } }, trClock(now).day, 'Skor modeli değişti');
        }
        // Jira ayarları (Proje ayarları › Jira): eşitleme, proje anahtarı, alan filtreleri
        if (patch.jira) out = applyJiraSettings(out, patch.jira, now);
        return out;
      };
      const next = { ...ws, projects: ws.projects.map(p => (p.id === projectId ? nextProject(p) : p)) };
      return appendAudit(next, 'config.update', `"${project.name}" proje ayarları: ${summary} · ${patch.components.length} bileşen, ${patch.versions.length} sürüm${patch.jira ? ` · Jira: ${jiraSettingsSummary(patch.jira)}` : ''}`, projectId);
    });
  }, [updateWorkspace]);
  const handleSaveAutomationRules = useCallback((projectId: string, rules: AutomationRule[], summary: string) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      const who = identityOf(ws);
      if (!project || !(can(who, 'screen.admin') || canEditProjectContent(ws, who, projectId))) return ws;
      const next = { ...ws, projects: ws.projects.map(p => (p.id === projectId ? { ...p, automationRules: rules.length ? rules : undefined, updatedAt: new Date().toISOString() } : p)) };
      return appendAudit(next, 'config.update', `"${project.name}" kural setleri: ${summary} · ${rules.filter(r => r.enabled).length}/${rules.length} kural açık`, projectId);
    });
    // Yeni günlük kural kaydedildiği gün çalışır
    window.setTimeout(() => runDailyRules(), 0);
  }, [updateWorkspace, runDailyRules]);
  // Kuralı elle çalıştırır: koşula uyan görevlere şimdi bir kez uygulanır (sonuç kuralın geçmişine yazılır)
  const handleRunRuleNow = useCallback((projectId: string, ruleId: string) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !canEditProjectContent(ws, identityOf(ws), projectId)) { setFlowNotice(PROJECT_EDIT_DENIED); return ws; }
      const now = new Date();
      const r = runRuleNow(project, ruleId, { now, workflow: effectiveScheme(ws, project).workflow, people: ws.people, roleDefs: projectRolesOf(ws) });
      if (!r || !r.log.length) return ws;
      automationQueue.current.push(...r.effects);
      const name = project.automationRules?.find(x => x.id === ruleId)?.name || 'kural';
      const next = storeProjectChange(ws, project, recordAutomation({ ...project, tasks: r.tasks }, r, now), now);
      return next === ws ? ws : appendAudit(next, 'config.update', `"${project.name}" · "${name}" kuralı elle çalıştırıldı: ${new Set(r.log.map(e => e.taskId)).size} görev`, projectId);
    });
  }, [updateWorkspace, storeProjectChange]);
  // ---- Rapor otomasyonu: kaydet, gönder, tarayıcı yedek göndericisi (sunucu zamanlayıcısı yoksa)
  const handleSaveReportSchedules = useCallback((projectId: string, schedules: ReportSchedule[], summary: string) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      const who = identityOf(ws);
      if (!project || !(can(who, 'screen.admin') || canEditProjectContent(ws, who, projectId))) return ws;
      const next = { ...ws, projects: ws.projects.map(p => (p.id === projectId ? { ...p, reportSchedules: schedules.length ? schedules : undefined, progressSnapshots: withSnapshot(p.progressSnapshots, progressSnapshot(p, new Date())), updatedAt: new Date().toISOString() } : p)) };
      return appendAudit(next, 'config.update', `"${project.name}" rapor otomasyonu: ${summary}`, projectId);
    });
  }, [updateWorkspace]);
  /** Raporu hesaplayıp kanallara gönderir; zamanlanmış gönderimde son gönderim ve ölçüm kaydedilir */
  const sendScheduledReport = useCallback(async (projectId: string, s: ReportSchedule, scheduled: boolean): Promise<string> => {
    const ws = workspaceRef.current;
    const project = ws?.projects.find(p => p.id === projectId);
    if (!ws || !project) return 'Proje bulunamadı.';
    const now = new Date();
    const r = buildReport(project, s, { now, previous: previousSnapshot(project.progressSnapshots, now), since: s.lastSentAt ? new Date(s.lastSentAt) : undefined, people: ws.people, roleDefs: projectRolesOf(ws), appUrl: window.location.origin });
    let text: string;
    try {
      const health = await fetchIntegrationHealth();
      const res = await sendNotification({
        subject: r.subject, text: r.text, sections: r.sections,
        ...(s.channels.teams ? { teams: true } : {}), ...(s.channels.slack ? { slack: true } : {}), ...(s.channels.notion ? { notion: true } : {}),
        ...(s.channels.email?.length ? { email: { bcc: s.channels.email } } : {}),
      }, health.authMode);
      text = describeNotify(res).text || 'Gönderildi.';
    } catch (e) {
      text = `Gönderilemedi: ${(e as Error).message}`;
    }
    const at = now.toISOString();
    updateWorkspace(w => ({
      ...w,
      projects: w.projects.map(p => (p.id !== projectId ? p : {
        ...p,
        progressSnapshots: withSnapshot(p.progressSnapshots, r.snapshot),
        reportSchedules: (p.reportSchedules || []).map(x => (x.id !== s.id ? x : scheduled ? { ...x, lastSentDay: trClock(now).day, lastSentAt: at, lastResult: text } : { ...x, lastResult: `Deneme: ${text}` })),
      })),
    }));
    return text;
  }, [updateWorkspace]);
  const runDueReports = useCallback(async () => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const now = new Date();
    const mine = ws.projects.filter(p => p.reportSchedules?.some(s => s.enabled) && canEditProjectContent(ws, identityOf(ws), p.id));
    if (!mine.length) return;
    // Günlük ölçüm (önceki rapora göre fark için)
    const day = trClock(now).day;
    if (mine.some(p => !(p.progressSnapshots || []).some(x => x.day === day))) {
      updateWorkspace(w => ({ ...w, projects: w.projects.map(p => (mine.some(m => m.id === p.id) && !(p.progressSnapshots || []).some(x => x.day === day) ? { ...p, progressSnapshots: withSnapshot(p.progressSnapshots, progressSnapshot(p, now)) } : p)) }));
    }
    const due = mine.flatMap(p => (p.reportSchedules || []).filter(s => isReportDue(s, now)).map(s => ({ p, s })));
    if (!due.length) return;
    let health;
    try { health = await fetchIntegrationHealth(); } catch { return; }
    if (health.unreachable || health.reportCron) return; // sunucu gönderiyor (ya da ulaşılamıyor)
    for (const { p, s } of due) {
      // Aynı tarayıcıda açık iki sekme aynı raporu göndermesin
      const lock = `pm-report-sent:${p.id}:${s.id}:${day}`;
      try { if (localStorage.getItem(lock)) continue; localStorage.setItem(lock, '1'); } catch { /* depolama yoksa yine gönder */ }
      await sendScheduledReport(p.id, s, true);
    }
  }, [updateWorkspace, sendScheduledReport]);
  useEffect(() => {
    if (!hasWorkspace) return;
    const first = window.setTimeout(() => { void runDueReports(); }, 5000);
    const id = window.setInterval(() => { void runDueReports(); }, 10 * 60 * 1000);
    return () => { window.clearTimeout(first); window.clearInterval(id); };
  }, [hasWorkspace, runDueReports]);
  // Proje rolü tanımları (admin): silinen rolün üyelikleri projelerden temizlenir
  // ---- Yönetici: Wrapped şarkıları ve kişi atamaları ----
  const handleSaveWrappedSongs = useCallback((cfg: WrappedSongsConfig, label: string) => {
    updateWorkspace(ws => (can(identityOf(ws), 'screen.admin')
      ? appendAudit({ ...ws, wrappedSongs: cleanWrappedSongs(cfg) }, 'config.update', `Wrapped şarkıları: ${label}`)
      : ws));
  }, [updateWorkspace]);
  const handleSaveWrappedSlides = useCallback((cfg: WrappedSlidesConfig, label: string) => {
    updateWorkspace(ws => (can(identityOf(ws), 'screen.admin')
      ? appendAudit({ ...ws, wrappedSlides: cleanWrappedSlides(cfg) }, 'config.update', `Wrapped slaytları: ${label}`)
      : ws));
  }, [updateWorkspace]);
  const handleSaveProjectRoles = useCallback((defs: ProjectRoleDef[]) => {
    updateWorkspace(ws => {
      if (!can(identityOf(ws), 'screen.admin')) return ws;
      const projects = ws.projects.map(p => {
        const roleMembers = cleanRoleMembers(p.roleMembers, defs);
        return JSON.stringify(roleMembers) === JSON.stringify(p.roleMembers) ? p : { ...p, roleMembers };
      });
      return appendAudit({ ...ws, projectRoles: defs, projects }, 'config.update', `Proje rolleri: ${defs.map(d => d.name).join(', ')}`);
    });
  }, [updateWorkspace]);
  const handleAssignScheme = useCallback((projectId: string, schemeId: string) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !can(identityOf(ws), 'screen.admin')) return ws;
      const next0 = { ...ws, projects: ws.projects.map(p => (p.id === projectId ? { ...p, schemeId: schemeId === DEFAULT_SCHEME_ID ? undefined : schemeId, updatedAt: new Date().toISOString() } : p)) };
      const { ws: next, moved } = migrateProjects(next0, new Set([projectId]));
      return appendAudit(next, 'config.update', `"${project.name}" projesine "${schemeOf(next, next.projects.find(p => p.id === projectId)).name}" yapılandırması atandı${moved ? ` · ${moved} görev yeni iş akışına taşındı` : ''}`, projectId);
    });
  }, [updateWorkspace]);


  // ---- Planlama: Jira'dan kayıt geçmişi (Jira anahtarıyla birleştirilir; yaşam döngüsü Jira'dan gelir) ----
  const handleImportJiraHistory = useCallback((projectId: string, key: string, issues: JiraIssueRecord[], opts: JiraImportOptions, label: string) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !canEditProjectContent(ws, identityOf(ws), projectId)) return ws;
      const r = mergeJiraIssues(project.tasks, issues, opts, ws.projects.filter(p => p.id !== projectId).flatMap(p => p.tasks.map(t => t.id)));
      if (!r.added && !r.updated) return ws;
      const next = { ...ws, projects: ws.projects.map(p => (p.id === projectId ? { ...p, tasks: r.tasks, jiraProjectKey: key, updatedAt: new Date().toISOString() } : p)) };
      return appendAudit(next, 'data.import', `"${project.name}" · Jira ${key} kayıt geçmişi (${label}): ${r.added} yeni, ${r.updated} güncellenen kayıt`, projectId);
    });
  }, [updateWorkspace]);

  const handleJiraSprintTransfer = useCallback((projectId: string, transfer: JiraSprintTransfer) => {
    const now = new Date();
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !canEditProjectContent(ws, identityOf(ws), projectId)) return ws;
      const takenIds = ws.projects.filter(p => p.id !== projectId).flatMap(p => p.tasks.map(t => t.id));
      const result = applyJiraSprintTransfer(project, transfer, takenIds, now);
      if (result.project === project) return ws;
      const next = { ...result.project, jiraProjectKey: project.jiraProjectKey || transfer.projectKey };
      const state = { ...ws, projects: ws.projects.map(p => p.id === projectId ? next : p) };
      return appendAudit(state, 'data.import', `${project.name} · Jira sprinti “${transfer.sprint.name}” → Sprint ${result.target} (${result.added} yeni, ${result.moved} taşınan)`, projectId);
    });
  }, [updateWorkspace]);

  // ---- Jira canlı eşitleme: ayar, çekilen kayıtların uygulanması (elle / otomatik), tek kaydı Jira'dan alma ----
  const handleApplyJiraSync = useCallback((projectId: string, issues: JiraIssueRecord[], opts: JiraImportOptions, addNew: boolean, label: string, pushed?: JiraPushOutcome, settings?: JiraSyncSettings) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !canEditProjectContent(ws, identityOf(ws), projectId)) return ws;
      const syncSettings = settings || project.jiraSync;
      const r = applyJiraSync(project.tasks, issues, opts, addNew, ws.projects.filter(p => p.id !== projectId).flatMap(p => p.tasks.map(t => t.id)), syncSettings);
      // Jira'daki epic bağlantısı (Epic Link) görevin epic'ine yazılır
      const tasks = linkEpics(pushed?.done.length ? markPushed(r.tasks, pushed.done) : r.tasks, project.workPackages || []);
      // Jira'daki atanan kişiler: Veri Havuzu'na ve proje ekibine (ayar açıksa)
      const ppl = syncSettings?.autoPeople ? ensureJiraPeople(ws.people, project.resources, tasks, issues) : null;
      const peopleChanged = !!ppl && (ppl.people !== ws.people || ppl.resources !== project.resources);
      const tasksChanged = JSON.stringify(tasks) !== JSON.stringify(project.tasks);
      // PoC projesi: "Bugün" skorunun dayandığı eşitleme zamanı, gösterge ölçümü ve günlük ölçüm (dönem eşitlemesi hariç)
      const pocSync = hasPocData(project) && !!project.jiraSync && !settings;
      if (!tasksChanged && !peopleChanged && !pocSync) return ws;
      const nowDate = new Date();
      let updatedProject: Project = { ...project, tasks, ...(ppl ? { resources: ppl.resources } : {}), updatedAt: nowDate.toISOString() };
      if (pocSync) {
        updatedProject = { ...updatedProject, jiraSync: { ...updatedProject.jiraSync!, lastSyncAt: nowDate.toISOString() } };
        updatedProject = refreshPocKpis(updatedProject, trClock(nowDate).day, `Jira eşitlemesi (${label})`);
        updatedProject = { ...updatedProject, progressSnapshots: withSnapshot(updatedProject.progressSnapshots, progressSnapshot(updatedProject, nowDate)) };
      }
      const next = {
        ...ws,
        ...(ppl ? { people: ppl.people } : {}),
        projects: ws.projects.map(p => (p.id === projectId ? updatedProject : p)),
      };
      if (!tasksChanged && !peopleChanged) return next; // yalnız eşitleme damgası: denetim günlüğüne yazılmaz
      const parts = [
        `${r.updated} güncellenen${r.closed ? ` (${r.closed} kapanan)` : ''}, ${r.added} yeni kayıt`,
        pushed?.done.length ? `Jira'ya yazılan: ${pushed.done.map(d => d.key).slice(0, 10).join(', ')}${pushed.done.length > 10 ? '…' : ''}` : '',
        r.conflicts ? `çakışma (Jira esas): ${(r.conflictKeys || []).slice(0, 5).join('; ')}` : '',
        ppl?.addedPeople.length ? `havuza eklenen kişi: ${ppl.addedPeople.join(', ')}` : '',
        ppl?.addedResources.length ? `ekibe eklenen: ${ppl.addedResources.join(', ')}` : '',
      ].filter(Boolean);
      return appendAudit(next, 'data.import', `"${project.name}" · Jira eşitleme (${label}): ${parts.join(' · ')}`, projectId);
    });
  }, [updateWorkspace]);
  /** Projeyi kayıtlı Jira ayarıyla (Proje ayarları › Jira) şimdi eşitler; ekranlardaki "Jira'dan güncelle" düğmesi */
  // Elle eşitleme kaynağın tamamını okur; ilerleme ekranın altındaki panelde, "Durdur" okunanları uygular
  const [jiraRun, setJiraRun] = useState<{ projectId: string; projectName: string; progress: SyncProgress; stopping: boolean } | null>(null);
  const jiraStop = useRef<Set<string>>(new Set());
  const syncLatestProject = useCallback(async (projectId: string, label: string): Promise<string> => {
    const p = workspaceRef.current?.projects.find(x => x.id === projectId);
    if (!p) throw new Error('Proje bulunamadı.');
    jiraStop.current.delete(projectId);
    setJiraRun({ projectId, projectName: p.name, progress: { phase: 'source', done: 0, total: null }, stopping: false });
    try {
      return await syncProjectNow(p, handleApplyJiraSync, label, undefined, {
        limit: SOURCE_MANUAL_LIMIT,
        onProgress: progress => setJiraRun(r => (r && r.projectId === projectId ? { ...r, progress } : r)),
        shouldStop: () => jiraStop.current.has(projectId),
      });
    } finally {
      jiraStop.current.delete(projectId);
      setJiraRun(r => (r?.projectId === projectId ? null : r));
    }
  }, [handleApplyJiraSync]);
  const stopJiraRun = useCallback(() => {
    setJiraRun(r => { if (r) jiraStop.current.add(r.projectId); return r ? { ...r, stopping: true } : r; });
  }, []);

  const handleJiraPull = useCallback((projectId: string, issue: JiraIssueRecord) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !canEditProjectContent(ws, identityOf(ws), projectId)) return ws;
      const tasks = pullIssueIntoTasks(project.tasks, issue, { importedAt: new Date().toISOString(), defaultUnit: 'Genel' });
      if (JSON.stringify(tasks) === JSON.stringify(project.tasks)) return ws;
      const next = { ...ws, projects: ws.projects.map(p => (p.id === projectId ? { ...p, tasks, updatedAt: new Date().toISOString() } : p)) };
      return appendAudit(next, 'data.import', `"${project.name}" · ${issue.key} Jira'daki hâliyle yenilendi`, projectId);
    });
  }, [updateWorkspace]);

  // Testler: Cuma 20:00 haftalık görüntüsü (filtre yeniden okunur; düzenleyebilen kullanıcının uygulamasında)
  useTestSnapshots(
    () => { const ws = workspaceRef.current; return ws ? ws.projects.filter(p => p.testBoard?.settings.filterId && canEditProjectContent(ws, identityOf(ws), p.id)) : []; },
    (projectId, items, due) => {
      updateWorkspace(ws => {
        const project = ws.projects.find(p => p.id === projectId);
        const now = new Date();
        const d = project && testSnapshotDue(project.testBoard, now);
        if (!project?.testBoard || !d || d.week !== due.week) return ws; // başka biri almış
        const snap = makeTestSnapshot(project.testBoard.settings, items, testRuleContext(project, ws.people), now, { week: due.week, late: due.late, by: 'Otomatik' });
        const tb = { ...project.testBoard, items, fetchedAt: now.toISOString(), snapshots: withTestSnapshot(project.testBoard.snapshots, snap) };
        return storeProjectChange(ws, project, { ...project, testBoard: tb }, now);
      });
    },
  );

  // Otomatik eşitleme: aralığı tanımlı ve bu kullanıcının düzenleyebildiği projeler
  useJiraAutoSync(
    () => { const ws = workspaceRef.current; return ws ? ws.projects.filter(p => (p.jiraSync?.autoMinutes || 0) > 0 && canEditProjectContent(ws, identityOf(ws), p.id)) : []; },
    handleApplyJiraSync,
  );

  // ---- Jira worklog'ları (billing hours): harcanan süresi değişen kayıtların kim/kaç saat kırılımı ----
  const handleApplyWorklogs = useCallback((requested: string[], entries: JiraIssueWorklog[], missing: string[]) => {
    updateWorkspace(ws => {
      const now = new Date();
      const projects = ws.projects.map(p => applyIssueWorklogs(p, requested, entries, missing, now));
      return projects.every((p, i) => p === ws.projects[i]) ? ws : { ...ws, projects };
    });
  }, [updateWorkspace]);
  const worklogProjects = useCallback(() => {
    const ws = workspaceRef.current;
    return ws ? ws.projects.filter(p => p.tasks.some(t => t.jiraId) && canEditProjectContent(ws, identityOf(ws), p.id)) : [];
  }, []);
  useJiraWorklogRefresh(worklogProjects, handleApplyWorklogs);
  const handleRefreshWorklogs = useCallback(async (projectIds: string[], force: boolean) => {
    const editable = new Set(worklogProjects().map(p => p.id));
    const targets = (workspaceRef.current?.projects || []).filter(p => projectIds.includes(p.id) && editable.has(p.id));
    return refreshWorklogsNow(targets, handleApplyWorklogs, force);
  }, [worklogProjects, handleApplyWorklogs]);

  // ---- Planlama: Jira'da açılan kayıtların anahtarları görevlere yazılır ----
  const handleLinkJira = useCallback((projectId: string, key: string, links: Record<string, string>) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !canEditProjectContent(ws, identityOf(ws), projectId)) return ws;
      const r = linkJiraKeys(project.tasks, links);
      if (!r.linked) return ws;
      const next = { ...ws, projects: ws.projects.map(p => (p.id === projectId ? { ...p, tasks: r.tasks, jiraProjectKey: p.jiraProjectKey || key, updatedAt: new Date().toISOString() } : p)) };
      return appendAudit(next, 'data.export', `"${project.name}" · ${r.linked} kayıt Jira'da açıldı (${key}: ${Object.values(links).slice(0, 5).join(', ')}${r.linked > 5 ? '…' : ''})`, projectId);
    });
  }, [updateWorkspace]);

  // ---- Müşteri görüşmeleri: planla / onayla / sonuç ----
  const meetingLabel = (m: { title: string; customer: string; date: string }) =>
    `${m.title} (${m.customer}, ${new Date(m.date).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })})`;
  const handleCreateMeeting = useCallback((draft: MeetingDraft, submit: boolean) => {
    updateWorkspace(ws => {
      if (!canPlanMeeting(identityOf(ws))) return ws;
      const m = createMeeting(ws, draft, submit);
      const next = { ...ws, customerMeetings: [m, ...(ws.customerMeetings || [])] };
      return submit ? appendAudit(next, 'meeting.submit', `Müşteri görüşmesi onaya sunuldu: ${meetingLabel(m)}`, m.projectId) : next;
    });
  }, [updateWorkspace]);

  const handleUpdateMeeting = useCallback((id: string, draft: MeetingDraft, submit: boolean) => {
    updateWorkspace(ws => {
      const m = (ws.customerMeetings || []).find(x => x.id === id);
      if (!m || !canEditMeeting(m, identityOf(ws))) return ws;
      const u = updateMeeting(m, draft, submit);
      const next = { ...ws, customerMeetings: (ws.customerMeetings || []).map(x => (x.id === id ? u : x)) };
      return u.status === 'pending' ? appendAudit(next, 'meeting.submit', `Müşteri görüşmesi onaya sunuldu: ${meetingLabel(u)}`, u.projectId) : next;
    });
  }, [updateWorkspace]);

  const handleReviewMeeting = useCallback((id: string, approve: boolean, note: string) => {
    updateWorkspace(ws => {
      const m = (ws.customerMeetings || []).find(x => x.id === id);
      if (!m || m.status !== 'pending' || !canReviewMeeting(identityOf(ws))) return ws;
      const u = reviewMeeting(ws, m, approve, note);
      const next = { ...ws, customerMeetings: (ws.customerMeetings || []).map(x => (x.id === id ? u : x)) };
      return appendAudit(next, approve ? 'meeting.approve' : 'meeting.reject',
        `Müşteri görüşmesi ${approve ? 'onaylandı' : 'reddedildi'}: ${meetingLabel(m)}${note.trim() ? ` — ${note.trim()}` : ''}`, m.projectId);
    });
  }, [updateWorkspace]);

  const handleMarkMeetingHeld = useCallback((id: string, decisions: string) => {
    updateWorkspace(ws => {
      const m = (ws.customerMeetings || []).find(x => x.id === id);
      const who = identityOf(ws);
      const allowed = !!m && (isOwnMeeting(m, who) || (!!m.projectId && ws.projects.some(p => p.id === m.projectId && ownsProject(p, who))));
      if (!m || !allowed || (m.status !== 'approved' && m.status !== 'held')) return ws;
      const next = { ...ws, customerMeetings: (ws.customerMeetings || []).map(x => (x.id === id ? markHeld(x, decisions) : x)) };
      return appendAudit(next, 'meeting.held', `Müşteri görüşmesi gerçekleşti: ${meetingLabel(m)}`, m.projectId);
    });
  }, [updateWorkspace]);

  const handleSetMeetingStatus = useCallback((id: string, status: MeetingStatus) => {
    updateWorkspace(ws => {
      const m = (ws.customerMeetings || []).find(x => x.id === id);
      if (!m || !isOwnMeeting(m, identityOf(ws)) || status !== 'cancelled' || (m.status !== 'pending' && m.status !== 'approved')) return ws;
      return { ...ws, customerMeetings: (ws.customerMeetings || []).map(x => (x.id === id ? setMeetingStatus(x, status) : x)) };
    });
  }, [updateWorkspace]);

  const handleDeleteMeeting = useCallback((id: string) => {
    updateWorkspace(ws => {
      const m = (ws.customerMeetings || []).find(x => x.id === id);
      if (!m || !isOwnMeeting(m, identityOf(ws)) || m.status !== 'draft') return ws;
      return { ...ws, customerMeetings: (ws.customerMeetings || []).filter(x => x.id !== id) };
    });
  }, [updateWorkspace]);

  const openExpectations = useCallback((urgency?: ExpectationUrgency) => {
    setCurrentView(View.Expectations);
    setExpectationUrgency(urgency);
  }, []);

  // Arayüz tercihi (Ayarlar → Arayüz ya da profil menüsündeki kısayol): anında geçiş
  const handleSetUiStyle = useCallback((uiStyle: UiStyle) => {
    if (!confirmLeave()) return;
    updateWorkspace(ws => ({ ...ws, settings: { ...ws.settings, uiStyle } }));
    // Genel bakış yalnız modern arayüzde var
    if (uiStyle === 'classic') setCurrentView(v => (v === View.Overview || v === View.Dashboard || v === View.Whiteboard || v === View.Tests ? View.Roadmap : v));
  }, [updateWorkspace]);

  // Görünüm (modern tema, gündüz/gece): ayarlar penceresinde seçildiği an uygulanır
  const handleSetAppearance = useCallback((patch: { modernTheme?: ModernTheme; colorMode?: ColorMode }) => {
    updateWorkspace(ws => ({
      ...ws,
      settings: {
        ...ws.settings,
        ...patch,
        // Eski sürümler isDarkMode okur; açık bir seçim yapıldıysa onu da güncel tut
        ...(patch.colorMode && patch.colorMode !== 'system' ? { isDarkMode: patch.colorMode === 'dark' } : {}),
      },
    }));
  }, [updateWorkspace]);

  const handleSaveSettings = (newDuration: number, newDate: string, enabled: boolean, aiEnabled: boolean, newTheme: string) => {
    updateWorkspace(ws => ({
      ...ws,
      settings: {
        ...ws.settings,
        isLocalPersistenceEnabled: enabled,
        isAIEnabled: aiEnabled,
        theme: newTheme,
      },
    }));
    // Sprint süresi ve başlangıç proje ayarıdır: yalnız projenin PY'si değiştirir
    if (activeProject && workspace && canEditProjectContent(workspace, identityOf(workspace), activeProject.id)) {
      updateActiveProject(p => ({
        ...p,
        settings: {
          ...p.settings,
          sprintDuration: newDuration,
          projectStartDate: newDate,
          manMonthTableColor: THEME_COLORS[newTheme] || THEME_COLORS.classic,
        },
      }));
    }
    setIsSettingsModalOpen(false);
  };

  // ---- İş akışı geçiş kapısı: koşul → doğrulayıcı (gerekirse geçiş penceresi) → uygula → sonrası işlemler ----
  const sendTransitionEffectsRef = useRef<(e: TransitionEffect[]) => void>(() => undefined);
  const writeBackToJiraRef = useRef<(projectId: string, task: Task, target: WorkflowStatus, input: TransitionInput, resolution: string | undefined, exact: boolean) => void>(() => undefined);
  const [pendingTransition, setPendingTransition] = useState<null | {
    task: Task; target: WorkflowStatus; rule: TransitionRule; needs: TransitionNeeds; extra: Partial<Task>; setKey: boolean; fromLabel: string; exact: boolean;
  }>(null);
  const transitionActor = (): TransitionActor => {
    const ws = workspaceRef.current!;
    const id = identityOf(ws);
    const person = ws.people.find(p => p.id === id.personId);
    return { role: id.role, personId: id.personId, name: person ? `${person.firstName} ${person.lastName}`.trim() : undefined };
  };
  const sendTransitionEffects = async (effects: TransitionEffect[]) => {
    for (const e of effects) {
      const ws = workspaceRef.current;
      const person = ws?.people.find(p => `${p.firstName} ${p.lastName}`.trim().toLocaleLowerCase('tr-TR') === e.to.trim().toLocaleLowerCase('tr-TR'));
      try {
        const health = await fetchIntegrationHealth();
        const byEmail = !!(person?.email && health.email);
        if (!byEmail && !health.teams) { setFlowNotice(`${e.to} için bildirim gönderilemedi: e-posta/Teams sunucuda yapılandırılmadı.`); continue; }
        const r = await sendNotification({ subject: e.subject, text: e.text, ...(byEmail ? { email: { to: [person!.email!] } } : { teams: true }) }, health.authMode);
        const d = describeNotify(r);
        if (!d.ok) setFlowNotice(`Bildirim (${e.to}): ${d.text}`);
      } catch (err) {
        setFlowNotice(`Bildirim gönderilemedi (${e.to}): ${(err as Error).message}`);
      }
    }
  };
  sendTransitionEffectsRef.current = sendTransitionEffects;
  /**
   * Jira'ya geri yazma: yapılandırma açıksa Jira'ya bağlı görevin geçişi Jira'da
   * da yapılır. `exact`: belirli durum seçildiyse Jira'da aynı adlı duruma,
   * yalnız kategori istendiyse o kategoriye götüren geçiş seçilir.
   */
  const writeBackToJira = async (projectId: string, task: Task, target: WorkflowStatus, input: TransitionInput, resolution: string | undefined, exact: boolean) => {
    const ws = workspaceRef.current;
    const project = ws?.projects.find(p => p.id === projectId);
    if (!ws || !project || !task.jiraId || !effectiveScheme(ws, project).jiraWriteBack) return;
    if (!canEditProjectContent(ws, identityOf(ws), projectId)) return;
    const key = task.jiraId;
    try {
      const health = await fetchIntegrationHealth();
      if (!health.jira || !health.jiraUpdate) { setFlowNotice(`${key} Jira'ya yazılamadı: sunucuda Jira güncelleme kapalı (JIRA_ALLOW_UPDATE).`); return; }
      const status = target.category === TaskStatus.Done ? 'done' : target.category === TaskStatus.InProgress ? 'indeterminate' : 'new';
      const r = await updateJiraIssue(key, {
        status, ...(exact ? { statusName: target.key } : {}),
        ...(input.comment?.trim() ? { comment: `[PlanAsistan · ${target.label}] ${input.comment.trim()}` } : {}),
        ...(resolution ? { resolution } : {}),
      }, health.authMode);
      if (r.errors.length) setFlowNotice(`Jira (${key}): ${r.errors.map(e => e.message).join('; ')}${r.applied.includes('status') ? '' : ' — uygulamadaki durum bir sonraki eşitlemede Jira\'daki duruma döner.'}`);
      if (r.applied.length) updateWorkspace(w => appendAudit(w, 'data.export', `${key} Jira'ya yazıldı (${target.label}): ${r.applied.join(', ')}`, projectId));
    } catch (e) {
      setFlowNotice(`${key} Jira'ya yazılamadı: ${(e as Error).message}`);
    }
  };
  writeBackToJiraRef.current = writeBackToJira;
  const finishTransition = (task: Task, target: WorkflowStatus, rule: TransitionRule, input: TransitionInput, extra: Partial<Task>, setKey: boolean, fromLabel: string, exact = false) => {
    const r = applyTransition({ ...task, ...extra }, target, rule, input, { actor: transitionActor(), setKey, projectName: activeProject?.name, fromLabel, versions: activeProject?.versions });
    setTasks(prev => prev.map(t => (t.id === task.id ? { ...t, ...r.task } : t)));
    if (r.effects.length) sendTransitionEffects(r.effects);
    if (activeProject && task.jiraId) writeBackToJira(activeProject.id, task, target, input, r.task.resolution !== task.resolution ? r.task.resolution : undefined, exact);
  };
  /**
   * Görevi bir duruma (anahtar) ya da kategoriye taşıma isteği. Geçiş, koşul ve
   * doğrulayıcılar projenin etkin iş akışına göre denetlenir; uygun değilse
   * gerekçe gösterilir, bilgi gerekiyorsa geçiş penceresi açılır.
   */
  const requestTransition = (task: Task, key: string | null, opts: { category?: TaskStatus; extra?: Partial<Task>; explicitKey?: boolean } = {}): void => {
    const wf = activeScheme.workflow;
    const extra = opts.extra || {};
    const cur = taskWorkflow(task, wf);
    let target: WorkflowStatus | undefined;
    const known = key ? wf.statuses.find(s => s.key === workflowKey(key)) : undefined;
    if (key && !known) {
      // İş akışında olmayan (Jira'ya özgü) durum: kural yok, olduğu gibi
      target = workflowOptions(activeProject?.tasks || [], wf).flatMap(g => g.statuses).find(s => s.key === workflowKey(key));
      if (!target) { setFlowNotice(`"${key}" bu projenin iş akışında yok.`); return; }
    } else {
      const res = resolveTransition(task, wf, key ? { key } : { category: opts.category });
      if ('error' in res) { setFlowNotice(res.error); return; }
      target = res.target;
    }
    if (target.key === cur.key && target.category === task.status) {
      if (Object.keys(extra).length) setTasks(prev => prev.map(t => (t.id === task.id ? { ...t, ...extra } : t)));
      return;
    }
    const rule = known || !key ? ruleFor(wf, cur.key, target.key) : {};
    const ws = workspaceRef.current!;
    const cond = conditionProblem(rule, task, transitionActor(), ws.people, { roleMembers: activeProject?.roleMembers, roleDefs: projectRolesOf(ws) });
    if (cond) { setFlowNotice(cond); return; }
    const needs = transitionNeeds(rule, { ...task, ...extra });
    if (needs.blocking) { setFlowNotice(needs.blocking); return; }
    const setKey = !!opts.explicitKey || !!wf.transitions || !!task.jiraStatus || wf !== DEFAULT_WORKFLOW;
    // Jira'ya geri yazmada belirli durum mu, yalnız kategori mi istendi
    const exact = !!opts.explicitKey || wf !== DEFAULT_WORKFLOW;
    if (needsInput(needs)) { setPendingTransition({ task, target, rule, needs, extra, setKey, fromLabel: cur.label, exact }); return; }
    finishTransition(task, target, rule, {}, extra, setKey, cur.label, exact);
  };

  const handleUpdateTask = (updatedTask: Task) => {
    const existing = activeProject?.tasks.find(t => t.id === updatedTask.id);
    // Durum değiştiyse iş akışı kapısından geçer (koşul, doğrulayıcı, sonrası işlem)
    if (existing && (existing.status !== updatedTask.status || (existing.jiraStatus || '') !== (updatedTask.jiraStatus || ''))) {
      const { status: _s, jiraStatus: _j, ...rest } = updatedTask;
      requestTransition(existing, updatedTask.jiraStatus || null, { category: updatedTask.status, extra: rest, explicitKey: !!updatedTask.jiraStatus });
      return;
    }
    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));
  };

  // Görev formu (klasik + modern ortak): kaydet; havuzdan atanan kişi proje
  // kaynağı değilse otomatik eklenir; müşteri isteğinden açıldıysa istek
  // "göreve dönüştü" olarak işaretlenir
  // ---- Sürüm planlama sihirbazı: taslak kaydı, silme, aktarım ----
  // Plan, açıkken proje değiştirilse de kendi projesine yazılır
  const handleSaveReleasePlan = useCallback((projectId: string, plan: ReleasePlan) => {
    updateProjectById(projectId, p => {
      const list = p.releasePlans || [];
      const exists = list.some(x => x.id === plan.id);
      // Aktarılmış plan taslak kaydıyla geri değişmez
      if (exists && list.find(x => x.id === plan.id)!.status === 'committed') return p;
      return { ...p, releasePlans: exists ? list.map(x => (x.id === plan.id ? plan : x)) : [...list, plan] };
    });
  }, [updateProjectById]);
  const handleDeleteReleasePlan = useCallback((projectId: string, id: string) => {
    updateProjectById(projectId, p => ({ ...p, releasePlans: (p.releasePlans || []).filter(x => x.id !== id || x.status === 'committed') }));
  }, [updateProjectById]);
  const handleCommitReleasePlan = useCallback((c: CommitResult) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === c.project.id);
      if (!project || !canEditProjectContent(ws, identityOf(ws), project.id)) return ws;
      const next = applyCommit(project, c);
      if (next === project) return ws;
      const updated = storeProjectChange(ws, project, next);
      return appendAudit(
        { ...updated, estimateLog: c.log.reduce<EstimateLogEntry[] | undefined>((log, e) => appendEstimateLog(log, e), ws.estimateLog) },
        'release.commit',
        `Sürüm planı aktarıldı: ${c.plan.name || 'Adsız sürüm'} (${c.created} yeni, ${c.updated} güncellenen görev${c.plan.baseline ? `, P80 ${c.plan.baseline.p80}` : ''})`,
        project.id,
      );
    });
  }, [storeProjectChange, updateWorkspace]);

  const handleBulkEditTasks = useCallback((projectId: string, selected: ReadonlySet<string>, patch: BulkTaskPatch) => {
    const prepare = (ws: WorkspaceData | null) => {
      const project = ws?.projects.find(p => p.id === projectId);
      if (!ws || !project || !canEditProjectContent(ws, identityOf(ws), projectId)) {
        return { error: 'Bu projenin görevlerini düzenleme yetkiniz yok.' };
      }
      const view = roleViewOf({ viewConfig: ws.viewConfig, currentRole: identityOf(ws).role });
      const tasks = project.tasks.filter(t => selected.has(t.id) && taskPassesView(view, t));
      const preview = previewBulkTaskEdit(project, tasks, ws.people, effectiveScheme(ws, project).requiredFields, patch);
      return 'error' in preview ? preview : { ...preview, project };
    };
    const preview = prepare(workspaceRef.current);
    if ('error' in preview) return { error: preview.error };
    if (!preview.changes.length) return { error: 'Uygulanacak değişiklik kalmadı.' };
    const resourceId = listId('res');
    const now = new Date();
    updateWorkspace(ws => {
      const current = prepare(ws);
      if ('error' in current || !current.changes.length) return ws;
      const changes = new Map(current.changes.map(({ after }) => [after.id, { ...after, updatedAt: now.toISOString() }]));
      const { project } = current;
      const updated = storeProjectChange(ws, project, {
        ...project,
        tasks: project.tasks.map(t => changes.get(t.id) || t),
        resources: current.newResource ? [...project.resources, { id: resourceId, ...current.newResource }] : project.resources,
      }, now);
      return appendAudit(updated, 'task.bulkEdit', `${project.name} · ${changes.size} görev toplu düzenlendi`, projectId);
    });
    return { changed: preview.changes.length };
  }, [storeProjectChange, updateWorkspace]);

  /** Görev silme (tekli, toplu, asistan önerisi): yetki, öncül bağı temizliği ve denetim kaydı */
  const handleDeleteTasks = useCallback((projectId: string, ids: ReadonlySet<string>): { deleted: number } | { error: string } => {
    const ws0 = workspaceRef.current;
    const project0 = ws0?.projects.find(p => p.id === projectId);
    if (!ws0 || !project0 || !canEditProjectContent(ws0, identityOf(ws0), projectId)) return { error: 'Bu projenin görevlerini silme yetkiniz yok.' };
    const preview = previewTaskDelete(project0, ids);
    if ('error' in preview) return preview;
    if (!preview.tasks.length) return { error: 'Silinecek görev bulunamadı (başka bir yerde silinmiş olabilir).' };
    const now = new Date();
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !canEditProjectContent(ws, identityOf(ws), projectId)) return ws;
      const tasks = removeTasks(project.tasks, ids, now);
      if (tasks === project.tasks) return ws;
      return appendAudit(storeProjectChange(ws, project, { ...project, tasks }, now), 'task.delete',
        `${project.name} · ${describeTaskDelete(preview)}`, projectId);
    });
    return { deleted: preview.tasks.length };
  }, [storeProjectChange, updateWorkspace]);

  /** Plan ekranı: sürükle-bırak, otomatik dağıtım ve devirle görevlerin sprintini değiştirir */
  const handleSetTaskSprints = useCallback((projectId: string, changes: SprintChange[], label: string) => {
    if (!changes.length) return;
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !canEditProjectContent(ws, identityOf(ws), projectId)) return ws;
      const next = applyPlanChanges(project, changes, new Date());
      if (next === project) return ws;
      return appendAudit(storeProjectChange(ws, project, next), 'task.bulkEdit', `${project.name} · plan: ${label}`, projectId);
    });
  }, [storeProjectChange, updateWorkspace]);

  const handleBulkSprint = useCallback((projectId: string, ids: ReadonlySet<string>, sprint: number) => {
    updateWorkspace(ws => {
      const project = ws.projects.find(p => p.id === projectId);
      if (!project || !canEditProjectContent(ws, identityOf(ws), projectId)) return ws;
      const tasks = moveSprintTasks(project.tasks, ids, sprint);
      if (tasks === project.tasks) return ws;
      const count = tasks.filter((task, i) => task !== project.tasks[i]).length;
      return appendAudit(storeProjectChange(ws, project, { ...project, tasks }), 'task.bulkEdit',
        `${project.name} · ${count} görev ${sprint ? `Sprint ${sprint}` : 'Havuz'} hedefine taşındı`, project.id);
    });
  }, [storeProjectChange, updateWorkspace]);

  const saveTaskFromForm = (formTask: Task) => {
    const requestId = convertingRequestId;
    // Kayıtlı görevde durum değiştiyse: önce diğer alanlar eski durumla kaydedilir, durum geçiş kapısından geçer
    const existingTask = activeProject?.tasks.find(x => x.id === formTask.id);
    const flow = existingTask && (existingTask.status !== formTask.status || (existingTask.jiraStatus || '') !== (formTask.jiraStatus || ''))
      ? { key: formTask.jiraStatus || null, category: formTask.status } : null;
    const t = flow && existingTask ? { ...formTask, status: existingTask.status, jiraStatus: existingTask.jiraStatus } : formTask;
    if (flow && existingTask) setTimeout(() => requestTransition({ ...existingTask, ...t }, flow.key, { category: flow.category, explicitKey: !!flow.key }), 0);
    updateActiveProject(p => {
      // Formda olmayan alanlar (yaşam döngüsü damgaları, Jira alanları) korunur
      const tasks = p.tasks.some(x => x.id === t.id) ? p.tasks.map(x => x.id === t.id ? { ...x, ...t } : x) : [...p.tasks, t];
      let resources = p.resources;
      const assignee = t.resourceName?.trim();
      if (assignee && workspace && !resources.some(r => r.name.trim().toLocaleLowerCase('tr-TR') === assignee.toLocaleLowerCase('tr-TR'))) {
        const person = workspace.people.find(pp => `${pp.firstName} ${pp.lastName}`.trim().toLocaleLowerCase('tr-TR') === assignee.toLocaleLowerCase('tr-TR'));
        if (person) {
          resources = [...resources, {
            id: `res-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            name: assignee,
            participation: 100,
            unit: person.departmentCode || t.unit || '',
            title: person.titleCode || 'Uzman',
          }];
        }
      }
      const customerRequests = requestId ? markConverted(p.customerRequests, requestId, t.id) : p.customerRequests;
      return { ...p, tasks, resources, customerRequests };
    });
    setConvertingRequestId(null);
    setIsFormModalOpen(false);
  };
  const closeTaskForm = () => { setConvertingRequestId(null); setIsFormModalOpen(false); };
  // Ayrıntı penceresi canlı görevi gösterir (yorum/durum değişikliği hemen görünür)
  const liveViewingTask = viewingTask ? (activeProject?.tasks.find(t => t.id === viewingTask.id) || viewingTask) : null;
  const currentActorName = useMemo(() => {
    const p = workspace?.people.find(x => x.id === workspace?.currentPersonId);
    return p ? `${p.firstName} ${p.lastName}`.trim() : ROLE_LABELS[identity.role] || 'Siz';
  }, [workspace?.people, workspace?.currentPersonId, identity.role]);

  // Admin konsolu her zaman modern arayüzle açılır
  const isModern = settings?.uiStyle === 'modern' || consoleMode;
  // Klasik arayüzde gömülen modern parçalar klasik renk seçimini (zümrüt, mor, turuncu…) alır;
  // modern temalar (mt-*) yalnız modern arayüzde uygulanır (bkz. modern.css, .m-embed)
  const modernScope = `ui-modern m-embed theme-${settings?.theme || 'classic'}`;
  isModernRef.current = isModern;
  // Proje bağlamındaki ekranlar (modern arayüzde proje başlığı ve segment gezinme gösterilir)
  const inProjectView = !!activeProject && MODERN_PROJECT_VIEWS.includes(currentView) &&
    !notesBlocked;

  // Pazartesi 09.00–12.00 projeye girilince haftalık check-up bir kez kendiliğinden açılır
  const checkupCandidate = inProjectView && isModern && activeProject && !isManagementRole(identity.role) ? activeProject : null;
  useEffect(() => {
    if (!checkupCandidate) return;
    const now = new Date();
    if (!isCheckupTime(now) || wasCheckupSeen(checkupCandidate.id, now) || !checkupWeeks(checkupCandidate, now).rc) return;
    if (!(jiraSettingsOf(checkupCandidate).projectKey || projectJiraKey(checkupCandidate))) return;
    let alive = true;
    void fetchIntegrationHealth().then(h => {
      if (!alive || !h.jira) return;
      markCheckupSeen(checkupCandidate.id, now);
      setCheckupProjectId(checkupCandidate.id);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkupCandidate?.id]);

  const renderView = () => {
    if (!isInitialized || !workspace) {
      return <div className="h-[60vh] flex items-center justify-center"><i aria-hidden="true" className="fa-solid fa-spinner fa-spin text-4xl text-blue-500"></i></div>;
    }

    // Rol bazlı yetkilendirme: notları göremeyen roller (yönetim) PM'e özel
    // ekranlar (Günlük, İstekler) yerine yönetim ekranına yönlendirilir. Zekâ
    // (AI) açıktır; asistanın araçları bu rollerde not/isteklere erişmez.
    // Yetkisi olmayan ekran bir an bile çizilmez; yönlendirmeyi etki yapar.
    if ((currentView === View.Executive && !canExecutive) || (currentView === View.Admin && !canAdmin) || (notesBlocked && !canExecutive)) return null;

    if (currentView === View.Admin) {
      const page = (
        <ModernAdmin
          workspace={workspace}
          section={adminSection}
          onSection={setAdminSection}
          showSectionNav={!consoleMode}
          onSetPermission={handleSetRolePermission}
          onResetRole={handleResetRolePermissions}
          onAddProfile={handleAddProfile}
          onRemoveProfile={handleRemoveProfile}
          onUpdateRoleView={handleUpdateRoleView}
          onSaveWorkspaceName={handleSaveWorkspaceName}
          onApplyViewPreset={handleApplyViewPreset}
          onResetRoleView={handleResetRoleView}
          onSaveHealthConfig={handleSaveHealthConfig}
          onUpdateReportFlow={handleUpdateReportFlow}
          onUpdateAiPolicy={handleUpdateAiPolicy}
          onAiConnectionChanged={handleAiConnectionChanged}
          onSetGolden={handleSetGolden}
          onAddEvalRun={handleAddEvalRun}
          onAddModelEval={handleAddModelEval}
          canAudit={canAudit}
          onSaveBackup={canBackup ? handleSaveProject : undefined}
          onLoadBackup={canBackup ? handleLoadProject : undefined}
          onApplyHealthFix={canDataHealth ? handleApplyHealthFix : undefined}
          cloudLinked={!!loadCloudConfig()?.workspaceId}
          onOpenCloud={() => setIsCloudModalOpen(true)}
          onOpenProfile={openProfile}
          onSaveScheme={handleSaveScheme}
          onDeleteScheme={handleDeleteScheme}
          onAssignScheme={handleAssignScheme}
          onSaveProjectBoard={handleSaveBoardConfig}
          onOpenProjectWorkflow={id => setWorkflowSheetProject(id)}
          onOpenProjectLists={id => setListsSheetProject(id)}
          onSaveProjectRoles={handleSaveProjectRoles}
          onSaveWrappedSongs={handleSaveWrappedSongs}
          onSaveWrappedSlides={handleSaveWrappedSlides}
        />
      );
      return isModern ? page : <div className={`${modernScope} rounded-3xl p-4 sm:p-6`}>{page}</div>;
    }

    if (currentView === View.Executive || notesBlocked) {
      if (isModern) {
        return (
          <ModernExecutive
            workspace={workspace}
            currentRole={workspace.currentRole || 'py'}
            onOpenProject={handleOpenProject}
            onTakeSnapshot={handleTakeSnapshot}
            onNavigate={(v: View) => setCurrentView(v)}
            onOpenAudit={canAudit ? () => setIsAuditModalOpen(true) : undefined}
            onOpenExpectations={openExpectations}
            view={roleView}
          />
        );
      }
      return (
        <ExecutiveView
          workspace={workspace}
          currentRole={workspace.currentRole || 'py'}
          onOpenProject={handleOpenProject}
          onTakeSnapshot={handleTakeSnapshot}
          showChanges={canAudit}
        />
      );
    }

    // Risk raporu ve yönetimden beklentiler (aktif proje gerektirmez). Klasik
    // arayüzde de açılır: modern görünüm katmanı kendi kabının içinde uygulanır.
    if (currentView === View.RiskReport || currentView === View.Expectations) {
      const page = currentView === View.RiskReport ? (
        <ModernRiskReport
          workspace={workspace}
          projectIds={visibleProjectIdSet}
          onOpenProjectRisks={(projectId: string) => { handleOpenProject(projectId); setCurrentView(roleView.projectSections.has('risks') ? View.Risks : View.Overview); }}
          riskView={roleView}
        />
      ) : (
        <ModernExpectations
          key={`exp-${expectationUrgency || 'all'}`}
          workspace={workspace}
          identity={identity}
          initialUrgency={expectationUrgency}
          onCreate={handleCreateExpectation}
          onUpdate={handleUpdateExpectation}
          onRespond={handleRespondExpectation}
          onSetStatus={handleSetExpectationStatus}
        />
      );
      return isModern ? page : <div className={`${modernScope} rounded-3xl p-4 sm:p-6`}>{page}</div>;
    }

    // Haftalık rapor ve müşteri görüşmeleri (aktif proje gerektirmez)
    if (currentView === View.WeeklyReport || currentView === View.Meetings) {
      const page = currentView === View.WeeklyReport ? (
        <ModernWeeklyReport
          key={`wr-${identity.role}-${identity.personId || ''}`}
          workspace={workspace}
          identity={identity}
          onSaveReport={(r: WeeklyReport) => handleSaveReport(r)}
          onAdvanceReport={(r: WeeklyReport) => handleSaveReport(r, true)}
          onReturnReport={handleReturnReport}
          onPublishWeek={handlePublishWeek}
          onUnpublishWeek={handleUnpublishWeek}
          onMarkEmailed={handleMarkReportEmailed}
          onUpdateSettings={handleUpdateReportSettings}
          onOpenJiraSettings={id => openProjectSettings(id, 'jira')}
          onOpenMeetings={() => setCurrentView(View.Meetings)}
          onRatePmo={handleRatePmo}
          onSetAiAssessment={handleSetAiAssessment}
          onLogReportAi={handleLogReportAi}
          onAddReportGolden={handleAddReportGolden}
          onRemoveReportGolden={handleRemoveReportGolden}
          onAddReportEvalRun={handleAddReportEvalRun}
          onUpdateReportGate={handleUpdateReportGate}
          onSaveProjectProfile={handleSaveProjectProfile}
          onSaveReportGuide={handleSaveReportGuide}
          onResetReportGuide={handleResetReportGuide}
          onSaveDepartmentGuide={handleSaveDepartmentGuide}
          onSetReportExemplar={handleSetReportExemplar}
          onReportRuleAction={handleReportRuleAction}
        />
      ) : (
        <ModernMeetings
          key={`mt-${identity.role}-${identity.personId || ''}`}
          workspace={workspace}
          identity={identity}
          onCreate={handleCreateMeeting}
          onUpdate={handleUpdateMeeting}
          onReview={handleReviewMeeting}
          onMarkHeld={handleMarkMeetingHeld}
          onSetStatus={handleSetMeetingStatus}
          onDelete={handleDeleteMeeting}
        />
      );
      return isModern ? page : <div className={`${modernScope} rounded-3xl p-4 sm:p-6`}>{page}</div>;
    }

    // Ajan Paneli: çalışma alanından bağımsız kişisel alan, ayrı yüklenir (docs/AJAN_PANELI.md)
    if (currentView === View.AgentPanel) {
      const page = <AgentPanelArea workCloudUrls={[loadCloudConfig()?.url]} />;
      return isModern ? page : <div className={`${modernScope} rounded-3xl p-4 sm:p-6`}>{page}</div>;
    }

    // Wrapped: Jira worklog'larından kişinin yıl özeti (aktif proje gerektirmez)
    if (currentView === View.Wrapped) {
      const page = (
        <ModernWrapped
          projects={visibleProjects.map(project => scopedWorklogProject(project, canEditProjectContent(workspace, identity, project.id),
            workspace.people.find(person => person.id === identity.personId)))}
          people={workspace.people}
          identity={identity}
          leaves={workspace.leaves || []}
          personalWorkspace={!workspace.cloudWorkspaceId && !loadCloudConfig()?.workspaceId}
          wrappedSongs={workspace.wrappedSongs}
          wrappedSlides={workspace.wrappedSlides}
          onOpenTask={(projectId: string, taskId: string) => {
            const task = workspace.projects.find(p => p.id === projectId)?.tasks.find(t => t.id === taskId);
            if (!task) return;
            if (workspace.activeProjectId !== projectId) updateWorkspace(ws => ({ ...ws, activeProjectId: projectId }));
            setViewingTask(task);
            setIsDetailModalOpen(true);
          }}
        />
      );
      return isModern ? page : <div className={`${modernScope} rounded-3xl p-4 sm:p-6`}>{page}</div>;
    }

    // Çalışma alanı seviyesi ekranlar (aktif proje gerektirmez)
    if (currentView === View.DataPool && isModern) {
      return (
        <ModernDataPool
          people={workspace.people}
          departments={workspace.departments}
          roleCatalog={workspace.roleCatalog}
          titles={workspace.titles}
          currentRole={workspace.currentRole || 'py'}
          canEdit={canEditPool(identity)}
          onUpdatePeople={(people: Person[]) => updateWorkspace(ws => ({ ...ws, people }))}
          onUpdateDepartments={(departments: WorkspaceData['departments']) => updateWorkspace(ws => ({ ...ws, departments }))}
          onUpdateRoleCatalog={(roleCatalog: WorkspaceData['roleCatalog']) => updateWorkspace(ws => ({ ...ws, roleCatalog }))}
          onUpdateTitles={(titles: WorkspaceData['titles']) => updateWorkspace(ws => ({ ...ws, titles }))}
          onApplyImport={handleApplyPoolImport}
          onViewPerson={setViewingPersonId}
        />
      );
    }
    if (currentView === View.DataPool) {
      return (
        <DataPoolView
          people={workspace.people}
          departments={workspace.departments}
          roleCatalog={workspace.roleCatalog}
          titles={workspace.titles}
          currentRole={workspace.currentRole || 'py'}
          canEdit={canEditPool(identity)}
          onUpdatePeople={(people) => updateWorkspace(ws => ({ ...ws, people }))}
          onUpdateDepartments={(departments) => updateWorkspace(ws => ({ ...ws, departments }))}
          onUpdateRoleCatalog={(roleCatalog) => updateWorkspace(ws => ({ ...ws, roleCatalog }))}
          onUpdateTitles={(titles) => updateWorkspace(ws => ({ ...ws, titles }))}
          onApplyImport={handleApplyPoolImport}
          onViewPerson={setViewingPersonId}
        />
      );
    }
    if ((currentView === View.Allocations || currentView === View.Calendar) && isModern) {
      return (
        <ModernTeamCapacity
          workspace={workspace}
          initialTab={currentView === View.Calendar ? 'calendar' : 'allocation'}
          onOpenProject={(projectId: string) => { handleOpenProject(projectId); setCurrentView(View.Tasks); }}
          onOpenTask={(projectId: string, taskId: string) => {
            const task = workspace.projects.find(p => p.id === projectId)?.tasks.find(t => t.id === taskId);
            if (!task) return;
            if (workspace.activeProjectId !== projectId) updateWorkspace(ws => ({ ...ws, activeProjectId: projectId }));
            setViewingTask(task);
            setIsDetailModalOpen(true);
          }}
          onSaveYearBaseline={(baseline: YearBaseline) => updateWorkspace(ws => appendAudit(
            { ...ws, yearBaselines: withYearBaseline(ws.yearBaselines, baseline) },
            'snapshot.create', `${baseline.year} yılı donduruldu (planlama tabanı): ${new Set(baseline.rows.map(r => r.personId)).size} kişi`))}
          onSaveDemand={(projectId: string, year: number, demand: ProjectDemand | null) => {
            // Onay bekleyen ya da kilitli yıl planının talebi değişmez
            if (getPlanLockStatus(workspaceRef.current?.planLocks || [], projectId, year) !== 'draft') return;
            updateProjectById(projectId, p => ({ ...p, planDemands: withDemand(p.planDemands, demand, year) }));
          }}
          onSaveExternalLoad={(personId: string, year: number, aa: number | null) => updateWorkspace(ws => ({
            ...ws,
            externalLoads: [...(ws.externalLoads || []).filter(e => !(e.personId === personId && e.year === year)), ...(aa === null ? [] : [{ personId, year, aa: Math.round(aa * 100) / 100 }])],
          }))}
          onApplyYearPlan={handleApplyYearPlan}
          onSaveSqueeze={(projectId: string, entries: SqueezeEntry[]) => updateProjectById(projectId, p => ({ ...p, squeezeScores: entries, squeezeUpdatedAt: new Date().toISOString() }))}
          onSavePlanningSettings={(next: PlanningSettings) => updateWorkspace(ws => {
            const me = ws.people.find(p => p.id === identity.personId);
            return appendAudit({ ...ws, planningSettings: { ...next, updatedAt: new Date().toISOString(), ...(me ? { updatedBy: `${me.firstName} ${me.lastName}` } : {}) } },
              'config.update', 'Planlama ayarları değişti');
          })}
          workforce={{ projects: visibleProjects.map(project => scopedWorklogProject(project, canEditProjectContent(workspace, identity, project.id),
            workspace.people.find(person => person.id === identity.personId))), onRefresh: handleRefreshWorklogs }}
          allocations={workspace.allocations}
          people={workspace.people}
          projects={workspace.projects}
          planLocks={workspace.planLocks}
          leaves={workspace.leaves || []}
          titles={workspace.titles}
          currentRole={workspace.currentRole || 'py'}
          identity={identity}
          onSetCell={handleSetAllocationCell}
          onAddAllocation={handleAddAllocation}
          onDeleteAllocation={handleDeleteAllocation}
          onLockAction={handleLockAction}
          onApplySuggestions={handleApplySuggestions}
          onApplyBilledHours={handleApplyBilledHours}
          onViewPerson={setViewingPersonId}
        />
      );
    }
    if (currentView === View.Allocations) {
      return (
        <AllocationView
          allocations={workspace.allocations}
          people={workspace.people}
          departmentLeadIds={departmentLeads}
          projects={workspace.projects}
          planLocks={workspace.planLocks}
          leaves={workspace.leaves || []}
          titles={workspace.titles}
          currentRole={workspace.currentRole || 'py'}
          identity={identity}
          onSetCell={handleSetAllocationCell}
          onAddAllocation={handleAddAllocation}
          onDeleteAllocation={handleDeleteAllocation}
          onLockAction={handleLockAction}
          onApplySuggestions={handleApplySuggestions}
          onApplyBilledHours={handleApplyBilledHours}
        />
      );
    }

    if (currentView === View.Calendar) {
      return <CalendarView workspace={workspace} identity={identity} onViewPerson={setViewingPersonId} />;
    }

    // Aktif proje yoksa tek anlamlı ekran portföydür
    if ((!activeProject || currentView === View.Portfolio) && isModern) {
      return (
        <ModernPortfolio
          projects={visibleProjects}
          people={workspace.people}
          identity={identity}
          needsPerson={needsPerson}
          todoItems={todoItems}
          onTodoNavigate={handleTodoNavigate}
          onOpenProject={handleOpenProject}
          onCreateProject={handleCreateProject}
          onImportFindings={() => setIsPocImportOpen(true)}
          onDeleteProject={handleDeleteProject}
          onRenameProject={handleRenameProject}
          onSetRag={handleSetProjectRag}
          onSetStatus={handleSetProjectStatus}
          onSetOwner={handleSetProjectOwner}
          createRequest={newProjectRequest}
          sortKey={roleView.projectSort}
          health={portfolioHealthById}
        />
      );
    }
    if (!activeProject || currentView === View.Portfolio) {
      return (
        <PortfolioView
          projects={visibleProjects}
          activeProjectId={workspace.activeProjectId}
          identity={identity}
          people={workspace.people}
          needsPerson={needsPerson}
          onOpenProject={handleOpenProject}
          onCreateProject={handleCreateProject}
          onImportFindings={() => setIsPocImportOpen(true)}
          onDeleteProject={handleDeleteProject}
          onRenameProject={handleRenameProject}
          onSetRag={handleSetProjectRag}
          onSetStatus={handleSetProjectStatus}
          onSetOwner={handleSetProjectOwner}
        />
      );
    }

    const { tasks, resources, notes, customerRequests, objectives } = activeProject;
    const ps = activeProject.settings;
    const wf = activeScheme.workflow;
    // Yalnız kategori isteyen kontroller (işaretle, eski menüler): iş akışında izin verilen o kategorideki ilk duruma
    const changeTaskStatus = (id: string, s: TaskStatus) => {
      const task = tasks.find(t => t.id === id);
      if (task) requestTransition(task, null, { category: s });
    };
    // Pano sürükle-bırak: durum değişiyorsa geçiş kapısı (etiket kuralı ek alan olarak gider)
    const moveBoardTask = (id: string, patch: Partial<Task>) => {
      const task = tasks.find(t => t.id === id);
      if (!task) return;
      const statusChange = (patch.status !== undefined && patch.status !== task.status) || ('jiraStatus' in patch && (patch.jiraStatus || '') !== (task.jiraStatus || ''));
      if (!statusChange) { setTasks(prev => prev.map(t => t.id === id ? { ...t, ...patch } : t)); return; }
      requestTransition(task, patch.jiraStatus || null, { category: patch.status, explicitKey: !!patch.jiraStatus, extra: 'labels' in patch ? { labels: patch.labels } : {} });
    };
    const changeTaskWorkflow = (id: string, key: string) => {
      const task = tasks.find(t => t.id === id);
      if (task) requestTransition(task, key, { explicitKey: true });
    };
    const projectBoard = boardForProject(activeScheme, activeProject);
    const boardMe = (() => { const p = workspace.people.find(x => x.id === workspace.currentPersonId); return p ? `${p.firstName} ${p.lastName}`.trim() : undefined; })();
    const renderProjectBoard = () => (
      <ProjectBoard
        tasks={tasks}
        config={projectBoard.config}
        boardSource={projectBoard.source}
        workflow={wf}
        schemeName={activeScheme.id === DEFAULT_SCHEME_ID && activeScheme.workflowSource !== 'project' ? undefined : `${activeScheme.name}${activeScheme.workflowSource === 'project' ? ' · özel akış' : ''}`}
        onOpenLists={canEditProjectContent(workspace, identity, activeProject.id) ? () => setListsSheetProject(activeProject.id) : undefined}
        onOpenAutomation={canEditProjectContent(workspace, identity, activeProject.id) ? () => setAutomationSheetProject(activeProject.id) : undefined}
        onOpenWorkflow={activeScheme.allowProjectWorkflow && canEditProjectContent(workspace, identity, activeProject.id) ? () => setWorkflowSheetProject(activeProject.id) : undefined}
        canConfigure={activeScheme.allowProjectBoard && canEditProjectContent(workspace, identity, activeProject.id)}
        readOnly={!canEditProjectContent(workspace, identity, activeProject.id)}
        onSaveConfig={cfg => handleSaveBoardConfig(activeProject.id, cfg)}
        onMoveTask={moveBoardTask}
        onStatusChange={changeTaskStatus}
        onWorkflowChange={changeTaskWorkflow}
        onViewTask={viewTask}
        onEditTask={editTask}
        onDeleteTask={deleteTask}
        onNotifyTask={notifyTask}
        onNewTask={newTask}
        onCelebrate={celebrate}
        sprintNames={ps.sprintNames || {}}
        onJiraSync={canEditProjectContent(workspace, identity, activeProject.id) && hasSyncWork(activeProject)
          ? () => syncLatestProject(activeProject.id, 'pano')
          : undefined}
        jiraSyncHint={(() => { const st = readSyncState(activeProject.id); return st ? `son eşitleme ${relativeTime(st.at)}${st.ok ? '' : ' (hata)'}` : undefined; })()}
        me={boardMe}
        wpNames={new Map(activeProject.workPackages.map(w => [w.id, w.name]))}
        minPriority={roleView.minTaskPriority}
        sortKey={roleView.taskSort}
      />
    );
    const viewTask = (t: Task) => { setViewingTask(t); setIsDetailModalOpen(true); };
    // Yazamayan kullanıcıda düzenleme görevi görüntüler (UI-AKS-22): form açılıp kayıtta reddedilmez
    const editTask = (t: Task) => { if (!canWriteActive) { viewTask(t); return; } openTaskForm(t); };
    // Görev silme: onay hangi görevin silineceğini yazar, çift tıkın ikinci tıkı yok sayılır,
    // silme geri alınabilir (UI-KRC-03)
    const deleteTask = (taskId: string) => {
      const target = tasks.find(t => t.id === taskId);
      // Yazamayana silme sorulmaz (UI-AKS-22): onaydan sonra reddedilmek yerine hemen söylenir
      if (target && !canWriteActive) { setFlowNotice(PROJECT_EDIT_DENIED); return; }
      if (!target || !confirmDestructive(`"${target.name}" görevi silinecek. Emin misiniz?`)) return;
      const projectId = activeProject.id;
      const index = tasks.findIndex(t => t.id === taskId);
      // Silme, bu göreve bağlı öncül bağlantılarını da kaldırır; geri al onları da yerine koyar
      const linked = new Set(tasks.filter(t => t.predecessor === taskId).map(t => t.id));
      const r = handleDeleteTasks(projectId, new Set([taskId]));
      if ('error' in r) { window.alert(r.error); return; }
      showUndo(`"${target.name}" silindi`, ws => {
        const p0 = ws.projects.find(p => p.id === projectId);
        if (!p0 || p0.tasks.some(t => t.id === taskId)) return ws;
        const list = p0.tasks.map(t => (linked.has(t.id) && !t.predecessor ? { ...t, predecessor: taskId } : t));
        list.splice(Math.min(index, list.length), 0, target);
        const restored = { ...p0, tasks: list, updatedAt: new Date().toISOString() };
        return appendAudit({ ...ws, projects: ws.projects.map(p => (p.id === projectId ? restored : p)) }, 'task.delete',
          `${p0.name} · "${target.name}" görevinin silinmesi geri alındı`, projectId);
      });
    };
    const notifyTask = (t: Task) => { setTeamsTask(t); setIsTeamsModalOpen(true); };
    const newTask = () => { openTaskForm(null); };
    const celebrate = (message: string) => setEgg({ kind: 'celebrate', message });
    const convertRequest = (r: CustomerRequest) => {
      if (openTaskForm(taskDraftFromRequest(r, resources[0]?.name || ''))) setConvertingRequestId(r.id);
    };

    // Sprint ekleme/silme (klasik pano ve modern zaman çizelgesi ortak)
    const insertSprint = (n: number) => updateActiveProject(p => insertSprintInProject(p, n));
    const deleteSprint = (n: number) => updateActiveProject(p => deleteSprintInProject(p, n));
    const period = projectPeriods.get(activeProject.id) || null;
    const entry = planningEntry?.projectId === activeProject.id ? planningEntry : undefined;
    const canPlan = canEditProjectContent(workspace, identity, activeProject.id);
    const openFilteredList = (query: string) => {
      setPlanningEntry({ projectId: activeProject.id, query });
      setCurrentView(View.Tasks);
    };
    const openManualRelease = (ids: ReadonlySet<string>) => {
      setPlanningEntry({ projectId: activeProject.id, releaseTasks: [...ids] });
      setCurrentView(View.Planning);
    };
    if (isModern && currentView === View.Kanban) {
      return (
        <ModernTimeline
          key={activeProject.id}
          // Salt okunur zaman çizelgesi admin'in öncelik süzgecini izler; düzenlenebilirde tüm görevler (otomatik plan gizlileri kaybetmesin)
          project={!canEditProjectContent(workspace, identity, activeProject.id) && roleView.minTaskPriority !== 'Low' ? { ...activeProject, tasks: activeProject.tasks.filter(t => taskPassesView(roleView, t)) } : activeProject}
          people={workspace.people}
          leaves={workspace.leaves || []}
          identity={identity}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          onMoveTask={(id: string, v: number) => setTasks(prev => prev.map(t => t.id === id ? { ...t, version: v } : t))}
          onPlanGenerated={setTasks}
          onInsertSprint={insertSprint}
          onDeleteSprint={deleteSprint}
          onRenameSprint={(v: number, name: string) => setSprintNames(prev => {
            const next = { ...prev };
            if (name) next[v] = name; else delete next[v];
            return next;
          })}
          onUpdateCalendar={(c: CalendarSettings) => updateActiveProject(p => ({ ...p, settings: { ...p.settings, ...c } }))}
          onUpdatePlanRules={(planRules: PlanRules) => updateActiveProject(p => ({ ...p, settings: { ...p.settings, planRules } }))}
          onViewTask={viewTask}
          onNewTask={newTask}
          period={period}
          me={boardMe}
          initialSelection={entry?.sprintTasks}
          initialSprint={entry?.sprint}
          onPeriodChange={value => setProjectPeriods(previous => {
            const next = new Map(previous);
            if (value) next.set(activeProject.id, value); else next.delete(activeProject.id);
            return next;
          })}
          onBulkMove={canPlan ? (ids, sprint) => handleBulkSprint(activeProject.id, ids, sprint) : undefined}
          onOpenFilteredList={openFilteredList}
          onOpenPeriodJira={canPlan ? jiraPeriod => {
            setPlanningEntry({ projectId: activeProject.id, jiraPeriod });
            setCurrentView(View.Planning);
          } : undefined}
          onOpenManualRelease={canPlan ? openManualRelease : undefined}
        />
      );
    }
    if (isModern && currentView === View.Planning) {
      return (
        <ModernPlanning
          key={activeProject.id}
          project={activeProject}
          workspace={workspace}
          me={boardMe}
          visibleProjectIds={visibleProjectIdSet}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          onAddTask={(t: Task, log: EstimateLogEntry) => {
            updateActiveProject(p => ({ ...p, tasks: [...p.tasks, t] }));
            // Öneri günlüğü: gösterilen öneriler, kör tahmin ve nihai karar (öğrenme döngüsü)
            updateWorkspace(ws => ({ ...ws, estimateLog: appendEstimateLog(ws.estimateLog, log) }));
          }}
          onViewTask={viewTask}
          onOpenList={() => setCurrentView(View.Tasks)}
          onOpenFilteredList={openFilteredList}
          period={period}
          initialJiraPeriod={entry?.jiraPeriod}
          initialReleaseTasks={entry?.releaseTasks}
          onSaveReleasePlan={handleSaveReleasePlan}
          onDeleteReleasePlan={handleDeleteReleasePlan}
          onCommitReleasePlan={handleCommitReleasePlan}
          onOpenGoals={() => setCurrentView(View.Goals)}
          onImportJira={(key, issues, opts, label) => handleImportJiraHistory(activeProject.id, key, issues, opts, label)}
          onTransferJiraSprint={transfer => handleJiraSprintTransfer(activeProject.id, transfer)}
          onOpenLocalSprint={sprint => {
            setProjectPeriods(previous => { const next = new Map(previous); next.delete(activeProject.id); return next; });
            setPlanningEntry({ projectId: activeProject.id, sprint });
            setCurrentView(View.Kanban);
          }}
          onLinkJira={(key, links) => handleLinkJira(activeProject.id, key, links)}
          onJiraUpdate={() => syncLatestProject(activeProject.id, 'planlama')}
          onOpenJiraSettings={() => openProjectSettings(activeProject.id, 'jira')}
          onApplyJiraSync={(issues, opts, addNew, label, pushed, settings) => handleApplyJiraSync(activeProject.id, issues, opts, addNew, label, pushed, settings)}
          onSetSprints={(changes: SprintChange[], label: string) => handleSetTaskSprints(activeProject.id, changes, label)}
          onUpdateCalendar={(c: CalendarSettings) => updateActiveProject(p => ({ ...p, settings: { ...p.settings, ...c } }))}
          onApplyRcImport={(next: Project) => updateActiveProject(p => (p.id === next.id ? { ...next, updatedAt: new Date().toISOString() } : p))}
          onSaveRcPlan={(plan: RcPlan) => updateActiveProject(p => ({ ...p, rcPlan: plan }))}
          onNameSprints={(names: Record<number, string>, label: string) => { setSprintNames(prev => ({ ...prev, ...names })); announce(label); }}
          onUpdatePlanRules={(planRules: PlanRules) => updateActiveProject(p => ({ ...p, settings: { ...p.settings, planRules } }))}
          initialMode={entry?.planningMode}
        />
      );
    }
    if (isModern && currentView === View.Resources) {
      return (
        <ModernTeam
          resources={resources}
          tasks={tasks}
          people={workspace.people}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          onUpdate={(rs: Resource[], ts?: Task[]) => updateActiveProject(p => ({ ...p, resources: rs, tasks: ts ?? p.tasks }))}
          setResources={setResources}
          titleCosts={ps.titleCosts || {}}
          setTitleCosts={setTitleCosts}
          costTableColor={ps.costTableColor || '#10b981'}
          project={activeProject}
          roleDefs={projectRolesOf(workspace)}
          workflow={activeScheme.workflow}
          onViewTask={viewTask}
          onEditSetup={canEditProjectContent(workspace, identity, activeProject.id) ? tab => { setListsSheetTab(tab); setListsSheetProject(activeProject.id); } : undefined}
        />
      );
    }
    if (isModern && currentView === View.Goals) {
      return (
        <ModernGoals
          objectives={objectives}
          tasks={tasks}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          onUpdateObjectives={setObjectives}
          onViewTask={viewTask}
          onNavigate={setCurrentView}
        />
      );
    }
    if (isModern && currentView === View.AI) {
      return (
        <div className="m-surface rounded-2xl overflow-hidden h-[calc(100vh-16rem)] min-h-[480px]">
          <ModernChat variant="page" suggestions={aiSuggestions} />
        </div>
      );
    }
    if (isModern && currentView === View.Notes) {
      return (
        <ModernNotes
          key={activeProject.id}
          notes={notes}
          mentionNames={resources.map(r => r.name)}
          tagColors={ps.tagColors || {}}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          onAdd={(n: Note) => setNotes(prev => [n, ...prev])}
          onUpdate={(n: Note) => setNotes(prev => prev.map(x => (x.id === n.id ? n : x)))}
          onDelete={(id: string) => setNotes(prev => prev.filter(x => x.id !== id))}
          onSetTagColors={(c: Record<string, string>) => setTagColors(c)}
          onOpenWeeklyReport={() => setCurrentView(View.WeeklyReport)}
        />
      );
    }
    if (isModern && currentView === View.Requests) {
      return (
        <ModernRequests
          requests={customerRequests}
          tasks={tasks}
          readOnly={!canEditProjectContent(workspace, identity, activeProject.id)}
          onChange={(next: CustomerRequest[]) => setCustomerRequests(next)}
          onConvert={convertRequest}
          onViewTask={viewTask}
        />
      );
    }
    if (isModern && currentView === View.Risks) {
      return (
        <ModernRisks
          project={activeProject}
          people={workspace.people}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          onUpdateRisks={handleUpdateActiveRisks}
          onUpdatePestel={(pestelItems: PestelItem[]) => updateActiveProject(p => ({ ...p, pestelItems }))}
          onUpdateSwot={(swotItems: SwotItem[]) => updateActiveProject(p => ({ ...p, swotItems }))}
          riskView={roleView}
        />
      );
    }
    if (isModern && currentView === View.Dashboard) {
      return (
        <ModernDashboard
          workspace={workspace}
          project={scopedWorklogProject(activeProject, canEditProjectContent(workspace, identity, activeProject.id),
            workspace.people.find(person => person.id === identity.personId))}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          role={workspace.currentRole || 'py'}
          personId={workspace.currentPersonId}
          onUpdateProject={updateActiveProject}
          onViewTask={viewTask}
        />
      );
    }
    if (isModern && currentView === View.Tests) {
      return (
        <ModernTests
          key={activeProject.id}
          project={activeProject}
          people={workspace.people}
          roleDefs={projectRolesOf(workspace)}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          actor={currentActorName}
          onUpdateProject={updateActiveProject}
          onViewTask={viewTask}
          onOpenJiraSettings={canEditProjectContent(workspace, identity, activeProject.id) ? () => openProjectSettings(activeProject.id, 'jira') : undefined}
        />
      );
    }
    if (isModern && currentView === View.Whiteboard) {
      return (
        <ModernWhiteboard
          key={activeProject.id}
          project={activeProject}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          viewerPersonId={identity.personId}
          people={workspace.people}
          onSwitchProfile={openProfile}
          actor={currentActorName}
          voter={identity.personId || identity.role}
          onUpdateProject={updateActiveProject}
          onViewTask={viewTask}
        />
      );
    }
    if (isModern && currentView === View.Overview) {
      return (
        <ModernProjectOverview
          workspace={workspace}
          project={activeProject}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          onNavigate={setCurrentView}
          onViewTask={viewTask}
          onNewTask={canEditProjectContent(workspace, identity, activeProject.id) ? newTask : undefined}
          onSetRag={handleSetProjectRag}
          onCelebrate={celebrate}
          sections={roleView.projectSections}
          minRiskScore={roleView.minRiskScore}
          showChanges={canAudit}
        />
      );
    }
    if (isModern && currentView === View.Roadmap) return renderProjectBoard();
    if (isModern && currentView === View.Tasks) {
      const canAddRecord = canEditProjectContent(workspace, identity, activeProject.id);
      return (
        <div className="flex flex-col gap-5">
        {isRecordOpen && canAddRecord && (
          <NewRecordPanel project={activeProject} workspace={workspace} visibleProjectIds={visibleProjectIdSet} canEdit={canAddRecord}
            onAddTask={(t: Task, log: EstimateLogEntry) => {
              updateActiveProject(p => ({ ...p, tasks: [...p.tasks, t] }));
              updateWorkspace(ws => ({ ...ws, estimateLog: appendEstimateLog(ws.estimateLog, log) }));
            }}
            onClose={() => setIsRecordOpen(false)} />
        )}
        <ModernTaskList
          readOnly={!canAddRecord}
          onNewRecord={canAddRecord ? () => setIsRecordOpen(true) : undefined}
          key={activeProject.id}
          projectId={activeProject.id}
          initialQuery={entry?.query}
          onPlanSprint={canPlan ? ids => {
            setPlanningEntry({ projectId: activeProject.id, sprintTasks: [...ids] });
            setCurrentView(View.Kanban);
          } : undefined}
          onPlanRelease={canPlan ? openManualRelease : undefined}
          tasks={tasks}
          resources={resources}
          onExportPocPlan={pocPlanTemplateApplicable(activeProject) ? async () => {
            try { await downloadPocPlanWorkbook(activeProject, workspace); }
            catch (e) { alert(`RC planı için Excel üretilemedi: ${e instanceof Error ? e.message : String(e)}`); }
          } : undefined}
          bulkEdit={canEditProjectContent(workspace, identity, activeProject.id) ? {
            people: workspace.people,
            versions: activeProject.versions,
            requiredFields: activeScheme.requiredFields,
            onApply: (selected, patch) => handleBulkEditTasks(activeProject.id, selected, patch),
            onDelete: selected => handleDeleteTasks(activeProject.id, selected),
          } : undefined}
          sprintNames={ps.sprintNames}
          workPackages={activeProject.workPackages}
          me={boardMe}
          onStatusChange={changeTaskStatus}
          onWorkflowChange={changeTaskWorkflow}
          workflow={wf}
          onViewTask={viewTask}
          onEditTask={editTask}
          onDeleteTask={deleteTask}
          onNotifyTask={notifyTask}
          onDataImport={handleDataImport}
          onCelebrate={celebrate}
          minPriority={roleView.minTaskPriority}
          sortKey={roleView.taskSort}
        />
        </div>
      );
    }

    switch (currentView) {
      case View.AI: return <AIAssistant suggestions={aiSuggestions} />;
      case View.Tasks:
        return (
          <TaskGallery
            tasks={tasks} resources={resources}
            onEditTask={(t) => { openTaskForm(t); }} onViewTask={(t) => { setViewingTask(t); setIsDetailModalOpen(true); }}
            onNotifyTask={(t) => { setTeamsTask(t); setIsTeamsModalOpen(true); }} onNewTask={() => { openTaskForm(null); }}
            onDeleteTask={deleteTask}
            onDataImport={handleDataImport}
            onTaskStatusChange={(id, s) => setTasks(prev => prev.map(t => t.id === id ? { ...t, status: s } : t))}
          />
        );
      case View.Resources:
        return (
          <ResourceManager
            resources={resources} setResources={setResources} tasks={tasks} setTasks={setTasks}
            titleCosts={ps.titleCosts || {}} setTitleCosts={setTitleCosts}
            manMonthTableColor={ps.manMonthTableColor || THEME_COLORS[settings?.theme || 'classic']}
            setManMonthTableColor={(color) => setManMonthTableColor(color)}
            costTableColor={ps.costTableColor || '#10b981'}
            setCostTableColor={(color) => setCostTableColor(color)}
          />
        );
      case View.Kanban:
        return (
          <div className="flex flex-col gap-4">
          <div role="tablist" aria-label="Pano görünümü" className="self-start inline-flex p-1 rounded-xl bg-gray-100 dark:bg-gray-800">
            {([['status', 'Durum panosu'], ['sprint', 'Sprint planı']] as const).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={classicBoardMode === k} onClick={() => setClassicBoardMode(k)}
                className={`px-3 py-1.5 rounded-lg text-sm font-bold ${classicBoardMode === k ? 'bg-white dark:bg-gray-700 shadow-sm' : 'text-gray-500'}`} style={classicBoardMode === k ? { color: 'var(--app-primary)' } : undefined}>{label}</button>
            ))}
          </div>
          {classicBoardMode === 'status' ? <div className={`${modernScope} rounded-3xl p-4 sm:p-6`} style={{ background: 'var(--m-bg)' }}>{renderProjectBoard()}</div> : (
          <KanbanView
            tasks={tasks} resources={resources}
            sprintDuration={ps.sprintDuration} projectStartDate={ps.projectStartDate}
            sprintNames={ps.sprintNames || {}} setSprintNames={setSprintNames}
            globalTestDays={ps.globalTestDays ?? 4} parallelTest={ps.parallelTest} setGlobalTestDays={setGlobalTestDays as React.Dispatch<React.SetStateAction<number>>}
            onPlanGenerated={setTasks} onTaskSprintChange={(id, v) => setTasks(prev => prev.map(t => t.id === id ? { ...t, version: v } : t))}
            onTaskStatusChange={(id, s) => setTasks(prev => prev.map(t => t.id === id ? { ...t, status: s } : t))}
            onInsertSprint={insertSprint}
            onDeleteSprint={deleteSprint}
            onOpenSettings={() => setIsSettingsModalOpen(true)}
            onNewTask={() => { openTaskForm(null); }}
            onViewTaskDetails={(taskId) => { const t = tasks.find(x => x.id === taskId); if(t) { setViewingTask(t); setIsDetailModalOpen(true); } }}
          />
          )}
          </div>
        );
      case View.Dashboard:
      case View.Whiteboard: // whiteboard yalnız modern arayüzde
      case View.Tests: // testler yalnız modern arayüzde
      case View.Overview: // klasik arayüzde karşılığı pano
      case View.Roadmap:
        return (
          <RoadmapView
            tasks={tasks}
            resources={resources}
            onTaskStatusChange={(id, s) => setTasks(prev => prev.map(t => t.id === id ? { ...t, status: s } : t))}
            onNewTask={() => { openTaskForm(null); }}
            onViewTask={(t) => { setViewingTask(t); setIsDetailModalOpen(true); }}
            onEditTask={(t) => { openTaskForm(t); }}
            onDeleteTask={deleteTask}
          />
        );
      case View.Goals:
        return <GoalsView
                 objectives={objectives}
                 tasks={tasks}
                 onUpdateObjectives={setObjectives}
               />;
      case View.Risks:
        return (
          <RiskView
            projectName={activeProject.name}
            risks={activeProject.risks || []}
            people={workspace.people}
            canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
            pestelItems={activeProject.pestelItems || []}
            swotItems={activeProject.swotItems || []}
            onUpdateRisks={handleUpdateActiveRisks}
            onUpdatePestel={(pestelItems) => updateActiveProject(p => ({ ...p, pestelItems }))}
            onUpdateSwot={(swotItems) => updateActiveProject(p => ({ ...p, swotItems }))}
            project={activeProject}
          />
        );
      case View.Notes:
        return (
          <NotesView
            notes={notes} resources={resources} tagColors={ps.tagColors || {}} setTagColors={setTagColors}
            onAddNote={(n) => setNotes(prev => [n, ...prev])} onEditNote={(n) => setNotes(prev => prev.map(x => x.id === n.id ? n : x))} onDeleteNote={(id) => setNotes(prev => prev.filter(x => x.id !== id))}
          />
        );
      case View.Requests:
        return (
          <CustomerRequestsView
            requests={customerRequests} setRequests={setCustomerRequests}
            onConvertToTask={convertRequest}
          />
        );
      default:
        return null;
    }
  };

  const isFullWidthView = currentView === View.Roadmap && !!activeProject;

  // ---- AI asistanı: ekran/proje bağlamı ve örnek sorular ----
  // AI: kullanıcı ayarı + admin politikası (kurum geneli) + rol yetkisi
  const aiPolicy = aiPolicyOf(workspace || undefined);
  const isAIEnabled = settings?.isAIEnabled !== false && aiPolicy.enabled && can(identity, 'ai.use');
  const isAIChatEnabled = isAIEnabled && aiPolicy.chat;
  const currentViewRef = useRef(currentView);
  currentViewRef.current = currentView;
  const getAssistantWorkspace = useCallback(() => workspaceRef.current, []);
  const getAssistantView = useCallback(() => currentViewRef.current, []);
  // Ekranda açık görev / kişi: asistan "bu görev", "bu kişi" ifadelerini buna göre çözer
  const assistantFocusRef = useRef<{ projectId?: string; taskId?: string; personId?: string }>({});
  assistantFocusRef.current = {
    projectId: activeProject?.id,
    taskId: isDetailModalOpen && viewingTask ? viewingTask.id : editingTask?.id,
    personId: viewingPersonId || undefined,
  };
  const getAssistantFocus = useCallback(() => assistantFocusRef.current, []);
  // Asistanın önerdiği değişiklik kullanıcı onaylayınca: güncel veriyle yeniden
  // doğrula (yetki, plan kilidi), uygula, denetim günlüğüne yaz, geri-al sun
  const handleApplyAiAction = useCallback((action: AiAction, opts: { undo?: boolean } = {}): { ok: boolean; message: string } | Promise<{ ok: boolean; message: string }> => {
    const current = workspaceRef.current;
    if (!current) return { ok: false, message: 'Çalışma alanı hazır değil.' };
    const problem = validateAction(current, action);
    if (problem) return { ok: false, message: problem };
    if (action.type === 'jira_esitle') {
      // "Jira'dan güncelle" ile aynı yol: oku, (seçildiyse) Jira'ya yaz, uygula, damgala
      return (async () => {
        const project = current.projects.find(p => p.id === action.projectId)!;
        const health = await fetchIntegrationHealth();
        if (!health.jira) return { ok: false, message: 'Jira bağlantısı yapılandırılmamış (Yönetici konsolu › Entegrasyonlar).' };
        const update = health.jiraUpdate ? (key: string, changes: Parameters<typeof updateJiraIssue>[1]) => updateJiraIssue(key, changes, health.authMode) : null;
        try {
          const r = await runFullSync(project, o => fetchJiraSyncPage(o, health.authMode), update);
          if (r.shouldApply) handleApplyJiraSync(project.id, r.issues, r.opts, r.addNew, 'asistan', r.pushed);
          writeSyncState(project.id, { at: new Date().toISOString(), ok: true, text: r.text });
          if (r.preview.updated || r.preview.added) showUndoSnapshot(`Jira eşitlemesi uygulandı: ${project.name}`, current);
          return { ok: true, message: `${project.name}: ${r.text}${r.pushed?.done.length ? " (Jira'ya yazılanlar geri alınmaz)" : ''}` };
        } catch (e) {
          writeSyncState(project.id, { at: new Date().toISOString(), ok: false, text: (e as Error).message });
          return { ok: false, message: (e as Error).message || 'Jira eşitlemesi başarısız.' };
        }
      })();
    }
    let summary = '';
    try {
      const result = applyAction(current, action);
      summary = result.summary;
      // Onaylanan AI önerisi de yerel değişikliktir: bildirim şeması uygulanır
      const projectId = 'projectId' in action ? action.projectId : undefined;
      const before = projectId ? current.projects.find(p => p.id === projectId) : undefined;
      const after = projectId ? result.ws.projects.find(p => p.id === projectId) : undefined;
      if (before && after && before.tasks !== after.tasks) queueNotifications(result.ws, after, before.tasks, after.tasks);
      // Onaylanan durum önerisi Jira'ya bağlı görevdeyse Jira'ya da yazılır (yapılandırma açıksa)
      if (action.type === 'gorev_durumu' && before && after) {
        const oldT = before.tasks.find(t => t.id === action.taskId);
        const newT = after.tasks.find(t => t.id === action.taskId);
        if (oldT?.jiraId && newT) {
          const wfA = effectiveScheme(result.ws, after).workflow;
          writeBackToJiraRef.current(after.id, oldT, taskWorkflow(newT, wfA), { comment: action.comment, hours: action.hours }, newT.resolution !== oldT.resolution ? newT.resolution : undefined, !!action.workflowKey || wfA !== DEFAULT_WORKFLOW);
        }
      }
      setWorkspace(result.ws);
      workspaceRef.current = result.ws;
      // Geçişin sonrası işlemi: atanana bildirim (AI önerisi de kullanıcının geçişi gibi)
      if (result.effects?.length) sendTransitionEffectsRef.current(result.effects);
    } catch (e) {
      return { ok: false, message: (e as Error).message || 'Uygulanamadı.' };
    }
    if (opts.undo === false) return { ok: true, message: summary };
    // AI önerisi birden çok yeri değiştirebilir: yalnız arada başka değişiklik yoksa geri alınır
    showUndoSnapshot(`AI önerisi uygulandı: ${summary}`, current);
    return { ok: true, message: `${summary} (Geri almak için alttaki "Geri Al").` };
  }, [showUndo, handleApplyJiraSync]);

  // "Tümünü uygula": öneriler sırayla (ör. önce ünvan, sonra kişi) uygulanır; tek "Geri Al" hepsini geri alır.
  // Ağ gerektiren Jira eşitlemesi topluya girmez (kartından tek tek uygulanır).
  const handleApplyAiActions = useCallback((actions: AiAction[]): { ok: boolean; message: string }[] => {
    const start = workspaceRef.current;
    if (!start) return actions.map(() => ({ ok: false, message: 'Çalışma alanı hazır değil.' }));
    const results = actions.map(a => (a.type === 'jira_esitle'
      ? { ok: false, message: 'Jira eşitlemesi kartından tek başına uygulanır.' }
      : handleApplyAiAction(a, { undo: false }) as { ok: boolean; message: string }));
    const done = results.filter(r => r.ok).length;
    if (done) showUndoSnapshot(`AI önerileri uygulandı: ${done} öneri`, start);
    return results;
  }, [handleApplyAiAction, showUndo]);

  // Asistan kaynağına tıklanınca: ilgili projeyi aç ve ekrana geç
  const handleAssistantNavigate = useCallback((ref: RagRef) => {
    if (ref.kind !== 'project-view') return;
    handleOpenProject(ref.projectId);
    setCurrentView(ref.view);
  }, [handleOpenProject]);

  // Ajan modu: asistanın arayüz komutları. Yetki, menüdeki/komut paletindeki
  // kuralların aynısıyla GÜNCEL durumdan yeniden denetlenir; veri değişmez.
  const uiEnvRef = useRef<Omit<UiEnv, 'activeProjectId'>>(null!);
  uiEnvRef.current = {
    modern: isModern, consoleMode, canExecutive, canAdmin, canNotes, canAudit, canDataHealth,
    projectSections: roleView.projectSections, visibleProjectIds: visibleProjectIdSet,
  };
  const handleAssistantUiCommand = useCallback((cmd: UiCommand): UiResult => {
    const ws = workspaceRef.current;
    if (!ws) return { ok: false, message: 'Çalışma alanı hazır değil.' };
    const base = uiEnvRef.current;
    const targetProjectId = 'projectId' in cmd && cmd.projectId ? cmd.projectId : ws.activeProjectId;
    const env: UiEnv = { ...base, activeProjectId: targetProjectId && base.visibleProjectIds.has(targetProjectId) ? targetProjectId : null };
    const project = env.activeProjectId ? ws.projects.find(p => p.id === env.activeProjectId) : undefined;
    if ('projectId' in cmd && cmd.projectId && !project) return { ok: false, message: 'Bu proje kullanıcının yetki kapsamında değil.' };
    const openProject = () => {
      if (project && ws.activeProjectId !== project.id) updateWorkspace(w => ({ ...w, activeProjectId: project.id }));
    };
    switch (cmd.type) {
      case 'screen': {
        const r = resolveScreen(cmd.screen, env);
        if ('error' in r) return { ok: false, message: r.error };
        if (SCREENS[cmd.screen].project) openProject();
        setCurrentView(r.view);
        return { ok: true, message: `${SCREENS[cmd.screen].label} ekranı açıldı${SCREENS[cmd.screen].project && project ? ` (${project.name})` : ''}.` };
      }
      case 'task': {
        const task = project?.tasks.find(t => t.id === cmd.taskId);
        if (!project || !task) return { ok: false, message: 'Görev bulunamadı.' };
        const list = resolveScreen('gorevler', env);
        openProject();
        if (!('error' in list) && !MODERN_PROJECT_VIEWS.includes(currentViewRef.current)) setCurrentView(list.view);
        setViewingTask(task);
        setIsDetailModalOpen(true);
        return { ok: true, message: `"${task.name}" görevinin ayrıntısı açıldı (${project.name}).` };
      }
      case 'person': {
        const person = ws.people.find(p => p.id === cmd.personId);
        if (!person || base.consoleMode) return { ok: false, message: 'Kişi profili açılamadı.' };
        setViewingPersonId(person.id);
        return { ok: true, message: `${person.firstName} ${person.lastName} profil penceresi açıldı.`.replace(/\s+/g, ' ') };
      }
      case 'dialog': {
        const problem = dialogProblem(cmd.dialog, env);
        if (problem) return { ok: false, message: problem };
        if (cmd.dialog === 'veri_sagligi') setIsHealthModalOpen(true);
        else if (cmd.dialog === 'denetim_gunlugu') setIsAuditModalOpen(true);
        else if (cmd.dialog === 'is_paketleri') setIsWpManagerOpen(true);
        else openProfile();
        return { ok: true, message: `${DIALOGS[cmd.dialog]} penceresi açıldı.` };
      }
    }
  }, [openProfile, updateWorkspace]);
  const aiSuggestions = useMemo(
    () => {
      const shown = activeProject && visibleProjects.some(p => p.id === activeProject.id) ? activeProject : undefined;
      const facts = workspace ? suggestionFacts(workspace, shown, {
        canEditProject: !!shown && canEditProjectContent(workspace, identity, shown.id),
        canEditPool: can(identity, 'datapool.edit'),
      }) : {};
      return buildSuggestions(identity, shown?.name, facts);
    },
    [identity, activeProject, visibleProjects, workspace]
  );
  // Header tek satır 4rem; proje seçiliyken bağlam çubuğuyla 6.75rem
  const showProjectBar = !!activeProject;
  const mainHeightClass = showProjectBar ? 'h-[calc(100vh-6.75rem)]' : 'h-[calc(100vh-4rem)]';

  // Modern arayüz yardımcıları
  const peopleSummaries = useMemo(
    () => (workspace?.people || []).map(p => ({ id: p.id, name: `${p.firstName} ${p.lastName}`.trim(), initials: `${p.firstName.charAt(0)}${p.lastName.charAt(0)}`, departmentCode: p.departmentCode })),
    [workspace?.people],
  );
  const activeOwnerName = useMemo(() => {
    const owner = activeProject?.pmPersonId ? workspace?.people.find(p => p.id === activeProject.pmPersonId) : undefined;
    return owner ? `${owner.firstName} ${owner.lastName}`.trim() : undefined;
  }, [activeProject, workspace?.people]);
  // Yeniden yazılmış ekranlar m-legacy yumuşatma katmanının dışında kalır
  const showsExecutive = currentView === View.Executive || currentView === View.Admin || notesBlocked;
  const usesModernScreen = inProjectView
    ? MODERN_PROJECT_VIEWS.includes(currentView)
    : showsExecutive || currentView === View.Allocations || currentView === View.RiskReport || currentView === View.Expectations || currentView === View.WeeklyReport || currentView === View.Meetings || currentView === View.Wrapped || currentView === View.AgentPanel || currentView === View.Calendar || currentView === View.DataPool || ((currentView === View.Portfolio || !activeProject) && ![View.DataPool, View.Calendar].includes(currentView));

  // Komut paleti öğeleri (ekranlar + aksiyonlar + kapsamdaki projeler + kişiler)
  const commandItems = useMemo<CommandItem[]>(() => {
    if (!workspace) return [];
    const items: CommandItem[] = [];
    const go = (view: View) => () => setCurrentView(view);
    // Admin konsolu: yalnız konsol bölümleri ve profil değiştirme
    if (consoleMode) {
      ADMIN_SECTIONS.forEach(sec => items.push({ id: `adm-${sec.key}`, group: 'Yönetici konsolu', label: sec.label, sublabel: sec.description, icon: 'fa-user-lock', keywords: sec.description, run: () => { setAdminSection(sec.key); setCurrentView(View.Admin); } }));
      items.push({ id: 'a-profile', group: 'Aksiyonlar', label: 'Profil değiştir', icon: 'fa-user-gear', keywords: 'profil rol kimlik kisi degistir', run: openProfile });
      return items;
    }
    items.push({ id: 'v-portfolio', group: 'Ekranlar', label: 'Portföy', icon: 'fa-table-cells-large', keywords: 'portfoy proje', run: go(View.Portfolio) });
    items.push({ id: 'v-alloc', group: 'Ekranlar', label: isModern ? 'Ekip ve kapasite › Tahsis' : 'İşgücü Tahsisi', icon: 'fa-people-arrows', keywords: 'tahsis aa doluluk isi ekip kapasite', run: go(View.Allocations) });
    items.push({ id: 'v-calendar', group: 'Ekranlar', label: isModern ? 'Ekip ve kapasite › Takvim' : 'Takvim', icon: 'fa-calendar-days', keywords: 'takvim zaman cizelge ekip is paketi kapasite izin', run: go(View.Calendar) });
    items.push({ id: 'v-risks', group: 'Ekranlar', label: 'Risk raporu', icon: 'fa-shield-halved', keywords: 'risk rapor matris yuksek', run: go(View.RiskReport) });
    items.push({ id: 'v-expect', group: 'Ekranlar', label: 'Yönetimden beklentiler', icon: 'fa-flag', keywords: 'beklenti yonetim karar onay talep eskalasyon', run: go(View.Expectations) });
    items.push({ id: 'v-weekly', group: 'Ekranlar', label: 'Haftalık rapor', icon: 'fa-file-lines', keywords: 'haftalik rapor gelisme plan mudur bolum onay yayin', run: go(View.WeeklyReport) });
    items.push({ id: 'v-meetings', group: 'Ekranlar', label: 'Müşteri görüşmeleri', icon: 'fa-handshake', keywords: 'musteri gorusme toplanti demo onay plan', run: go(View.Meetings) });
    items.push({ id: 'v-wrapped', group: 'Ekranlar', label: 'Wrapped (yıl özeti)', icon: 'fa-gift', keywords: 'wrapped yil ozeti worklog jira en cok calistigim gorev persona', run: go(View.Wrapped) });
    if (agentPanelConnected) items.push({ id: 'v-agent-panel', group: 'Ekranlar', label: 'Ajan Paneli', icon: 'fa-robot', keywords: 'ajan paneli yapay zeka ai agent', run: go(View.AgentPanel) });
    items.push({ id: 'v-pool', group: 'Ekranlar', label: 'Veri Havuzu', icon: 'fa-database', keywords: 'personel bolum rol unvan havuz', run: go(View.DataPool) });
    if (canExecutive) items.push({ id: 'v-exec', group: 'Ekranlar', label: 'Yönetim (EVM · riskler · baseline)', icon: 'fa-gauge-high', keywords: 'yonetim evm butce risk', run: go(View.Executive) });
    if (canAdmin) items.push({ id: 'v-admin', group: 'Ekranlar', label: 'Yönetici konsolu: yetkiler, görünüm, rapor akışı, puanlama', icon: 'fa-user-lock', keywords: 'admin yetki rol izin profil kullanici gorunum filtre siralama akis puan', run: go(View.Admin) });
    items.push({ id: 'a-profile', group: 'Aksiyonlar', label: activeCloudId ? 'Bulut hesabı' : 'Profil değiştir', icon: 'fa-user-gear', keywords: 'profil rol kimlik kisi degistir', run: openProfile });
    if (canDataHealth) items.push({ id: 'a-health', group: 'Aksiyonlar', label: 'Veri Sağlığı Denetimi', icon: 'fa-stethoscope', keywords: 'saglik hata yetim', run: () => setIsHealthModalOpen(true) });
    if (canAudit) items.push({ id: 'a-audit', group: 'Aksiyonlar', label: 'Denetim Günlüğü', icon: 'fa-clock-rotate-left', keywords: 'audit log gunluk kayit', run: () => setIsAuditModalOpen(true) });
    if (activeProject && isModern && roleView.projectSections.has('planning')) items.push({ id: 'v-planning', group: 'Ekranlar', label: `Planlama asistanı — ${activeProject.name}`, icon: 'fa-chart-area', keywords: 'planlama simulasyon monte carlo tahmin olasilik surum yeni kayit benzer', run: go(View.Planning) });
    if (activeProject) items.push({ id: 'a-wp', group: 'Aksiyonlar', label: `İş Paketleri — ${activeProject.name}`, icon: 'fa-briefcase', keywords: 'is paketi work package gorev', run: () => setIsWpManagerOpen(true) });
    items.push({ id: 'egg-rocket', group: 'Sürpriz', label: 'Roketi fırlat', icon: 'fa-rocket', keywords: 'roket rocket uzay', hidden: true, run: () => setEgg({ kind: 'hyper' }) });
    if (isModern) items.push({ id: 'egg-guide', group: 'Sürpriz', label: 'Sürpriz rehberi', icon: 'fa-egg', keywords: 'egg yumurta surpriz easter', hidden: true, run: () => setEgg({ kind: 'guide' }) });
    visibleProjects.forEach(p => items.push({ id: `p-${p.id}`, group: 'Projeler', label: p.name, sublabel: 'Projeyi aç', icon: 'fa-folder-open', keywords: p.code || '', run: () => handleOpenProject(p.id) }));
    workspace.people.forEach(p => items.push({ id: `k-${p.id}`, group: 'Kişiler', label: `${p.firstName} ${p.lastName}`.trim(), sublabel: `${p.departmentCode || ''} · kişi profili`, icon: 'fa-user', keywords: p.sicil || '', run: () => setViewingPersonId(p.id) }));
    return items;
  }, [workspace, visibleProjects, identity, handleOpenProject, activeCloudId, activeProject, consoleMode, canAudit, canDataHealth, isModern, openProfile, roleView, agentPanelConnected]);

  const updateAvailable = useAppUpdate();

  // Başka sekme etkinken bu sekme hiçbir şey göstermez ve yazmaz; kurtarma ekranı da açılmaz
  // (oradaki "baştan başla" etkin sekmenin verisini silerdi)
  if (tabRole === 'passive' || tabRole === 'released') {
    return <OtherTabNotice role={tabRole} lostUnsaved={tabRole === 'released' ? releasedUnsaved.current : null} onTakeOver={async () => {
      // Öteki sekmede kaydedilmemiş iş varsa devralmadan önce sorulur (UI-KRC-19)
      const dirty = await tabLock.current?.askUnsaved();
      if (dirty && !window.confirm(`Öteki sekmede kaydedilmemiş iş var: ${dirty}\n\nBurada açarsanız o iş kaybolur. Önce öteki sekmeye dönüp kaydetmeniz önerilir.\n\nYine de bu sekmede açılsın mı?`)) return false;
      await tabLock.current?.takeOver();
      return true;
    }} />;
  }
  if (storeProblem) {
    return (
      <StoreRecovery
        problem={storeProblem}
        canDownload={!!rawStore.current.records?.size}
        onDownload={handleDownloadRawStore}
        onRetry={() => window.location.reload()}
        onReset={handleRecoveryReset}
      />
    );
  }

  return (
    <JiraBrowseContext.Provider value={jiraBrowse?.scope === jiraBrowseScope ? jiraBrowse?.base : undefined}>
    <AssistantProvider enabled={isAIEnabled && !consoleMode}
      sessionScope={activeCloudId ? JSON.stringify([activeCloudId, loadCloudConfig()?.linkedUserId, workspace?.cloudMembership]) : undefined}
      chat={aiPolicy.chat} embedded={aiPolicy.embedded} getWorkspace={getAssistantWorkspace} getView={getAssistantView} getFocus={getAssistantFocus} onNavigate={handleAssistantNavigate} onApplyAction={handleApplyAiAction} onApplyActions={handleApplyAiActions} onUiCommand={handleAssistantUiCommand}>
    <div className={`min-h-screen font-sans theme-${settings?.theme || 'classic'} ${isModern ? `ui-modern mt-${modernTheme}` : 'bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100'}`}>
      {updateAvailable && (
        <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-3 rounded-2xl px-4 py-3 shadow-lg bg-[#1F3864] text-white text-[15px] max-w-[92vw]">
          <span>PlanAsistan'ın yeni sürümü yayınlandı. Eski sürümle devam ederseniz veriler eski biçimde kaydedilebilir.</span>
          <button type="button" className="rounded-xl bg-white text-[#1F3864] font-semibold px-3 py-1.5 whitespace-nowrap" onClick={() => window.location.reload()}>Yenile</button>
        </div>
      )}
      {isModern ? (
        <div className="flex min-h-screen">
          <ModernSidebar
            workspaceLabel={workspaceLabel(workspace)}
            isOpen={isSidebarOpen}
            onClose={() => setIsSidebarOpen(false)}
            currentView={currentView}
            hasActiveProject={inProjectView}
            onNavigate={(v: View) => setCurrentView(v)}
            exec={canExecutive}
            canAdmin={canAdmin}
            agentPanel={agentPanelConnected}
            consoleMode={consoleMode}
            adminSection={adminSection}
            onAdminSection={setAdminSection}
            onOpenProfile={openProfile}
            expectationBadge={expectationBadge}
            reportBadge={attention.reportBadge}
            meetingBadge={attention.meetingBadge}
            projects={visibleProjects.map(p => ({ id: p.id, name: p.name, rag: p.rag, health: portfolioHealthById ? portfolioHealthById.get(p.id)?.band ?? 'none' : undefined, openTasks: p.tasks.filter(t => t.status !== TaskStatus.Done).length }))}
            activeProjectId={activeProject?.id ?? null}
            onOpenProject={handleOpenProject}
            canCreateProject={canCreateProject(identity)}
            onNewProject={() => { setCurrentView(View.Portfolio); setNewProjectRequest(n => n + 1); }}
            onOpenSearch={() => setIsPaletteOpen(true)}
            currentRole={workspace?.currentRole || 'py'}
            currentPersonId={workspace?.currentPersonId}
            people={peopleSummaries}
            needsPerson={needsPerson}
            onOpenSettings={() => setIsSettingsModalOpen(true)}
            onSwitchToClassic={() => handleSetUiStyle('classic')}
            onSaveBackup={canBackup ? handleSaveProject : undefined}
            onLoadBackup={canBackup ? handleLoadProject : undefined}
            cloudLinked={!!loadCloudConfig()?.workspaceId}
            onOpenCloud={() => setIsCloudModalOpen(true)}
            healthAlerts={canDataHealth ? healthAlerts : 0}
            onOpenHealth={canDataHealth ? () => setIsHealthModalOpen(true) : undefined}
            onOpenAudit={canAudit ? () => setIsAuditModalOpen(true) : undefined}
            onOpenAbout={() => setIsAboutModalOpen(true)}
            onOpenGuide={() => setIsUserGuideOpen(true)}
            collapsed={isSidebarCollapsed}
            onToggleCollapsed={toggleSidebarCollapsed}
          />
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="m-mobile-bar lg:hidden sticky top-0 z-30 m-surface border-b m-sep flex items-center gap-1 px-1.5 h-14">
              <button type="button" className="m-icon-btn" aria-label="Menüyü aç" aria-expanded={isSidebarOpen} aria-controls="modern-sidebar" onClick={() => setIsSidebarOpen(true)}><Icon name="menu" /></button>
              <span className="flex-1 min-w-0 truncate text-[17px] font-semibold m-text">{inProjectView && activeProject ? activeProject.name : consoleMode ? 'Yönetici konsolu' : 'PlanAsistan'}</span>
              {!consoleMode && <button type="button" className="m-icon-btn" aria-label="Ara" onClick={() => setIsPaletteOpen(true)}><Icon name="search" /></button>}
              <button type="button" className="m-icon-btn" aria-label={activeCloudId ? 'Bulut hesabı' : `Profil değiştir (${currentActorName})`} title={activeCloudId ? 'Bulut hesabı' : 'Profil değiştir'} onClick={openProfile}>
                <span aria-hidden="true" className="w-8 h-8 rounded-full m-fill flex items-center justify-center text-[12px] font-semibold m-text">{initialsOf(currentActorName)}</span>
              </button>
            </div>
            <main className={`flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8 ${modernTheme === 'bubble' && !consoleMode ? 'm-with-mobile-dock' : ''}`}>
              {inProjectView && activeProject && (
                <ModernProjectHeader
                  project={activeProject}
                  readOnly={!canWriteActive}
                  ownerName={activeOwnerName}
                  currentView={currentView}
                  onNavigate={(v: View) => setCurrentView(v)}
                  onBack={() => setCurrentView(View.Portfolio)}
                  exec={isManagementRole(identity.role)}
                  aiEnabled={isAIChatEnabled}
                  onStatusReport={() => setIsStatusReportOpen(true)}
                  onWeeklyCheckup={() => setCheckupProjectId(activeProject.id)}
                  onNewTask={canEditProjectContent(workspace, identity, activeProject.id) ? () => { openTaskForm(null); } : undefined}
                  onOpenWorkPackages={() => setIsWpManagerOpen(true)}
                  onOpenAutomation={() => setAutomationSheetProject(activeProject.id)}
                  onOpenReports={() => setReportSheetProject(activeProject.id)}
                  onOpenSettings={can(identity, 'screen.admin') || canEditProjectContent(workspace, identity, activeProject.id) ? () => openProjectSettings(activeProject.id) : undefined}
                  sections={roleView.projectSections}
                />
              )}
              {/* Proje görünümünde içerik, başlıktaki sekmelerin paneli (UI-ERS-08) */}
              <div id="m-project-panel" role={inProjectView && activeProject ? 'tabpanel' : undefined}
                aria-labelledby={inProjectView && activeProject ? `m-tab-${currentView}` : undefined}
                className={usesModernScreen ? '' : 'm-legacy'}>{renderView()}</div>
            </main>
            {modernTheme === 'bubble' && !consoleMode && (
              <MobileDock view={currentView} sections={inProjectView ? roleView.projectSections : undefined} menuOpen={isSidebarOpen}
                onNavigate={setCurrentView} onOpenMenu={() => setIsSidebarOpen(true)} />
            )}
          </div>
        </div>
      ) : (
        <>
        <Header
          currentView={currentView} setCurrentView={setCurrentView}
          onOpenGuide={() => setIsUserGuideOpen(true)}
          onOpenSettings={() => setIsSettingsModalOpen(true)}
          onSaveProject={canBackup ? handleSaveProject : undefined}
          onLoadProject={canBackup ? handleLoadProject : undefined}
          isLocalPersistenceEnabled={settings?.isLocalPersistenceEnabled !== false}
          isAIEnabled={isAIChatEnabled}
          onOpenAbout={() => setIsAboutModalOpen(true)}
          projects={visibleProjects.map(p => ({ id: p.id, name: p.name, rag: p.rag }))}
          activeProjectId={activeProject?.id ?? null}
          onSelectProject={handleOpenProject}
          currentRole={workspace?.currentRole || 'py'}
          currentPersonId={workspace?.currentPersonId}
          people={(workspace?.people || []).map(p => ({ id: p.id, name: `${p.firstName} ${p.lastName}`.trim(), initials: `${p.firstName.charAt(0)}${p.lastName.charAt(0)}`, departmentCode: p.departmentCode }))}
          identityNeedsPerson={needsPerson}
          onOpenProfile={openProfile}
          canExecutive={canExecutive}
          hidePrivate={isManagementRole(identity.role)}
          cloudLinked={!!loadCloudConfig()?.workspaceId}
          onOpenCloudSync={() => setIsCloudModalOpen(true)}
          todoItems={todoItems}
          onTodoNavigate={handleTodoNavigate}
          onOpenStatusReport={() => setIsStatusReportOpen(true)}
          dataHealthAlerts={canDataHealth ? healthAlerts : 0}
          onOpenDataHealth={canDataHealth ? () => setIsHealthModalOpen(true) : undefined}
          onOpenAuditLog={canAudit ? () => setIsAuditModalOpen(true) : undefined}
          onOpenCommandPalette={() => setIsPaletteOpen(true)}
          onOpenWorkPackages={() => setIsWpManagerOpen(true)}
        />
        <main className={`w-full max-w-[1920px] mx-auto ${isFullWidthView ? mainHeightClass : `px-4 sm:px-6 lg:px-8 py-6 ${mainHeightClass} overflow-auto`}`}>
          {renderView()}
        </main>
        </>
      )}

      {isFormModalOpen && activeProject && workspace && canWriteActive && (isModern ? (
        <TaskFormSheet
          task={editingTask}
          tasks={activeProject.tasks}
          resources={activeProject.resources}
          people={workspace.people}
          workPackages={activeProject.workPackages}
          objectives={activeProject.objectives}
          sprintNames={activeProject.settings.sprintNames || {}}
          history={{ projects: workspace.projects, projectId: activeProject.id, visibleProjectIds: visibleProjectIdSet }}
          onClose={closeTaskForm}
          onSave={saveTaskFromForm}
          scheme={activeScheme}
          projectComponents={activeProject.components}
          projectVersions={activeProject.versions}
        />
      ) : (
        <TaskFormModal task={editingTask} resources={activeProject.resources} people={workspace.people} workPackages={activeProject.workPackages} tasks={activeProject.tasks} objectives={activeProject.objectives} onClose={closeTaskForm} onSave={saveTaskFromForm} scheme={activeScheme} projectComponents={activeProject.components} projectVersions={activeProject.versions} />
      ))}
      {isWpManagerOpen && activeProject && workspace && isModern && (
        <WorkPackagesSheet
          workPackages={activeProject.workPackages}
          tasks={activeProject.tasks}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          onChange={(next: WorkPackage[]) => setWorkPackages(next)}
          onClose={() => setIsWpManagerOpen(false)}
        />
      )}
      {isWpManagerOpen && activeProject && !isModern && (
        <WorkPackageManager
          isOpen={isWpManagerOpen}
          onClose={() => setIsWpManagerOpen(false)}
          workPackages={activeProject.workPackages}
          tasks={activeProject.tasks}
          setWorkPackages={setWorkPackages}
        />
      )}
      {isDetailModalOpen && liveViewingTask && (isModern && activeProject ? (
        <TaskDetailSheet
          task={liveViewingTask}
          project={activeProject}
          authorName={currentActorName}
          canEdit={canEditProjectContent(workspace, identity, activeProject.id)}
          onClose={() => setIsDetailModalOpen(false)}
          onEdit={(t: Task) => { if (openTaskForm(t)) setIsDetailModalOpen(false); }}
          onSave={handleUpdateTask}
          onJiraPull={canEditProjectContent(workspace, identity, activeProject.id) ? issue => handleJiraPull(activeProject.id, issue) : undefined}
          workflow={activeScheme.workflow}
          canViewProjectWorklogs={canEditProjectContent(workspace, identity, activeProject.id)}
          worklogEmail={workspace.people.find(person => person.id === identity.personId)?.email}
          people={workspace.people}
          titles={workspace.titles}
        />
      ) : (
        <TaskDetailModal task={liveViewingTask} onClose={() => setIsDetailModalOpen(false)} onEdit={(t) => { if (openTaskForm(t)) setIsDetailModalOpen(false); }} onSave={handleUpdateTask} />
      ))}
      {isTeamsModalOpen && teamsTask && <TeamsMessageModal task={teamsTask} onClose={() => setIsTeamsModalOpen(false)} />}
      {isSettingsModalOpen && (
        <SettingsModal
          sprintDuration={activeProject?.settings.sprintDuration ?? 3}
          projectStartDate={activeProject?.settings.projectStartDate ?? new Date().toISOString().split('T')[0]}
          isLocalPersistenceEnabled={settings?.isLocalPersistenceEnabled !== false}
          cloudLinked={!!workspace?.cloudWorkspaceId}
          isAIEnabled={settings?.isAIEnabled !== false}
          currentTheme={settings?.theme || 'classic'}
          colorMode={colorMode}
          modernTheme={modernTheme}
          onChangeAppearance={handleSetAppearance}
          isModernActive={isModern}
          currentUiStyle={settings?.uiStyle || 'classic'}
          onChangeUiStyle={handleSetUiStyle}
          onSave={handleSaveSettings} onClose={() => setIsSettingsModalOpen(false)} onResetData={handleResetData}
        />
      )}
      {isAboutModalOpen && (isModern
        ? <AboutSheet onClose={() => setIsAboutModalOpen(false)} cloudLinked={!!loadCloudConfig()?.workspaceId} lastSyncAt={loadCloudConfig()?.lastSyncAt}
            projectCount={visibleProjects.length} peopleCount={workspace?.people.length || 0} who={currentActorName} role={ROLE_LABELS[identity.role]}
            onOpenCloud={() => setIsCloudModalOpen(true)} onOpenSettings={() => setIsSettingsModalOpen(true)} />
        : <AboutModal onClose={() => setIsAboutModalOpen(false)} />)}
      {isCloudModalOpen && workspace && (
        <CloudSyncModal
          workspace={workspace}
          initialProblem={cloudStartupProblem}
          onDisconnect={() => { setCloudStartupProblem(undefined); clearCloudWorkspace(); }}
          onReplaceWorkspace={(updater) => {
            setCloudStartupProblem(undefined);
            clearCloudViews();
            setWorkspace(prev => (prev ? updater(prev) : prev));
          }}
          onBackup={can(identity, 'app.backup') ? handleSaveProject : undefined}
          onClose={() => setIsCloudModalOpen(false)}
        />
      )}
      {viewingPersonId && workspace && isModern && (
        <PersonProfileSheet
          key={viewingPersonId}
          workspace={workspace}
          personId={viewingPersonId}
          canEditLeave={canEditPool(identity)}
          onSetLeave={handleSetLeave}
          onAddLeaveRange={handleAddLeaveRange}
          onRemoveLeaveRange={handleRemoveLeaveRange}
          onOpenProject={(projectId: string) => handleOpenProject(projectId)}
          onClose={() => setViewingPersonId(null)}
        />
      )}
      {viewingPersonId && workspace && !isModern && (
        <PersonDetailModal
          workspace={workspace}
          personId={viewingPersonId}
          canEditLeave={canEditPool(identity)}
          onSetLeave={handleSetLeave}
          onAddLeaveRange={handleAddLeaveRange}
          onClose={() => setViewingPersonId(null)}
        />
      )}
      {isHealthModalOpen && canDataHealth && workspace && isModern && (
        <DataHealthSheet workspace={workspace} onApplyFix={handleApplyHealthFix} onClose={() => setIsHealthModalOpen(false)} />
      )}
      {isHealthModalOpen && canDataHealth && workspace && !isModern && (
        <DataHealthModal
          workspace={workspace}
          onApplyFix={handleApplyHealthFix}
          onClose={() => setIsHealthModalOpen(false)}
        />
      )}
      {isPocImportOpen && workspace && canCreateProject(identity) && (
        <PocImportModal
          people={workspace.people}
          projects={workspace.projects}
          canAddPerson={canEditPool(identity)}
          editableProjectIds={new Set(workspace.projects.filter(p => canEditProjectContent(workspace, identity, p.id)).map(p => p.id))}
          currentPersonId={workspace.currentPersonId}
          onApply={handleApplyPocImport}
          onClose={() => setIsPocImportOpen(false)}
        />
      )}
      {isAuditModalOpen && canAudit && workspace && isModern && (
        <AuditLogSheet workspace={workspace} onClose={() => setIsAuditModalOpen(false)} />
      )}
      {isAuditModalOpen && canAudit && workspace && !isModern && (
        <AuditLogModal
          workspace={workspace}
          onClose={() => setIsAuditModalOpen(false)}
        />
      )}
      {isProfileOpen && workspace && (!loadCloudConfig()?.workspaceId || workspace.cloudMembership?.allRoles) && (() => {
        const sheet = <ProfileSwitcherSheet workspace={workspace} onSelect={handleChangeIdentity} onClose={() => setIsProfileOpen(false)} />;
        // Klasik arayüzde modern pencere kendi stil kabında açılır
        return isModern ? sheet : <div className={modernScope}>{sheet}</div>;
      })()}
      {isPaletteOpen && (
        <AssistantCommandPalette items={commandItems} onClose={() => setIsPaletteOpen(false)} modern={isModern} />
      )}
      {isModern ? (
        <ModernAssistantPanel
          suggestions={aiSuggestions}
          hidden={currentView === View.AI && !!activeProject}
          onExpand={activeProject ? () => setCurrentView(View.AI) : undefined}
        />
      ) : (
        <AssistantPanel
          suggestions={aiSuggestions}
          hidden={currentView === View.AI && !!activeProject}
          onExpand={activeProject ? () => setCurrentView(View.AI) : undefined}
        />
      )}
      {isUserGuideOpen && <UserGuide onClose={() => setIsUserGuideOpen(false)} />}
      {egg?.kind === 'hyper' && <HyperdriveOverlay onDone={() => setEgg(null)} />}
      {egg?.kind === 'space' && <SpaceMode onDone={() => setEgg(null)} />}
      {egg?.kind === 'celebrate' && <Celebration message={egg.message} onDone={() => setEgg(null)} />}
      {egg?.kind === 'sprint' && <SprintCompletion title={egg.title} summary={egg.summary} more={egg.more} onDone={() => setEgg(null)} />}
      {egg?.kind === 'pop' && <BubblePop onDone={() => setEgg(null)} />}
      {egg?.kind === 'aurora' && <AuroraSweep onDone={() => setEgg(null)} />}
      {egg?.kind === 'ship' && <ShipIt onDone={() => setEgg(null)} />}
      {egg?.kind === 'boing' && <Boing onDone={() => setEgg(null)} />}
      {egg?.kind === 'guide' && (
        <EggGuide
          theme={modernTheme}
          onClose={() => setEgg(null)}
          onTry={(id: EggTrigger) => setEgg(id === 'celebrate' ? { kind: 'celebrate', message: 'Örnek kutlama: Sürüm 3 tamamlandı!' }
            : id === 'sprint' ? { kind: 'sprint', title: 'Örnek: Sprint 3 tamamlandı!', summary: { sprint: 3, taskCount: 12, effortDays: 34.5, daysFromEnd: -2 }, more: 0 }
            : id === 'rocket' ? { kind: 'hyper' } : { kind: id })}
        />
      )}
      {storageFull && !storageWarnClosed && (
        <div role="alert" className="fixed top-3 left-1/2 -translate-x-1/2 z-[260] w-[min(640px,calc(100vw-32px))] flex items-start gap-3 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-100 border border-amber-300 dark:border-amber-800 rounded-xl shadow-2xl px-4 py-3">
          <i className="fa-solid fa-triangle-exclamation mt-0.5" aria-hidden="true"></i>
          <span className="text-sm flex-1">Tarayıcı depolaması dolu: son değişiklikler bu tarayıcıya kaydedilemedi. Sayfayı kapatmadan önce bulut eşitlemesini kullanın ya da "Yedeği indir" ile yedek alın.</span>
          <button type="button" onClick={() => setStorageWarnClosed(true)} className="opacity-70 hover:opacity-100" aria-label="Uyarıyı kapat"><i aria-hidden="true" className="fa-solid fa-xmark text-sm"></i></button>
        </div>
      )}
      {pendingTransition && workspace && (() => {
        const pt = pendingTransition;
        const dlg = (
          <TransitionDialog task={pt.task} fromLabel={pt.fromLabel} toLabel={pt.target.label} rule={pt.rule} needs={pt.needs}
            assignees={[...new Set([...(activeProject?.resources || []).map(r => r.name), ...workspace.people.map(p => `${p.firstName} ${p.lastName}`.trim())])].filter(Boolean)}
            workPackages={activeProject?.workPackages || []}
            components={(activeProject?.components || []).map(c => c.name)}
            versions={(activeProject?.versions || []).filter(v => v.status === 'unreleased').map(v => v.name)}
            onCancel={() => setPendingTransition(null)}
            onConfirm={input => { finishTransition(pt.task, pt.target, pt.rule, input, pt.extra, pt.setKey, pt.fromLabel, pt.exact); setPendingTransition(null); }} />
        );
        return isModern ? dlg : <div className={modernScope}>{dlg}</div>;
      })()}
      {listsSheetProject && workspace && (() => {
        const p = workspace.projects.find(x => x.id === listsSheetProject);
        if (!p) return null;
        const sheet = (
          <ProjectListsSheet project={p} roleDefs={projectRolesOf(workspace)} workflow={effectiveScheme(workspace, p).workflow} initialTab={listsSheetTab} pool={[...workspace.people].sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'tr'))} canEdit={can(identity, 'screen.admin') || canEditProjectContent(workspace, identity, p.id)}
            people={[...new Set([...p.resources.map(r => r.name), ...workspace.people.map(x => `${x.firstName} ${x.lastName}`.trim())])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'tr'))}
            onClose={() => { setListsSheetProject(null); setListsSheetTab(undefined); }}
            onSave={(patch, summary) => { handleSaveProjectLists(p.id, patch, summary); setListsSheetProject(null); setListsSheetTab(undefined); }} />
        );
        return isModern ? sheet : <div className={modernScope}>{sheet}</div>;
      })()}
      {reportSheetProject && workspace && (() => {
        const p = workspace.projects.find(x => x.id === reportSheetProject);
        if (!p) return null;
        const sheet = (
          <ReportSchedulesSheet project={p} people={workspace.people} roleDefs={projectRolesOf(workspace)}
            canEdit={can(identity, 'screen.admin') || canEditProjectContent(workspace, identity, p.id)}
            onClose={() => setReportSheetProject(null)}
            onSave={(list, summary) => { handleSaveReportSchedules(p.id, list, summary); setReportSheetProject(null); }}
            onSendNow={s => sendScheduledReport(p.id, s, false)} />
        );
        return isModern ? sheet : <div className={modernScope}>{sheet}</div>;
      })()}
      {automationSheetProject && workspace && (() => {
        const p = workspace.projects.find(x => x.id === automationSheetProject);
        if (!p) return null;
        const sheet = (
          <AutomationRulesSheet project={p} workflow={effectiveScheme(workspace, p).workflow} people={workspace.people} roleDefs={projectRolesOf(workspace)}
            canEdit={can(identity, 'screen.admin') || canEditProjectContent(workspace, identity, p.id)} jiraConnected={!!p.jiraProjectKey || p.tasks.some(t => !!t.jiraId)}
            onClose={() => setAutomationSheetProject(null)}
            onSave={(rules, summary) => { handleSaveAutomationRules(p.id, rules, summary); setAutomationSheetProject(null); }}
            onRunNow={canEditProjectContent(workspace, identity, p.id) ? ruleId => handleRunRuleNow(p.id, ruleId) : undefined}
            onViewTask={t => { setAutomationSheetProject(null); setViewingTask(t); setIsDetailModalOpen(true); }} />
        );
        return isModern ? sheet : <div className={modernScope}>{sheet}</div>;
      })()}
      {workflowSheetProject && workspace && (() => {
        const p = workspace.projects.find(x => x.id === workflowSheetProject);
        if (!p) return null;
        const sheet = <ProjectWorkflowSheet project={p} scheme={schemeOf(workspace, p)} people={workspace.people} roleDefs={projectRolesOf(workspace)} onClose={() => setWorkflowSheetProject(null)} onSave={wf => { handleSaveProjectWorkflow(p.id, wf); setWorkflowSheetProject(null); }} />;
        return isModern ? sheet : <div className={modernScope}>{sheet}</div>;
      })()}
      {flowNotice && (
        <div className={isModern ? '' : modernScope}>
          <div role="alert" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[250] flex items-center gap-3 m-notice-bad rounded-2xl px-4 py-2.5 max-w-[92vw]" style={{ boxShadow: 'var(--m-pop-shadow, 0 10px 30px rgba(0,0,0,.2))' }}>
            <i aria-hidden="true" className="fa-solid fa-route text-xs"></i>
            <span className="text-[13px] font-semibold">{flowNotice}</span>
            <button aria-label="Kapat" onClick={() => setFlowNotice(null)} className="opacity-70 hover:opacity-100 bg-transparent border-0 cursor-pointer" style={{ color: 'inherit' }} title="Kapat"><i aria-hidden="true" className="fa-solid fa-xmark text-xs"></i></button>
          </div>
        </div>
      )}
      {jiraRun && (
        <div className={isModern ? '' : modernScope}>
          <JiraSyncProgressPanel projectName={jiraRun.projectName} progress={jiraRun.progress} stopping={jiraRun.stopping} onStop={stopJiraRun} />
        </div>
      )}
      {damagedProjects.length > 0 && (
        <div role="alert" className="fixed top-3 left-1/2 -translate-x-1/2 z-[260] w-[min(640px,calc(100vw-32px))] flex items-start gap-3 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-100 border border-amber-300 dark:border-amber-800 rounded-xl shadow-2xl px-4 py-3">
          <i className="fa-solid fa-triangle-exclamation mt-0.5" aria-hidden="true"></i>
          <span className="text-sm flex-1">
            {damagedProjects.length === 1 ? `"${damagedProjects[0].name}" projesinin kaydı okunamadı` : `${damagedProjects.length} projenin kaydı okunamadı (${damagedProjects.map(d => d.name).join(', ')})`}; açılmadı. Kayıt silinmedi, bu tarayıcıda olduğu gibi duruyor. Ham veriyi indirip destek ekibine iletebilirsiniz.
          </span>
          <button type="button" onClick={handleDownloadRawStore} className="text-sm font-semibold underline underline-offset-2 whitespace-nowrap">Ham veriyi indir</button>
          <button type="button" onClick={() => setDamagedProjects([])} className="opacity-70 hover:opacity-100" aria-label="Uyarıyı kapat"><i aria-hidden="true" className="fa-solid fa-xmark text-sm"></i></button>
        </div>
      )}
      {storeWarnings.length > 0 && damagedProjects.length === 0 && (
        <div role="alert" className="fixed top-3 left-1/2 -translate-x-1/2 z-[260] w-[min(640px,calc(100vw-32px))] flex items-start gap-3 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-100 border border-amber-300 dark:border-amber-800 rounded-xl shadow-2xl px-4 py-3">
          <i className="fa-solid fa-triangle-exclamation mt-0.5" aria-hidden="true"></i>
          <span className="text-sm flex-1">
            Çalışma alanının bir kısmı okunamadı: {storeWarnings.join(' ')} Diğer veriler açıldı. Özgün kaydı ham veri olarak indirip destek ekibine iletebilirsiniz.
          </span>
          <button type="button" onClick={handleDownloadRawStore} className="text-sm font-semibold underline underline-offset-2 whitespace-nowrap">Ham veriyi indir</button>
          <button type="button" onClick={() => setStoreWarnings([])} className="opacity-70 hover:opacity-100" aria-label="Uyarıyı kapat"><i aria-hidden="true" className="fa-solid fa-xmark text-sm"></i></button>
        </div>
      )}
      {isInitialized && settings && settings.isLocalPersistenceEnabled === false && !workspace?.cloudWorkspaceId && (
        <div role="status" className="fixed bottom-3 left-3 z-[240] max-w-[min(420px,calc(100vw-24px))] flex items-start gap-3 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-100 border border-amber-300 dark:border-amber-800 rounded-xl shadow-xl px-4 py-3">
          <i className="fa-solid fa-floppy-disk mt-0.5" aria-hidden="true"></i>
          <span className="text-sm flex-1">Yerel kayıt kapalı: değişiklikler bu tarayıcıya kaydedilmiyor. Sayfa yenilenince son kaydedilen hâl açılır.</span>
          <button type="button" onClick={() => updateWorkspace(ws => ({ ...ws, settings: { ...ws.settings, isLocalPersistenceEnabled: true } }))} className="text-sm font-semibold underline underline-offset-2 whitespace-nowrap">Kaydı aç</button>
        </div>
      )}
      <div role="status" aria-live="polite" className="sr-only">{liveText}</div>
      {notice && (
        <div aria-hidden="true" className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[250] flex items-center gap-2 bg-gray-900 text-white rounded-xl shadow-2xl px-4 py-2.5 border border-gray-700 text-sm font-semibold">
          <i className="fa-solid fa-circle-check text-emerald-300"></i>{notice}
        </div>
      )}
      {undo && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[250] flex items-center gap-3 bg-gray-900 dark:bg-gray-800 text-white rounded-xl shadow-2xl px-4 py-2.5 border border-gray-700">
          <i aria-hidden="true" className="fa-solid fa-trash-can text-gray-400 text-xs"></i>
          <span className="text-xs font-semibold">{undo.message}</span>
          <button onClick={handleUndo} className="text-xs font-bold px-2.5 py-1 rounded-lg text-white hover:opacity-90" style={{ backgroundColor: 'var(--app-primary)' }}>
            <i aria-hidden="true" className="fa-solid fa-rotate-left mr-1"></i>Geri Al
          </button>
          <button aria-label="Kapat" onClick={() => setUndo(null)} className="text-gray-400 hover:text-white transition-colors" title="Kapat"><i aria-hidden="true" className="fa-solid fa-xmark text-xs"></i></button>
        </div>
      )}
      {checkupProjectId && activeProject?.id === checkupProjectId && isModern && (
        <WeeklyCheckupSheet project={activeProject} onClose={() => setCheckupProjectId(null)}
          onViewTask={t => { setViewingTask(t); setIsDetailModalOpen(true); }}
          onOpenSettings={can(identity, 'screen.admin') || (workspace && canEditProjectContent(workspace, identity, activeProject.id)) ? () => { setCheckupProjectId(null); openProjectSettings(activeProject.id, 'jira'); } : undefined} />
      )}
      {isStatusReportOpen && workspace && activeProject && isModern && (
        <StatusReportSheet workspace={workspace} projectId={activeProject.id} onClose={() => setIsStatusReportOpen(false)} />
      )}
      {isStatusReportOpen && workspace && activeProject && !isModern && (
        <StatusReportModal
          workspace={workspace}
          projectId={activeProject.id}
          onClose={() => setIsStatusReportOpen(false)}
        />
      )}
    </div>
    </AssistantProvider>
    </JiraBrowseContext.Provider>
  );
};

export default App;
