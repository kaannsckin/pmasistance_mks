import React from 'react';
import { PlanLockStatus, WorkspaceData } from '../../types';
import { canApprovePlan, getPlanLock, getPlanLockStatus } from '../../utils/allocations';
import { canChangePlanLock, Identity } from '../../utils/rbac';
import { Icon } from './icons';

/**
 * Yıl planı › Onay ve kilit: projelerin yıl planı taslak → onayda → kilitli.
 * PY tahsise yazılmış planı onaya gönderir; plan onaylayan onaylayıp kilitler,
 * gerekçeyle reddeder ya da kilidi açar. Kilitliyken plan hücreleri ve talep
 * salt okunur; onay anında plan anlık görüntüsü alınır (mevcut kilit akışı).
 */

const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const STATUS: Record<PlanLockStatus, { label: string; tone: string; icon: 'pencil' | 'clock' | 'lock' }> = {
    draft: { label: 'Taslak', tone: 'm-fill-2 m-text-2', icon: 'pencil' },
    submitted: { label: 'Onay bekliyor', tone: 'm-tone-warn', icon: 'clock' },
    locked: { label: 'Kilitli', tone: 'm-tone-ok', icon: 'lock' },
};

export interface ApprovalRow {
    projectId: string;
    name: string;
    /** Yıl planı talebi (girilmişse) */
    demand: number | null;
    /** Tahsisteki yıl planı toplamı */
    planned: number;
    people: number;
}

interface Props {
    workspace: Pick<WorkspaceData, 'projects' | 'planLocks' | 'allocations' | 'people'>;
    identity: Identity;
    year: number;
    rows: ApprovalRow[];
    deviationThreshold: number;
    onLockAction?: (projectId: string, year: number, status: PlanLockStatus, reason?: string) => void;
}

const YearPlanApproval: React.FC<Props> = ({ workspace, identity, year, rows, deviationThreshold, onLockAction }) => {
    const counts = rows.reduce((c, r) => { c[getPlanLockStatus(workspace.planLocks, r.projectId, year)]++; return c; }, { draft: 0, submitted: 0, locked: 0 } as Record<PlanLockStatus, number>);
    const approver = canApprovePlan(identity);
    const can = (r: ApprovalRow, s: PlanLockStatus) => !!onLockAction && canChangePlanLock(workspace, identity, r.projectId, year, s);
    const deviation = (r: ApprovalRow) => (r.demand && r.demand > 0.05 ? (r.planned - r.demand) / r.demand : null);

    const submit = (r: ApprovalRow) => {
        const d = deviation(r);
        const warn = d !== null && Math.abs(d) > deviationThreshold
            ? ` Tahsisteki plan (${f1(r.planned)} AA) talepten %${Math.round(Math.abs(d) * 100)} ${d > 0 ? 'fazla' : 'az'}.`
            : '';
        if (window.confirm(`${r.name} · ${year} planı onaya gönderilsin mi?${warn} Onay beklerken plan hücreleri ve talep değiştirilemez.`)) onLockAction?.(r.projectId, year, 'submitted');
    };
    const approve = (r: ApprovalRow) => {
        if (window.confirm(`${r.name} · ${year} planı onaylanıp kilitlensin mi? Plan hücreleri ve talep bundan sonra değiştirilemez; onaylanan planın anlık görüntüsü alınır.`)) onLockAction?.(r.projectId, year, 'locked');
    };
    const reject = (r: ApprovalRow) => {
        const reason = window.prompt(`${r.name} · ${year} planını neden geri gönderiyorsunuz? Gerekçe proje yöneticisine gösterilir.`);
        if (reason === null) return;
        if (!reason.trim()) { window.alert('Gerekçe yazmadan plan geri gönderilemez.'); return; }
        onLockAction?.(r.projectId, year, 'draft', reason.trim());
    };
    const unlock = (r: ApprovalRow) => {
        if (window.confirm(`${r.name} · ${year} planının kilidi açılsın mı? Plan ve talep yeniden düzenlenebilir olur.`)) onLockAction?.(r.projectId, year, 'draft');
    };

    return (
        <section aria-label="Onay ve kilit" className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="m-0 text-[19px] font-semibold m-text">5 · Onay ve kilit · {year}</h2>
                    <p className="m-0 mt-0.5 text-[14px] m-text-3 max-w-[760px]">
                        Plan oturunca PY onaya gönderir; plan onaylayan onaylayıp kilitler. Onay bekleyen ve kilitli projede tahsis planı, talep ve öneri yazımı kapanır; gerçekleşen girişi açık kalır.
                    </p>
                </div>
                {rows.length > 0 && (
                    <p className="m-0 text-[14px] m-text-2" aria-live="polite">
                        {rows.length} projeden <b className="m-text">{counts.locked}</b> kilitli, <b className="m-text">{counts.submitted}</b> onay bekliyor
                    </p>
                )}
            </div>
            {rows.length === 0 ? (
                <p className="m-0 py-4 text-center text-[14px] m-text-3">
                    {approver ? `Görebildiğiniz projelerde ${year} için onaya gönderilmiş plan yok.` : `Onaya gönderebileceğiniz ${year} planı yok.`}
                </p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] border-collapse">
                        <caption className="sr-only">{year} yıl planı onay durumu</caption>
                        <thead>
                            <tr className="text-[12.5px] m-text-3">
                                <th scope="col" className="text-left font-semibold py-1.5 px-2">Proje</th>
                                <th scope="col" className="text-right font-semibold px-2">Talep</th>
                                <th scope="col" className="text-right font-semibold px-2">Tahsis planı</th>
                                <th scope="col" className="text-right font-semibold px-2">Fark</th>
                                <th scope="col" className="text-right font-semibold px-2">Kişi</th>
                                <th scope="col" className="text-left font-semibold px-2">Durum</th>
                                <th scope="col" className="text-right font-semibold px-2"><span className="sr-only">İşlemler</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(r => {
                                const status = getPlanLockStatus(workspace.planLocks, r.projectId, year);
                                const lock = getPlanLock(workspace.planLocks, r.projectId, year);
                                const st = STATUS[status];
                                const d = deviation(r);
                                const off = d !== null && Math.abs(d) > deviationThreshold;
                                const when = lock?.decidedAt && status === 'locked' ? new Date(lock.decidedAt).toLocaleDateString('tr-TR') : lock?.submittedAt && status === 'submitted' ? new Date(lock.submittedAt).toLocaleDateString('tr-TR') : '';
                                return (
                                    <tr key={r.projectId} className="border-t" style={{ borderColor: 'var(--m-sep)' }}>
                                        <th scope="row" className="text-left font-semibold text-[14.5px] m-text py-2 px-2">{r.name}</th>
                                        <td className="text-right text-[14px] m-tabular m-text-2 px-2">{r.demand !== null ? f1(r.demand) : '—'}</td>
                                        <td className="text-right text-[14px] m-tabular font-semibold m-text px-2">{r.planned > 0.04 ? f1(r.planned) : '—'}</td>
                                        <td className={`text-right text-[14px] m-tabular font-semibold px-2 ${off ? 'm-ink-warn' : 'm-text-3'}`}>
                                            {d === null || r.planned <= 0.04 ? '—' : `${d >= 0 ? '+' : '−'}%${Math.round(Math.abs(d) * 100)}`}
                                        </td>
                                        <td className="text-right text-[14px] m-tabular m-text-2 px-2">{r.people || '—'}</td>
                                        <td className="px-2">
                                            <span className={`inline-flex items-center gap-1 text-[12.5px] font-semibold px-2 py-1 rounded-lg whitespace-nowrap ${st.tone}`}>
                                                <Icon name={st.icon} size={13} /> {st.label}
                                            </span>
                                            {(when || lock?.decidedBy) && status !== 'draft' && (
                                                <span className="ml-2 text-[12.5px] m-text-3">{[when, status === 'locked' ? lock?.decidedBy : ''].filter(Boolean).join(' · ')}</span>
                                            )}
                                            {status === 'draft' && lock?.rejectReason && (
                                                <p role="note" className="m-0 mt-1 text-[12.5px] m-ink-bad max-w-[320px]">Geri gönderildi{lock.decidedBy ? ` (${lock.decidedBy})` : ''}: {lock.rejectReason}</p>
                                            )}
                                        </td>
                                        <td className="px-2 py-2">
                                            <div className="flex flex-wrap justify-end gap-1.5">
                                                {status === 'draft' && can(r, 'submitted') && (
                                                    <button type="button" className="m-btn m-btn-primary !min-h-[34px]" disabled={r.planned <= 0.04}
                                                        title={r.planned <= 0.04 ? 'Önce öneriyi tahsise yazın' : undefined} onClick={() => submit(r)}>
                                                        <Icon name="send" size={15} /> Onaya gönder
                                                    </button>
                                                )}
                                                {status === 'submitted' && can(r, 'locked') && (
                                                    <button type="button" className="m-btn m-btn-primary !min-h-[34px]" onClick={() => approve(r)}><Icon name="check" size={15} /> Onayla ve kilitle</button>
                                                )}
                                                {status === 'submitted' && can(r, 'draft') && (
                                                    <button type="button" className="m-btn m-btn-gray !min-h-[34px]" onClick={() => reject(r)}><Icon name="undo" size={15} /> Geri gönder</button>
                                                )}
                                                {status === 'locked' && can(r, 'draft') && (
                                                    <button type="button" className="m-btn m-btn-gray !min-h-[34px]" onClick={() => unlock(r)}><Icon name="unlock" size={15} /> Kilidi aç</button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
};

export default YearPlanApproval;
