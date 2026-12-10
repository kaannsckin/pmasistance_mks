import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CALENDAR_PRESETS, calendarLabel, sprintCalendar } from '../../utils/sprintCalendar';
import { Leave, Person, PlanRules, Project, Sprint, Task, TaskStatus } from '../../types';
import { exportSprintPlanToExcel } from '../../utils/exporter';
import { PlanWarning } from '../../utils/sprintPlanner';
import { applyPlanToSprints, planBottleneck, settingsFromRules, sprintOfDate } from '../../utils/planning/bottleneck';
import { calculatePertFuzzyPert } from '../../utils/timeline';
import { buildLanes, currentLaneVersion, laneRange, lastPlannedSprint, positionPct, segmentPct, SprintLane } from '../../utils/timelinePlan';
import { DayRange, formatRange, isDayRange, toIsoDay } from '../../utils/calendarRange';
import { canPlanSprintTask, periodTaskQuery, sprintsInPeriod } from '../../utils/planning/period';
import { Icon } from './icons';
import { COLUMN_META, columnOf, daysLate, initialsOf, PRIORITY_META, sprintLabel } from './taskMeta';
import { Field, SelectionStrip, Sheet, ToggleSwitch } from './ui';
import { Identity } from '../../utils/rbac';
import TaskQueryPicker from './TaskQueryPicker';
import TimelineFilterBar from './TimelineFilterBar';
import { buildSwimlanes, EMPTY_FILTER, filterOptions, laneKeysOf, matchesFilter, SwimlaneMode, TimelineFilter } from '../../utils/timelineFilters';
import SprintSpanBadge from './SprintSpanBadge';
import SprintTeamCalendar from './SprintTeamCalendar';
import PlanReadinessSheet from './planning/PlanReadinessSheet';
import BottleneckSheet from './planning/BottleneckSheet';
import BoardImportSheet from './planning/BoardImportSheet';
import ProjectCalendarSheet from './planning/ProjectCalendarSheet';
import { applyPlanChanges } from '../../utils/planning/planOptimizer';
import { mergePackageLabels } from '../../utils/planning/projectCalendar';
import { checkPlanReadiness, PlanReadiness } from '../../utils/planning/planReadiness';

/**
 * Modern zaman çizelgesi (sprint planı). Üstte tüm sprintleri ve test
 * dönemlerini tek şeritte gösteren zaman çizelgesi; altında sprint sütunları.
 * Görevler sütunlar arasında sürüklenir; her sprintte birim kapasitesi izlenir.
 * Varsayılan görüntüleme: sürükle-bırak, otomatik planla, sprint ekle/sil,
 * toplu sprint, panodan aktar ve takvim ayarı yalnız "Planı düzenle" kipinde.
 * Değişiklikler hemen plana yazılır; Vazgeç düzenleme başındaki plana döner.
 */

export interface CalendarSettings {
    projectStartDate: string;
    sprintDuration: number;
    globalTestDays: number;
    parallelTest?: boolean;
    useJiraRemainingEstimate?: boolean;
}

interface ModernTimelineProps {
    project: Project;
    people: Person[];
    leaves: Leave[];
    /** Jira çalışma kayıtlarının görünürlüğü için */
    identity: Identity;
    canEdit: boolean;
    onMoveTask: (taskId: string, version: number) => void;
    onPlanGenerated: (tasks: Task[]) => void;
    onInsertSprint: (version: number) => void;
    onDeleteSprint: (version: number) => void;
    onRenameSprint: (version: number, name: string) => void;
    onUpdateCalendar: (c: CalendarSettings) => void;
    /** Plan kurallarını (hedef, test ekibi, bulgu sorumlusu, mesai) proje ayarına yazar */
    onUpdatePlanRules?: (rules: PlanRules) => void;
    onViewTask: (task: Task) => void;
    onNewTask: () => void;
    period: DayRange | null;
    me?: string;
    initialSelection?: string[];
    initialSprint?: number;
    onPeriodChange: (period: DayRange | null) => void;
    onBulkMove?: (ids: ReadonlySet<string>, sprint: number) => void;
    onOpenFilteredList: (query: string) => void;
    onOpenPeriodJira?: (period: DayRange) => void;
    onOpenManualRelease?: (ids: ReadonlySet<string>) => void;
}

interface PlanSnapshot { tasks: Task[]; calendar: CalendarSettings; names: Record<number, string> }
const calendarOf = (p: Project): CalendarSettings => {
    const c = sprintCalendar(p.settings);
    return { projectStartDate: p.settings.projectStartDate, sprintDuration: c.weeks, globalTestDays: c.testDays, parallelTest: c.parallelTest, useJiraRemainingEstimate: p.settings.useJiraRemainingEstimate };
};
const snapshotOf = (p: Project): PlanSnapshot => ({ tasks: p.tasks, calendar: calendarOf(p), names: { ...(p.settings.sprintNames || {}) } });

const dm = (d?: Date) => (d ? d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : '');
const num = (v: number) => v.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

/** Kaydırılan alan içinde kırpılmayan, ekrana göre konumlanan küçük menü */
const LaneMenu: React.FC<{ label: string; items: { label: string; danger?: boolean; run: () => void }[] }> = ({ label, items }) => {
    const [pos, setPos] = useState<React.CSSProperties | null>(null);
    const ref = useRef<HTMLButtonElement>(null);
    const toggle = () => {
        if (pos) { setPos(null); return; }
        const r = ref.current!.getBoundingClientRect();
        const right = Math.max(8, window.innerWidth - r.right);
        // Altta yer yoksa yukarı açılır: menü pencerenin dışına taşmaz (UI-AKS-03; 1440×900'de "Yeniden adlandır" görünmüyordu)
        const height = items.length * 44 + 12;
        const below = window.innerHeight - r.bottom - 8;
        setPos(below >= height || r.top < height
            ? { position: 'fixed', top: Math.min(r.bottom + 4, Math.max(8, window.innerHeight - height - 8)), right }
            : { position: 'fixed', bottom: window.innerHeight - r.top + 4, right });
    };
    useEffect(() => {
        if (!pos) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPos(null); ref.current?.focus(); } };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [pos]);
    return (
        <>
            <button ref={ref} type="button" className="m-icon-btn" aria-label={label} aria-haspopup="menu" aria-expanded={!!pos} onClick={toggle}><Icon name="more" /></button>
            {pos && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setPos(null)} aria-hidden="true"></div>
                    <div role="menu" className="w-56 m-surface m-pop rounded-2xl py-1.5 z-50" style={pos}>
                        {items.map(it => (
                            <button key={it.label} type="button" role="menuitem" onClick={() => { setPos(null); it.run(); }} className={`m-row-link w-full flex items-center min-h-[44px] px-3.5 text-[15px] ${it.danger ? 'm-ink-bad' : ''}`}>{it.label}</button>
                        ))}
                    </div>
                </>
            )}
        </>
    );
};

const TaskChip: React.FC<{ task: Task; draggable: boolean; onOpen: () => void; sprint?: number; sprintNames?: Record<number, string> }> = ({ task, draggable, onOpen, sprint, sprintNames }) => {
    // Sprintler arası görevin devam ettiği sprintteki kopyası sürüklenmez; taşıma başladığı sprintten yapılır.
    const continuation = sprint !== undefined && sprint !== (task.version || 0);
    draggable = draggable && !continuation;
    const col = columnOf(task.status);
    const done = task.status === TaskStatus.Done;
    const pert = task.time.avg > 0 ? calculatePertFuzzyPert(task.time).pert : 0;
    const late = daysLate(task);
    const urgent = task.priority === 'Blocker' || task.priority === 'High';
    return (
        <div
            draggable={draggable}
            onDragStart={e => { e.dataTransfer.setData('text/plain', task.id); e.dataTransfer.effectAllowed = 'move'; }}
            className={`m-surface rounded-xl ${draggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
            style={{ boxShadow: continuation ? 'inset 0 0 0 1.5px var(--m-hold)' : 'var(--m-shadow)', opacity: continuation ? 0.85 : undefined }}
        >
            <button type="button" onClick={onOpen} className="m-row-link rounded-xl px-3 py-2.5 flex items-start gap-2.5 text-left">
                <span aria-hidden="true" className="mt-1 w-3 h-3 rounded-full flex-none" style={{ boxShadow: `inset 0 0 0 2px ${COLUMN_META[col].ring}`, background: COLUMN_META[col].fill }}></span>
                <span className="flex-1 min-w-0 flex flex-col gap-1">
                    <span className={`text-[14px] leading-snug line-clamp-2 ${done ? 'm-text-3 line-through' : 'm-text'}`}>{task.name}</span>
                    <span className="flex items-center gap-2 text-[12px] m-text-3">
                        {task.resourceName && <span className="inline-flex items-center gap-1 min-w-0"><span aria-hidden="true" className="w-5 h-5 rounded-full m-fill m-text-2 flex items-center justify-center text-[10px] font-semibold flex-none">{initialsOf(task.resourceName)}</span><span className="truncate">{task.resourceName.split(' ')[0]}</span></span>}
                        {pert > 0 ? <span className="m-tabular whitespace-nowrap">{num(pert)} g</span> : <span className="m-ink-warn whitespace-nowrap">süre yok</span>}
                        {urgent && <span className={`whitespace-nowrap font-semibold ${PRIORITY_META[task.priority].ink}`}>{PRIORITY_META[task.priority].label}</span>}
                        {late > 0 && <span className="m-ink-bad font-semibold whitespace-nowrap">{late} g gecikti</span>}
                    </span>
                    <SprintSpanBadge task={task} sprint={sprint} sprintNames={sprintNames} />
                </span>
            </button>
        </div>
    );
};

export const CalendarSheet: React.FC<{ value: CalendarSettings; onClose: () => void; onSave: (c: CalendarSettings) => void }> = ({ value, onClose, onSave }) => {
    const [start, setStart] = useState(value.projectStartDate);
    const [weeks, setWeeks] = useState(value.sprintDuration);
    const [testDays, setTestDays] = useState(value.globalTestDays);
    const [parallelTest, setParallelTest] = useState(!!value.parallelTest);
    const [useRemaining, setUseRemaining] = useState(!!value.useJiraRemainingEstimate);
    return (
        <Sheet
            title="Takvim"
            onClose={onClose}
            footer={<>
                <span className="flex-1 text-[13px] m-text-3">{calendarLabel(sprintCalendar({ sprintDuration: weeks, globalTestDays: testDays, parallelTest }))} · kişi başı {sprintCalendar({ sprintDuration: weeks, globalTestDays: testDays, parallelTest }).netDays} gün. Tüm sprint tarihleri yeniden hesaplanır.</span>
                <button type="button" className="m-btn m-btn-plain" onClick={onClose}>Vazgeç</button>
                <button type="button" className="m-btn m-btn-primary" disabled={!start} onClick={() => onSave({ projectStartDate: start, sprintDuration: weeks, globalTestDays: testDays, parallelTest: parallelTest && testDays > 0, useJiraRemainingEstimate: useRemaining })}>Kaydet</button>
            </>}
        >
            <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold m-text-2">Hazır ritim</span>
                <div className="flex flex-wrap gap-2">
                    {CALENDAR_PRESETS.map(p => {
                        const on = weeks === p.value.sprintDuration && testDays === p.value.globalTestDays && parallelTest === !!p.value.parallelTest;
                        return (
                            <button key={p.id} type="button" aria-pressed={on} className={`m-btn ${on ? 'm-btn-primary' : 'm-btn-gray'} !min-h-[36px] flex-col !items-start !gap-0 text-left`}
                                onClick={() => { setWeeks(p.value.sprintDuration); setTestDays(p.value.globalTestDays ?? 0); setParallelTest(!!p.value.parallelTest); }}>
                                <span className="text-[14px] font-semibold">{p.label}</span>
                                <span className="text-[12px] opacity-80">{p.hint}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
            <Field label="Proje başlangıcı" htmlFor="tl-start">
                <input id="tl-start" type="date" className="m-input" value={start} onChange={e => setStart(e.target.value)} />
            </Field>
            <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold m-text-2">Sprint süresi</span>
                <SelectionStrip className="m-segmented self-start" role="group" label="Sprint süresi" selection={weeks}>
                    {[1, 2, 3, 4, 5, 6].map(w => <button key={w} type="button" className="m-segment" aria-pressed={weeks === w} onClick={() => setWeeks(w)}>{w} hf</button>)}
                </SelectionStrip>
            </div>
            <Field label="Test dönemi (iş günü)" htmlFor="tl-test" hint="0: test sprint içinde (sürekli geliştirme, ayrı test dönemi yok). Sprint başına kişi kapasitesi = hafta × 5 − test günü.">
                <input id="tl-test" type="number" min={0} max={20} className="m-input m-tabular" value={testDays} onChange={e => setTestDays(Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0)))} />
            </Field>
            <div className="m-switch-row flex items-center justify-between gap-3 text-[14px] m-text">
                <span className="flex flex-col gap-0.5">
                    Test sonraki sprintle paralel yürüsün
                    <span className="text-[13px] m-text-3">Test sprint bitince başlar; sonraki sprint testin bitmesini beklemeden hemen başlar.</span>
                </span>
                <ToggleSwitch label="Test sonraki sprintle paralel yürüsün" checked={parallelTest && testDays > 0} onChange={setParallelTest} disabled={testDays === 0} />
            </div>
            <div className="m-switch-row flex items-center justify-between gap-3 text-[14px] m-text">
                <span>EVM ve iş yükü tahmininde Jira kalan süresini kullan</span>
                <ToggleSwitch label="EVM ve iş yükü tahmininde Jira kalan süresini kullan" checked={useRemaining} onChange={setUseRemaining} />
            </div>
        </Sheet>
    );
};

const ModernTimeline: React.FC<ModernTimelineProps> = ({ project, people, leaves, identity, canEdit, onMoveTask, onPlanGenerated, onInsertSprint, onDeleteSprint, onRenameSprint, onUpdateCalendar, onUpdatePlanRules, onViewTask, onNewTask, period, me, initialSelection, initialSprint, onPeriodChange, onBulkMove, onOpenFilteredList, onOpenPeriodJira, onOpenManualRelease }) => {
    const [extra, setExtra] = useState(0);
    // Planı düzenle: düzenleme başındaki plan (Vazgeç buna döner). Görev listesinden "sprinte al" ile gelindiyse düzenleme kipinde açılır
    const [snapshot, setSnapshot] = useState<PlanSnapshot | null>(() => canEdit && initialSelection?.length ? snapshotOf(project) : null);
    const editing = canEdit && !!snapshot;
    const [dates, setDates] = useState<DayRange>(period || { start: '', end: '' });
    const [selection, setSelection] = useState<Set<string> | null>(() => initialSelection ? new Set(initialSelection) : null);
    const [targetSprint, setDestination] = useState<number>();
    const periodSprints = useMemo(() => period ? sprintsInPeriod(project, period) : [], [project.settings, period]);
    const lastUsed = lastPlannedSprint(project);
    const lanes = useMemo(() => buildLanes(project, Math.max(extra, (periodSprints.at(-1) || 0) - lastUsed)), [project, extra, periodSprints, lastUsed]);
    const sprints = period ? lanes.filter(l => periodSprints.includes(l.version)) : lanes.filter(l => l.version > 0);
    const range = laneRange(sprints);
    const today = new Date();
    const nowVersion = currentLaneVersion(lanes, today);
    const names = project.settings.sprintNames || {};
    const { weeks, testDays, parallelTest } = sprintCalendar(project.settings);
    const excluded = project.tasks.filter(t => t.includeInSprints === false).length;
    const calendarValue = calendarOf(project);
    const dirty = !!snapshot && (snapshot.tasks !== project.tasks || JSON.stringify(snapshot.calendar) !== JSON.stringify(calendarValue) || JSON.stringify(snapshot.names) !== JSON.stringify(names));
    const finishEdit = () => { setSnapshot(null); setSelection(null); };
    const cancelEdit = () => {
        const snap = snapshot;
        if (snap && dirty) {
            if (!window.confirm('Düzenleme başındaki plana dönülsün mü? Bu düzenlemede yapılan sprint, takvim ve görev değişiklikleri geri alınır.')) return;
            if (snap.tasks !== project.tasks) onPlanGenerated(snap.tasks);
            if (JSON.stringify(snap.calendar) !== JSON.stringify(calendarValue)) onUpdateCalendar(snap.calendar);
            new Set([...Object.keys(names), ...Object.keys(snap.names)]).forEach(k => {
                const v = Number(k);
                if ((names[v] || '') !== (snap.names[v] || '')) onRenameSprint(v, snap.names[v] || '');
            });
            setResult({ warnings: [], text: 'Düzenleme geri alındı.' });
        }
        setExtra(0);
        finishEdit();
    };
    const [poolOpen, setPoolOpen] = useState(false);
    // Filtre ve kulvar (Jira "Base Swimlanes"): proje başına bu tarayıcıda hatırlanır
    const viewKey = `planasistan:timeline-view:${project.id}`;
    const [view, setView] = useState<{ filter: TimelineFilter; swimlane: SwimlaneMode }>(() => {
        try { const v = JSON.parse(localStorage.getItem(viewKey) || 'null'); if (v?.filter) return { filter: { ...EMPTY_FILTER, ...v.filter }, swimlane: v.swimlane || 'none' }; } catch { /* yok */ }
        return { filter: EMPTY_FILTER, swimlane: 'none' };
    });
    useEffect(() => { try { localStorage.setItem(viewKey, JSON.stringify(view)); } catch { /* yok */ } }, [view, viewKey]);
    const [collapsedLanes, setCollapsedLanes] = useState<Set<string>>(new Set());
    const [renaming, setRenaming] = useState<{ v: number; name: string } | null>(null);
    const [dropTarget, setDropTarget] = useState<number | null>(null);
    const [calendarOpen, setCalendarOpen] = useState(false);
    const [teamCalendarMode, setTeamCalendarMode] = useState(false);
    const [teamCalendarSprint, setTeamCalendarSprint] = useState<number | null>(null);
    const [teamCalendarSelection, setTeamCalendarSelection] = useState({ component: '', person: '' });
    const [result, setResult] = useState<{ warnings: PlanWarning[]; text: string } | null>(null);
    const [readiness, setReadiness] = useState<PlanReadiness | null>(null);
    const [bottleneckOpen, setBottleneckOpen] = useState(false);
    const [boardImportOpen, setBoardImportOpen] = useState(false);
    const [projectCalendarOpen, setProjectCalendarOpen] = useState(false);
    const laneRefs = useRef(new Map<number, HTMLElement>());
    useEffect(() => {
        if (initialSprint) laneRefs.current.get(initialSprint)?.scrollIntoView({ inline: 'start', block: 'nearest' });
    }, [initialSprint]);
    const teamCalendarLane = sprints.find(lane => lane.version === teamCalendarSprint);

    const openSprint = (version: number) => {
        if (teamCalendarMode) setTeamCalendarSprint(version);
        else laneRefs.current.get(version)?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    };

    const pool = lanes[0];
    // Filtre ve kulvarlar (yalnız gösterim; kapasite bütün görevlerle)
    const allPlanned = useMemo(() => project.tasks.filter(t => t.includeInSprints !== false), [project.tasks]);
    const filterOpts = useMemo(() => filterOptions(allPlanned), [allPlanned]);
    const shown = (t: Task) => matchesFilter(t, view.filter);
    const poolShown = pool.tasks.filter(shown);
    const sprintShown = sprints.flatMap(l => l.tasks.filter(shown));
    const shownCount = new Set([...poolShown, ...sprintShown].map(t => t.id)).size;
    const laneCtx = useMemo(() => ({ epics: project.workPackages, parents: new Map(project.tasks.filter(t => t.jiraId).map(t => [t.jiraId, t.name] as const)) }), [project.workPackages, project.tasks]);
    const swimlanes = view.swimlane === 'none' ? [] : buildSwimlanes([...new Map([...poolShown, ...sprintShown].map(t => [t.id, t] as const)).values()], view.swimlane, laneCtx);
    const bulkTasks = useMemo(() => project.tasks.filter(canPlanSprintTask), [project.tasks]);
    const bulkContext = useMemo(() => ({ sprintNames: project.settings.sprintNames, workPackages: project.workPackages, me }), [project.settings.sprintNames, project.workPackages, me]);
    const selected = new Set(bulkTasks.filter(t => selection?.has(t.id)).map(t => t.id));
    const targets = sprints.length ? sprints.map(l => l.version) : [lastUsed + 1];
    const destination = targetSprint ?? sprints.find(l => l.version === nowVersion)?.version ?? targets[0];
    const moveCount = bulkTasks.filter(t => selected.has(t.id) && (t.version || 0) !== destination).length;
    const setMonth = (offset: number) => {
        const month = today.getMonth() + offset;
        const next = { start: toIsoDay(new Date(today.getFullYear(), month, 1)), end: toIsoDay(new Date(today.getFullYear(), month + 1, 0)) };
        setDates(next);
        setDestination(undefined);
        onPeriodChange(next);
    };

    const placedOpen = project.tasks.some(t => (t.version || 0) > 0 && t.status !== TaskStatus.Done);
    const runPlan = (tasks: Task[], edited = 0) => {
        try {
            // Darboğaz planıyla aynı kurallar: haftalık sürüm, kişi kapasitesi (mesai sınırı dahil), test ve bulgu adımı
            const settings = settingsFromRules(project.settings.planRules, project.settings, { horizonWeeks: 60 });
            const plan = planBottleneck({ project: { ...project, tasks }, people, leaves, settings, scenario: 'current' });
            const { tasks: next } = applyPlanToSprints(tasks, plan, sprintOfDate(project));
            onPlanGenerated(next);
            setExtra(0);
            const fits = plan.tasks.filter(t => t.fits).length;
            const byId = new Map(tasks.map(t => [t.id, t]));
            const warnings: PlanWarning[] = plan.tasks.filter(t => !t.fits).map(t => {
                const name = byId.get(t.taskId)?.name || t.taskId;
                return { taskId: t.taskId, taskName: name, type: t.release < 0 ? 'unplaced' : 'oversized', message: `${name}: ${t.reason}` };
            });
            const target = new Date(`${settings.targetDate}T00:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
            setResult({ warnings, text: `${edited ? `${edited} görev güncellendi. ` : ''}${plan.tasks.length} görev haftalık sürüm planına göre sprintlere dağıtıldı; ${target} hedefine ${fits} görev yetişiyor.${plan.unestimated.length ? ` Efor girilmemiş ${plan.unestimated.length} görev yerinde kaldı.` : ''} Kişi bazında yük için "Darboğaz"ı açın.` });
        } catch (e) {
            if (edited) onPlanGenerated(tasks);
            setResult({ warnings: [], text: e instanceof Error ? e.message : 'Plan oluşturulamadı.' });
        }
    };
    const autoPlan = () => {
        // Süresi, bileşeni ya da sorumlusu eksik görevler önce gösterilir; pencere yeniden dağıtım uyarısını da içerir.
        const check = checkPlanReadiness(project);
        if (check.rows.length) { setReadiness(check); return; }
        if (placedOpen && !window.confirm('Otomatik plan, bitmemiş görevlerin sprintlerini haftalık sürüm kurallarına göre (kişi kapasitesi, öncül, test ve bulgu adımı) yeniden dağıtır. Devam edilsin mi?')) return;
        runPlan(project.tasks);
    };
    const saveReadinessEdits = (changed: Task[], plan: boolean) => {
        setReadiness(null);
        const byId = new Map(changed.map(t => [t.id, t]));
        const tasks = project.tasks.map(t => byId.get(t.id) || t);
        if (plan) { runPlan(tasks, changed.length); return; }
        onPlanGenerated(tasks);
        setResult({ warnings: [], text: `${changed.length} görev güncellendi.` });
    };

    const exportExcel = () => exportSprintPlanToExcel((period ? sprints : lanes).map((l): Sprint => ({
        id: l.version,
        title: sprintLabel(l.version, names),
        tasks: l.tasks,
        unitLoads: {},
        startDate: l.start?.toLocaleDateString('tr-TR'),
        endDate: l.end?.toLocaleDateString('tr-TR'),
    })));

    const dropProps = (v: number) => (editing ? {
        onDragOver: (e: React.DragEvent) => { e.preventDefault(); if (dropTarget !== v) setDropTarget(v); },
        onDragLeave: (e: React.DragEvent) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setDropTarget(null); },
        onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            setDropTarget(null);
            const id = e.dataTransfer.getData('text/plain');
            const t = project.tasks.find(x => x.id === id);
            if (t && (t.version || 0) !== v) onMoveTask(id, v);
        },
    } : {});
    const dropStyle = (v: number): React.CSSProperties | undefined => (dropTarget === v ? { boxShadow: 'inset 0 0 0 2px var(--m-accent)', background: 'var(--m-accent-tint)' } : undefined);

    // Ay başları (şeridin altındaki ölçek)
    const monthTicks = useMemo(() => {
        if (!range) return [];
        const ticks: { left: number; label: string }[] = [];
        const d = new Date(range.start.getFullYear(), range.start.getMonth() + 1, 1);
        while (d <= range.end) {
            const left = positionPct(d, range);
            if (left !== null) ticks.push({ left, label: `${MONTHS[d.getMonth()]}${d.getMonth() === 0 ? ` ${d.getFullYear()}` : ''}` });
            d.setMonth(d.getMonth() + 1);
        }
        return ticks;
    }, [range]);
    const todayPct = range ? positionPct(today, range) : null;

    const laneHeader = (l: SprintLane) => {
        const label = sprintLabel(l.version, names);
        const pct = l.capacity > 0 ? Math.round((l.load / l.capacity) * 100) : 0;
        const over = l.overloaded.length > 0;
        const isRenaming = renaming?.v === l.version;
        return (
            <div className="flex flex-col gap-2 px-3 pt-3 pb-2.5">
                <div className="flex items-center gap-2 min-h-[36px]">
                    {isRenaming ? (
                        <input
                            aria-label="Sprint adı"
                            className="m-input flex-1"
                            style={{ minHeight: 36 }}
                            autoFocus
                            value={renaming!.name}
                            onChange={e => setRenaming({ v: l.version, name: e.target.value })}
                            onKeyDown={e => {
                                if (e.key === 'Enter') { onRenameSprint(l.version, renaming!.name.trim()); setRenaming(null); }
                                if (e.key === 'Escape') setRenaming(null);
                            }}
                            onBlur={() => { onRenameSprint(l.version, renaming!.name.trim()); setRenaming(null); }}
                        />
                    ) : (
                        <h3 className="m-0 flex-1 min-w-0 text-[17px] font-semibold m-text truncate">
                            {teamCalendarMode ? (
                                <button type="button" className="m-row-link w-full py-1 text-left font-semibold min-w-0 truncate m-accent"
                                    aria-label={`${label} ekip takvimi`} aria-haspopup="dialog" onClick={() => openSprint(l.version)}>{label}</button>
                            ) : label}
                        </h3>
                    )}
                    {nowVersion === l.version && !isRenaming && <span className="inline-flex items-center h-6 px-2 rounded-full text-[12px] font-semibold m-tone-accent">Şimdi</span>}
                    {editing && !isRenaming && (
                        <LaneMenu label={`${label} işlemleri`} items={[
                            { label: 'Yeniden adlandır', run: () => setRenaming({ v: l.version, name: names[l.version] || '' }) },
                            { label: 'Önüne yeni sprint ekle', run: () => onInsertSprint(l.version) },
                            {
                                label: 'Sprinti sil', danger: true, run: () => {
                                    if (window.confirm(`${label} silinsin mi? İçindeki ${l.tasks.length} görev Havuz'a taşınır, sonraki sprintler bir öne kayar.`)) onDeleteSprint(l.version);
                                },
                            },
                        ]} />
                    )}
                </div>
                <span className="text-[13px] m-text-3">{dm(l.start)} – {dm(l.end)} · test {dm(l.testStart)}–{dm(l.testEnd)}</span>
                <span className="text-[13px] m-text-2">{l.tasks.length} görev{l.done ? ` · ${l.done} bitti` : ''}</span>
                {l.capacity > 0 && (
                    <div className="flex flex-col gap-1">
                        <span role="img" aria-label={`Kapasite kullanımı %${pct}`} className="block h-1.5 rounded-full m-fill overflow-hidden">
                            <span className="block h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: over ? 'var(--m-bad)' : pct >= 85 ? 'var(--m-warn)' : 'var(--m-accent)' }}></span>
                        </span>
                        <span className={`text-[12px] ${over ? 'm-ink-bad' : 'm-text-3'}`}>
                            {over ? `${l.overloaded.join(', ')} kapasiteyi aşıyor` : `Kapasite %${pct} · ${num(l.load)}/${num(l.capacity)} gün`}
                        </span>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="m-0 text-[15px] m-text-2">
                    {sprints.length ? `${sprints.length} sprint · ${dm(range?.start)} – ${dm(range?.end)}` : 'Henüz sprint yok'} · sprint {weeks} hafta + {testDays} gün test{parallelTest ? ' (sonraki sprintle paralel)' : ''}
                    {excluded > 0 && <span className="m-text-3"> · {excluded} görev plan dışı</span>}
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                    {editing && <button type="button" className="m-btn m-btn-gray" onClick={() => setCalendarOpen(true)}><Icon name="sliders" size={18} />Takvim</button>}
                    <button type="button" className={`m-btn ${teamCalendarMode ? 'm-btn-primary' : 'm-btn-gray'}`} aria-pressed={teamCalendarMode} disabled={!sprints.length && !teamCalendarMode}
                        onClick={() => { setTeamCalendarMode(!teamCalendarMode); setTeamCalendarSprint(null); }}>
                        <Icon name="calendar" size={18} />{teamCalendarMode ? 'Ekip takvimini gizle' : 'Ekip takvimini göster'}
                    </button>
                    {editing && onBulkMove && <button type="button" className="m-btn m-btn-gray" aria-expanded={!!selection} onClick={() => {
                        setSelection(selection ? null : new Set());
                        setDestination(undefined);
                    }}><Icon name="list" size={18} />Toplu sprint planı</button>}
                    <button type="button" className="m-btn m-btn-gray" onClick={() => setBottleneckOpen(true)} disabled={!project.tasks.length}><Icon name="gauge" size={18} />Darboğaz</button>
                    <button type="button" className="m-btn m-btn-gray" onClick={() => setProjectCalendarOpen(true)} disabled={!project.tasks.length}><Icon name="calendar" size={18} />Takvime aktar</button>
                    {editing && <button type="button" className="m-btn m-btn-gray" onClick={() => setBoardImportOpen(true)} disabled={!project.tasks.length}><Icon name="upload" size={18} />Panodan aktar</button>}
                    <button type="button" className="m-btn m-btn-gray" onClick={exportExcel} disabled={!project.tasks.length}><Icon name="download" size={18} />Excel</button>
                    {editing && <button type="button" className="m-btn m-btn-primary" onClick={autoPlan} disabled={!project.tasks.length}><Icon name="rocket" size={18} />Otomatik planla</button>}
                    {canEdit && !editing && <button type="button" className="m-btn m-btn-primary" onClick={() => { setResult(null); setSnapshot(snapshotOf(project)); }}><Icon name="pencil" size={18} />Planı düzenle</button>}
                </div>
            </div>
            {editing && (
                <div role="region" aria-label="Düzenleme modu" className="rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 m-tone-accent">
                    <span className="flex-1 min-w-[220px] text-[14px]">
                        <strong>Düzenleme modu.</strong> Görevleri sprintler arasında sürükleyin, sprint ekleyin / silin, otomatik planlayın ya da panodan aktarın. Değişiklikler hemen plana yazılır; Vazgeç düzenleme başındaki plana döner.
                        {dirty ? <strong> Planda değişiklik var.</strong> : ' Henüz değişiklik yok.'}
                    </span>
                    <button type="button" className="m-btn m-btn-gray" onClick={cancelEdit}>Vazgeç</button>
                    <button type="button" className="m-btn m-btn-primary" onClick={() => { if (dirty) setResult({ warnings: [], text: 'Plan kaydedildi.' }); finishEdit(); }}>Kaydet</button>
                </div>
            )}
            {teamCalendarMode && <p className="m-0 text-[14px] m-text-2" role="status">Ekip yoğunluğunu açmak için zaman şeridinden veya sütun başlığından bir sprint seçin.</p>}

            <section aria-label="Plan aralığı" className="m-surface rounded-2xl p-3.5 flex flex-wrap items-end gap-2.5">
                <Field label="Aralık başlangıcı" htmlFor="tl-period-start">
                    <input id="tl-period-start" type="date" className="m-input" value={dates.start} onChange={e => setDates({ ...dates, start: e.target.value })} />
                </Field>
                <Field label="Aralık bitişi" htmlFor="tl-period-end">
                    <input id="tl-period-end" type="date" className="m-input" value={dates.end} onChange={e => setDates({ ...dates, end: e.target.value })} />
                </Field>
                <button type="button" className="m-btn m-btn-primary" disabled={!isDayRange(dates)} onClick={() => { setDestination(undefined); onPeriodChange(dates); }}>Aralığı göster</button>
                <button type="button" className="m-btn m-btn-plain" onClick={() => setMonth(0)}>Bu ay</button>
                <button type="button" className="m-btn m-btn-plain" onClick={() => setMonth(1)}>Gelecek ay</button>
                {period && <button type="button" className="m-btn m-btn-plain" onClick={() => { setDates({ start: '', end: '' }); setDestination(undefined); onPeriodChange(null); }}>Tüm sprintler</button>}
                {period && (
                    <div className="w-full flex flex-wrap items-center gap-2">
                        <span className="text-[14px] m-text-2">{formatRange(period)} · {sprints.length} sprint · {sprints.reduce((n, lane) => n + lane.tasks.length - lane.done, 0)} açık görev</span>
                        <button type="button" className="m-btn m-btn-gray !min-h-[36px]" onClick={() => onOpenFilteredList(periodTaskQuery(periodSprints, period))}>Aralığı görev listesinde aç</button>
                        {onOpenManualRelease && <button type="button" className="m-btn m-btn-gray !min-h-[36px]" onClick={() => onOpenManualRelease(new Set())}>Aralığın sürüm planları</button>}
                        {onOpenPeriodJira && <button type="button" className="m-btn m-btn-gray !min-h-[36px]" onClick={() => onOpenPeriodJira(period)}><Icon name="refresh" size={16} />Aralığı Jira ile eşitle</button>}
                    </div>
                )}
            </section>

            {editing && selection && onBulkMove && (
                <section aria-label="Toplu sprint planı" className="m-surface rounded-2xl p-4 flex flex-col gap-3">
                    <TaskQueryPicker projectId={project.id} tasks={bulkTasks} ctx={bulkContext} selected={selected} onChange={setSelection} onViewTask={onViewTask} label="Sprint için görev bul" />
                    <div className="flex flex-wrap gap-2 items-end">
                        <Field label="Hedef sprint" htmlFor="tl-bulk-target">
                            <select id="tl-bulk-target" className="m-input" value={destination} onChange={e => setDestination(Number(e.target.value))}>
                                <option value={0}>Havuz</option>
                                {[...new Set([...targets, ...(destination ? [destination] : [])])].map(v => <option key={v} value={v}>{sprintLabel(v, names)}</option>)}
                            </select>
                        </Field>
                        <button type="button" className="m-btn m-btn-primary" disabled={!moveCount} onClick={() => {
                            onBulkMove(selected, destination);
                            setResult({ warnings: [], text: `${moveCount} görev ${sprintLabel(destination, names)} hedefine taşındı.` });
                            setSelection(null);
                            setExtra(0);
                        }}>{moveCount} görevi taşı</button>
                        {onOpenManualRelease && <button type="button" className="m-btn m-btn-gray" disabled={!selected.size} onClick={() => onOpenManualRelease(selected)}>Seçimle sürüm planı aç</button>}
                    </div>
                </section>
            )}

            {result && (
                <div role="status" className={`rounded-2xl px-4 py-3 flex items-start gap-3 ${result.warnings.length ? 'm-tone-warn' : 'm-tone-ok'}`}>
                    <span className="flex-1 flex flex-col gap-1 text-[15px]">
                        <span className="font-semibold">{result.text}{result.warnings.length ? ` ${result.warnings.length} uyarı var:` : ''}</span>
                        {result.warnings.slice(0, 4).map((w, i) => <span key={`${w.taskId}-${i}`} className="text-[14px]">• {w.message}</span>)}
                        {result.warnings.length > 4 && <span className="text-[14px]">… ve {result.warnings.length - 4} uyarı daha</span>}
                    </span>
                    <button type="button" className="m-icon-btn" aria-label="Kapat" onClick={() => setResult(null)}><Icon name="x" size={18} /></button>
                </div>
            )}

            {range && sprints.length > 0 && (
                <section aria-label="Zaman şeridi" className="m-surface rounded-2xl px-5 pt-4 pb-3 flex flex-col gap-2">
                    <div className="relative" style={{ height: parallelTest ? 70 : 44 }}>
                        {sprints.map(l => {
                            const work = segmentPct(l.start!, l.end!, range);
                            const test = segmentPct(l.testStart!, l.testEnd!, range);
                            const label = sprintLabel(l.version, names);
                            const over = l.overloaded.length > 0;
                            return (
                                <React.Fragment key={l.version}>
                                    <button
                                        type="button"
                                        title={`${label}: ${dm(l.start)} – ${dm(l.end)}`}
                                        aria-haspopup={teamCalendarMode ? 'dialog' : undefined}
                                        onClick={() => openSprint(l.version)}
                                        className="absolute top-0 rounded-lg px-2 flex items-center text-[12px] font-semibold overflow-hidden whitespace-nowrap border-0 cursor-pointer"
                                        style={{ height: 44, left: `${work.left}%`, width: `${work.width}%`, background: over ? 'var(--m-bad-tint)' : 'var(--m-accent-tint)', color: over ? 'var(--m-bad-ink)' : 'var(--m-accent-ink)', boxShadow: nowVersion === l.version ? 'inset 0 0 0 2px var(--m-accent)' : undefined }}
                                    >
                                        <span className="truncate">{label}</span>
                                    </button>
                                    <span
                                        aria-hidden="true"
                                        title={`Test: ${dm(l.testStart)} – ${dm(l.testEnd)}`}
                                        className="absolute rounded-md"
                                        // Paralel testte test, sonraki sprintin altında kendi satırında görünür.
                                        style={{ top: parallelTest ? 50 : 6, height: parallelTest ? 20 : 32, left: `${test.left}%`, width: `${test.width}%`, background: 'repeating-linear-gradient(135deg, var(--m-fill) 0 4px, var(--m-fill-2) 4px 8px)' }}
                                    ></span>
                                </React.Fragment>
                            );
                        })}
                        {todayPct !== null && (
                            <span aria-label={`Bugün ${dm(today)}`} className="absolute -top-1 -bottom-1 w-0.5 rounded-full" style={{ left: `${todayPct}%`, background: 'var(--m-bad)' }}>
                                <span className="absolute -top-4 -translate-x-1/2 text-[11px] font-semibold m-ink-bad whitespace-nowrap">Bugün</span>
                            </span>
                        )}
                    </div>
                    <div className="relative h-4 text-[11px] m-text-3">
                        {monthTicks.map(t => <span key={t.label + t.left} className="absolute whitespace-nowrap" style={{ left: `${t.left}%` }}>{t.label}</span>)}
                    </div>
                    <div className="flex flex-wrap gap-4 text-[12px] m-text-3">
                        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-3 h-3 rounded" style={{ background: 'var(--m-accent-tint)' }}></span>Geliştirme</span>
                        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-3 h-3 rounded" style={{ background: 'repeating-linear-gradient(135deg, var(--m-fill) 0 3px, var(--m-fill-2) 3px 6px)' }}></span>Test ve canlıya alma</span>
                        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-3 h-3 rounded" style={{ background: 'var(--m-bad-tint)' }}></span>Kapasite aşımı</span>
                    </div>
                </section>
            )}

            <TimelineFilterBar filter={view.filter} onFilter={filter => setView(v => ({ ...v, filter }))} swimlane={view.swimlane} onSwimlane={swimlane => setView(v => ({ ...v, swimlane }))}
                options={filterOpts} shown={shownCount} total={allPlanned.length} />

            {view.swimlane !== 'none' ? (
                <div className="overflow-x-auto -mx-1 px-1 pb-3">
                    <div className="flex flex-col gap-3 min-w-max">
                        <div className="flex items-start gap-4 sticky top-0 z-10">
                            <div className="w-[300px] flex-none m-fill-2 rounded-2xl flex items-center gap-2 px-3 py-3 min-h-[52px]">
                                <h3 className="m-0 flex-1 text-[17px] font-semibold m-text">Havuz</h3>
                                <span className="text-[13px] m-text-3 m-tabular">{poolShown.length}</span>
                            </div>
                            {sprints.map(l => (
                                <section key={l.version} aria-label={sprintLabel(l.version, names)} className="w-[300px] flex-none m-fill-2 rounded-2xl" style={nowVersion === l.version ? { boxShadow: 'inset 0 0 0 2px var(--m-accent)' } : undefined}>
                                    {laneHeader(l)}
                                </section>
                            ))}
                        </div>
                        {swimlanes.map(lane => {
                            const closed = collapsedLanes.has(lane.key);
                            const inLane = (t: Task) => laneKeysOf(t, view.swimlane, laneCtx).some(k => k.key === lane.key);
                            return (
                                <section key={lane.key} aria-label={`Kulvar ${lane.label}, ${lane.tasks.length} görev`} className="flex flex-col gap-2">
                                    <button type="button" aria-expanded={!closed} onClick={() => setCollapsedLanes(c => { const n = new Set(c); if (n.has(lane.key)) n.delete(lane.key); else n.add(lane.key); return n; })}
                                        className="sticky left-0 self-start flex items-center gap-2 min-h-[36px] px-3 rounded-xl m-surface border-0 cursor-pointer text-[15px] font-semibold m-text">
                                        <Icon name={closed ? 'chevronRight' : 'chevronDown'} size={16} />
                                        {lane.label}
                                        <span className="text-[13px] font-normal m-text-3 m-tabular">{lane.tasks.length} görev</span>
                                    </button>
                                    {!closed && (
                                        <div className="flex items-start gap-4">
                                            <div className="w-[300px] flex-none m-fill-2 rounded-2xl flex flex-col gap-2 p-2.5 min-h-[56px]" {...dropProps(0)} style={dropStyle(0)}>
                                                {poolShown.filter(inLane).map(t => <TaskChip key={t.id} task={t} draggable={editing} onOpen={() => onViewTask(t)} />)}
                                            </div>
                                            {sprints.map(l => (
                                                <div key={l.version} className="w-[300px] flex-none m-fill-2 rounded-2xl flex flex-col gap-2 p-2.5 min-h-[56px]" {...dropProps(l.version)} style={dropStyle(l.version)}>
                                                    {l.tasks.filter(t => shown(t) && inLane(t)).map(t => <TaskChip key={t.id} task={t} draggable={editing} sprint={l.version} sprintNames={names} onOpen={() => onViewTask(t)} />)}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </section>
                            );
                        })}
                        {!swimlanes.length && <p className="m-0 text-[14px] m-text-3">Filtreye uyan görev yok.</p>}
                    </div>
                </div>
            ) : (
            <div className="overflow-x-auto -mx-1 px-1 pb-3">
                <div className="flex items-start gap-4 min-w-max">
                    {poolOpen ? (
                        <section aria-label={`Havuz, ${pool.tasks.length} görev`} className="w-[300px] flex-none m-fill-2 rounded-2xl" {...dropProps(0)} style={dropStyle(0)}>
                            <div className="flex items-center gap-2 px-3 pt-3 pb-2.5 min-h-[36px]">
                                <h3 className="m-0 flex-1 text-[17px] font-semibold m-text">Havuz</h3>
                                <span className="text-[13px] m-text-3 m-tabular">{pool.tasks.length}</span>
                                <button type="button" className="m-icon-btn" aria-label="Havuzu daralt" onClick={() => setPoolOpen(false)}><Icon name="chevronLeft" /></button>
                            </div>
                            <p className="m-0 px-3 pb-2 text-[13px] m-text-3">Henüz bir sprinte atanmamış görevler</p>
                            <div className="flex flex-col gap-2 px-2.5 pb-3">
                                {poolShown.map(t => <TaskChip key={t.id} task={t} draggable={editing} onOpen={() => onViewTask(t)} />)}
                                {poolShown.length === 0 && <span className="px-1 py-6 text-center text-[14px] m-text-3">{pool.tasks.length ? 'Filtreye uyan görev yok' : 'Havuz boş'}</span>}
                            </div>
                        </section>
                    ) : (
                        <button
                            type="button"
                            aria-label={`Havuzu aç, ${pool.tasks.length} görev`}
                            onClick={() => setPoolOpen(true)}
                            className="w-[64px] flex-none self-stretch min-h-[200px] m-fill-2 rounded-2xl flex flex-col items-center gap-3 py-4 border-0 cursor-pointer m-text-2"
                            {...dropProps(0)}
                            style={dropStyle(0)}
                        >
                            <Icon name="inbox" size={20} />
                            <span className="text-[15px] font-semibold m-tabular m-text">{pool.tasks.length}</span>
                            <span className="text-[13px] font-semibold" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>Havuz</span>
                        </button>
                    )}

                    {sprints.map(l => (
                        <section
                            key={l.version}
                            ref={el => { if (el) laneRefs.current.set(l.version, el); else laneRefs.current.delete(l.version); }}
                            aria-label={`${sprintLabel(l.version, names)}, ${l.tasks.length} görev`}
                            className="w-[300px] flex-none m-fill-2 rounded-2xl"
                            {...dropProps(l.version)}
                            style={dropStyle(l.version) || (nowVersion === l.version ? { boxShadow: 'inset 0 0 0 2px var(--m-accent)' } : undefined)}
                        >
                            {laneHeader(l)}
                            <div className="flex flex-col gap-2 px-2.5 pb-3">
                                {l.tasks.filter(shown).map(t => <TaskChip key={t.id} task={t} draggable={editing} sprint={l.version} sprintNames={names} onOpen={() => onViewTask(t)} />)}
                                {l.tasks.filter(shown).length === 0 && <span className="px-1 py-6 text-center text-[14px] m-text-3">{editing ? 'Görevleri buraya sürükleyin' : l.tasks.length ? 'Filtreye uyan görev yok' : 'Görev yok'}</span>}
                            </div>
                        </section>
                    ))}

                    {editing && (
                        <div className="w-[200px] flex-none flex flex-col gap-2.5">
                            <button type="button" onClick={() => setExtra(e => Math.min(10, e + 1))} className="m-row-link rounded-2xl min-h-[96px] flex flex-col items-center justify-center gap-1.5 text-[15px] font-semibold m-accent" style={{ border: '2px dashed var(--m-sep)' }}>
                                <Icon name="plus" size={20} strokeWidth={2.2} />
                                Sprint ekle
                            </button>
                            <button type="button" onClick={onNewTask} className="m-row-link rounded-2xl min-h-[52px] flex items-center justify-center gap-1.5 text-[15px] m-text-2" style={{ border: '2px dashed var(--m-sep)' }}>
                                <Icon name="plus" size={16} />
                                Yeni görev
                            </button>
                        </div>
                    )}
                </div>
            </div>
            )}

            {calendarOpen && (
                <CalendarSheet
                    value={calendarValue}
                    onClose={() => setCalendarOpen(false)}
                    onSave={c => { onUpdateCalendar(c); setCalendarOpen(false); }}
                />
            )}
            {readiness && (
                <PlanReadinessSheet project={project} readiness={readiness} replansPlaced={placedOpen}
                    onClose={() => setReadiness(null)}
                    onContinue={() => { setReadiness(null); runPlan(project.tasks); }}
                    onViewTask={onViewTask}
                    onSave={saveReadinessEdits} />
            )}
            {bottleneckOpen && (
                <BottleneckSheet project={project} people={people} leaves={leaves} canEdit={editing}
                    onSaveRules={canEdit ? onUpdatePlanRules : undefined}
                    onClose={() => setBottleneckOpen(false)}
                    onViewTask={onViewTask}
                    onApply={(tasks, text) => {
                        if (tasks !== project.tasks) onPlanGenerated(tasks);
                        setResult({ warnings: [], text });
                    }} />
            )}
            {boardImportOpen && (
                <BoardImportSheet project={project} onClose={() => setBoardImportOpen(false)} onViewTask={onViewTask}
                    onApply={(tasks, text) => {
                        onPlanGenerated(tasks);
                        // Panonun etiketleri iş paketidir: proje takviminin paket listesine eklenir
                        const labels = mergePackageLabels(project, tasks);
                        if (labels && onUpdatePlanRules) onUpdatePlanRules({ ...project.settings.planRules, packageLabels: labels });
                        setResult({ warnings: [], text });
                    }} />
            )}
            {projectCalendarOpen && (
                <ProjectCalendarSheet project={project} people={people} leaves={leaves} canEdit={canEdit} onClose={() => setProjectCalendarOpen(false)} onViewTask={onViewTask}
                    onSetSprints={canEdit ? changes => onPlanGenerated(applyPlanChanges(project, changes, new Date()).tasks) : undefined}
                    onSaveRules={canEdit ? onUpdatePlanRules : undefined} />
            )}
            {teamCalendarLane && <SprintTeamCalendar project={project} lane={teamCalendarLane} people={people} leaves={leaves} identity={identity}
                selection={teamCalendarSelection} onSelection={setTeamCalendarSelection}
                onClose={() => setTeamCalendarSprint(null)} onViewTask={onViewTask} />}
        </div>
    );
};

export default ModernTimeline;
