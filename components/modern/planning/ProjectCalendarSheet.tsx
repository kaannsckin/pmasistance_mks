import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { Leave, Person, PlanRules, Project, Task } from '../../../types';
import {
    buildProjectCalendar, CalendarEdit, CalendarGroupBy, calendarChanges, cascadeSuccessors, CalGroup, CalItem, CalLoadKind, CalPerson, dependencyConflicts,
    GanttHandle, resizeTask, shiftGroup, taskWindow, withEdits,
} from '../../../utils/planning/projectCalendar';
import { calendarIcs, calendarPrintHtml, calendarWorkbook, priorityText, weekKind } from '../../../utils/planning/calendarExport';
import { priorityLevel } from '../../../utils/planning/projectCalendar';
import { DEFAULT_TEST_UNIT, isoOf } from '../../../utils/planning/bottleneck';
import type { SprintChange } from '../../../utils/planning/planBoard';
import { downloadFile, printHtml } from '../weekly/shared';
import { Icon } from '../icons';
import { SelectionStrip, Sheet } from '../ui';
import { sprintSpanOf as sprintSpanOfTask } from '../../../utils/sprintSpan';
import TaskKeyButton from '../TaskKeyButton';
import { useModalFocus } from '../../useModalFocus';

/**
 * Proje takvimi (Planlama → Takvime aktar): sprint planını haftalık takvime
 * döker. İş paketi / epic / milestone / kişi satırları, cuma sürümleri, test
 * haftası, ekip yoğunluğu (geliştirme + test + bulgu, fazla mesai), plan
 * eğrisi ve hafta özeti. Varsayılan görüntüleme; "Planı düzenle" ile çubuklar
 * sürüklenir, görevin sprinti ve sorumlusu değiştirilir, Kaydet ile plana yazılır.
 * Hesap: utils/planning/projectCalendar.ts; dışa aktarım: calendarExport.ts.
 */

interface Props {
    project: Project;
    people: Person[];
    leaves: Leave[];
    canEdit: boolean;
    onClose: () => void;
    onViewTask: (task: Task) => void;
    /** Düzenlemeleri kaydeder (sprint ve sorumlu); verilmezse takvim salt okunur */
    onSetSprints?: (changes: SprintChange[], label: string) => void;
    /** İş paketi etiketlerini proje plan kurallarına kaydeder */
    onSaveRules?: (rules: PlanRules) => void;
}

type Detail = { kind: 'group'; key: string } | { kind: 'cell'; person: string; col: number } | null;

const GROUPS: { id: CalendarGroupBy; label: string }[] = [
    { id: 'pkg', label: 'İş paketi' }, { id: 'epic', label: 'Epic' }, { id: 'ms', label: 'Milestone (RC)' }, { id: 'person', label: 'Kişi' },
];
const SECTION: Record<CalendarGroupBy, string> = { pkg: 'İş paketleri · takımlar (Jira bileşeni)', epic: 'Epic · Jira epic', ms: 'Milestone · RC', person: 'Kişi · haftalık iş' };
const KIND: Record<CalLoadKind, string> = { dev: 'geliştirme', test: 'test', fix: 'bulgu' };
const ROLE: Record<CalPerson['role'], string> = { dev: 'Geliştirme', fixer: 'Bulgu sorumlusu', test: 'Test' };
const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const GUN = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'];
const dm = (d: Date) => `${d.getDate()} ${AY[d.getMonth()]}`;
const num = (v: number) => v.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
const pct = (v: number) => `%${Math.round(v * 100)}`;
/** Kısa ad: ilk ad; aynı ilk adı taşıyan başka kişi varsa tam ad */
const shortNamer = (names: string[]) => {
    const count = new Map<string, number>();
    new Set(names).forEach(n => { const f = n.split(' ')[0]; count.set(f, (count.get(f) || 0) + 1); });
    return (n: string) => { const f = n.split(' ')[0]; return (count.get(f) || 0) > 1 ? n : f; };
};
const pcol = (p?: number) => `var(--pc-p${p === undefined ? 1 : p >= 11 ? 11 : p >= 10 ? 10 : p >= 9 ? 9 : p >= 8 ? 8 : p >= 7 ? 7 : p >= 6 ? 6 : p >= 2 ? 5 : 1})`;
const used = (p: CalPerson, i: number) => p.load.dev[i] + p.load.test[i] + p.load.fix[i];
const toneOf = (load: number, cap: number, limit: number) =>
    load < 0.05 ? 'm-fill-2 m-text-3' : load > limit + 0.05 ? 'pc-tone-over' : load > cap + 0.05 ? 'pc-tone-ot' : load / (cap || 1) >= 0.95 ? 'm-tone-bad' : load / (cap || 1) >= 0.75 ? 'm-tone-warn' : 'm-tone-ok';
const safeName = (s: string) => (s || 'proje').replace(/[^\wÀ-ſ-]+/g, '-').slice(0, 40);

const ProjectCalendarSheet: React.FC<Props> = ({ project, people, leaves, canEdit, onClose, onViewTask, onSetSprints, onSaveRules }) => {
    const rules = project.settings.planRules || {};
    const testUnit = rules.testUnit ?? DEFAULT_TEST_UNIT;
    const units = useMemo(() => Array.from(new Set<string>(project.resources.map(r => r.unit || 'Genel'))).sort((a, b) => a.localeCompare(b, 'tr')), [project.resources]);
    const [groupBy, setGroupBy] = useState<CalendarGroupBy>('pkg');
    const [unit, setUnit] = useState('');
    const [week, setWeek] = useState(0);
    const [detail, setDetail] = useState<Detail>(null);
    const [editing, setEditing] = useState(false);
    const [edits, setEdits] = useState<Record<string, CalendarEdit>>({});
    const [pickerOpen, setPickerOpen] = useState(false);
    const [notice, setNotice] = useState<{ tone: string; text: string } | null>(null);
    // Açılışta bir kez: en yüksek yükün üstüne çıkan haftalar varsa uyarı penceresi
    const [overloadOpen, setOverloadOpen] = useState(true);
    const editable = canEdit && !!onSetSprints;

    const edited = useMemo(() => withEdits(project, edits), [project, edits]);
    const cal = useMemo(() => buildProjectCalendar({ project: edited, people, leaves, groupBy, unit }), [edited, people, leaves, groupBy, unit]);
    const changes = useMemo(() => calendarChanges(project.tasks, edits), [project.tasks, edits]);
    const calRef = useRef(cal);
    // Aşırı yük uyarısı kalıcı pencere: odak içeride döner, Esc kapatır (UI-ERS-01)
    const overloadRef = useRef<HTMLDivElement>(null);
    useModalFocus(overloadRef, () => setOverloadOpen(false), overloadOpen && cal.overloads.length > 0);
    calRef.current = cal;
    const N = cal.sprints.length;
    const taskById = useMemo(() => new Map(edited.tasks.map(t => [t.id, t])), [edited.tasks]);
    const team = useMemo(() => Array.from(new Set<string>(project.resources.map(r => r.name))).sort((a, b) => a.localeCompare(b, 'tr')), [project.resources]);
    const first = useMemo(() => shortNamer([...team, ...project.tasks.map(t => t.resourceName).filter(Boolean)]), [team, project.tasks]);
    const target = cal.targetDate ? new Date(`${cal.targetDate}T00:00:00`) : undefined;
    const today = new Date();
    const col = Math.min(week, N - 1);
    const lastRelease = Math.max(0, Math.min(cal.lastRelease, N - 1));

    // Düzenleme: grup kaydırma (sürükle, ok tuşları, ayrıntıdaki düğmeler)
    const shift = useCallback((key: string, delta: number) => {
        const c = calRef.current;
        const g = c.groups.find(x => x.key === key);
        if (!g || !delta) return;
        setEdits(prev => shiftGroup(g, delta, prev, { min: c.sprints[0].version, max: c.sprints[c.sprints.length - 1].version }));
    }, []);
    // Gantt: görev çubuğu (taşı / başlangıç / bitiş) ve otomatik planlama (ardıllar öncül bitince başlar)
    const [autoSchedule, setAutoSchedule] = useState(true);
    const autoRef = useRef(autoSchedule);
    autoRef.current = autoSchedule;
    const taskEdit = useCallback((taskId: string, handle: GanttHandle, delta: number) => {
        const c = calRef.current;
        const t = project.tasks.find(x => x.id === taskId);
        if (!t || !delta) return;
        const bounds = { min: c.sprints[0].version, max: c.sprints[c.sprints.length - 1].version };
        setEdits(prev => {
            const next = resizeTask(t, handle, delta, prev, bounds);
            return next !== prev && autoRef.current ? cascadeSuccessors(project.tasks, next, taskId, { max: bounds.max }) : next;
        });
    }, [project.tasks]);
    const drag = useRef<{ key: string; task?: GanttHandle; x: number; colW: number; moved: boolean } | null>(null);
    useEffect(() => {
        if (!editing) return;
        const move = (e: PointerEvent) => {
            const d = drag.current;
            if (!d) return;
            const k = Math.round((e.clientX - d.x) / d.colW);
            if (!k) return;
            d.x += k * d.colW;
            d.moved = true;
            if (d.task) taskEdit(d.key, d.task, k); else shift(d.key, k);
        };
        const up = () => {
            const d = drag.current;
            drag.current = null;
            if (d && !d.moved && !d.task) setDetail({ kind: 'group', key: d.key });
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    }, [editing, shift, taskEdit]);
    // Açılan gruplar (özet satırı → görev satırları)
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const toggleGroup = (key: string) => setExpanded(prev => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });
    const conflicts = useMemo(() => dependencyConflicts(project.tasks, edits), [project.tasks, edits]);

    // Ayrıntı açıkken Esc yalnız ayrıntıyı kapatır
    useEffect(() => {
        if (!detail) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setDetail(null); } };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [detail]);

    const close = () => {
        if (changes.length && !window.confirm('Kaydedilmemiş takvim değişiklikleri var. Çıkılsın mı?')) return;
        onClose();
    };
    const cancelEdit = () => { setEdits({}); setEditing(false); };
    const save = () => {
        if (!onSetSprints || !changes.length) { setEditing(false); return; }
        onSetSprints(changes, `Proje takvimi: ${changes.length} görev`);
        setNotice({ tone: 'm-tone-ok', text: `${changes.length} görevin sprinti / sorumlusu plana yazıldı.` });
        setEdits({});
        setEditing(false);
    };
    const setTaskEdit = (t: Task, patch: CalendarEdit) => setEdits(prev => ({ ...prev, [t.id]: { ...prev[t.id], ...patch } }));

    const title = project.name || 'Proje';
    const fileBase = `${safeName(title)}-proje-takvimi-${isoOf(today)}`;
    const exportXlsx = () => XLSX.writeFile(calendarWorkbook(cal, title), `${fileBase}.xlsx`);
    const exportIcs = () => downloadFile(`${fileBase}.ics`, calendarIcs(cal, title, { projectId: project.id }), 'text/calendar;charset=utf-8');
    const subtitle = `${unit || 'Tüm ekipler'} · ${N ? `${dm(cal.sprints[0].start)} – ${target ? dm(target) : dm(cal.sprints[N - 1].end)}` : ''}${N ? ` · her ${GUN[cal.sprints[0].end.getDay()]} sürüm · son sürüm ${dm(cal.sprints[lastRelease].end)}` : ''}${target ? ` · hedef ${dm(target)}` : ''}`;
    const exportPdf = () => {
        if (!printHtml(calendarPrintHtml(cal, title, subtitle))) setNotice({ tone: 'm-tone-warn', text: 'Yazdırma penceresi açılamadı; tarayıcının açılır pencere iznini verin.' });
    };

    // KPI
    const k = cal.kpi;
    const groupWord = groupBy === 'pkg' ? 'paket' : groupBy === 'epic' ? 'epic' : groupBy === 'ms' ? 'milestone' : 'kişi';
    const overdue = cal.groups.reduce((s, g) => s + g.items.filter(i => i.overdue).length, 0);

    // Hedef çizgisi: hedef gününün sütun içindeki yeri
    const targetLeft = (() => {
        if (!target || cal.targetIndex < 0 || cal.targetIndex >= N) return null;
        const s = cal.sprints[cal.targetIndex];
        const days = (s.end.getTime() - s.start.getTime()) / 864e5 + 1;
        const frac = Math.max(0, Math.min(1, ((target.getTime() - s.start.getTime()) / 864e5 + 1) / days));
        return `calc((100% / ${N}) * ${cal.targetIndex + frac})`;
    })();

    const weekHead = (compact = false) => (
        <div className="pc-row">
            {/* Bugün hiçbir sütunda değilse (ör. önceki sprintin test haftası) sütunlardan önce yazılır */}
            <div className="pc-lab">
                {!compact && cal.todayAt.index < 0 && (
                    <span className="pc-k is-today">Bugün {dm(today)}{cal.todayAt.testOf ? ` · ${cal.todayAt.testOf.name || `Sprint ${cal.todayAt.testOf.version}`} testi` : ''}</span>
                )}
            </div>
            {cal.sprints.map((s, i) => (
                <button key={s.version} type="button" className={`pc-wk ${s.kind === 'test' ? 'is-test' : s.kind === 'after' ? 'is-after' : ''}`} aria-pressed={col === i} onClick={() => setWeek(i)}
                    aria-label={`H${i + 1}, Sprint ${s.version}, ${dm(s.start)} – ${dm(s.end)}: hafta özeti`}>
                    <span className="pc-t">H{i + 1}{compact ? '' : ` · Sprint ${s.version}`}</span>
                    <span className="pc-d">{dm(s.start)}{compact ? '' : ` – ${dm(s.end)}`}</span>
                    {!compact && <span className="pc-k">{weekKind(cal, i)}</span>}
                    {!compact && i === cal.todayAt.index && <> <span className="pc-k is-today">Bugün {dm(today)}</span></>}
                    {!compact && i === cal.targetIndex && target && <> <span className="pc-k is-target">Hedef {dm(target)}</span></>}
                </button>
            ))}
        </div>
    );

    // Görev çubuğu (Gantt): gövde taşır, sol kenar başlangıcı, sağ kenar bitişi değiştirir; taşınanın eski yeri kesik çizgi
    const colOf = (v: number) => Math.max(0, Math.min(N - 1, v - (cal.sprints[0]?.version ?? 1)));
    const taskBar = (it: CalItem, g: CalGroup) => {
        const t = it.task;
        const orig = project.tasks.find(x => x.id === t.id) || t;
        const left = (c: number) => `calc((100% / ${N}) * ${c} + 3px)`;
        const width = (a: number, b: number) => `calc((100% / ${N}) * ${b - a + 1} - 6px)`;
        const ow = taskWindow(orig, {});
        const moved = !!edits[t.id] && (taskWindow(orig, edits).start !== ow.start || taskWindow(orig, edits).end !== ow.end);
        const pred = conflicts.get(t.id);
        const predTask = pred ? project.tasks.find(x => x.id === pred) : undefined;
        const name = `${t.jiraId ? `${t.jiraId} · ` : ''}${t.name}`;
        const when = `${sprintLabel(it.start, it.end)} (${cal.sprints[it.start] ? dm(cal.sprints[it.start].start) : ''} – ${cal.sprints[it.end] ? dm(cal.sprints[it.end].end) : ''})`;
        const label = `${name} · ${when}${it.testing ? ' · testte' : ` · ${num(it.remaining)} g kalan`}${predTask ? ` · öncülü ${predTask.jiraId || predTask.name} bitmeden başlıyor` : ''}`;
        const startDrag = (e: React.PointerEvent, handle: GanttHandle) => {
            if (!editing || it.testing) return;
            e.preventDefault(); e.stopPropagation();
            const track = (e.currentTarget as HTMLElement).closest('.pc-track') as HTMLElement;
            drag.current = { key: t.id, task: handle, x: e.clientX, colW: track.getBoundingClientRect().width / N, moved: false };
        };
        return (
            <>
                {moved && <div className="pc-ghost" style={{ left: left(colOf(ow.start)), width: width(colOf(ow.start), colOf(ow.end)) }} title="Taban çizgisi: kaydedilmiş plan" />}
                <button type="button" className={`pc-bar is-task ${it.testing ? 'is-testing' : ''} ${pred ? 'is-conflict' : ''} ${moved ? 'is-moved' : ''}`}
                    style={{ left: left(it.start), width: width(it.start, it.end), background: pcol(priorityLevel(t) ?? 5) }}
                    title={label} aria-label={`${label}${editing && !it.testing ? '. Ok tuşları taşır; Shift ile bitiş, Alt ile başlangıç değişir.' : ''}`}
                    onPointerDown={e => startDrag(e, 'move')}
                    onClick={() => { if (!editing) onViewTask(orig); }}
                    onKeyDown={e => {
                        if (!editing || it.testing || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
                        e.preventDefault();
                        taskEdit(t.id, e.shiftKey ? 'end' : e.altKey ? 'start' : 'move', e.key === 'ArrowLeft' ? -1 : 1);
                    }}>
                    {editing && !it.testing && <span className="pc-handle is-start" aria-hidden="true" onPointerDown={e => startDrag(e, 'start')} />}
                    <span className="pc-fill" style={{ width: `${Math.round(it.progress * 100)}%` }} />
                    <span className="pc-tx">{t.jiraId || t.name}{it.testing ? ' · test' : ''} · {first(t.resourceName || 'Atanmamış')}</span>
                    {editing && !it.testing && <span className="pc-handle is-end" aria-hidden="true" onPointerDown={e => startDrag(e, 'end')} />}
                </button>
            </>
        );
    };

    // Açılan satır: üst kaydı olmayan görevler, ardından her üst kayıt alt özet (bağlı kayıtları altında)
    const taskRow = (it: CalItem, g: CalGroup, nested = false) => {
        const pred = it.task.predecessor ? project.tasks.find(x => x.id === it.task.predecessor) : undefined;
        const link = groupBy === 'pkg' ? cal.parentOf.get(it.task.id)?.children[it.task.id] : undefined;
        return (
            <div key={it.task.id} className={`pc-row is-task ${nested ? 'is-nested' : ''}`}>
                <div className="pc-lab">
                    <div className="pc-nm"><span title={it.task.name}>{it.task.jiraId ? `${it.task.jiraId} · ` : ''}{it.task.name}</span></div>
                    <div className="pc-meta">{first(it.task.resourceName || 'Atanmamış')} · {sprintName(it.task.version || 0)}{sprintSpanOfTask(it.task) > 1 ? `–${sprintName((it.task.version || 0) + sprintSpanOfTask(it.task) - 1)}` : ''}{it.testing ? ' testi' : ''}{pred ? ` · öncül ${pred.jiraId || pred.name}` : ''}{link ? ` · ${link}` : ''}</div>
                </div>
                <div className="pc-track">{taskBar(it, g)}</div>
            </div>
        );
    };
    const expandedRows = (g: CalGroup) => {
        if (groupBy !== 'pkg') return g.items.map(it => taskRow(it, g));
        const byParent = new Map<string, CalItem[]>();
        const loose: CalItem[] = [];
        g.items.forEach(it => {
            const p = cal.parentOf.get(it.task.id);
            if (p && p.taskId !== it.task.id) byParent.set(p.taskId, [...(byParent.get(p.taskId) || []), it]);
            else loose.push(it);
        });
        return (
            <>
                {loose.map(it => taskRow(it, g))}
                {[...byParent.entries()].map(([pid, items]) => {
                    const p = cal.parents.find(x => x.taskId === pid)!;
                    const pt = project.tasks.find(x => x.id === pid);
                    const s = Math.min(...items.map(i => i.start)), e = Math.max(...items.map(i => i.end));
                    const summary = p.key === 'Özet';
                    // Kümülatif ilerleme: parçaların eforla ağırlıklı ilerlemesi (özet çubuğu kesintisiz)
                    const w = (it: CalItem) => Math.max(0.01, it.remaining + 0.01, it.task.time ? (it.task.time.best + 4 * it.task.time.avg + it.task.time.worst) / 6 : 0);
                    const tot = items.reduce((a, it) => a + w(it), 0);
                    const nowP = items.reduce((a, it) => a + w(it) * it.progress, 0) / (tot || 1);
                    const remaining = items.reduce((a, it) => a + it.remaining, 0);
                    const title = `${summary ? p.name : `${p.key} · ${p.name}`} · ${items.length} parça · ${pct(nowP)} → %100 · ${cal.sprints[e] ? `${cal.sprints[e].name || `Sprint ${cal.sprints[e].version}`} sonunda biter` : ''} · ${num(remaining)} g kalan`;
                    return (
                        <React.Fragment key={pid}>
                            <div className="pc-row is-task">
                                <div className="pc-lab">
                                    <div className="pc-nm"><span className="pc-chip m-tone-accent" title={summary ? 'Özet görev (uygulama içi): parçaları altında' : "Üst kayıt: Jira'da bağlı kayıtları altında"}>{summary ? 'Özet' : 'Üst'}</span><span title={p.name}>{summary ? p.name : `${p.key} · ${p.name}`}</span></div>
                                    <div className="pc-meta">{items.length} {summary ? 'parça' : 'bağlı kayıt'} · {rcSpread({ items })} · {num(remaining)} g kalan</div>
                                </div>
                                <div className="pc-track">
                                    <button type="button" className="pc-bar is-task" style={{ left: `calc((100% / ${N}) * ${s} + 3px)`, width: `calc((100% / ${N}) * ${e - s + 1} - 6px)`, background: 'var(--m-accent)' }}
                                        title={title} aria-label={title} onClick={() => { if (pt && !editing) onViewTask(pt); }}>
                                        <span className="pc-fill" style={{ width: `${Math.round(nowP * 100)}%` }} />
                                        <span className="pc-tx">{summary ? p.name : p.key} · {pct(nowP)} → %100 · {items.length} parça</span>
                                    </button>
                                </div>
                            </div>
                            {items.map(it => taskRow(it, g, true))}
                        </React.Fragment>
                    );
                })}
            </>
        );
    };

    const bar = (g: CalGroup) => {
        const left = `calc((100% / ${N}) * ${g.start} + 4px)`;
        const width = `calc((100% / ${N}) * ${g.end - g.start + 1} - 8px)`;
        const end = cal.sprints[g.end];
        const label = `${g.key} · ${pct(g.now)} → ${pct(g.planned[g.end] ?? 1)} · ${g.fits ? `sürüm ${dm(end.end)}` : 'hedefe yetişmiyor'}`;
        const moved = g.items.some(it => edits[it.task.id]);
        return (
            <button type="button" className={`pc-bar ${g.fits ? '' : 'is-late'} ${moved ? 'is-moved' : ''}`} style={{ left, width, background: pcol(groupBy === 'pkg' ? g.priority : g.priority ?? 5) }}
                title={label} aria-label={`${label}${editing ? '. Ok tuşlarıyla sprintini değiştirin.' : ''}`}
                onPointerDown={e => {
                    if (!editing) return;
                    e.preventDefault();
                    const track = e.currentTarget.parentElement as HTMLElement;
                    drag.current = { key: g.key, x: e.clientX, colW: track.getBoundingClientRect().width / N, moved: false };
                }}
                onClick={() => { if (!editing) setDetail({ kind: 'group', key: g.key }); }}
                onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetail({ kind: 'group', key: g.key }); }
                    if (editing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); shift(g.key, e.key === 'ArrowLeft' ? -1 : 1); }
                }}>
                <span className="pc-fill" style={{ width: `${Math.round(g.now * 100)}%` }} />
                <span className="pc-tx">{label}</span>
            </button>
        );
    };

    const loadCell = (p: CalPerson | null, i: number, load: number, cap: number, limit: number, label: string) => {
        if (cap <= 0 && load < 0.05) return <div key={i} className="pc-cell"><button type="button" className="m-fill-2 m-text-3" disabled aria-label={`${label}, H${i + 1}: kapasite yok`}>–</button></div>;
        const ot = load - cap;
        return (
            <div key={i} className="pc-cell">
                <button type="button" className={toneOf(load, cap, limit)} disabled={!p || load < 0.05}
                    onClick={() => p && setDetail({ kind: 'cell', person: p.name, col: i })}
                    title={`${num(load)} / ${num(cap)} gün${p ? ` · geliştirme ${num(p.load.dev[i])}, test ${num(p.load.test[i])}, bulgu ${num(p.load.fix[i])}` : ''}${ot > 0.05 ? ` · fazla mesai ${num(ot * 8)} saat` : ''}${load > limit + 0.05 ? ' · en yüksek yükün üstünde' : ''}`}
                    aria-label={`${label}, H${i + 1}: ${num(load)} / ${num(cap)} gün`}>
                    {load < 0.05 ? '' : cap > 0 ? pct(load / cap) : '—'}
                    <small>{load < 0.05 ? 'boş' : `${num(load)} g${ot > 0.05 ? ` · ${num(ot)} mesai` : ''}`}</small>
                </button>
            </div>
        );
    };

    const personRows = (rows: CalPerson[]) => rows.map(p => {
        const tot = cal.sprints.slice(0, lastRelease + 1).reduce((s, _, i) => s + used(p, i), 0);
        const capTot = p.capacity.slice(0, lastRelease + 1).reduce((a, b) => a + b, 0);
        return (
            <div key={p.name} className="pc-row">
                <div className="pc-lab">
                    <div className="pc-nm"><span title={p.name}>{p.name}</span></div>
                    <div className={`pc-meta ${tot > capTot + 0.05 ? 'm-ink-bad' : ''}`}>{ROLE[p.role]} · {p.unit} · {num(tot)} / {num(capTot)} g</div>
                </div>
                {cal.sprints.map((_, i) => loadCell(p, i, used(p, i), p.capacity[i], p.limit[i], p.name))}
            </div>
        );
    });

    // Hafta özeti
    const summary = (() => {
        const s = cal.sprints[col];
        if (!s) return [];
        const rel = cal.releases[col];
        const starts = cal.groups.filter(g => g.start === col && !g.items.every(it => it.overdue)).map(g => g.key);
        const testingNow = new Map<number, number>();
        cal.groups.forEach(g => g.items.forEach(it => { if (it.testing && it.start === col) testingNow.set(it.task.version || 0, (testingNow.get(it.task.version || 0) || 0) + 1); }));
        const testing = [
            ...[...testingNow.entries()].sort((a, b) => a[0] - b[0]).map(([v, n]) => `${project.settings.sprintNames?.[v]?.trim() || `Sprint ${v}`} testi (${n} kayıt)`),
            ...(col > 0 ? cal.groups.filter(g => g.end === col - 1).map(g => g.key) : []),
        ];
        const devs = cal.people.filter(p => p.capacity[col] > 0);
        const busy = devs.filter(p => used(p, col) / p.capacity[col] >= 0.95 && used(p, col) <= p.capacity[col] + 0.05).map(p => first(p.name));
        const ot = devs.filter(p => used(p, col) > p.capacity[col] + 0.05).map(p => `${first(p.name)} (${num(used(p, col) - p.capacity[col])} g)`);
        const idle = devs.filter(p => used(p, col) / p.capacity[col] < 0.5).map(p => first(p.name));
        const testLoad = cal.people.reduce((a, p) => a + p.load.test[col], 0);
        const fixLoad = cal.people.reduce((a, p) => a + p.load.fix[col], 0);
        return [
            ['Sürüme girecek', s.kind === 'test' ? 'Bu hafta sürüm yok: son sürüm test ediliyor, bulgular düzeltiliyor.' : rel.length ? `${rel.join(', ')} · ${GUN[s.end.getDay()]} ${dm(s.end)}` : 'Bu hafta biten yok.'],
            ['Başlayanlar', starts.join(', ') || '—'],
            [`${testUnit || 'Test'} ekibi test ediyor`, testing.length ? `${testing.join(', ')} · ${num(testLoad)} g test, ${num(fixLoad)} g bulgu` : '—'],
            ['Kaynak kullanımı', `${num(cal.team.load[col])} / ${num(cal.team.capacity[col])} gün (${cal.team.capacity[col] ? pct(cal.team.load[col] / cal.team.capacity[col]) : '–'})`],
            ['Fazla mesai', ot.join(', ') || 'yok'],
            ['Dolu kişiler', busy.join(', ') || 'yok'],
            ['Boşluğu olanlar', idle.join(', ') || 'yok'],
        ] as [string, string][];
    })();

    // Plan / gerçekleşen eğrisi
    const curve = (() => {
        const W = 560, H = 220, L = 36, B = 26, T = 14, R = 12;
        const tot = Math.max(1, cal.curve.total);
        const x = (i: number) => L + (W - L - R) * (i + 1) / Math.max(1, N);
        const y = (v: number) => T + (H - T - B) * (1 - v / tot);
        const pts = [`${L},${y(cal.curve.done)}`, ...cal.curve.planned.map((v, i) => `${x(i)},${y(v)}`)].join(' ');
        const tx = cal.targetIndex >= 0 && cal.targetIndex < N ? x(cal.targetIndex) : null;
        return (
            <svg className="pc-svg" viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Plan eğrisi: bugün ${cal.curve.done} / ${cal.curve.total} iş tamamlandı; son sütunda ${cal.curve.planned[N - 1] ?? cal.curve.done} iş planlanıyor`}>
                {[0, 0.5, 1].map(f => (
                    <g key={f}><line x1={L} x2={W - R} y1={y(tot * f)} y2={y(tot * f)} stroke="var(--m-sep)" /><text x={4} y={y(tot * f) + 4}>{Math.round(tot * f)}</text></g>
                ))}
                {cal.sprints.map((s, i) => <text key={s.version} x={x(i) - 10} y={H - 6}>H{i + 1}</text>)}
                {tx !== null && <line x1={tx} x2={tx} y1={T} y2={H - B} stroke="var(--m-bad)" strokeWidth={1.5} />}
                <polyline fill="none" stroke="var(--m-accent)" strokeWidth={3} points={pts} />
                <circle cx={L} cy={y(cal.curve.done)} r={5} fill="var(--m-ok)" />
                <text x={L + 8} y={Math.max(T + 10, y(cal.curve.done) - 10)}>{cal.curve.done} tamamlandı (bugün)</text>
            </svg>
        );
    })();

    // Ayrıntı paneli
    const group = detail?.kind === 'group' ? cal.groups.find(g => g.key === detail.key) : undefined;
    const cellPerson = detail?.kind === 'cell' ? cal.people.find(p => p.name === detail.person) : undefined;
    const sprintLabel = (start: number, end: number) => start === end ? `H${start + 1}` : `H${start + 1}–H${end + 1}`;

    const [discountDraft, setDiscountDraft] = useState(() => String(Math.round((rules.packageDiscount ?? 0) * 100)));
    const discountValue = Math.max(0, Math.min(50, Math.round(Number(discountDraft.replace(',', '.')) || 0))) / 100;
    const canSaveRules = canEdit && !!onSaveRules;
    // Takımlar (iş paketi = Jira bileşeni = birim): geliştirme takımları, ardından Genel ve test takımı
    const teams = useMemo(() => [...new Set<string>(cal.people.map(p => p.unit))]
        .sort((a, b) => Number(a === testUnit) - Number(b === testUnit) || Number(a === 'Genel') - Number(b === 'Genel') || a.localeCompare(b, 'tr')), [cal.people, testUnit]);
    // Sprint adı (RC3) ya da numarası
    const sprintName = (v: number) => project.settings.sprintNames?.[v]?.trim() || `Sprint ${v}`;
    /** Üst kayıt satırı: bağlı kayıtların sprintlere (RC) dağılımı */
    const rcSpread = (g: { items: CalItem[] }) => {
        const n = new Map<number, number>();
        g.items.forEach(it => n.set(it.task.version || 0, (n.get(it.task.version || 0) || 0) + 1));
        return [...n.entries()].sort((a, b) => a[0] - b[0]).map(([v, c]) => `${v ? sprintName(v) : 'Havuz'} ${c}`).join(', ');
    };
    /** Kayıt nereden geldi: üst kaydı, bağlantı türü, sprinti (RC) ve testte olup olmadığı */
    const originOf = (t: Task, testingNow?: boolean) => {
        const p = cal.parentOf.get(t.id);
        return [p ? `↳ ${p.key} · ${p.children[t.id]}` : '', t.version ? sprintName(t.version) : '', testingNow ? `${sprintName(t.version || 0)} testi` : ''].filter(Boolean).join(' · ');
    };
    const overloadText = (o: { col: number; people: { name: string; load: number; limit: number }[] }) => {
        const s = cal.sprints[o.col];
        return `H${o.col + 1}${s.name ? ` · ${s.name}` : ''} (${dm(s.start)} – ${dm(s.end)}): ${o.people.map(p => `${p.name} ${num(p.load)} / ${num(p.limit)} g`).join(', ')}`;
    };
    const [ratioDraft, setRatioDraft] = useState(() => String(Math.round((rules.testRatio ?? 0.2) * 100)));
    const ratioValue = Math.max(0, Math.min(100, Math.round(Number(ratioDraft.replace(',', '.')) || 0))) / 100;

    return (
        <Sheet title="Proje takvimi" subtitle={`${title} · ${subtitle}`} onClose={close} xxl>
            <div className={`flex flex-col gap-4 ${editing ? 'pc-editing' : ''}`}>
                <div className="flex flex-wrap items-center gap-2">
                    {units.length > 1 && (
                        <SelectionStrip className="m-segmented" role="radiogroup" label="Ekip" selection={unit}>
                            <button type="button" role="radio" className="m-segment" aria-checked={unit === ''} onClick={() => { setUnit(''); setDetail(null); }}>Tümü</button>
                            {units.map(u => <button key={u} type="button" role="radio" className="m-segment" aria-checked={unit === u} onClick={() => { setUnit(u); setDetail(null); }}>{u}</button>)}
                        </SelectionStrip>
                    )}
                    <SelectionStrip className="m-segmented" role="radiogroup" label="Gruplama" selection={groupBy}>
                        {GROUPS.map(g => <button key={g.id} type="button" role="radio" className="m-segment" aria-checked={groupBy === g.id} onClick={() => { setGroupBy(g.id); setDetail(null); }}>{g.label}</button>)}
                    </SelectionStrip>
                    <span className="flex-1" />
                    {groupBy === 'pkg' && (
                        <button type="button" className="m-btn m-btn-gray" aria-expanded={pickerOpen} onClick={() => { setDiscountDraft(String(Math.round((rules.packageDiscount ?? 0) * 100))); setPickerOpen(v => !v); }}>
                            <Icon name="bookmark" size={18} />İş paketleri
                        </button>
                    )}
                    <button type="button" className="m-btn m-btn-gray" onClick={exportXlsx}><Icon name="download" size={18} />Excel</button>
                    <button type="button" className="m-btn m-btn-gray" onClick={exportPdf}><Icon name="printer" size={18} />PDF</button>
                    <button type="button" className="m-btn m-btn-gray" onClick={exportIcs} title="Outlook / Google Takvim: sürüm günleri, test haftası, paketler, hedef"><Icon name="calendar" size={18} />Takvim (.ics)</button>
                    {editable && !editing && (
                        <button type="button" className="m-btn m-btn-primary" onClick={() => { setNotice(null); setEditing(true); }}><Icon name="pencil" size={18} />Planı düzenle</button>
                    )}
                </div>

                {notice && (
                    <div role="status" className={`rounded-2xl px-4 py-3 flex items-center gap-3 ${notice.tone}`}>
                        <span className="flex-1 text-[15px]">{notice.text}</span>
                        <button type="button" className="m-icon-btn" aria-label="Kapat" onClick={() => setNotice(null)}><Icon name="x" size={18} /></button>
                    </div>
                )}

                {editing && (
                    <div role="region" aria-label="Düzenleme modu" className="rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 m-tone-accent">
                        <span className="flex-1 min-w-[220px] text-[14px]">
                            <strong>Düzenleme modu.</strong> Grup çubuğu bütün işleri kaydırır. Grubu ▸ ile açın: görev çubuğunu sürükleyerek taşıyın, sol kenarından başlangıcını, sağ kenarından bitişini değiştirin (en çok 4 sprint; klavyede ok, Shift+ok bitiş, Alt+ok başlangıç). Kesik çizgi kaydedilmiş planı, kırmızı çerçeve öncülü bitmeden başlayan işi gösterir.
                            {changes.length > 0 && <> <strong>{changes.length} görev değişti (kaydedilmedi).</strong></>}
                            {conflicts.size > 0 && <> <span className="m-ink-bad font-semibold">{conflicts.size} iş öncülü bitmeden başlıyor.</span></>}
                        </span>
                        <label className="flex items-center gap-2 text-[14px] cursor-pointer" title="MS Project'teki otomatik planlama: bir işin bitişi ileri alınınca ardılları öncül bittikten sonraki sprinte kayar">
                            <input type="checkbox" className="w-4 h-4" checked={autoSchedule} onChange={e => setAutoSchedule(e.target.checked)} />
                            Ardılları otomatik kaydır
                        </label>
                        <button type="button" className="m-btn m-btn-gray" onClick={() => setExpanded(expanded.size ? new Set() : new Set(cal.groups.map(g => g.key)))}>{expanded.size ? 'Görevleri gizle' : 'Tüm görevleri aç'}</button>
                        <button type="button" className="m-btn m-btn-gray" onClick={cancelEdit}>Vazgeç</button>
                        <button type="button" className="m-btn m-btn-primary" onClick={save} disabled={!changes.length}>Kaydet</button>
                    </div>
                )}

                {pickerOpen && groupBy === 'pkg' && (
                    <section aria-label="İş paketleri" className="m-fill-2 rounded-2xl px-4 py-3 flex flex-col gap-2">
                        <div className="text-[14px] m-text-2">
                            İş paketleri Jira bileşenlerinden gelir (Proje ayarları › İş paketleri · bileşen); birden çok bileşenli kayıt test ekibininki dışındaki bileşende sayılır, bileşeni olmayan kayıt biriminde.
                            Epic görünümü Jira epic'ine, Milestone görünümü RC'ye (adlı sprint) göredir.
                        </div>
                        <label className="flex flex-wrap items-center gap-2 text-[14px] m-text-2">
                            Paket indirimi
                            <input type="number" inputMode="numeric" min={0} max={50} className="m-input m-tabular !w-[96px]" value={discountDraft} disabled={!canSaveRules}
                                onChange={e => setDiscountDraft(e.target.value)} aria-describedby="pc-discount-hint" />
                            <span id="pc-discount-hint" className="text-[13px] m-text-3">% · aynı paketteki işler birlikte yapıldığı için kalan efor bu oranda azalır (en az iki işli pakette)</span>
                        </label>
                        {canSaveRules ? (
                            <div className="flex flex-wrap gap-2">
                                <button type="button" className="m-btn m-btn-primary" onClick={() => { onSaveRules!({ ...rules, packageDiscount: discountValue || undefined }); setPickerOpen(false); }}>Kaydet</button>
                                <button type="button" className="m-btn m-btn-plain" onClick={() => setPickerOpen(false)}>Kapat</button>
                            </div>
                        ) : <div className="text-[13px] m-text-3">Paket indirimini projeyi düzenleyebilen kişi kaydeder.</div>}
                    </section>
                )}

                <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
                    <div className={`rounded-2xl px-4 py-3 ${k.groupsFit === k.groupsTotal ? 'm-tone-ok' : 'm-fill-2'}`}>
                        <div className="text-[13px] font-semibold">Hedefe yetişen {groupWord}</div>
                        <div className="text-[22px] font-bold m-tabular">{k.groupsFit} / {k.groupsTotal}</div>
                        <div className="text-[12px]">{k.itemsFit} / {k.itemsTotal} iş{target ? ` · hedef ${dm(target)}` : ''}</div>
                    </div>
                    <div className={`rounded-2xl px-4 py-3 ${k.remaining > k.devCapacity ? 'm-tone-bad' : 'm-tone-ok'}`}>
                        <div className="text-[13px] font-semibold">Kalan iş / geliştirme kapasitesi</div>
                        <div className="text-[22px] font-bold m-tabular">{num(k.remaining)} / {num(k.devCapacity)} g</div>
                        <div className="text-[12px]">son sürüme kadar, en yüksek yükle (%{rules.maxLoad ?? 100}){rules.packageDiscount ? ` · paket indirimi %${Math.round(rules.packageDiscount * 100)}` : ''}</div>
                    </div>
                    <div className={`rounded-2xl px-4 py-3 ${k.extraPeople > 0 ? 'm-tone-warn' : 'm-fill-2'}`}>
                        <div className="text-[13px] font-semibold">Ek kapasite ihtiyacı</div>
                        <div className="text-[22px] font-bold m-tabular">{num(k.extraPeople)} kişi</div>
                        <div className="text-[12px]">kalanın tamamı hedefe yetişsin diye (en az)</div>
                    </div>
                    <div className={`rounded-2xl px-4 py-3 ${cal.unplanned.length || cal.unestimated.length || overdue ? 'm-tone-warn' : 'm-fill-2'}`}>
                        <div className="text-[13px] font-semibold">Takvim dışı / gecikmiş</div>
                        <div className="text-[22px] font-bold m-tabular">{cal.unplanned.length} · {cal.unestimated.length} · {overdue}</div>
                        <div className="text-[12px]">havuzda · efor yok · geçmiş sprintte kalan</div>
                    </div>
                </div>

                <section aria-label="Plan takvimi" className="m-surface rounded-2xl p-4 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-3 text-[12px] m-text-3">
                        <span className="text-[17px] font-semibold m-text">Plan takvimi</span>
                        {[[11, 'Hata'], [10, 'Öncelik 10'], [9, '9'], [8, '8'], [7, '7'], [6, '6'], [5, '5 ve altı']].map(([p, t]) => <span key={p}><span className="pc-dot" style={{ background: pcol(p as number) }} />{t}</span>)}
                        <span>açık renk: bugünkü ilerleme</span>
                        <span className="m-ink-bad">kesik çerçeve: hedefe yetişmiyor</span>
                    </div>
                    {N === 0 ? <div className="text-[14px] m-text-3">Sprint takvimi yok.</div> : (
                        <div className="pc-scroll">
                            <div className="pc-grid" style={{ ['--n' as string]: N } as React.CSSProperties}>
                                {weekHead()}
                                <div style={{ position: 'relative' }}>
                                    <div className="pc-row">
                                        <div className="pc-lab"><div className="pc-nm"><span>Sürümler</span></div><div className="pc-meta">{GUN[cal.sprints[0].end.getDay()]} · biten {groupWord}</div></div>
                                        {cal.sprints.map((s, i) => (
                                            <div key={s.version} className={`pc-rel ${(cal.releases[i].length || s.name) && s.kind !== 'test' ? '' : 'is-none'}`}
                                                title={s.name ? `${s.name} yayını: ${GUN[s.releaseFrom.getDay()]} ${dm(s.releaseFrom)} – ${GUN[s.releaseTo.getDay()]} ${dm(s.releaseTo)}; testi sonraki pazartesi sürüm kurulumuyla başlar` : undefined}>
                                                <b>{s.kind === 'test' ? 'Sürüm yok' : s.kind === 'after' ? 'Hedef sonrası' : s.name ? <>◆ {s.name} yayını · {dm(s.releaseFrom)}–{dm(s.releaseTo)}</> : dm(s.end)}</b>
                                                <span>{s.kind === 'test' ? 'son sürümün testi, bulgu düzeltme' : `${s.name && cal.sprints[i + 1] ? `test ${dm(cal.sprints[i + 1].start)} kurulumla · ` : ''}${cal.releases[i].join(', ') || '—'}`}</span>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="pc-sec">{SECTION[groupBy]}</div>
                                    {groupBy === 'person'
                                        ? personRows(cal.people)
                                        : cal.groups.map(g => (
                                            <React.Fragment key={g.key}>
                                            <div className="pc-row">
                                                <div className="pc-lab">
                                                    <div className="pc-nm">
                                                        <button type="button" className="pc-expand" aria-expanded={expanded.has(g.key)} aria-label={`${g.key}: görevleri ${expanded.has(g.key) ? 'gizle' : 'göster'}`} onClick={() => toggleGroup(g.key)}>
                                                            <Icon name={expanded.has(g.key) ? 'chevronDown' : 'chevronRight'} size={14} />
                                                        </button>
                                                        {g.priority !== undefined && <span className="pc-chip" style={{ background: pcol(g.priority) }} title="En yüksek öncelik etiketi">{priorityText(g.priority)}</span>}
                                                        <span title={g.key}>{groupBy === 'pkg' ? (g.key === 'Bileşensiz' ? 'Takımı belirsiz (bileşen yok)' : `${g.key} takımı`) : g.key}</span>
                                                    </div>
                                                    <div className="pc-meta">{g.items.length} iş{g.bugs ? ` · ${g.bugs} hata` : ''} · {num(g.remaining)} g kalan · {g.people.map(first).join(', ')}</div>
                                                </div>
                                                <div className={`pc-track ${g.fits ? '' : 'is-late'}`} style={{ ['--late' as string]: Math.max(0, N - 1 - lastRelease) } as React.CSSProperties}>{bar(g)}</div>
                                            </div>
                                            {expanded.has(g.key) && expandedRows(g)}
                                            </React.Fragment>
                                        ))}
                                    {groupBy !== 'person' && !cal.groups.length && <div className="text-[14px] m-text-3 py-4">Sprinte alınmış açık iş yok.</div>}
                                    {targetLeft && groupBy !== 'person' && (
                                        <div style={{ position: 'absolute', top: 0, bottom: 0, left: 'var(--label)', right: 0, pointerEvents: 'none' }}>
                                            <div className="pc-vline" style={{ left: targetLeft }} title={target ? `Hedef ${dm(target)}` : undefined} />
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                    <p className="m-0 text-[13px] m-text-3">
                        {groupBy === 'person'
                            ? 'Kişi görünümü: hücre o haftanın yükü (geliştirme + test + bulgu). Dokunun: o haftanın işleri.'
                            : 'Çubuk: grubun başladığı ve bittiği sprint (görevlerin sprint planından); içindeki açık renk bugünkü ilerleme. Dokunun: işler, kişiler, haftalık ilerleme.'}
                        {cal.unplanned.length > 0 && ` Havuzda (sprint verilmemiş) ${cal.unplanned.length} iş takvimde yok.`}
                    </p>
                </section>

                <section aria-label="Ekip yoğunluğu" className="m-surface rounded-2xl p-4 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-3 text-[12px] m-text-3">
                        <span className="text-[17px] font-semibold m-text">Ekip yoğunluğu</span>
                        <span><span className="pc-dot m-tone-ok" />%75 altı</span>
                        <span><span className="pc-dot m-tone-warn" />%75–95</span>
                        <span><span className="pc-dot m-tone-bad" />%95–100</span>
                        <span><span className="pc-dot pc-tone-ot" />fazla mesai</span>
                        <span><span className="pc-dot pc-tone-over" />en yüksek yükün üstü</span>
                    </div>
                    {N > 0 && (
                        <div className="pc-scroll">
                            <div className="pc-grid" style={{ ['--n' as string]: N } as React.CSSProperties}>
                                {weekHead(true)}
                                {teams.map(team => {
                                    // İş paketi = takım: kişiler takımına göre, altında takım toplamı
                                    const rows = cal.people.filter(p => p.unit === team).sort((a, b) => ({ dev: 0, fixer: 1, test: 2 }[a.role] - { dev: 0, fixer: 1, test: 2 }[b.role]) || a.name.localeCompare(b.name, 'tr'));
                                    const sum = (f: (p: CalPerson, i: number) => number) => cal.sprints.map((_, i) => rows.reduce((s, p) => s + f(p, i), 0));
                                    const load = sum(used), cap = sum((p, i) => p.capacity[i]), lim = sum((p, i) => p.limit[i]);
                                    return (
                                        <React.Fragment key={team}>
                                            <div className="pc-sec">{team} takımı{team === testUnit ? ' · test' : ''}</div>
                                            {personRows(rows)}
                                            {rows.length > 1 && (
                                                <div className="pc-row">
                                                    <div className="pc-lab"><div className="pc-nm"><span>{team} toplamı</span></div><div className="pc-meta">{rows.length} kişi</div></div>
                                                    {cal.sprints.map((_, i) => loadCell(null, i, load[i], cap[i], lim[i], `${team} toplamı`))}
                                                </div>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                                <div className="pc-sec">Toplam</div>
                                <div className="pc-row">
                                    <div className="pc-lab"><div className="pc-nm"><span>Ekip toplamı</span></div><div className="pc-meta">kaynak kullanımı</div></div>
                                    {cal.sprints.map((_, i) => loadCell(null, i, cal.team.load[i], cal.team.capacity[i], cal.team.limit[i], 'Ekip toplamı'))}
                                </div>
                            </div>
                        </div>
                    )}
                    <p className="m-0 text-[13px] m-text-3">
                        Kapasite: iş günü (bugünden) × katılım × odak %{Math.round((rules.focus ?? 0.85) * 100)}, izinler düşülür; %100 üstü fazla mesai, en yüksek yük %{rules.maxLoad ?? 100}.
                        {testUnit ? ` Test: sürümden sonraki hafta (pazartesi kurulumla) ${testUnit} ekibi, geliştirme eforunun %${Math.round((rules.testRatio ?? 0.2) * 100)}'si${rules.testProportional ? '' : ' (2 / 4 / 6 saat)'}; testteki (Testing / Resolved) işler yalnız test yükü sayılır.` : ''}
                        {' '}Bulgu: birimin bulgu sorumlusu{Object.keys(rules.fixers || {}).length ? ` (${Object.entries(rules.fixers || {}).map(([u, n]) => `${u}: ${n}`).join(', ')})` : ''}, yoksa işin sahibi; test kadar.
                    </p>
                    {canSaveRules && testUnit && (
                        <div className="flex flex-wrap items-center gap-2 text-[14px] m-text-2">
                            <label className="flex items-center gap-2">Test süresi = geliştirme ×
                                <input type="number" inputMode="numeric" min={0} max={100} className="m-input m-tabular !w-[80px]" value={ratioDraft} onChange={e => setRatioDraft(e.target.value)} aria-label="Test oranı (%)" />%
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" className="w-4 h-4" checked={!!rules.testProportional} onChange={e => onSaveRules!({ ...rules, testRatio: ratioValue, testProportional: e.target.checked || undefined })} />
                                orantılı (kademe yok)
                            </label>
                            <button type="button" className="m-btn m-btn-gray !min-h-[34px]" disabled={ratioValue === (rules.testRatio ?? 0.2)} onClick={() => onSaveRules!({ ...rules, testRatio: ratioValue })}>Oranı kaydet</button>
                        </div>
                    )}
                </section>

                <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
                    <section aria-label="Plan ve gerçekleşen" className="m-surface rounded-2xl p-4 flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-3 text-[12px] m-text-3">
                            <span className="text-[17px] font-semibold m-text">Plan / gerçekleşen</span>
                            <span><span className="pc-dot" style={{ background: 'var(--m-accent)' }} />Planlanan (sprint planına göre, iş sayısı)</span>
                            <span><span className="pc-dot" style={{ background: 'var(--m-ok)' }} />Tamamlanan</span>
                        </div>
                        {curve}
                    </section>
                    <section aria-label="Hafta özeti" className="m-surface rounded-2xl p-4 flex flex-col gap-2">
                        {cal.sprints[col] && (
                            <>
                                <div className="text-[17px] font-semibold m-text">H{col + 1} · Sprint {cal.sprints[col].version} · {dm(cal.sprints[col].start)} – {dm(cal.sprints[col].end)}</div>
                                <div className="text-[13px] m-text-3">Hafta başlığına dokunarak hafta değiştirin.</div>
                                <ul className="m-0 p-0 list-none flex flex-col gap-2">
                                    {summary.map(([b, s]) => (
                                        <li key={b} className="m-fill-2 rounded-xl px-3 py-2">
                                            <div className="text-[13px] font-semibold m-text">{b}</div>
                                            <div className="text-[13px] m-text-2">{s}</div>
                                        </li>
                                    ))}
                                </ul>
                            </>
                        )}
                    </section>
                </div>
            </div>

            {overloadOpen && cal.overloads.length > 0 && createPortal(
                <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" style={{ background: 'rgba(15,23,42,.35)' }}>
                    <div ref={overloadRef} role="alertdialog" aria-modal="true" aria-labelledby="pc-ov-title" className="m-surface rounded-2xl p-5 max-w-[560px] w-full flex flex-col gap-3 shadow-xl">
                        <div className="flex items-center gap-2">
                            <Icon name="alert" size={20} className="m-ink-warn" />
                            <h2 id="pc-ov-title" className="m-0 text-[18px] font-bold m-text">İş gücü eksik planlanmış haftalar</h2>
                        </div>
                        <p className="m-0 text-[14px] m-text-2">Bu haftalarda planlama, kişilerin en yüksek yükünün üstünde yapılmıştır (iş gücü eksik). Kayıtlar sprintlerinde bırakıldı; Ekip yoğunluğu tablosunda kırmızı hücreler.</p>
                        <ul className="m-0 p-0 list-none flex flex-col gap-1.5 max-h-[50vh] overflow-y-auto">
                            {cal.overloads.map(o => <li key={o.col} className="m-fill-2 rounded-xl px-3 py-2 text-[13.5px] m-text">{overloadText(o)}</li>)}
                        </ul>
                        <div className="flex justify-end"><button type="button" className="m-btn m-btn-primary" autoFocus onClick={() => setOverloadOpen(false)}>Tamam</button></div>
                    </div>
                </div>,
                (document.querySelector('.ui-modern') as HTMLElement | null) || document.body,
            )}

            {detail && (group || cellPerson) && createPortal(
                <div className="pc-drawer" role="dialog" aria-modal="false" aria-label={group ? group.key : cellPerson!.name} onClick={e => e.stopPropagation()}>
                    <div className="flex items-start gap-3 px-5 pt-4 pb-2">
                        <h2 className="m-0 flex-1 text-[20px] font-bold m-text">{group ? group.key : `${cellPerson!.name} · H${(detail as { col: number }).col + 1}`}</h2>
                        <button type="button" className="m-icon-btn" aria-label="Ayrıntıyı kapat" onClick={() => setDetail(null)}><Icon name="x" /></button>
                    </div>
                    <div className="px-5 pb-6 overflow-y-auto flex flex-col gap-4">
                        {group && (
                            <>
                                <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
                                    {([
                                        ['Öncelik', group.priority === undefined ? '—' : group.priority >= 11 ? 'Hata kaydı' : `Öncelik ${group.priority}`],
                                        ['Haftalar', `${sprintLabel(group.start, group.end)} · Sprint ${cal.sprints[group.start].version}${group.end > group.start ? `–${cal.sprints[group.end].version}` : ''}`],
                                        ['Sürüm', group.fits ? `${GUN[cal.sprints[group.end].end.getDay()]} ${dm(cal.sprints[group.end].end)}` : 'hedefe yetişmiyor'],
                                        ['İlerleme', `${pct(group.now)} bugün`],
                                        ['Kalan iş', `${num(group.remaining)} gün`],
                                        ['Kişiler', group.people.join(', ')],
                                    ] as [string, string][]).map(([a, b]) => (
                                        <div key={a} className="m-fill-2 rounded-xl px-3 py-2 text-[12px] m-text-3">{a}<b className="block text-[14px] m-text">{b}</b></div>
                                    ))}
                                </div>
                                {editing && (
                                    <div className="m-tone-accent rounded-xl px-3 py-2 flex flex-wrap items-center gap-2">
                                        <span className="flex-1 text-[13px] font-semibold">Tüm işleri kaydır</span>
                                        <button type="button" className="m-btn m-btn-gray" onClick={() => shift(group.key, -1)}>◀ Bir sprint öne</button>
                                        <button type="button" className="m-btn m-btn-gray" onClick={() => shift(group.key, 1)}>Bir sprint sonraya ▶</button>
                                    </div>
                                )}
                                <div>
                                    <div className="text-[13px] font-semibold m-text">Sprint sonunda planlanan ilerleme</div>
                                    <div className="pc-spark mt-6" aria-hidden="true">
                                        {group.planned.map((v, i) => <div key={i} style={{ height: Math.max(2, v * 46), opacity: cal.sprints[i].kind === 'dev' ? 1 : 0.45 }}>{(N <= 8 || i <= Math.max(cal.targetIndex, group.end)) && <span>{pct(v)}</span>}</div>)}
                                    </div>
                                    <div className="flex gap-1 text-[10.5px] m-text-3">{cal.sprints.map((s, i) => <span key={s.version} className="flex-1 text-center">H{i + 1}</span>)}</div>
                                </div>
                                <ul className="m-0 p-0 list-none flex flex-col gap-2">
                                    {group.items.map(it => {
                                        const t = it.task;
                                        const orig = project.tasks.find(x => x.id === t.id) || t;
                                        return (
                                            <li key={t.id} className="m-fill-2 rounded-xl px-3 py-2 flex flex-col gap-1.5">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <TaskKeyButton task={orig} onOpen={() => onViewTask(orig)} />
                                                    <span className="flex-1 min-w-0 text-[14px] m-text truncate" title={t.name}>{t.name}</span>
                                                </div>
                                                {editing ? (
                                                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                                                        <label className="flex items-center gap-1 m-text-2">Sprint
                                                            <select className="m-input min-h-[32px] py-0" value={t.version || 0} onChange={e => setTaskEdit(t, { version: Number(e.target.value) })}>
                                                                {(t.version || 0) < cal.sprints[0].version && <option value={t.version || 0}>Sprint {t.version} (geçmiş)</option>}
                                                                {cal.sprints.map((s, i) => <option key={s.version} value={s.version}>H{i + 1} · Sprint {s.version} ({dm(s.start)})</option>)}
                                                                <option value={0}>Havuz (takvimden çıkar)</option>
                                                            </select>
                                                        </label>
                                                        <label className="flex items-center gap-1 m-text-2">Süre
                                                            <select className="m-input min-h-[32px] py-0" value={taskWindow(project.tasks.find(x => x.id === t.id) || t, edits).end - taskWindow(project.tasks.find(x => x.id === t.id) || t, edits).start + 1}
                                                                onChange={e => { const o = project.tasks.find(x => x.id === t.id) || t; const w = taskWindow(o, edits); taskEdit(t.id, 'end', w.start + Number(e.target.value) - 1 - w.end); }}>
                                                                {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n} sprint</option>)}
                                                            </select>
                                                        </label>
                                                        <label className="flex items-center gap-1 m-text-2">Sorumlu
                                                            <select className="m-input min-h-[32px] py-0" value={t.resourceName || ''} onChange={e => setTaskEdit(t, { resourceName: e.target.value })}>
                                                                {!team.includes(t.resourceName) && <option value={t.resourceName || ''}>{t.resourceName || 'Atanmamış'}</option>}
                                                                {team.map(n => <option key={n} value={n}>{n}</option>)}
                                                            </select>
                                                        </label>
                                                        <span className="m-text-3">{num(it.remaining)} g · {pct(it.progress)}</span>
                                                    </div>
                                                ) : (
                                                    <div className="text-[12px] m-text-3">
                                                        {originOf(t, it.testing) && <span className="m-text-2">{originOf(t, it.testing)} · </span>}
                                                        {t.resourceName || 'Atanmamış'} · {sprintLabel(it.start, it.end)} · {it.testing ? 'testte' : `${num(it.remaining)} g kalan`} · {pct(it.progress)}{t.jiraStatus ? ` · ${t.jiraStatus}` : ''}
                                                        {it.overdue && <span className="m-ink-bad font-semibold"> · geçmiş sprintte kaldı (Sprint {t.version})</span>}
                                                    </div>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            </>
                        )}
                        {cellPerson && detail.kind === 'cell' && (() => {
                            const i = detail.col, p = cellPerson;
                            return (
                                <>
                                    <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))' }}>
                                        {([
                                            ['Yük', `${num(used(p, i))} / ${num(p.capacity[i])} gün`],
                                            ['En yüksek', `${num(p.limit[i])} gün`],
                                            ['Hafta', `${dm(cal.sprints[i].start)} – ${dm(cal.sprints[i].end)}`],
                                            ['Geliştirme · test · bulgu', `${num(p.load.dev[i])} · ${num(p.load.test[i])} · ${num(p.load.fix[i])}`],
                                        ] as [string, string][]).map(([a, b]) => (
                                            <div key={a} className="m-fill-2 rounded-xl px-3 py-2 text-[12px] m-text-3">{a}<b className="block text-[14px] m-text">{b}</b></div>
                                        ))}
                                    </div>
                                    <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
                                        {p.cells[i].map(c => {
                                            const t = project.tasks.find(x => x.id === c.taskId) || taskById.get(c.taskId);
                                            return (
                                                <li key={`${c.taskId}-${c.kind}`} className="flex items-center gap-2 text-[14px] m-text">
                                                    {t && <TaskKeyButton task={t} onOpen={() => onViewTask(t)} />}
                                                    <span className="flex-1 min-w-0 flex flex-col">
                                                        <span className="truncate" title={t?.name}>{t?.name || c.taskId}</span>
                                                        {t && originOf(t) && <span className="text-[12px] m-text-3 truncate">{originOf(t)}</span>}
                                                    </span>
                                                    <span className="text-[12px] m-text-3 whitespace-nowrap">{KIND[c.kind]} · {num(c.days)} g</span>
                                                </li>
                                            );
                                        })}
                                        {!p.cells[i].length && <li className="text-[14px] m-text-3">Bu hafta iş yok.</li>}
                                    </ul>
                                </>
                            );
                        })()}
                    </div>
                </div>,
                (document.querySelector('.ui-modern') as HTMLElement | null) || document.body,
            )}
        </Sheet>
    );
};

export default ProjectCalendarSheet;
