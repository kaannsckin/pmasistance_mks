import React, { useEffect, useMemo, useState } from 'react';
import type { Project, Task, WorkspaceData } from '../../../types';
import { buildGibModel, GibModel } from '../../../utils/export/gibAralik/model';
import { takeCalendarSnapshot } from '../../../utils/export/gibAralik/calendar';
import { fetchIntegrationHealth, fetchJiraSyncPage, JiraIssueRecord, JiraSyncSource } from '../../../utils/integrations';
import { jiraSettingsOf } from '../../../utils/planning/jiraProjectSettings';
import { buildWeekTransition, rcSpan, TransitionItem, TransitionRecord, transitionWeeks, WeekTransition } from '../../../utils/planning/rcWeekTransition';
import { Icon } from '../icons';
import JiraKeyLink from '../JiraKeyLink';
import TaskKeyButton from '../TaskKeyButton';
import { rowSep, Sheet } from '../ui';

/**
 * RC planı · hafta geçişi: geçen haftanın planı Jira'nın güncel hâliyle
 * karşılaştırılır (RC etiketleri, Closed / Testing / Resolved), test filtresindeki
 * yeni kayıtlar eklenir; "Haftayı geçir" ile sonuç projeye uygulanır ve
 * haftalık takvim bu haftaya geçer. Hesap: utils/planning/rcWeekTransition.ts.
 */

type Health = Awaited<ReturnType<typeof fetchIntegrationHealth>>;
const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{1,19}-\d{1,9}$/;
const KEYS_PER_CALL = 100;

const readSource = async (source: JiraSyncSource, authMode: Health['authMode'], signal: AbortSignal): Promise<JiraIssueRecord[]> => {
    const out: JiraIssueRecord[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 50; page++) {
        const r = await fetchJiraSyncPage({ source, cursor, openOnly: false }, authMode, signal);
        out.push(...r.issues);
        if (!r.next) break;
        cursor = r.next;
    }
    return out;
};

const readKeys = async (keys: string[], authMode: Health['authMode'], signal: AbortSignal): Promise<{ issues: JiraIssueRecord[]; missing: string[] }> => {
    const issues: JiraIssueRecord[] = [], missing: string[] = [];
    for (let i = 0; i < keys.length; i += KEYS_PER_CALL) {
        const r = await fetchJiraSyncPage({ keys: keys.slice(i, i + KEYS_PER_CALL) }, authMode, signal);
        issues.push(...r.issues); missing.push(...r.missing);
    }
    return { issues, missing };
};

type State =
    | { status: 'loading'; text: string }
    | { status: 'error'; error: string }
    | { status: 'ready'; result: WeekTransition; planRead: number; filterRead: number };

const fmtDay = (iso?: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : '');
const LIMIT = 8;

interface ListProps<T extends { key: string }> {
    title: string;
    hint?: string;
    rows: T[];
    detail: (r: T) => string;
    keyOf: (r: T) => React.ReactNode;
    tone?: 'ok' | 'warn' | 'bad';
}
function RowList<T extends { key: string; summary: string }>({ title, hint, rows, detail, keyOf, tone }: ListProps<T>) {
    const [all, setAll] = useState(false);
    if (!rows.length) return null;
    const shown = all ? rows : rows.slice(0, LIMIT);
    const ink = tone === 'ok' ? 'm-ink-ok' : tone === 'warn' ? 'm-ink-warn' : tone === 'bad' ? 'm-ink-bad' : 'm-text';
    return (
        <section className="flex flex-col gap-1.5" aria-label={title}>
            <h3 className={`m-0 text-[15px] font-semibold ${ink}`}>{title} <span className="m-text-3 font-normal m-tabular">{rows.length}</span></h3>
            {hint && <p className="m-0 text-[13px] m-text-3">{hint}</p>}
            <div className="flex flex-col">
                {shown.map((r, n) => {
                    const sep = rowSep(n);
                    return (
                        <div key={r.key} className={`flex items-center gap-2.5 py-1.5 ${sep.className}`} style={sep.style}>
                            {keyOf(r)}
                            <span className="flex-1 min-w-0 truncate text-[14px] m-text" title={r.summary}>{r.summary}</span>
                            <span className="flex-none text-[13px] m-text-3 text-right max-w-[45%] truncate" title={detail(r)}>{detail(r)}</span>
                        </div>
                    );
                })}
                {rows.length > LIMIT && (
                    <button type="button" className="m-btn m-btn-plain self-start !min-h-[32px] text-[13px]" onClick={() => setAll(v => !v)}>
                        {all ? 'Daha az göster' : `${rows.length - LIMIT} kayıt daha`}
                    </button>
                )}
            </div>
        </section>
    );
}

const Stat: React.FC<{ label: string; value: number; hint: string }> = ({ label, value, hint }) => (
    <div className="rounded-xl m-fill-2 px-3 py-2.5 flex flex-col">
        <span className="text-[13px] m-text-3">{label}</span>
        <span className="text-[24px] leading-tight font-bold m-text m-tabular">{value}</span>
        <span className="text-[12px] m-text-3">{hint}</span>
    </div>
);

interface Props {
    project: Project;
    workspace: Pick<WorkspaceData, 'people' | 'leaves'>;
    model: GibModel;
    me?: string;
    onApply: (project: Project, label: string) => void;
    onViewTask: (task: Task) => void;
    onOpenSettings?: () => void;
    onClose: () => void;
}

const RcWeekTransitionSheet: React.FC<Props> = ({ project, workspace, model, me, onApply, onViewTask, onOpenSettings, onClose }) => {
    const weeks = transitionWeeks(model);
    const filter = jiraSettingsOf(project).sync.rcPlanFilter;
    const [state, setState] = useState<State>({ status: 'loading', text: 'Jira bağlantısı denetleniyor…' });
    const [refresh, setRefresh] = useState(0);
    const tasksById = useMemo(() => new Map(project.tasks.map(t => [t.id, t] as const)), [project.tasks]);
    const tasksByKey = useMemo(() => new Map(project.tasks.filter(t => t.jiraId).map(t => [t.jiraId!.trim().toUpperCase(), t] as const)), [project.tasks]);

    useEffect(() => {
        if (!weeks) return;
        const ctrl = new AbortController();
        setState({ status: 'loading', text: 'Jira bağlantısı denetleniyor…' });
        void (async () => {
            try {
                const health = await fetchIntegrationHealth(ctrl.signal);
                if (!health.jira) throw new Error('Jira bağlantısı yapılandırılmadı.');
                let filterRecords: JiraIssueRecord[] = [];
                if (filter) {
                    setState({ status: 'loading', text: `Test filtresi (${filter.name || `#${filter.id}`}) okunuyor…` });
                    filterRecords = await readSource({ filterId: filter.id }, health.authMode, ctrl.signal);
                }
                const inFilter = new Set(filterRecords.map(r => r.key.toUpperCase()));
                const keys = [...new Set<string>(model.tasks.map(t => t.key.toUpperCase()).filter(k => KEY_RE.test(k) && !inFilter.has(k)))];
                setState({ status: 'loading', text: `Plandaki ${keys.length + inFilter.size} kaydın Jira'daki hâli okunuyor…` });
                const read = await readKeys(keys, health.authMode, ctrl.signal);
                // Geçen haftanın takvimi geçişten önceki hâliyle saklanır
                const prevMonday = model.weeks[model.W.indexOf(weeks.from)].mon;
                const prev = buildGibModel(project, { today: prevMonday, people: workspace.people, leaves: workspace.leaves || [] });
                const now = new Date();
                const snapshot = takeCalendarSnapshot(prev, { id: `rcs-${now.getTime().toString(36)}`, now, by: me, note: `Hafta geçişinden önce (${weeks.from} → ${weeks.to})` });
                const result = buildWeekTransition({
                    project, model, records: read.issues, filterRecords, filterName: filter?.name, missing: read.missing, now, by: me, snapshot,
                });
                if (!ctrl.signal.aborted) setState({ status: 'ready', result, planRead: read.issues.length + model.tasks.filter(t => inFilter.has(t.key.toUpperCase())).length, filterRead: filterRecords.length });
            } catch (e) {
                if ((e as Error)?.name !== 'AbortError') setState({ status: 'error', error: e instanceof Error ? e.message : String(e) });
            }
        })();
        return () => ctrl.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refresh, filter?.id]);

    const itemKey = (i: TransitionItem) => {
        const t = tasksById.get(i.taskId);
        return t ? <TaskKeyButton task={t} onOpen={() => onViewTask(t)} /> : <JiraKeyLink issueKey={i.key} className="text-[13px] font-semibold m-tabular whitespace-nowrap" />;
    };
    const recordKey = (r: TransitionRecord) => {
        const t = tasksByKey.get(r.key);
        return t ? <TaskKeyButton task={t} onOpen={() => onViewTask(t)} /> : <JiraKeyLink issueKey={r.key} className="text-[13px] font-semibold m-tabular whitespace-nowrap" />;
    };
    const who = (s: string) => s || 'atanmamış';

    const r = state.status === 'ready' ? state.result : undefined;
    const apply = () => {
        if (!r) return;
        onApply(r.project, `Hafta geçişi: ${r.from} → ${r.to} (Jira)`);
        onClose();
    };

    return (
        <Sheet xl title={weeks ? `Haftayı geçir · ${weeks.from} → ${weeks.to}` : 'Haftayı geçir'} subtitle={`${project.name} · geçen haftanın planı Jira'dan okunur`} onClose={onClose}
            headerAction={weeks ? <button type="button" className="m-icon-btn" aria-label="Jira'dan yeniden oku" title="Jira'dan yeniden oku" disabled={state.status === 'loading'} onClick={() => setRefresh(n => n + 1)}><Icon name="refresh" /></button> : undefined}
            footer={weeks && (
                <div className="flex flex-wrap items-center justify-end gap-2 w-full">
                    <span className="mr-auto text-[13px] m-text-3">Uygulanınca geçen haftanın takvimi anlık görüntü olarak saklanır; plan kilidi korunur.</span>
                    <button type="button" className="m-btn m-btn-gray" onClick={onClose}>Vazgeç</button>
                    <button type="button" className="m-btn m-btn-primary" disabled={!r} onClick={apply}><Icon name="calendar" size={18} />Haftayı geçir</button>
                </div>
            )}>
            {!weeks && <p className="m-0 text-[14px] m-text-3">Bu hafta RC takviminin ilk haftası; geçilecek önceki hafta yok.</p>}
            {weeks && !filter && (
                <div role="status" className="rounded-xl m-tone-warn px-3 py-2 text-[14px]">
                    Testler ve yeni kayıtlar için filtre seçilmedi; yalnız plandaki kayıtlar okunur.
                    {onOpenSettings && <> <button type="button" className="m-btn m-btn-plain !min-h-[32px] !px-1" onClick={() => { onClose(); onOpenSettings(); }}>Ayarlar › Jira</button> › RC planı filtresini seçin (ör. gib_test_aralık).</>}
                </div>
            )}
            {state.status === 'loading' && weeks && <p className="m-0 text-[14px] m-text-3" role="status">{state.text}</p>}
            {state.status === 'error' && <div role="alert" className="rounded-xl m-tone-bad px-3 py-2 text-[14px]">Jira'dan okunamadı: {state.error}</div>}
            {r && state.status === 'ready' && <>
                <p className="m-0 text-[15px] m-text leading-snug">
                    {r.from} planındaki {state.planRead} kayıt{filter ? ` ve ${filter.name || `#${filter.id}`} filtresindeki ${state.filterRead} kayıt` : ''} Jira'dan okundu.
                    {' '}{r.closed.length} iş kapandı, {r.testing.length} iş testte, {r.spilled.length + r.stale.length} iş {r.to} haftasına devrediyor{r.added.length ? `, ${r.added.length} yeni kayıt plana ekleniyor` : ''}.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <Stat label="Tamamlandı" value={r.closed.length} hint="Jira'da Closed" />
                    <Stat label="Testte" value={r.testing.length + r.resolved.length} hint={`Testing ${r.testing.length} · Resolved ${r.resolved.length}`} />
                    <Stat label={`${r.to}'e devreden`} value={r.spilled.length + r.stale.length} hint={`sarkan ${r.spilled.length} · etiketi aynı ${r.stale.length}`} />
                    <Stat label="Planı değişen" value={r.replanned.length + r.removed.length} hint={`RC değişti ${r.replanned.length} · çıkarıldı ${r.removed.length}`} />
                </div>

                <RowList title="Tamamlananlar (Closed)" tone="ok" rows={r.closed} keyOf={itemKey} detail={i => `${who(i.assignee)} · ${rcSpan(i.newStartRc, i.newRc)}`} />
                <RowList title="Test sürüyor (Testing)" rows={r.testing} keyOf={itemKey} detail={i => `${who(i.assignee)} · ${rcSpan(i.newStartRc, i.newRc)}`} />
                <RowList title="Geliştirme bitti, test bekliyor (Resolved)" rows={r.resolved} keyOf={itemKey} detail={i => `${who(i.assignee)} · ${rcSpan(i.newStartRc, i.newRc)}`} />
                <RowList title={`${r.from}'te başlayıp sarkanlar`} tone="warn" hint={`Jira'da ${r.from} etiketi duruyor, yanına sonraki RC ya da başka bir etiket eklendi.`} rows={r.spilled} keyOf={itemKey}
                    detail={i => `${rcSpan(i.planStartRc, i.planRc)} → ${rcSpan(i.newStartRc, i.newRc)}${i.addedLabels.length && !i.jiraRcs.includes(i.newRc || '') ? ` · yeni etiket: ${i.addedLabels.join(', ')}` : ''} · ${i.status}`} />
                <RowList title="Planı değişenler" tone="warn" hint="Jira'da RC etiketi değiştirildi (ör. RC3 yerine RC4)." rows={r.replanned} keyOf={itemKey}
                    detail={i => `${i.planRc ? rcSpan(i.planStartRc, i.planRc) : 'plan dışı'} → ${rcSpan(i.newStartRc, i.newRc)} · ${i.status}`} />
                <RowList title={`Açık kalan, etiketi güncellenmemiş (${r.to}'e devreder)`} tone="bad" hint={`Jira'da yalnız ${r.from} (ya da önceki) RC etiketi var; kayıt kapanmadı.`} rows={r.stale} keyOf={itemKey}
                    detail={i => `${who(i.assignee)} · ${rcSpan(i.planStartRc, i.planRc)} · ${i.status}`} />
                <RowList title="RC etiketi kaldırılanlar (Havuz'a)" tone="warn" rows={r.removed} keyOf={itemKey} detail={i => `${rcSpan(i.planStartRc, i.planRc)} → Havuz · ${i.status}`} />
                <RowList title="Yeni kayıtlar (test filtresinden)" hint="Planda olmayan kayıtlar plana eklenir; RC etiketi yoksa Havuz'da durur." rows={r.added} keyOf={recordKey}
                    detail={x => [x.status, x.rc || 'RC yok', x.created && `açıldı ${fmtDay(x.created)}`, who(x.assignee)].filter(Boolean).join(' · ')} />
                {filter && (r.tests.testing.length + r.tests.closed.length + r.tests.resolved.length + r.tests.open.length > 0) && (
                    <section className="flex flex-col gap-2" aria-label="Test filtresindeki plan kayıtları">
                        <h3 className="m-0 text-[15px] font-semibold m-text">Testler ({filter.name || `#${filter.id}`})</h3>
                        <p className="m-0 text-[14px] m-text-2">Test sürüyor {r.tests.testing.length} · tamamlandı (Closed) {r.tests.closed.length} · test bekliyor (Resolved) {r.tests.resolved.length} · geliştirmede {r.tests.open.length}</p>
                        <RowList title="Test sürüyor" rows={r.tests.testing} keyOf={recordKey} detail={x => `${x.rc || 'RC yok'} · ${who(x.assignee)}`} />
                        <RowList title="Test bekliyor" rows={r.tests.resolved} keyOf={recordKey} detail={x => `${x.rc || 'RC yok'} · ${who(x.assignee)}`} />
                    </section>
                )}
                {r.missing.length > 0 && <p className="m-0 text-[13px] m-ink-warn">Jira'da bulunamayan plan kayıtları (silinmiş ya da taşınmış): {r.missing.join(', ')}</p>}
            </>}
        </Sheet>
    );
};

export default RcWeekTransitionSheet;
