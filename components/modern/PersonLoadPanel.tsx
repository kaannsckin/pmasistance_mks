import React, { useMemo } from 'react';
import { Person, WorkspaceData, YearBaseline } from '../../types';
import { MONTHS_TR } from '../../utils/allocations';
import { collectPersonWork, personYearLoad, RemotePersonWorklogs, WORK_BRANCH_LABEL, WORK_BRANCHES, WorkBranch } from '../../utils/personWorklog';
import { canEditProjectContent, Identity } from '../../utils/rbac';
import { yearBaselineSummary } from '../../utils/yearBaseline';
import JiraUpdateButton from './JiraUpdateButton';

/**
 * Gerçekleşen › Kişi yükü: süzgeçteki kişilerin Jira worklog'larından aylık
 * yükü (AA) ve proje dallarına dağılımı. Kişi bazlı Jira sorgusuyla kişinin
 * uygulamada olmayan projelerdeki işi de sayılır. Yıl kapanışında tablo
 * dondurulur (plan, gerçekleşen, izin ve saatler): 2027 planlamasının tabanı.
 */

const fmt = (v: number, d = 2): string => (Math.abs(v) < 0.005 ? '' : (Math.round(v * 10 ** d) / 10 ** d).toString().replace('.', ','));
const fmtH = (v: number): string => (v < 0.05 ? '0' : Math.round(v).toLocaleString('tr-TR'));

const BRANCH_TONE: Record<WorkBranch, string> = {
    mine: 'var(--m-series-1)', dept: 'var(--m-series-2)', other: 'var(--m-ok)', external: 'var(--m-warn)', hidden: 'var(--m-hold)',
};

interface Props {
    workspace: WorkspaceData;
    identity: Identity;
    year: number;
    people: Person[];
    remote?: RemotePersonWorklogs;
    onLoad: (people: Person[]) => Promise<string>;
    baseline?: YearBaseline;
    /** Yılı dondurma yetkisi varsa: süzgeçten bağımsız, görünen bütün kişiler dondurulur */
    onFreeze?: () => void;
    onViewPerson?: (personId: string) => void;
}

const PersonLoadPanel: React.FC<Props> = ({ workspace, identity, year, people, remote, onLoad, baseline, onFreeze, onViewPerson }) => {
    const ids = useMemo(() => people.map(p => p.id), [people]);
    const items = useMemo(
        () => collectPersonWork(workspace, identity, ids, `${year}-01-01`, `${year}-12-31`, remote, projectId => canEditProjectContent(workspace, identity, projectId)),
        [workspace, identity, ids, year, remote],
    );
    const rows = useMemo(() => people.map(p => {
        const months = personYearLoad(items, p.id, year);
        const hours = months.reduce((s, m) => s + m.hours, 0);
        const byBranch = WORK_BRANCHES.map(b => ({ b, h: months.reduce((s, m) => s + m.byBranch[b], 0) }));
        return { person: p, months, hours, byBranch };
    }), [people, items, year]);
    const loadedCount = people.filter(p => remote?.personIds.includes(p.id)).length;
    const total = rows.reduce((s, r) => s + r.hours, 0);
    const branchTotals = WORK_BRANCHES.map(b => ({ b, h: rows.reduce((s, r) => s + (r.byBranch.find(x => x.b === b)?.h || 0), 0) })).filter(x => x.h > 0);
    const summary = baseline ? yearBaselineSummary(baseline) : undefined;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="m-0 text-[15px] m-text-3 max-w-[70ch]">Jira worklog'larından aylık yük (AA = saat ÷ ayın iş günü × 8) · {people.length} kişi · {year}</p>
                <div className="flex flex-wrap items-center gap-2">
                    <JiraUpdateButton onUpdate={() => onLoad(people)} label="Jira'dan güncelle"
                        hint="Süzgeçteki kişilerin bu yıl bütün Jira projelerindeki worklog'larını getirir; yetkin olmayan projeler kırılımsız sayılır" />
                    {onFreeze && <button type="button" className="m-btn m-btn-gray" onClick={onFreeze}>{baseline ? `${year}'yi yeniden dondur` : `${year}'yi dondur`}</button>}
                </div>
            </div>

            <div className="m-surface rounded-2xl px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px]">
                <span className="m-text-2">Kaynak: <span className="m-text font-semibold">{loadedCount ? `${loadedCount}/${people.length} kişide bütün Jira projeleri` : 'yalnız projelerdeki eşitlenmiş görev worklog\'ları'}</span></span>
                <span className="m-text-2">Toplam <span className="m-text font-semibold m-tabular">{fmtH(total)} sa</span></span>
                <span className="m-text-2">{year} kopyası: {baseline && summary
                    ? <span className="m-text font-semibold">{new Date(baseline.frozenAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}{baseline.frozenBy ? `, ${baseline.frozenBy}` : ''} · {summary.people} kişi · plan {fmt(summary.planAA, 1)} AA{baseline.personQuery ? '' : ' · yalnız görev worklog\'ları'}</span>
                    : <span className="m-text-3">dondurulmadı</span>}</span>
            </div>

            {branchTotals.length > 0 && (
                <ul aria-label="Dallara göre saat" className="list-none m-0 p-0 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] m-text-2">
                    {branchTotals.map(({ b, h }) => (
                        <li key={b} className="inline-flex items-center gap-1.5">
                            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ background: BRANCH_TONE[b] }}></span>
                            {WORK_BRANCH_LABEL[b]} <span className="font-semibold m-text m-tabular">{fmtH(h)} sa · %{Math.round((h / (total || 1)) * 100)}</span>
                        </li>
                    ))}
                </ul>
            )}

            <section aria-label="Kişi yükü" className="m-surface rounded-2xl p-3 sm:p-4 overflow-x-auto">
                <table className="w-full min-w-[940px] border-separate" style={{ borderSpacing: '3px' }}>
                    <thead>
                        <tr>
                            <th scope="col" className="text-left text-[13px] font-semibold m-text-3 px-2 py-1.5 min-w-[180px]">Kişi</th>
                            {MONTHS_TR.map(mo => <th key={mo} scope="col" className="text-center text-[13px] font-semibold m-text-3 px-0.5 py-1.5 w-[54px]">{mo}</th>)}
                            <th scope="col" className="text-right text-[13px] font-semibold m-text-3 px-2 py-1.5">Saat</th>
                            <th scope="col" className="text-left text-[13px] font-semibold m-text-3 px-2 py-1.5 w-[150px]">Dallar</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(r => (
                            <tr key={r.person.id}>
                                <th scope="row" className="text-left font-normal px-2 py-1">
                                    <button type="button" disabled={!onViewPerson} onClick={() => onViewPerson?.(r.person.id)} className="bg-transparent border-0 p-0 text-left cursor-pointer flex flex-col disabled:cursor-default" style={{ font: 'inherit' }}>
                                        <span className="text-[15px] m-text hover:underline">{r.person.firstName} {r.person.lastName}</span>
                                        <span className="text-[12.5px] m-text-3">{r.person.departmentCode}{remote?.personIds.includes(r.person.id) ? ' · bütün projeler' : ''}</span>
                                    </button>
                                </th>
                                {r.months.map(m => (
                                    <td key={m.month} className="p-0">
                                        <div className={`h-10 rounded-lg flex items-center justify-center text-[13px] font-semibold m-tabular ${m.aa > 0.004 ? 'm-fill-2 m-text' : 'm-text-3'}`}
                                            title={`${MONTHS_TR[m.month - 1]}: ${fmtH(m.hours)} sa${WORK_BRANCHES.filter(b => m.byBranch[b] > 0).map(b => ` · ${WORK_BRANCH_LABEL[b]} ${fmtH(m.byBranch[b])} sa`).join('')}`}>
                                            {fmt(m.aa) || '—'}
                                        </div>
                                    </td>
                                ))}
                                <td className="text-right text-[15px] font-semibold m-text m-tabular px-2">{fmtH(r.hours)}</td>
                                <td className="px-2">
                                    <span className="flex h-2.5 rounded-full overflow-hidden m-fill" role="img"
                                        aria-label={r.hours ? r.byBranch.filter(x => x.h > 0).map(x => `${WORK_BRANCH_LABEL[x.b]} %${Math.round((x.h / r.hours) * 100)}`).join(', ') : 'Worklog yok'}>
                                        {r.byBranch.filter(x => x.h > 0).map(x => <span key={x.b} style={{ width: `${(x.h / (r.hours || 1)) * 100}%`, background: BRANCH_TONE[x.b] }}></span>)}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {rows.length === 0 && <p className="m-0 py-10 text-center text-[15px] m-text-3">Süzgeçte kişi yok.</p>}
            </section>
            <p className="m-0 text-[13px] m-text-3">
                Dış projeler: uygulamada olmayan Jira projeleri. Kırılımı kapalı: görme yetkin olmayan projeler; saat kişinin toplamına sayılır, proje ve kayıt bilgisi gösterilmez.
                {onFreeze && ' Dondurulan kopya süzgeçten bağımsız, görebildiğin bütün kişileri kapsar; kayıt bilgisi taşımaz.'}
            </p>
        </div>
    );
};

export default PersonLoadPanel;
