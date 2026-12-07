import React, { useState } from 'react';
import type { Task } from '../../../types';
import { loadFill } from '../../../utils/export/gibAralik/calendar';
import type { RcWeekReport, RcWeekReportRow } from '../../../utils/planning/rcPlanStore';
import { REPORT_GROUPS, reportCompletion, reportGroupTitle, weekReportMarkdown } from '../../../utils/planning/rcWeekTransition';
import { Icon } from '../icons';
import JiraKeyLink from '../JiraKeyLink';
import TaskKeyButton from '../TaskKeyButton';
import { copyText, downloadFile } from '../weekly/shared';
import { rowSep } from '../ui';

/**
 * Haftayı bitir raporu: biten haftanın son durumu (tamamlanan, testte, devreden,
 * planı değişen), yeni kayıtlar ve yeni haftanın yükü. Kopyalanır ya da Markdown
 * olarak indirilir. Haftayı bitir sihirbazında ve RC planı › Hafta raporları'nda.
 */

const LIMIT = 10;
const weekName = (w: string) => (w === 'TEST' ? 'Final test' : w);

const Rows: React.FC<{ title: string; rows: RcWeekReportRow[]; keyOf: (key: string) => React.ReactNode }> = ({ title, rows, keyOf }) => {
    const [all, setAll] = useState(false);
    if (!rows.length) return null;
    const shown = all ? rows : rows.slice(0, LIMIT);
    return (
        <section className="flex flex-col gap-1" aria-label={title}>
            <h4 className="m-0 text-[15px] font-semibold m-text">{title} <span className="m-text-3 font-normal m-tabular">{rows.length}</span></h4>
            <div className="flex flex-col">
                {shown.map((r, n) => {
                    const sep = rowSep(n);
                    const detail = [r.assignee || 'atanmamış', r.rc, r.status, r.note].filter(Boolean).join(' · ');
                    return (
                        <div key={r.key} className={`flex items-center gap-2.5 py-1.5 ${sep.className}`} style={sep.style}>
                            {keyOf(r.key)}
                            <span className="flex-1 min-w-0 truncate text-[14px] m-text" title={r.summary}>{r.summary}</span>
                            <span className="flex-none text-[13px] m-text-3 text-right max-w-[45%] truncate" title={detail}>{detail}</span>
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
};

const Stat: React.FC<{ label: string; value: string | number; hint?: string }> = ({ label, value, hint }) => (
    <div className="rounded-xl m-fill-2 px-3 py-2.5 flex flex-col">
        <span className="text-[13px] m-text-3">{label}</span>
        <span className="text-[24px] leading-tight font-bold m-text m-tabular">{value}</span>
        {hint && <span className="text-[12px] m-text-3">{hint}</span>}
    </div>
);

interface Props {
    report: RcWeekReport;
    projectName: string;
    tasksByKey: Map<string, Task>;
    onViewTask: (task: Task) => void;
}

const WeekReportView: React.FC<Props> = ({ report: r, projectName, tasksByKey, onViewTask }) => {
    const [copied, setCopied] = useState<boolean | null>(null);
    const keyOf = (key: string) => {
        const t = tasksByKey.get(key);
        return t ? <TaskKeyButton task={t} onOpen={() => onViewTask(t)} /> : <JiraKeyLink issueKey={key} className="text-[13px] font-semibold m-tabular whitespace-nowrap" />;
    };
    const md = () => weekReportMarkdown(r, projectName);
    const fileName = `${projectName}-${r.week}-haftasi-raporu.md`.replace(/[\\/:*?"<>|\s]+/g, '-');
    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-[14px] m-text-3">{weekName(r.week)} haftası · {new Date(r.at).toLocaleString('tr-TR')}{r.by ? ` · ${r.by}` : ''} · yeni hafta {weekName(r.next)}</p>
                <div className="flex gap-2">
                    <button type="button" className="m-btn m-btn-gray" onClick={() => void copyText(md()).then(setCopied)}><Icon name="copy" size={18} />{copied ? 'Kopyalandı' : 'Kopyala'}</button>
                    <button type="button" className="m-btn m-btn-gray" onClick={() => downloadFile(fileName, md(), 'text/markdown;charset=utf-8')}><Icon name="download" size={18} />İndir (.md)</button>
                </div>
            </div>
            {copied === false && <p role="alert" className="m-0 text-[13px] m-ink-bad">Kopyalanamadı; "İndir" ile dosya olarak alın.</p>}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Stat label="Tamamlanan" value={`${r.groups.closed.length} / ${r.planned}`} hint={`%${reportCompletion(r)} · Jira'da Closed`} />
                <Stat label="Testte" value={r.groups.testing.length + r.groups.resolved.length} hint={`Testing ${r.groups.testing.length} · Resolved ${r.groups.resolved.length}`} />
                <Stat label={`${weekName(r.next)}'e devreden`} value={r.groups.carried.length} hint={`planı değişen ${r.groups.replanned.length} · Havuz ${r.groups.pool.length}`} />
                <Stat label="Yeni kayıt" value={r.added.length} hint={`test: sürüyor ${r.tests.testing ?? 0} · bitti ${r.tests.closed ?? 0}`} />
            </div>
            {r.edited > 0 && <p className="m-0 text-[13px] m-text-3">{r.edited} kayıtta karar Jira'dan farklı verildi (elle düzeltme).</p>}
            {r.note && <p className="m-0 text-[14px] m-text rounded-xl m-fill-2 px-3 py-2 whitespace-pre-wrap">{r.note}</p>}
            {REPORT_GROUPS.map(g => <Rows key={g} title={reportGroupTitle(g)} rows={r.groups[g] || []} keyOf={keyOf} />)}
            <Rows title="Yeni kayıtlar (test filtresinden)" rows={r.added} keyOf={keyOf} />
            {r.nextLoad.length > 0 && (
                <section className="flex flex-col gap-1" aria-label={`${weekName(r.next)} haftası yükü`}>
                    <h4 className="m-0 text-[15px] font-semibold m-text">{weekName(r.next)} haftası yükü</h4>
                    <div className="overflow-auto">
                        <table className="w-full text-[13px] border-collapse">
                            <thead><tr className="text-left m-text-3"><th className="py-1 pr-2">Kişi</th><th className="py-1 pr-2">Takım</th><th className="py-1 pr-2">Yük / kapasite</th></tr></thead>
                            <tbody>{r.nextLoad.map(x => {
                                const fill = loadFill(x.load, x.cap, false, x.cap === 0);
                                return (
                                    <tr key={x.person} className="border-t m-sep">
                                        <td className="py-1 pr-2 m-text">{x.person}</td><td className="py-1 pr-2 m-text-3">{x.team}</td>
                                        <td className="py-1 pr-2 m-tabular" style={fill ? { background: `#${fill}`, color: '#1f2937' } : undefined}>{x.load.toLocaleString('tr-TR')} / {x.cap.toLocaleString('tr-TR')} g{x.cap ? ` · %${Math.round((100 * x.load) / x.cap)}` : ' · izin'}</td>
                                    </tr>
                                );
                            })}</tbody>
                        </table>
                    </div>
                </section>
            )}
        </div>
    );
};

export default WeekReportView;
