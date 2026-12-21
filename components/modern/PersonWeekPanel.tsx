import React, { useMemo } from 'react';
import { Task, WorkspaceData } from '../../types';
import { MONTHS_TR } from '../../utils/allocations';
import { monthLeaveAA } from '../../utils/availability';
import { collectPersonWork, hoursToAA, personMonthWeeks, RemotePersonWorklogs, WORK_BRANCH_LABEL, WorkGroup } from '../../utils/personWorklog';
import { canEditProjectContent, Identity } from '../../utils/rbac';
import { Icon } from './icons';
import JiraKeyLink from './JiraKeyLink';
import JiraUpdateButton from './JiraUpdateButton';
import TaskKeyButton from './TaskKeyButton';

/**
 * Takvim hücresinin ayrıntısı: kişinin o aydaki haftalık işi. Hafta başına
 * Jira worklog saatleri kayıt bazında, kapasite ve tarihli izin günleri.
 * Projede karşılığı olan kayıt görev kodu düğmesiyle (görev ayrıntısı),
 * olmayan Jira bağlantılı etiketle; yetki dışı iş kırılımsız tek satırdır.
 */

const fmt = (v: number, d = 1): string => (Math.abs(v) < 0.05 ? '0' : (Math.round(v * 10 ** d) / 10 ** d).toString().replace('.', ','));
const day = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const span = (a: string, b: string) => (a === b ? day(a) : `${Number(a.slice(8, 10))}–${day(b)}`);

const BRANCH_TONE: Record<WorkGroup['branch'], string> = {
    mine: 'var(--m-series-1)',
    dept: 'var(--m-series-2)',
    other: 'var(--m-ok)',
    external: 'var(--m-warn)',
    hidden: 'var(--m-hold)',
};

interface Props {
    workspace: WorkspaceData;
    identity: Identity;
    personId: string;
    year: number;
    month: number; // 1-12
    remote?: RemotePersonWorklogs;
    /** Kişinin yılını Jira'dan (bütün projeler) çeker; sonuç özetini döner */
    onLoad?: () => Promise<string>;
    onOpenTask?: (projectId: string, taskId: string) => void;
    onMonthChange: (month: number) => void;
    onClose: () => void;
}

const PersonWeekPanel: React.FC<Props> = ({ workspace, identity, personId, year, month, remote, onLoad, onOpenTask, onMonthChange, onClose }) => {
    const person = workspace.people.find(p => p.id === personId);
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const to = `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
    const items = useMemo(
        () => collectPersonWork(workspace, identity, [personId], from, to, remote, projectId => canEditProjectContent(workspace, identity, projectId)),
        [workspace, identity, personId, from, to, remote],
    );
    const weeks = useMemo(() => (person ? personMonthWeeks(items, workspace.leaves || [], person, year, month) : []), [items, workspace.leaves, person, year, month]);
    if (!person) return null;

    const name = `${person.firstName} ${person.lastName}`.trim();
    const hours = weeks.reduce((s, w) => s + w.hours, 0);
    const capacity = weeks.reduce((s, w) => s + w.capacityHours, 0);
    const leaveAA = monthLeaveAA(workspace.leaves || [], personId, year, month);
    const datedLeave = weeks.reduce((s, w) => s + w.leaveDays, 0);
    const loaded = !!remote?.personIds.includes(personId);
    const branches = (['mine', 'dept', 'other', 'external', 'hidden'] as const)
        .map(b => ({ b, h: items.filter(i => i.branch === b).reduce((s, i) => s + i.hours, 0) }))
        .filter(x => x.h > 0);
    const projectName = (id?: string) => workspace.projects.find(p => p.id === id)?.name || 'Proje';
    const tasksById = new Map<string, Task>(workspace.projects.flatMap(p => p.tasks.map(t => [t.id, t] as [string, Task])));

    const groupRow = (g: WorkGroup) => {
        const task = g.taskId ? tasksById.get(g.taskId) : undefined;
        return (
            <li key={g.key} className="flex items-center gap-2.5 min-h-[40px]">
                <span aria-hidden="true" className="w-1.5 self-stretch rounded-full flex-none" style={{ background: BRANCH_TONE[g.branch] }}></span>
                {g.branch === 'hidden' ? (
                    <span className="flex-1 min-w-0 text-[14px] m-text-2">Diğer projeler <span className="m-text-3">· kırılım yetkine kapalı</span></span>
                ) : !g.issueKey ? (
                    <span className="flex-1 min-w-0 text-[14px] m-text truncate">{projectName(g.projectId)} <span className="m-text-3">· kayıt ayrıntısı yetkine kapalı</span></span>
                ) : (
                    <>
                        {task && g.projectId && onOpenTask
                            ? <TaskKeyButton task={task} onOpen={() => onOpenTask(g.projectId!, task.id)} />
                            : <JiraKeyLink issueKey={g.issueKey!} className="inline-flex items-center min-h-[32px] px-2.5 rounded-lg m-fill-2 text-[13px] font-semibold m-tabular flex-none" title={WORK_BRANCH_LABEL[g.branch]} />}
                        <span className="flex-1 min-w-0 text-[14px] m-text truncate" title={g.summary}>{g.summary || WORK_BRANCH_LABEL[g.branch]}</span>
                    </>
                )}
                <span className="text-[12.5px] m-text-3 m-tabular whitespace-nowrap hidden sm:inline">{g.days.length} gün</span>
                <span className="w-14 text-right text-[14px] font-semibold m-text m-tabular">{fmt(g.hours)} sa</span>
            </li>
        );
    };

    return (
        <section aria-label={`${name} haftalık iş`} className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="m-0 text-[13px] m-text-3">Haftalık iş · Jira worklog</p>
                    <h2 className="m-0 mt-0.5 text-[19px] font-semibold m-text">{name} · {MONTHS_TR[month - 1]} {year}</h2>
                    <p className="m-0 mt-1 text-[14px] m-text-2 m-tabular">
                        {fmt(hours)} sa girildi ({fmt(hoursToAA(hours, year, month), 2)} AA) · kapasite {fmt(capacity)} sa
                        {leaveAA > 0.004 && <span className="m-ink-warn"> · izin {fmt(leaveAA, 2)} AA{datedLeave ? ` (${datedLeave} gün tarihli)` : ''}</span>}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" className="m-icon-btn" aria-label="Önceki ay" disabled={month <= 1} onClick={() => onMonthChange(month - 1)}><Icon name="chevronLeft" /></button>
                    <button type="button" className="m-icon-btn" aria-label="Sonraki ay" disabled={month >= 12} onClick={() => onMonthChange(month + 1)}><Icon name="chevronRight" /></button>
                    {onLoad && <JiraUpdateButton onUpdate={onLoad} label={loaded ? 'Jira\'dan yenile' : 'Bütün projeleri getir'}
                        hint="Kişinin bu yıl bütün Jira projelerindeki worklog'larını getirir; yetkin olmayan projeler kırılımsız sayılır" />}
                    <button type="button" className="m-icon-btn" aria-label="Haftalık işi kapat" onClick={onClose}><Icon name="x" /></button>
                </div>
            </div>

            {branches.length > 0 && (
                <ul aria-label="Dallara göre" className="list-none m-0 p-0 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] m-text-2">
                    {branches.map(({ b, h }) => (
                        <li key={b} className="inline-flex items-center gap-1.5">
                            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ background: BRANCH_TONE[b] }}></span>
                            {WORK_BRANCH_LABEL[b]} <span className="font-semibold m-text m-tabular">{fmt(h)} sa</span>
                        </li>
                    ))}
                </ul>
            )}

            <ol className="list-none m-0 p-0 flex flex-col gap-2.5">
                {weeks.filter(w => w.workdays > 0 || w.hours > 0).map(w => {
                    const ratio = w.capacityHours > 0 ? w.hours / w.capacityHours : w.hours > 0 ? 2 : 0;
                    return (
                        <li key={w.start} className="rounded-xl m-fill-2 px-3.5 py-3 flex flex-col gap-2">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="text-[14px] font-semibold m-text">{w.week}. hafta</span>
                                <span className="text-[13px] m-text-3">{span(w.start, w.end)}</span>
                                {w.leaveDays > 0 && <span className="inline-flex items-center h-6 px-2.5 rounded-full m-tone-hold text-[12px] font-semibold">{w.leaveDays} gün izin</span>}
                                <span className="ml-auto text-[13px] m-text-2 m-tabular"><span className={`font-semibold ${ratio > 1.05 ? 'm-ink-bad' : 'm-text'}`}>{fmt(w.hours)}</span> / {fmt(w.capacityHours)} sa</span>
                            </div>
                            <span aria-hidden="true" className="h-1.5 rounded-full m-fill overflow-hidden">
                                <span className="block h-full rounded-full" style={{ width: `${Math.min(100, ratio * 100)}%`, background: ratio > 1.05 ? 'var(--m-bad)' : 'var(--m-series-1)' }}></span>
                            </span>
                            {w.groups.length === 0
                                ? <p className="m-0 text-[13px] m-text-3">{w.leaveDays >= w.workdays && w.workdays > 0 ? 'Hafta izinli.' : 'Bu hafta worklog yok.'}</p>
                                : <ul className="list-none m-0 p-0 flex flex-col gap-1">{w.groups.map(groupRow)}</ul>}
                        </li>
                    );
                })}
            </ol>

            <p className="m-0 text-[13px] m-text-3">
                {loaded
                    ? 'Kişinin bütün Jira projeleri dahil. Yetkin olmayan projelerin saati toplamda sayılır, kayıt bilgisi gösterilmez.'
                    : 'Şimdilik yalnız projelerdeki eşitlenmiş görev worklog\'ları. Başka projelerdeki işi için "Bütün projeleri getir".'}
                {leaveAA > 0.004 && !datedLeave && ' İzin tarihsiz girilmiş; haftalara dağıtılamadı.'}
            </p>
        </section>
    );
};

export default PersonWeekPanel;
