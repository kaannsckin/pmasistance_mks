import React, { useMemo, useState } from 'react';
import { Person, PlanningSettings, WorkspaceData } from '../../types';
import { MONTHS_TR } from '../../utils/allocations';
import { ActualSource, ActualsRow, buildActualsSummary, WEIGHT_SOURCE_LABEL, WeightSource } from '../../utils/actualsSummary';
import { collectPersonWork, RemotePersonWorklogs } from '../../utils/personWorklog';
import { canEditProjectContent, Identity } from '../../utils/rbac';
import { deviationMatrix, HIGH_SQUEEZE, MatrixItem, Quadrant, QUADRANT_META } from '../../utils/squeeze';
import JiraUpdateButton from './JiraUpdateButton';

/**
 * Gerçekleşen › Özet: süzgeçteki kişilerin plan ve gerçekleşeni proje × ay,
 * kayıt oranı, dış projelere giden yük, kapanan işler ve kişinin zamanının
 * dağılımı. Gerçekleşen Jira worklog'larından ya da tahsis tablosundan okunur.
 */

const f2 = (v: number): string => (Math.abs(v) < 0.005 ? '0' : (Math.round(v * 100) / 100).toString().replace('.', ','));
const f1 = (v: number): string => (Math.round(v * 10) / 10).toString().replace('.', ',');
const pct = (v: number | null): string => (v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}%${Math.round(Math.abs(v) * 100)}`);

const SPLIT: { key: 'mine' | 'dept' | 'outside' | 'leave' | 'idle'; label: string; color: string }[] = [
    { key: 'mine', label: 'Benim projelerim', color: 'var(--m-series-1)' },
    { key: 'dept', label: 'Bölüm ve diğer', color: 'var(--m-series-2)' },
    { key: 'outside', label: 'Dış / kırılımı kapalı', color: 'repeating-linear-gradient(135deg, var(--m-warn) 0 3px, color-mix(in srgb, var(--m-warn) 35%, transparent) 3px 6px)' },
    { key: 'leave', label: 'İzin', color: 'var(--m-hold)' },
    { key: 'idle', label: 'Boş', color: 'var(--m-surface)' },
];

const Kpi: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: string }> = ({ label, value, hint, tone }) => (
    <div className="m-surface rounded-2xl px-4 py-3.5 flex flex-col gap-0.5 min-w-0">
        <span className="text-[14px] m-text-2">{label}</span>
        <span className={`text-[26px] leading-tight font-bold m-tabular ${tone || 'm-text'}`}>{value}</span>
        {hint && <span className="text-[13px] m-text-3">{hint}</span>}
    </div>
);

const QuadrantCell: React.FC<{ q: Quadrant; items: MatrixItem[] }> = ({ q, items }) => (
    <div className={`rounded-xl px-3 py-2.5 h-full min-h-[118px] flex flex-col gap-1 min-w-0 ${items.length ? QUADRANT_TONE[q] : 'm-fill-2'}`}>
        <span className="flex items-baseline justify-between gap-2">
            <span className="text-[14px] font-semibold">{QUADRANT_META[q].title}</span>
            <span className="text-[18px] font-bold m-tabular">{items.length}</span>
        </span>
        <span className="text-[12.5px] opacity-80">{QUADRANT_META[q].advice}</span>
        {items.length > 0 && (
            <ul className="list-none m-0 mt-1 p-0 flex flex-col gap-0.5 text-[13px]">
                {items.slice(0, 3).map(it => (
                    <li key={`${it.row.key}-${it.month}`} className="flex justify-between gap-2 min-w-0">
                        <span className="truncate min-w-0"><span className="font-semibold">{MONTHS_TR[it.month - 1]}</span> · {it.row.label}</span>
                        <span className="m-tabular whitespace-nowrap">{pct(it.deviation)} · {String(it.squeeze).replace('.', ',')}</span>
                    </li>
                ))}
                {items.length > 3 && <li className="opacity-80">+{items.length - 3} ay daha</li>}
            </ul>
        )}
    </div>
);

interface Props {
    workspace: WorkspaceData;
    identity: Identity;
    year: number;
    people: Person[];
    remote?: RemotePersonWorklogs;
    onLoad: (people: Person[]) => Promise<string>;
    onOpenProject?: (projectId: string) => void;
    settings: PlanningSettings;
    /** Gerçekleşen › Sıkışma puanı sayfasını açar */
    onOpenSqueeze?: () => void;
    onOpenSettings?: () => void;
}

const QUADRANT_TONE: Record<Quadrant, string> = { overHigh: 'm-tone-bad', overLow: 'm-tone-warn', underHigh: 'm-tone-hold', underLow: 'm-tone-accent' };

const ActualsOverview: React.FC<Props> = ({ workspace, identity, year, people, remote, onLoad, onOpenProject, settings, onOpenSqueeze, onOpenSettings }) => {
    const THRESHOLD = settings.deviationThreshold;
    const [source, setSource] = useState<ActualSource>('worklog');
    const ids = useMemo(() => people.map(p => p.id), [people]);
    const items = useMemo(
        () => collectPersonWork(workspace, identity, ids, `${year}-01-01`, `${year}-12-31`, remote, projectId => canEditProjectContent(workspace, identity, projectId)),
        [workspace, identity, ids, year, remote],
    );
    const s = useMemo(() => buildActualsSummary(workspace, identity, { year, people, items, source, settings }), [workspace, identity, year, people, items, source, settings]);
    const matrix = useMemo(() => deviationMatrix(s, workspace, people, THRESHOLD), [s, workspace, people, THRESHOLD]);
    const matrixCount = matrix.cells.overHigh.length + matrix.cells.overLow.length + matrix.cells.underHigh.length + matrix.cells.underLow.length;
    const range = s.through === 0 ? '' : s.through === 1 ? MONTHS_TR[0] : `${MONTHS_TR[0]}–${MONTHS_TR[s.through - 1]}`;
    const loaded = people.filter(p => remote?.personIds.includes(p.id)).length;

    const cell = (r: ActualsRow, i: number) => {
        const m = i + 1;
        const plan = r.plan[i], actual = r.actual[i];
        const past = m <= s.through;
        const partial = m === s.partialMonth;
        const dev = past && plan > 0.004 ? (actual - plan) / plan : null;
        const over = dev !== null && dev > THRESHOLD, under = dev !== null && dev < -THRESHOLD;
        const showActual = past || partial;
        return (
            <td key={i} className="p-0">
                <div className={`h-12 rounded-lg flex flex-col items-center justify-center leading-tight m-tabular ${over ? 'm-tone-warn' : under ? 'm-tone-accent' : 'm-fill-2'}`}
                    title={`${MONTHS_TR[i]}${partial ? ' (sürüyor)' : ''}: gerçekleşen ${showActual ? f2(actual) : '—'} AA · plan ${plan > 0.004 ? f2(plan) : 'yok'}${dev !== null ? ` · ${pct(dev)}` : ''}`}>
                    <span className={`text-[13px] font-semibold ${showActual ? 'm-text' : 'm-text-3'}`}>
                        {over && <span aria-hidden="true">▲</span>}{under && <span aria-hidden="true">▼</span>}
                        {showActual ? (actual > 0.004 ? f2(actual) : '0') : '·'}
                    </span>
                    <span className="text-[11.5px] m-text-3">{plan > 0.004 ? f2(plan) : r.kind === 'external' ? 'plan yok' : '—'}</span>
                </div>
            </td>
        );
    };

    const rowLabel = (r: ActualsRow) => {
        const sub = r.kind === 'hiddenProjects' ? `${r.count ? `${r.count} proje · ` : ''}kırılım yetkine kapalı, yalnız toplam`
            : r.kind === 'external' ? "Jira projesi · PlanAsistan'da yok" : undefined;
        const name = r.kind === 'hiddenProjects' ? 'Kırılımı kapalı projeler' : r.label;
        return r.projectId && onOpenProject ? (
            <button type="button" className="bg-transparent border-0 p-0 text-left cursor-pointer flex flex-col" style={{ font: 'inherit' }} onClick={() => onOpenProject(r.projectId!)}>
                <span className="text-[15px] m-text hover:underline">{name}</span>
            </button>
        ) : (
            <span className="flex flex-col"><span className="text-[15px] m-text">{name}</span>{sub && <span className="text-[12.5px] m-text-3">{sub}</span>}</span>
        );
    };

    const sourceTotal = (Object.values(s.closed.bySource) as number[]).reduce((a, b) => a + b, 0);

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="m-segmented" role="group" aria-label="Gerçekleşen kaynağı">
                        <button type="button" className="m-segment" aria-pressed={source === 'worklog'} onClick={() => setSource('worklog')}>Jira worklog</button>
                        <button type="button" className="m-segment" aria-pressed={source === 'allocation'} onClick={() => setSource('allocation')}>Tahsis gerçekleşeni</button>
                    </div>
                    <span className="text-[14px] m-text-3">{people.length} kişi · {year}{range ? ` · kıyas ${range}` : ''}</span>
                </div>
                {source === 'worklog' && <JiraUpdateButton onUpdate={() => onLoad(people)} label="Jira'dan güncelle"
                    hint="Süzgeçteki kişilerin bu yıl bütün Jira projelerindeki worklog'larını getirir" />}
            </div>

            {s.through === 0 ? (
                <div className="m-surface rounded-2xl px-5 py-10 text-center text-[15px] m-text-3">{year} henüz başlamadı; kıyas için tamamlanmış ay yok.</div>
            ) : (
                <section aria-label="Özet" className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                    <Kpi label={`Plan · ${range}`} value={`${f1(s.planAA)} AA`} hint="Süzgeçteki kişilerin tahsisi" />
                    <Kpi label={`Gerçekleşen · ${source === 'worklog' ? 'worklog' : 'tahsis'}`} value={`${f1(s.actualAA)} AA`}
                        tone={s.deviation !== null && Math.abs(s.deviation) > THRESHOLD ? 'm-ink-warn' : undefined}
                        hint={s.deviation === null ? 'Plan yok' : `planın ${pct(s.deviation)} ${s.deviation >= 0 ? 'üstünde' : 'altında'}`} />
                    <Kpi label="Kayıt oranı" value={s.recordRate === null ? '—' : `%${Math.round(s.recordRate * 100)}`}
                        hint={s.recordRate === null ? 'Yalnız worklog kaynağında' : `${Math.round(s.loggedHours)} / ${Math.round(s.workableHours)} sa çalışılabilir`} />
                    <Kpi label="Dış projelere giden" value={`${f1(s.outsideAA)} AA`} hint={`ekip kapasitesinin %${Math.round(s.outsideShare * 100)}'i · kırılımı kapalı dahil`} />
                </section>
            )}
            {s.through > 0 && s.recordRate !== null && s.recordRate < 0.3 && (
                <p role="note" className="m-0 m-tone-warn rounded-xl px-4 py-2.5 text-[14px]">
                    Worklog kayıt oranı düşük (%{Math.round(s.recordRate * 100)}): gerçekleşen, kayıt girilmediği için plandan düşük görünebilir. Önce "Jira'dan güncelle" ile bütün projeleri getirin; yine düşükse kıyası "Tahsis gerçekleşeni" ile yapın.
                </p>
            )}

            <section aria-label="Proje × ay gerçekleşen ve plan" className="m-surface rounded-2xl p-3 sm:p-4 flex flex-col gap-2 min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                    <h2 className="m-0 text-[17px] font-semibold m-text">Proje × ay · gerçekleşen ve plan (AA)</h2>
                    <span className="text-[13px] m-text-3">Üstte gerçekleşen, altta plan. Plandan %{Math.round(THRESHOLD * 100)}'ten fazla sapan aylar renklenir (▲ üstünde, ▼ altında).</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[980px] border-separate" style={{ borderSpacing: '3px' }}>
                        <thead>
                            <tr>
                                <th scope="col" className="text-left text-[13px] font-semibold m-text-3 px-2 py-1.5 min-w-[200px]">Proje</th>
                                {MONTHS_TR.map((mo, i) => <th key={mo} scope="col" className="text-center text-[13px] font-semibold m-text-3 px-0.5 py-1.5 w-[54px]">{mo}{i + 1 === s.partialMonth ? '*' : ''}</th>)}
                                <th scope="col" className="text-right text-[13px] font-semibold m-text-3 px-2 py-1.5 whitespace-nowrap">Gerç. / plan</th>
                            </tr>
                        </thead>
                        {s.groups.map(g => (
                            <tbody key={g.id}>
                                <tr>
                                    <th scope="colgroup" colSpan={14} className="text-left px-2 pt-3 pb-1">
                                        <span className="text-[14px] font-semibold m-text">{g.label}</span>
                                        <span className="ml-2 text-[13px] font-normal m-text-3">{g.id === 'outside' ? (source === 'worklog' ? "Jira worklog'undan, planı yok ya da kırılımı kapalı" : 'kırılımı yetkine kapalı projeler, toplam olarak') : g.id === 'mine' ? '' : 'yalnız süzgeçteki kişilerin payı'}</span>
                                    </th>
                                </tr>
                                {g.rows.map(r => (
                                    <tr key={r.key}>
                                        <th scope="row" className="text-left font-normal px-2 py-1">{rowLabel(r)}</th>
                                        {MONTHS_TR.map((_, i) => cell(r, i))}
                                        <td className="text-right px-2 whitespace-nowrap">
                                            <span className="text-[15px] font-semibold m-text m-tabular">{f1(r.actualTotal)}</span>
                                            <span className="text-[13px] m-text-3 m-tabular"> / {r.planTotal > 0.004 ? f1(r.planTotal) : '—'}</span>
                                            <span className={`block text-[12.5px] m-tabular ${r.deviation !== null && Math.abs(r.deviation) > THRESHOLD ? 'm-ink-warn font-semibold' : 'm-text-3'}`}>{pct(r.deviation)}</span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        ))}
                    </table>
                    {s.groups.length === 0 && <p className="m-0 py-10 text-center text-[15px] m-text-3">Bu süzgeç ve yıl için plan ya da gerçekleşen yok.</p>}
                </div>
                {s.partialMonth && <p className="m-0 px-1 text-[12.5px] m-text-3">* {MONTHS_TR[s.partialMonth - 1]} sürüyor: gerçekleşeni kısmi, toplamlara ve kıyasa girmez.</p>}
            </section>

            <div className="grid gap-5 xl:grid-cols-2 items-start">
                <section aria-label="Plan sapması ve sıkışma" className="m-surface rounded-2xl p-5 flex flex-col gap-3 min-w-0">
                    <div>
                        <h2 className="m-0 text-[17px] font-semibold m-text">Plan sapması × sıkışma</h2>
                        <p className="m-0 mt-0.5 text-[13px] m-text-3">
                            Plandan %{Math.round(THRESHOLD * 100)}'ten fazla sapan proje × ay, o ayın sıkışma puanıyla (≥ {String(HIGH_SQUEEZE).replace('.', ',')} yüksek) birlikte.
                            {matrix.onPlan > 0 && ` Plana uygun puanlı ay: ${matrix.onPlan}.`}
                        </p>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[420px] border-separate" style={{ borderSpacing: '6px', tableLayout: 'fixed' }}>
                            <colgroup><col style={{ width: 76 }} /><col /><col /></colgroup>
                            <thead>
                                <tr>
                                    <td></td>
                                    <th scope="col" className="text-left text-[13px] font-semibold m-text-3 px-1">Sıkışma düşük</th>
                                    <th scope="col" className="text-left text-[13px] font-semibold m-text-3 px-1">Sıkışma yüksek</th>
                                </tr>
                            </thead>
                            <tbody>
                                {([['over', 'Planın üstünde', 'overLow', 'overHigh'], ['under', 'Planın altında', 'underLow', 'underHigh']] as const).map(([k, label, low, high]) => (
                                    <tr key={k}>
                                        <th scope="row" className="text-left align-top text-[13px] font-semibold m-text-3 px-1 pt-3">{label}</th>
                                        {[low, high].map(q => <td key={q} className="align-top p-0 min-w-0"><QuadrantCell q={q} items={matrix.cells[q]} /></td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {matrixCount === 0 && matrix.unscored === 0 && <p className="m-0 text-[14px] m-text-3">Eşiği aşan puanlı ay yok.</p>}
                    {matrix.unscored > 0 && (
                        <p role="note" className="m-0 flex flex-wrap items-center gap-2 text-[13.5px] m-text-2">
                            {matrix.unscored} sapan ayın sıkışma puanı girilmemiş; tabloya girmedi.
                            {onOpenSqueeze && <button type="button" className="m-btn m-btn-gray !min-h-[32px] text-[13px]" onClick={onOpenSqueeze}>Puan gir</button>}
                        </p>
                    )}
                </section>

                <section aria-label="Kapanan işler" className="m-surface rounded-2xl p-5 flex flex-col gap-3">
                    <div>
                        <h2 className="m-0 text-[17px] font-semibold m-text">Kapanan işler</h2>
                        <p className="m-0 mt-0.5 text-[14px] m-text-2 m-tabular">{s.closed.count} kayıt · ağırlıklı {f1(s.closed.units)} gün{range ? ` · ${range}` : ''}</p>
                    </div>
                    {sourceTotal > 0 && (
                        <>
                            <span className="text-[13px] font-semibold m-text-2">Ağırlık nereden geldi</span>
                            <ul className="list-none m-0 p-0 flex flex-col gap-1.5">
                                {(Object.keys(WEIGHT_SOURCE_LABEL) as WeightSource[]).map(k => {
                                    const share = s.closed.bySource[k] / sourceTotal;
                                    return (
                                        <li key={k} className="flex items-center gap-3 text-[14px]">
                                            <span className="w-36 flex-none m-text">{WEIGHT_SOURCE_LABEL[k]}</span>
                                            <span aria-hidden="true" className="flex-1 h-2 rounded-full m-fill overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${share * 100}%`, background: k === 'estimate' || k === 'spent' ? 'var(--m-series-1)' : 'var(--m-hold)' }}></span></span>
                                            <span className="w-20 text-right m-text-2 m-tabular">%{Math.round(share * 100)} · {s.closed.bySource[k]}</span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </>
                    )}
                    <p className="m-0 text-[13px] m-text-3">
                        Güvenilirlik <span className="font-semibold m-text">{s.closed.reliability}</span>
                        {s.closed.count > 0 && ` (ağırlığın %${Math.round(s.closed.measuredShare * 100)}'i ölçümden: tahmin ya da harcanan süre)`}.
                        {' '}Sıra: {[settings.closedSources.estimate && 'tahmini efor', settings.closedSources.spent && 'harcanan süre', settings.closedSources.type && 'iş türü ağırlığı', 'düz sayım'].filter(Boolean).join(' → ')}; 1 birim = 8 saat. Atananı süzgeçteki kişiler olan, görebildiğin projelerdeki kayıtlar.
                        {!settings.useClosed && ' Kapanan iş sinyali birleşik yoğunlukta kullanılmıyor.'}
                    </p>
                    {onOpenSettings && <button type="button" className="m-btn m-btn-gray self-start !min-h-[32px] text-[13px]" onClick={onOpenSettings}>Ağırlıkları değiştir</button>}
                </section>
            </div>

            <section aria-label="Kişi dağılımı" className="m-surface rounded-2xl p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="m-0 text-[17px] font-semibold m-text">Kişinin zamanı nereye gitti{range ? ` · ${range} ortalaması` : ''}</h2>
                    <ul aria-label="Renkler" className="list-none m-0 p-0 flex flex-wrap gap-x-4 gap-y-1 text-[13px] m-text-2">
                        {SPLIT.map(x => <li key={x.key} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ background: x.color, outline: x.key === 'idle' ? '1px solid var(--m-sep)' : undefined }}></span>{x.label}</li>)}
                    </ul>
                </div>
                <ul className="list-none m-0 p-0 flex flex-col gap-2">
                    {s.people.map(p => {
                        const total = Math.max(p.capacity, SPLIT.reduce((a, x) => a + p[x.key], 0)) || 1;
                        const label = SPLIT.filter(x => p[x.key] > 0.004).map(x => `${x.label} ${f2(p[x.key])} AA`).join(', ');
                        return (
                            <li key={p.personId} className="flex items-center gap-3">
                                <span className="w-44 flex-none text-[14px] m-text truncate">{p.name}</span>
                                <span role="img" aria-label={`${p.name}: ${label || 'veri yok'}`} className="flex-1 flex h-3 rounded-full overflow-hidden m-fill">
                                    {SPLIT.map(x => p[x.key] > 0.004 && <span key={x.key} title={`${x.label}: ${f2(p[x.key])} AA`} style={{ width: `${(p[x.key] / total) * 100}%`, background: x.color }}></span>)}
                                </span>
                                <span className="w-24 text-right text-[13px] m-text-3 m-tabular">boş {f2(p.idle)} AA</span>
                            </li>
                        );
                    })}
                </ul>
                <p className="m-0 text-[13px] m-text-3">
                    Kaynak: {source === 'worklog' ? (loaded ? `Jira worklog'ları (${loaded}/${people.length} kişide bütün projeler)` : "projelerdeki eşitlenmiş görev worklog'ları") : 'tahsis tablosundaki gerçekleşen AA'}. Boş = kullanılabilir AA − izin − kayıtlı iş{source === 'worklog' ? '; worklog girilmeyen zaman da boş görünür' : ''}.
                </p>
            </section>
        </div>
    );
};

export default ActualsOverview;
