import React, { useEffect, useMemo, useState } from 'react';
import { Project, Task } from '../../../types';
import { toIsoDay } from '../../../utils/calendarRange';
import { fetchIntegrationHealth, fetchJiraSyncPage, JiraIssueRecord } from '../../../utils/integrations';
import { jiraSettingsOf } from '../../../utils/planning/jiraProjectSettings';
import { RcWeek } from '../../../utils/planning/rcWeeks';
import { buildCheckup, CheckupIssue, CheckupResult, checkupStatus, checkupWeeks } from '../../../utils/weeklyCheckup';
import { Icon } from '../icons';
import JiraKeyLink from '../JiraKeyLink';
import TaskKeyButton from '../TaskKeyButton';
import { projectJiraKey } from '../useJiraTimesheet';
import { rowSep, Sheet } from '../ui';

/** Bir RC etiketinin bütün Jira kayıtları (kapalılar dahil) */
const fetchRcIssues = async (projectKey: string, label: string, authMode: Awaited<ReturnType<typeof fetchIntegrationHealth>>['authMode'], signal: AbortSignal): Promise<JiraIssueRecord[]> => {
    const out: JiraIssueRecord[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 20; page++) {
        const r = await fetchJiraSyncPage({ source: { projectKey, labels: [label] }, cursor, openOnly: false }, authMode, signal);
        out.push(...r.issues);
        if (!r.next) break;
        cursor = r.next;
    }
    return out;
};

type State =
    | { status: 'loading' }
    | { status: 'error'; error: string }
    | { status: 'ready'; report: CheckupResult; current?: { rc: RcWeek; total: number; open: number } };

const fmtDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const fmtRange = (r: { start: string; end: string }) => `${fmtDay(r.start)} – ${fmtDay(r.end)}`;

/** Jira anahtarı projede bir göreve karşılık geliyorsa görev düğmesi, değilse Jira bağlantısı (AGENTS.md) */
const IssueKey: React.FC<{ issue: CheckupIssue; task?: Task; onViewTask: (t: Task) => void }> = ({ issue, task, onViewTask }) =>
    task ? <TaskKeyButton task={task} onOpen={() => onViewTask(task)} />
        : <JiraKeyLink issueKey={issue.key} className="text-[13px] font-semibold m-tabular whitespace-nowrap" />;

const LIMIT = 8;

const IssueList: React.FC<{ title: string; empty: string; issues: CheckupIssue[]; detail: (i: CheckupIssue) => string; taskOf: (key: string) => Task | undefined; onViewTask: (t: Task) => void }> = ({ title, empty, issues, detail, taskOf, onViewTask }) => {
    const [all, setAll] = useState(false);
    const shown = all ? issues : issues.slice(0, LIMIT);
    return (
        <section className="flex flex-col gap-1.5" aria-label={title}>
            <h3 className="m-0 text-[15px] font-semibold m-text">{title} <span className="m-text-3 font-normal m-tabular">{issues.length}</span></h3>
            {issues.length === 0 ? <p className="m-0 text-[14px] m-text-3">{empty}</p> : (
                <div className="flex flex-col">
                    {shown.map((i, n) => {
                        const sep = rowSep(n);
                        return (
                            <div key={i.key} className={`flex items-center gap-2.5 py-1.5 ${sep.className}`} style={sep.style}>
                                <IssueKey issue={i} task={taskOf(i.key)} onViewTask={onViewTask} />
                                <span className="flex-1 min-w-0 truncate text-[14px] m-text" title={i.summary}>{i.summary}</span>
                                <span className="flex-none text-[13px] m-text-3 text-right max-w-[40%] truncate">{detail(i)}</span>
                            </div>
                        );
                    })}
                    {issues.length > LIMIT && (
                        <button type="button" className="m-btn m-btn-plain self-start !min-h-[32px] text-[13px]" onClick={() => setAll(v => !v)}>
                            {all ? 'Daha az göster' : `${issues.length - LIMIT} kayıt daha`}
                        </button>
                    )}
                </div>
            )}
        </section>
    );
};

const Stat: React.FC<{ label: string; value: number; hint?: string }> = ({ label, value, hint }) => (
    <div className="rounded-xl m-fill-2 px-3 py-2.5 flex flex-col">
        <span className="text-[13px] m-text-3">{label}</span>
        <span className="text-[26px] leading-tight font-bold m-text m-tabular">{value}</span>
        {hint && <span className="text-[12px] m-text-3">{hint}</span>}
    </div>
);

/**
 * Pazartesi check-up'ı: geçen haftanın RC planı Jira'dan okunur; neler oldu
 * (kapananlar, plan dışı yeni kayıtlar), neredeyiz (ilerleme, açık kalanlar).
 * Hesap: utils/weeklyCheckup.ts.
 */
const WeeklyCheckupSheet: React.FC<{ project: Project; onClose: () => void; onViewTask: (t: Task) => void; onOpenSettings?: () => void; now?: Date }> = ({ project, onClose, onViewTask, onOpenSettings, now }) => {
    const today = useMemo(() => now ?? new Date(), [now]);
    const plan = useMemo(() => checkupWeeks(project, today), [project, today]);
    const jiraKey = jiraSettingsOf(project).projectKey || projectJiraKey(project);
    const [state, setState] = useState<State>({ status: 'loading' });
    const [refresh, setRefresh] = useState(0);

    useEffect(() => {
        if (!plan.rc || !jiraKey) return;
        const ctrl = new AbortController();
        setState({ status: 'loading' });
        void (async () => {
            try {
                const health = await fetchIntegrationHealth(ctrl.signal);
                if (!health.jira) throw new Error('Jira bağlantısı yapılandırılmadı.');
                const records = await fetchRcIssues(jiraKey, plan.rc!.name, health.authMode, ctrl.signal);
                const report = buildCheckup(records, plan.rc!, plan.week);
                let current: { rc: RcWeek; total: number; open: number } | undefined;
                if (plan.current) {
                    const next = await fetchRcIssues(jiraKey, plan.current.name, health.authMode, ctrl.signal);
                    current = { rc: plan.current, total: next.length, open: next.filter(r => r.statusCategory !== 'done').length };
                }
                if (!ctrl.signal.aborted) setState({ status: 'ready', report, current });
            } catch (e) {
                if ((e as Error)?.name !== 'AbortError') setState({ status: 'error', error: (e as Error).message });
            }
        })();
        return () => ctrl.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [jiraKey, plan.rc?.name, plan.current?.name, plan.week.end, refresh]);

    const tasksByKey = useMemo(() => new Map(project.tasks.filter(t => t.jiraId).map(t => [t.jiraId!.trim().toUpperCase(), t])), [project.tasks]);
    const taskOf = (key: string) => tasksByKey.get(key);

    const subtitle = plan.rc ? `${project.name} · ${plan.rc.name} · geçen hafta ${fmtRange(plan.week)}` : project.name;
    const r = state.status === 'ready' ? state.report : undefined;
    const pct = r && r.total ? Math.round((r.done / r.total) * 100) : 0;

    return (
        <Sheet wide title="Haftalık check-up" subtitle={subtitle} onClose={onClose}
            headerAction={plan.rc && jiraKey ? <button type="button" className="m-icon-btn" aria-label="Jira'dan yenile" title="Jira'dan yenile" disabled={state.status === 'loading'} onClick={() => setRefresh(n => n + 1)}><Icon name="refresh" /></button> : undefined}>
            {!plan.rc && <p className="m-0 text-[14px] m-text-3">Bu projede adlı sprint (RC1, RC2 …) yok. Check-up, sprint adıyla etiketlenen Jira kayıtlarını okur; sprintleri Planlama › RC planı'ndan ya da Zaman çizelgesi › Planı düzenle › sprint başlığındaki ⋯ › Yeniden adlandır ile adlandırın.</p>}
            {plan.rc && !jiraKey && (
                <p className="m-0 text-[14px] m-text-3">Projenin Jira anahtarı yok.{onOpenSettings && <> <button type="button" className="m-btn m-btn-plain !min-h-[32px] !px-1" onClick={onOpenSettings}>Ayarlar › Jira</button> sekmesinden ekleyin.</>}</p>
            )}
            {plan.rc && jiraKey && state.status === 'loading' && <p className="m-0 text-[14px] m-text-3" role="status">Jira'dan {plan.rc.name} kayıtları okunuyor…</p>}
            {state.status === 'error' && <div role="alert" className="rounded-xl m-tone-bad px-3 py-2 text-[14px]">Jira'dan okunamadı: {state.error}</div>}
            {r && <>
                <p className="m-0 text-[16px] font-semibold m-text leading-snug">{checkupStatus(r)}</p>
                {r.total > 0 && <>
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between text-[13px] m-text-3">
                            <span>{r.rc} · {fmtRange(r.rcRange)}</span>
                            <span className="m-tabular">{r.done} / {r.total} kapandı</span>
                        </div>
                        <div className="h-2 rounded-full m-fill-2 overflow-hidden" role="meter" aria-valuemin={0} aria-valuemax={r.total} aria-valuenow={r.done} aria-label={`${r.rc} ilerlemesi: ${r.total} kaydın ${r.done} tanesi kapandı`}>
                            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--m-accent)' }} />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <Stat label="Planlı" value={r.planned} hint={`${fmtDay(r.rcRange.start)} öncesi`} />
                        <Stat label="Kapanan" value={r.closedLastWeek.length} hint="geçen hafta" />
                        <Stat label="Plan dışı yeni" value={r.unplanned.length} hint={`${r.rc} etiketiyle`} />
                        <Stat label={r.rcEnded ? 'Devreden' : 'Açık'} value={r.total - r.done} hint={`toplam ${r.total} kayıttan`} />
                    </div>
                    <IssueList title="Geçen hafta kapananlar" empty="Geçen hafta kapanan kayıt yok." issues={r.closedLastWeek}
                        detail={i => i.assignee || ''} taskOf={taskOf} onViewTask={onViewTask} />
                    <IssueList title="Plan dışı yeni kayıtlar" empty={`${r.rc} başladıktan sonra açılan kayıt yok.`} issues={r.unplanned}
                        detail={i => [i.status, i.created && fmtDay(i.created)].filter(Boolean).join(' · ')} taskOf={taskOf} onViewTask={onViewTask} />
                    <IssueList title={r.rcEnded ? 'Devreden kayıtlar' : 'Açık kayıtlar'} empty="Açık kayıt yok." issues={r.open}
                        detail={i => [i.status, i.assignee].filter(Boolean).join(' · ')} taskOf={taskOf} onViewTask={onViewTask} />
                </>}
                {state.status === 'ready' && state.current && (
                    <p className="m-0 text-[14px] m-text-2 rounded-xl m-fill-2 px-3 py-2">
                        <b>Bu hafta {state.current.rc.name}</b> ({fmtRange({ start: toIsoDay(state.current.rc.start), end: toIsoDay(state.current.rc.end) })}): {state.current.total} kayıt planlı, {state.current.open} kayıt açık.
                    </p>
                )}
            </>}
        </Sheet>
    );
};

export default WeeklyCheckupSheet;
