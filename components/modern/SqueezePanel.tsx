import React, { useMemo, useState } from 'react';
import { Person, PlanningSettings, Project, SqueezeEntry, SqueezeScore, WorkspaceData } from '../../types';
import { closedWorkOf, elapsedMonths } from '../../utils/actualsSummary';
import { MONTHS_TR } from '../../utils/allocations';
import { SQUEEZE_LABEL, SQUEEZE_SCORES } from '../../utils/planning/planningSettings';
import { collectPersonWork, RemotePersonWorklogs } from '../../utils/personWorklog';
import { canEditProjectContent, Identity, visibleProjectIds } from '../../utils/rbac';
import { copyFromPrevious, fillEmpty, IntensityMonth, nextSqueeze, personIntensity, setSqueeze, squeezeLabel, SqueezeRow, squeezeRows } from '../../utils/squeeze';
import { Icon } from './icons';

/**
 * Gerçekleşen › Sıkışma puanı: iş paketi × ay 1–5 puan girişi (projenin PY'si
 * yazar, görebilen okur) ve kişinin birleşik yoğunluğu (sıkışma, worklog
 * doluluğu, kapanan iş; ağırlıklar Planlama ayarlarından).
 */

const MONTH_LONG = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** "Aralık'ı Kasım'dan kopyala" için belirtme ve ayrılma hâli */
const MONTH_ACC = ["Ocak'ı", "Şubat'ı", "Mart'ı", "Nisan'ı", "Mayıs'ı", "Haziran'ı", "Temmuz'u", "Ağustos'u", "Eylül'ü", "Ekim'i", "Kasım'ı", "Aralık'ı"];
const MONTH_ABL = ["Ocak'tan", "Şubat'tan", "Mart'tan", "Nisan'dan", "Mayıs'tan", "Haziran'dan", "Temmuz'dan", "Ağustos'tan", "Eylül'den", "Ekim'den", "Kasım'dan", "Aralık'tan"];
const SCORE_TONE: Record<SqueezeScore, string> = { 1: 'm-tone-accent', 2: 'm-tone-ok', 3: 'm-fill-2 m-text', 4: 'm-tone-warn', 5: 'm-tone-bad' };
const toneOf = (v: number) => SCORE_TONE[Math.min(5, Math.max(1, Math.round(v))) as SqueezeScore];
const f1 = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
const f2 = (v: number) => (Math.round(v * 100) / 100).toString().replace('.', ',');
const pctOf = (v: number) => `%${Math.round(v * 100)}`;
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}%${Math.round(Math.abs(v) * 100)}`;
const dateTr = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

interface Props {
    workspace: WorkspaceData;
    identity: Identity;
    year: number;
    people: Person[];
    remote?: RemotePersonWorklogs;
    settings: PlanningSettings;
    /** Projenin sıkışma puanlarını yazar (yalnız projenin PY'si) */
    onSave?: (projectId: string, entries: SqueezeEntry[]) => void;
    onOpenSettings?: () => void;
}

const SqueezePanel: React.FC<Props> = ({ workspace, identity, year, people, remote, settings, onSave, onOpenSettings }) => {
    const now = new Date();
    const through = elapsedMonths(year, now);
    /** Puan girilebilen son ay: içinde bulunulan ay da girilebilir */
    const lastEditable = year < now.getFullYear() ? 12 : year > now.getFullYear() ? 0 : now.getMonth() + 1;
    const ids = useMemo(() => new Set(people.map(p => p.id)), [people]);
    const visible = useMemo(() => visibleProjectIds(workspace, identity), [workspace, identity]);

    const projects = useMemo(() => {
        const withPlan = new Set(workspace.allocations.filter(a => a.year === year && ids.has(a.personId) && (Object.values(a.plan || {}) as number[]).some(v => (v || 0) > 0)).map(a => a.projectId));
        return workspace.projects
            .filter(p => visible.has(p.id) && (withPlan.has(p.id) || canEditProjectContent(workspace, identity, p.id)))
            .map(p => ({ project: p, editable: !!onSave && canEditProjectContent(workspace, identity, p.id), rows: squeezeRows(p, workspace.allocations, year, ids) }))
            .sort((a, b) => Number(b.editable) - Number(a.editable) || a.project.name.localeCompare(b.project.name, 'tr'));
    }, [workspace, identity, year, ids, visible, onSave]);
    const editableProjects = projects.filter(p => p.editable);
    const [selected, setSelected] = useState<string | null>(null);
    const [unfolded, setUnfolded] = useState<Set<string>>(new Set());
    /** Planlı kişisi ve puanı olmayan iş paketi satırları katlanır */
    const idle = (r: SqueezeRow) => !!r.workPackageId && r.people === 0 && r.average === null;
    const selectedRow = projects.flatMap(p => p.editable ? p.rows : []).find(r => r.key === selected) || editableProjects[0]?.rows[0];

    const write = (project: Project, entries: SqueezeEntry[]) => onSave?.(project.id, entries);
    const setCell = (project: Project, row: SqueezeRow, month: number, score: SqueezeScore | null) => {
        setSelected(row.key);
        write(project, setSqueeze(project.squeezeScores, year, month, row.workPackageId, score));
    };
    const copyMonth = lastEditable >= 2 ? lastEditable : 0;
    const copyAll = () => editableProjects.forEach(({ project }) => {
        const next = copyFromPrevious(project, year, copyMonth);
        if (next !== (project.squeezeScores || [])) write(project, next);
    });
    const fillSelected = () => {
        if (!selectedRow) return;
        const project = workspace.projects.find(p => p.id === selectedRow.projectId)!;
        write(project, fillEmpty(project.squeezeScores, year, selectedRow.workPackageId, lastEditable));
    };

    // Birleşik yoğunluk
    const items = useMemo(
        () => collectPersonWork(workspace, identity, [...ids], `${year}-01-01`, `${year}-12-31`, remote, projectId => canEditProjectContent(workspace, identity, projectId)),
        [workspace, identity, ids, year, remote],
    );
    const closed = useMemo(() => closedWorkOf(workspace, identity, people, year, through, settings.typeWeights, settings.closedSources), [workspace, identity, people, year, through, settings]);
    const intensity = useMemo(() => new Map(people.map(p => [p.id, personIntensity(workspace, { year, person: p, items, closed, settings, leaves: workspace.leaves, through, visible })])), [workspace, people, year, items, closed, settings, through, visible]);
    const sortedPeople = useMemo(() => [...people].sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'tr')), [people]);
    const [pick, setPick] = useState<{ personId: string; month: number } | null>(null);
    const pickedPerson = sortedPeople.find(p => p.id === pick?.personId) || sortedPeople[0];
    const pickedMonth = pick && pick.month <= through ? pick.month : through;
    const detail: IntensityMonth | undefined = pickedPerson && pickedMonth ? intensity.get(pickedPerson.id)?.[pickedMonth - 1] : undefined;

    const cellButton = (project: Project, row: SqueezeRow, editable: boolean, i: number) => {
        const m = i + 1;
        const v = row.scores[i];
        const open = editable && m <= lastEditable;
        const aria = `${project.name}, ${row.label}, ${MONTH_LONG[i]}: ${v ? `${v} ${SQUEEZE_LABEL[v].toLocaleLowerCase('tr')}` : 'puan yok (3 sayılır)'}`;
        if (!open) return (
            <td key={i} className="p-0">
                <span role="img" aria-label={aria} className={`h-10 rounded-lg flex items-center justify-center text-[14px] font-bold m-tabular ${v ? SCORE_TONE[v] : 'm-fill m-text-3'}`} style={editable ? { opacity: 0.45 } : undefined}>{v ?? '·'}</span>
            </td>
        );
        return (
            <td key={i} className="p-0">
                <button type="button" aria-label={`${aria}. Değiştirmek için tıklayın ya da 1–5 yazın; Sil boşaltır`}
                    className={`w-full h-10 rounded-lg border-0 cursor-pointer text-[14px] font-bold m-tabular ${v ? SCORE_TONE[v] : 'm-fill m-text-3'}`}
                    onClick={() => setCell(project, row, m, nextSqueeze(v))}
                    onKeyDown={e => {
                        if (/^[1-5]$/.test(e.key)) { e.preventDefault(); setCell(project, row, m, Number(e.key) as SqueezeScore); }
                        else if (e.key === 'Delete' || e.key === 'Backspace' || e.key === '0') { e.preventDefault(); setCell(project, row, m, null); }
                    }}>
                    {v ?? '·'}
                </button>
            </td>
        );
    };

    return (
        <div className="flex flex-col gap-5">
            <section aria-label="Sıkışma puanı girişi" className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="m-0 text-[19px] font-semibold m-text">Bu ay ne kadar sıkıştık? · {year}</h2>
                        <p className="m-0 mt-0.5 text-[14px] m-text-3 max-w-[680px]">Ayda bir, her iş paketi (takım) için 1–5. Hücreye tıklayınca puan bir artar, 5'ten sonra 1'e döner; klavyeyle 1–5 yazılır, Sil boşaltır. Boş ay 3 (olağan) sayılır. Puanı projenin PY'si girer.</p>
                    </div>
                    {editableProjects.length > 0 && lastEditable > 0 && (
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className="m-btn m-btn-gray" onClick={fillSelected} disabled={!selectedRow}>
                                Seçili satırın boş aylarını 3 yap
                            </button>
                            {copyMonth > 0 && <button type="button" className="m-btn m-btn-gray" onClick={copyAll}>{MONTH_ACC[copyMonth - 1]} {MONTH_ABL[copyMonth - 2]} kopyala</button>}
                        </div>
                    )}
                </div>
                <ul aria-label="Puanlar" className="list-none m-0 p-0 flex flex-wrap gap-2 text-[13px]">
                    {SQUEEZE_SCORES.map(k => <li key={k} className={`px-2.5 py-1 rounded-full font-semibold ${SCORE_TONE[k]}`}>{k} · {SQUEEZE_LABEL[k]}{k === 5 ? ' (ek mesai, erteleme)' : ''}</li>)}
                </ul>
                {projects.length === 0 ? (
                    <p className="m-0 py-8 text-center text-[15px] m-text-3">Bu süzgeçte {year} için planı olan, görebildiğin proje yok.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[940px] border-separate" style={{ borderSpacing: '3px' }}>
                            <caption className="sr-only">İş paketi başına aylık sıkışma puanları</caption>
                            <thead>
                                <tr>
                                    <th scope="col" className="text-left text-[13px] font-semibold m-text-3 px-2 py-1.5 min-w-[220px]">İş paketi (takım)</th>
                                    {MONTHS_TR.map(mo => <th key={mo} scope="col" className="text-center text-[13px] font-semibold m-text-3 px-0.5 py-1.5 w-[52px]">{mo}</th>)}
                                    <th scope="col" className="text-right text-[13px] font-semibold m-text-3 px-2 py-1.5">Ortalama</th>
                                </tr>
                            </thead>
                            {projects.map(({ project, editable, rows }) => {
                                const folded = rows.filter(idle);
                                const open = unfolded.has(project.id);
                                const shown = open ? rows : rows.filter(r => !idle(r));
                                return (
                                <tbody key={project.id}>
                                    <tr>
                                        <th scope="colgroup" colSpan={14} className="text-left px-2 pt-3 pb-1">
                                            <span className="text-[14px] font-semibold m-text">{project.name}</span>
                                            <span className="ml-2 text-[13px] font-normal m-text-3">
                                                {editable ? 'puanı sen girersin' : 'yalnız okunur · puanı projenin PY’si girer'}
                                                {project.squeezeUpdatedAt ? ` · son değişiklik ${dateTr(project.squeezeUpdatedAt)}` : ''}
                                            </span>
                                            {folded.length > 0 && (
                                                <button type="button" aria-expanded={open} className="ml-2 bg-transparent border-0 p-0 cursor-pointer text-[13px] font-semibold" style={{ color: 'var(--m-accent)', font: 'inherit', fontSize: 13 }}
                                                    onClick={() => setUnfolded(cur => { const n = new Set(cur); if (n.has(project.id)) n.delete(project.id); else n.add(project.id); return n; })}>
                                                    {open ? 'Planlı kişisi olmayan iş paketlerini gizle' : `+${folded.length} iş paketi (planlı kişi yok)`}
                                                </button>
                                            )}
                                        </th>
                                    </tr>
                                    {shown.map(r => {
                                        const on = editable && selectedRow?.key === r.key;
                                        return (
                                            <tr key={r.key} className={on ? 'm-fill-2' : undefined}>
                                                <th scope="row" className="text-left font-normal px-1 py-0.5">
                                                    {editable ? (
                                                        <button type="button" aria-pressed={on} onClick={() => setSelected(r.key)} className="bg-transparent border-0 px-1 py-1 rounded-lg text-left cursor-pointer flex flex-col" style={{ font: 'inherit' }}>
                                                            <span className="text-[14.5px] font-semibold m-text">{r.label}</span>
                                                            <span className="text-[12.5px] m-text-3">{r.people ? `${r.people} kişi` : 'planlı kişi yok'}</span>
                                                        </button>
                                                    ) : (
                                                        <span className="px-1 py-1 flex flex-col"><span className="text-[14.5px] font-semibold m-text">{r.label}</span><span className="text-[12.5px] m-text-3">{r.people ? `${r.people} kişi` : 'planlı kişi yok'}</span></span>
                                                    )}
                                                </th>
                                                {MONTHS_TR.map((_, i) => cellButton(project, r, editable, i))}
                                                <td className="text-right px-2 text-[14.5px] font-semibold m-text m-tabular">{r.average === null ? '—' : f1(r.average)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                );
                            })}
                        </table>
                    </div>
                )}
                <p className="m-0 text-[13px] m-text-3">İş paketine bağlanmamış tahsisler projenin "Genel" satırını kullanır. Henüz gelmemiş aylara puan girilmez.</p>
            </section>

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px] items-start">
                <section aria-label="Birleşik yoğunluk, kişi × ay" className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h2 className="m-0 text-[17px] font-semibold m-text">Birleşik yoğunluk · kişi × ay</h2>
                        <span className="text-[13px] m-text-3">Sıkışma %{Math.round(settings.weights.squeeze * 100)} · worklog %{Math.round(settings.weights.worklog * 100)} · kapanan iş {settings.useClosed ? `%${Math.round(settings.weights.closed * 100)}` : 'kapalı'}</span>
                    </div>
                    {through === 0 ? <p className="m-0 py-6 text-center text-[14px] m-text-3">{year} için tamamlanmış ay yok.</p> : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[600px] border-separate" style={{ borderSpacing: '3px' }}>
                                <caption className="sr-only">Kişi başına aylık birleşik yoğunluk; hücre seçilince yandaki dökümde açılır</caption>
                                <thead>
                                    <tr>
                                        <th scope="col" className="text-left text-[13px] font-semibold m-text-3 px-2 py-1 min-w-[120px]">Kişi</th>
                                        {MONTHS_TR.slice(0, through).map(mo => <th key={mo} scope="col" className="text-center text-[13px] font-semibold m-text-3 px-0 py-1 w-[42px]">{mo}</th>)}
                                    </tr>
                                </thead>
                                <tbody>
                                    {sortedPeople.map(p => (
                                        <tr key={p.id}>
                                            <th scope="row" className="text-left font-normal text-[14px] m-text px-2 truncate max-w-[160px]">{p.firstName} {p.lastName}</th>
                                            {(intensity.get(p.id) || []).map(m => {
                                                const on = pickedPerson?.id === p.id && pickedMonth === m.month;
                                                const unscored = !!m.squeeze && m.squeeze.scoredShare === 0;
                                                return (
                                                    <td key={m.month} className="p-0">
                                                        <button type="button" aria-pressed={on} onClick={() => setPick({ personId: p.id, month: m.month })}
                                                            aria-label={`${p.firstName} ${p.lastName}, ${MONTH_LONG[m.month - 1]}: ${m.combined === null ? 'veri yok' : `${f1(m.combined)} ${squeezeLabel(m.combined)}${unscored ? ', sıkışma puanı girilmemiş' : ''}`}`}
                                                            className={`w-full h-8 rounded-md border-0 cursor-pointer text-[12.5px] font-semibold m-tabular ${m.combined === null ? 'm-fill m-text-3' : toneOf(m.combined)}`}
                                                            style={{ ...(on ? { outline: '2px solid var(--m-accent)', outlineOffset: 1 } : {}), ...(unscored && !on ? { opacity: 0.55 } : {}) }}>
                                                            {m.combined === null ? '·' : f1(m.combined)}
                                                        </button>
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {through > 0 && <p className="m-0 text-[13px] m-text-3">Soluk hücre: o ay kişinin iş paketlerine sıkışma puanı girilmemiş, 3 sayıldı. Hücreye tıklayınca döküm yanda açılır.</p>}
                </section>

                <section aria-label="Birleşik yoğunluk dökümü" aria-live="polite" className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0">
                    {!detail || !pickedPerson ? <p className="m-0 text-[14px] m-text-3">Bir kişi ve ay seçin.</p> : (
                        <>
                            <div>
                                <span className="text-[13px] m-text-3">Birleşik yoğunluk</span>
                                <h2 className="m-0 text-[17px] font-semibold m-text">{pickedPerson.firstName} {pickedPerson.lastName} · {MONTH_LONG[pickedMonth - 1]}{detail.combined !== null ? `: neden ${f1(detail.combined)}?` : ''}</h2>
                            </div>
                            <Signal title="Sıkışma puanı" score={detail.squeeze?.score} weight={detail.weights.squeeze}
                                note={detail.squeeze
                                    ? `${detail.squeeze.parts.map(p => `${p.hidden ? p.projectName : p.label === 'Genel' ? `${p.projectName} Genel` : p.label} ${f1(p.score)}${p.scored ? '' : ' (boş)'} × ${f2(p.aa)} AA`).join(' · ')} → ağırlıklı ortalama${detail.squeeze.scoredShare < 1 ? ` · ağırlığın ${pctOf(detail.squeeze.scoredShare)}'i girilmiş puandan` : ''}`
                                    : 'O ay planı yok.'} />
                            <Signal title="Worklog doluluğu" score={detail.worklog?.score} weight={detail.weights.worklog}
                                note={detail.worklog
                                    ? `${f1(detail.worklog.hours)} / ${f1(detail.worklog.capacityHours)} sa → ${pctOf(detail.worklog.utilization)} doluluk · kayıt girilen gün ${pctOf(detail.worklog.recordShare)}${detail.shifted ? ` (eşik ${pctOf(settings.lowRecordThreshold)} altında: payı sıkışma puanına kaydı)` : ''}`
                                    : 'Bu kişinin bu yıl worklog kaydı yok; payı diğerlerine dağıldı.'} />
                            <Signal title="Kapanan iş" score={detail.closed?.score} weight={detail.weights.closed} muted
                                note={!settings.useClosed ? 'Sinyal Planlama ayarlarında kapalı.' : detail.closed
                                    ? `${f1(detail.closed.units)} birim, kişinin aylık ortalamasının (${f1(detail.closed.average)}) ${f1(detail.closed.ratio)} katı`
                                    : 'Kapanan işi yok; payı diğerlerine dağıldı.'} />
                            <div className="flex items-center justify-between gap-2 pt-3 border-t m-sep">
                                <span className="text-[15px] font-semibold m-text">Birleşik puan</span>
                                {detail.combined === null ? <span className="m-text-3">veri yok</span>
                                    : <span className={`px-3 py-1 rounded-full text-[14px] font-bold m-tabular ${toneOf(detail.combined)}`}>{f1(detail.combined)} · {squeezeLabel(detail.combined)}</span>}
                            </div>
                        </>
                    )}
                    {onOpenSettings && <button type="button" className="m-btn m-btn-gray self-start" onClick={onOpenSettings}><Icon name="sliders" size={16} />Ağırlıkları değiştir</button>}
                    <p className="m-0 text-[13px] m-text-3">
                        Puanı 4 olan aylar 2027 talebinde {signed(settings.squeezeMargin[4])}, 5 olanlar {signed(settings.squeezeMargin[5])} sıkışma payı olarak önerilir.
                    </p>
                </section>
            </div>
        </div>
    );
};

const Signal: React.FC<{ title: string; score?: number; weight: number; note: string; muted?: boolean }> = ({ title, score, weight, note, muted }) => (
    <div className="flex flex-col gap-1">
        <div className="flex justify-between gap-2 text-[14px]">
            <span className="font-semibold m-text">{title}</span>
            <span className="m-text-3 m-tabular">{score === undefined ? '—' : f1(score)} × %{Math.round(weight * 100)}</span>
        </div>
        <span aria-hidden="true" className="h-2 rounded-full m-fill overflow-hidden">
            <span className="block h-full rounded-full" style={{ width: `${score === undefined ? 0 : (score / 5) * 100}%`, background: muted ? 'var(--m-series-2)' : 'var(--m-series-1)', opacity: weight > 0 ? 1 : 0.35 }}></span>
        </span>
        <span className="text-[12.5px] m-text-3">{note}</span>
    </div>
);

export default SqueezePanel;
