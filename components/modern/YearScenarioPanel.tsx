import React, { useEffect, useMemo, useState } from 'react';
import { Person } from '../../types';
import { ApplyMode } from '../../utils/taskToAllocation';
import { PlanSuggestion } from '../../utils/yearPlan';
import {
    applyScenario, isHire, parseScenarios, personDeltas, PlanInput, PlanSummary, ScenarioChange, ScenarioInput, ScenarioKind, summarizePlan, YearScenario,
} from '../../utils/yearScenario';
import { Icon } from './icons';

/**
 * Yıl planı › Senaryo: kaydedilmiş talebe ve tahsise dokunmadan deneme.
 * Değişiklikler (talep yüzdesi, ayrılan kişi, kapasite değişikliği, işe alım)
 * talep ve kapasiteye uygulanır; öneri yeniden hesaplanıp mevcut planla
 * karşılaştırılır. Senaryolar kişiye özeldir, bu tarayıcıda saklanır.
 */

const MONTH_LONG = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** "Haziran'dan" — Türkçe ayrılma ekleri */
const MONTH_ABL = ["Ocak'tan", "Şubat'tan", "Mart'tan", "Nisan'dan", "Mayıs'tan", "Haziran'dan", "Temmuz'dan", "Ağustos'tan", "Eylül'den", "Ekim'den", "Kasım'dan", "Aralık'tan"];
const KIND_LABEL: Record<ScenarioKind, string> = { demand: 'Proje talebi değişir', leave: 'Kişi ayrılır', capacity: 'Kişinin kapasitesi değişir', hire: 'Yeni kişi alınır' };
const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f2 = (v: number) => (Math.round(v * 100) / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parse = (t: string): number | null => { const n = Number(t.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const fullName = (p: Person) => `${p.firstName} ${p.lastName}`.trim();
const uid = () => Math.random().toString(36).slice(2, 10);
const range = (from: number, to: number) => (from === 1 && to === 12 ? 'bütün yıl' : from === to ? MONTH_LONG[from - 1] : `${MONTH_LONG[from - 1]}–${MONTH_LONG[to - 1]}`);

interface Props {
    year: number;
    input: PlanInput;
    baseSuggestion: PlanSuggestion;
    run: (i: ScenarioInput) => PlanSuggestion;
    people: Map<string, Person>;
    projects: { id: string; name: string }[];
    /** Ayrılma ve kapasite değişikliği için seçilebilecek kişiler */
    personOptions: Person[];
    storageKey: string;
    /** Tahsise yazma (yalnız talep girebilen PY) */
    onApply?: (s: PlanSuggestion, mode: ApplyMode, leavers: ScenarioInput['leavers'], label: string) => void;
}

const useScenarios = (key: string) => {
    const [list, setList] = useState<YearScenario[]>(() => { try { return parseScenarios(localStorage.getItem(key)); } catch { return []; } });
    useEffect(() => { try { setList(parseScenarios(localStorage.getItem(key))); } catch { setList([]); } }, [key]);
    const save = (next: YearScenario[]) => {
        setList(next);
        try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* özel pencere: oturum içinde kalır */ }
    };
    return [list, save] as const;
};

interface Draft { kind: ScenarioKind; projectId: string; personId: string; pct: string; aa: string; from: number; to: number; label: string }

const YearScenarioPanel: React.FC<Props> = ({ year, input, baseSuggestion, run, people, projects, personOptions, storageKey, onApply }) => {
    const [all, saveAll] = useScenarios(storageKey);
    const scenarios = all.filter(s => s.year === year);
    const [activeId, setActiveId] = useState<string | null>(null);
    const active = scenarios.find(s => s.id === activeId) || scenarios[0];
    const [draft, setDraft] = useState<Draft>({ kind: 'demand', projectId: '', personId: '', pct: '20', aa: '1', from: 1, to: 12, label: 'Yeni kişi' });
    const projectName = useMemo(() => new Map(projects.map(p => [p.id, p.name])), [projects]);

    const update = (s: YearScenario) => saveAll(all.map(x => (x.id === s.id ? { ...s, updatedAt: new Date().toISOString() } : x)));
    const create = () => {
        const n = scenarios.length + 1;
        const s: YearScenario = { id: uid(), name: `Senaryo ${n}`, year, changes: [], updatedAt: new Date().toISOString() };
        saveAll([...all, s]);
        setActiveId(s.id);
    };
    const remove = (s: YearScenario) => {
        if (!window.confirm(`"${s.name}" silinsin mi?`)) return;
        saveAll(all.filter(x => x.id !== s.id));
        setActiveId(null);
    };

    const scenarioInput = useMemo(() => (active ? applyScenario(input, active.changes) : null), [input, active]);
    const scenarioSuggestion = useMemo(() => (scenarioInput ? run(scenarioInput) : null), [scenarioInput, run]);
    const baseSummary = useMemo(() => summarizePlan(input, baseSuggestion), [input, baseSuggestion]);
    const scenSummary = useMemo(() => (scenarioInput && scenarioSuggestion ? summarizePlan(scenarioInput, scenarioSuggestion) : null), [scenarioInput, scenarioSuggestion]);
    const deltas = useMemo(() => (scenarioSuggestion ? personDeltas(baseSuggestion, scenarioSuggestion) : []), [baseSuggestion, scenarioSuggestion]);

    const nameOf = (id: string) => (isHire(id) ? scenarioInput?.hires[id] || 'Yeni kişi' : people.get(id) ? fullName(people.get(id)!) : id);
    const describe = (c: ScenarioChange): string => {
        if (c.kind === 'demand') return `${projectName.get(c.projectId) || 'Proje'} talebi ${range(c.from, c.to)} ${c.pct >= 0 ? '+' : '−'}%${Math.abs(c.pct)}`;
        if (c.kind === 'leave') return `${nameOf(c.personId)} ${MONTH_ABL[c.from - 1]} itibaren ayrılır`;
        if (c.kind === 'capacity') return `${nameOf(c.personId)} ${range(c.from, c.to)} ${f2(c.aa)} AA kullanılabilir`;
        return `${c.label} (${f2(c.aa)} AA) ${MONTH_ABL[c.from - 1]} itibaren${c.projectId ? ` · önce ${projectName.get(c.projectId) || 'proje'}` : ''}`;
    };

    const draftChange = (): ScenarioChange | null => {
        const id = uid();
        if (draft.kind === 'demand') { const pct = parse(draft.pct); return draft.projectId && pct !== null && pct >= -100 ? { id, kind: 'demand', projectId: draft.projectId, pct, from: draft.from, to: draft.to } : null; }
        if (draft.kind === 'leave') return draft.personId ? { id, kind: 'leave', personId: draft.personId, from: draft.from } : null;
        if (draft.kind === 'capacity') { const aa = parse(draft.aa); return draft.personId && aa !== null && aa >= 0 && aa <= 1.5 ? { id, kind: 'capacity', personId: draft.personId, aa, from: draft.from, to: draft.to } : null; }
        const aa = parse(draft.aa);
        return draft.label.trim() && aa !== null && aa > 0 && aa <= 1.5 ? { id, kind: 'hire', label: draft.label.trim(), aa, from: draft.from, ...(draft.projectId ? { projectId: draft.projectId } : {}) } : null;
    };
    const pending = draftChange();
    const add = () => { if (active && pending) update({ ...active, changes: [...active.changes, pending] }); };

    const metric = (label: string, k: keyof PlanSummary, opts: { better?: 'up' | 'down'; digits?: 1 | 0 } = {}) => {
        if (!scenSummary) return null;
        const b = baseSummary[k], s = scenSummary[k], d = s - b;
        const fmt = (v: number) => (opts.digits === 0 ? String(Math.round(v)) : f1(v));
        const good = opts.better === 'up' ? d > 0.04 : opts.better === 'down' ? d < -0.04 : false;
        const bad = opts.better === 'up' ? d < -0.04 : opts.better === 'down' ? d > 0.04 : false;
        return (
            <tr key={k}>
                <th scope="row" className="text-left font-normal text-[14px] m-text-2 py-1.5 pr-3">{label}</th>
                <td className="text-right text-[14px] m-tabular m-text-2 px-3">{fmt(b)}</td>
                <td className="text-right text-[14px] m-tabular font-semibold m-text px-3">{fmt(s)}</td>
                <td className={`text-right text-[14px] m-tabular font-semibold pl-3 ${good ? 'm-ink-ok' : bad ? 'm-ink-bad' : 'm-text-3'}`}>{Math.abs(d) < 0.05 ? '—' : `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}`}</td>
            </tr>
        );
    };

    const monthSelect = (label: string, value: number, onChange: (v: number) => void) => (
        <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">{label}
            <select aria-label={label === '–' ? 'Bitiş ayı' : label} className="m-input !h-9 !py-0 !w-auto text-[13px]" value={value} onChange={e => onChange(Number(e.target.value))}>
                {MONTH_LONG.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
        </label>
    );
    const hireCount = active?.changes.filter(c => c.kind === 'hire').length || 0;

    return (
        <section aria-label="Senaryo" className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-4 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="m-0 text-[19px] font-semibold m-text">4 · Senaryo · {year}</h2>
                    <p className="m-0 mt-0.5 text-[14px] m-text-3 max-w-[760px]">
                        "Proje %20 büyürse", "bir kişi Haziran'da ayrılırsa" gibi denemeler. Kaydedilmiş talebe ve tahsise dokunmaz; öneri yeniden hesaplanır ve mevcut planla karşılaştırılır. Senaryolar yalnız sizde, bu tarayıcıda saklanır.
                    </p>
                </div>
                <button type="button" className="m-btn m-btn-gray" onClick={create}><Icon name="plus" size={16} /> Yeni senaryo</button>
            </div>

            {!active ? (
                <p className="m-0 py-4 text-center text-[14px] m-text-3">Henüz senaryo yok. "Yeni senaryo" ile başlayın.</p>
            ) : (
                <>
                    <div className="flex flex-wrap items-center gap-2">
                        {scenarios.length > 1 && (
                            <div role="radiogroup" aria-label="Senaryolar" className="m-segmented">
                                {scenarios.map(s => (
                                    <button key={s.id} type="button" role="radio" aria-checked={s.id === active.id} className="m-segment" onClick={() => setActiveId(s.id)}>{s.name}</button>
                                ))}
                            </div>
                        )}
                        <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">Ad
                            <input aria-label="Senaryo adı" className="m-input !h-9 !py-0 !w-[200px] text-[13.5px]" value={active.name} maxLength={60}
                                onChange={e => update({ ...active, name: e.target.value })} onBlur={e => { if (!e.target.value.trim()) update({ ...active, name: 'Senaryo' }); }} />
                        </label>
                        <button type="button" className="m-btn m-btn-gray !min-h-[34px]" onClick={() => remove(active)}><Icon name="trash" size={15} /> Sil</button>
                    </div>

                    <div role="group" aria-label="Değişiklik ekle" className="flex flex-wrap items-center gap-2 rounded-xl m-fill-2 px-3 py-2">
                        <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">Değişiklik
                            <select aria-label="Değişiklik türü" className="m-input !h-9 !py-0 !w-auto text-[13px]" value={draft.kind} onChange={e => setDraft(d => ({ ...d, kind: e.target.value as ScenarioKind, from: e.target.value === 'leave' ? 6 : e.target.value === 'hire' ? 9 : 1, to: 12 }))}>
                                {(Object.keys(KIND_LABEL) as ScenarioKind[]).map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                            </select>
                        </label>
                        {(draft.kind === 'demand' || draft.kind === 'hire') && (
                            <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">{draft.kind === 'hire' ? 'Öncelik' : 'Proje'}
                                <select aria-label={draft.kind === 'hire' ? 'Öncelikli proje' : 'Proje'} className="m-input !h-9 !py-0 !w-auto max-w-[220px] text-[13px]" value={draft.projectId} onChange={e => setDraft(d => ({ ...d, projectId: e.target.value }))}>
                                    <option value="">{draft.kind === 'hire' ? 'Ekip geneli' : 'Proje seçin'}</option>
                                    {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                            </label>
                        )}
                        {(draft.kind === 'leave' || draft.kind === 'capacity') && (
                            <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">Kişi
                                <select aria-label="Kişi" className="m-input !h-9 !py-0 !w-auto max-w-[220px] text-[13px]" value={draft.personId} onChange={e => setDraft(d => ({ ...d, personId: e.target.value }))}>
                                    <option value="">Kişi seçin</option>
                                    {personOptions.map(p => <option key={p.id} value={p.id}>{fullName(p)}</option>)}
                                </select>
                            </label>
                        )}
                        {draft.kind === 'hire' && (
                            <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">Ad
                                <input aria-label="Yeni kişinin adı" className="m-input !h-9 !py-0 !w-[150px] text-[13px]" value={draft.label} maxLength={40} onChange={e => setDraft(d => ({ ...d, label: e.target.value }))} />
                            </label>
                        )}
                        {draft.kind === 'demand' && (
                            <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">Değişim %
                                <input aria-label="Talep değişimi yüzde" className="m-input !h-9 !py-0 !w-[64px] text-center text-[13px]" inputMode="decimal" value={draft.pct} onChange={e => setDraft(d => ({ ...d, pct: e.target.value }))} />
                            </label>
                        )}
                        {(draft.kind === 'capacity' || draft.kind === 'hire') && (
                            <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">AA
                                <input aria-label="Kullanılabilir AA" className="m-input !h-9 !py-0 !w-[64px] text-center text-[13px]" inputMode="decimal" value={draft.aa} onChange={e => setDraft(d => ({ ...d, aa: e.target.value }))} />
                            </label>
                        )}
                        {monthSelect(draft.kind === 'leave' || draft.kind === 'hire' ? 'Başlangıç' : 'Aylar', draft.from, v => setDraft(d => ({ ...d, from: v, to: Math.max(d.to, v) })))}
                        {(draft.kind === 'demand' || draft.kind === 'capacity') && monthSelect('–', draft.to, v => setDraft(d => ({ ...d, to: v, from: Math.min(d.from, v) })))}
                        <button type="button" className="m-btn m-btn-primary !min-h-[34px]" disabled={!pending} onClick={add}>Ekle</button>
                    </div>

                    {active.changes.length === 0 ? (
                        <p className="m-0 text-[14px] m-text-3">Bu senaryoda değişiklik yok; sonuç mevcut planla aynı.</p>
                    ) : (
                        <ul aria-label="Senaryodaki değişiklikler" className="list-none m-0 p-0 flex flex-wrap gap-2">
                            {active.changes.map(c => (
                                <li key={c.id} className={`inline-flex items-center gap-1.5 pl-3 pr-1 py-1 rounded-full text-[13.5px] ${c.kind === 'leave' ? 'm-tone-bad' : c.kind === 'hire' ? 'm-tone-ok' : 'm-tone-accent'}`}>
                                    {describe(c)}
                                    <button type="button" aria-label={`Kaldır: ${describe(c)}`} className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-black/10"
                                        onClick={() => update({ ...active, changes: active.changes.filter(x => x.id !== c.id) })}><Icon name="x" size={14} /></button>
                                </li>
                            ))}
                        </ul>
                    )}

                    {scenSummary && scenarioSuggestion && scenarioInput && (
                        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                            <div className="min-w-0">
                                <h3 className="m-0 mb-1 text-[15px] font-semibold m-text">Mevcut plan ile karşılaştırma (yıl, AA)</h3>
                                <table className="w-full border-collapse">
                                    <caption className="sr-only">{active.name} ile mevcut plan karşılaştırması</caption>
                                    <thead>
                                        <tr className="text-[12.5px] m-text-3">
                                            <th scope="col" className="text-left font-semibold py-1">Ölçüt</th>
                                            <th scope="col" className="text-right font-semibold px-3">Mevcut</th>
                                            <th scope="col" className="text-right font-semibold px-3">Senaryo</th>
                                            <th scope="col" className="text-right font-semibold pl-3">Fark</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {metric('Talep', 'demand')}
                                        {metric('Ekibin kalan kapasitesi', 'capacity', { better: 'up' })}
                                        {metric('Dağıtılan', 'assigned')}
                                        {metric('Açık', 'gap', { better: 'down' })}
                                        {metric('Bölümden önerilen', 'deptAA')}
                                        {hireCount > 0 && metric('Yeni kişilere düşen', 'hireAA')}
                                        {metric('%95 üstü dolu kişi-ay', 'busyMonths', { better: 'down', digits: 0 })}
                                    </tbody>
                                </table>
                                {projects.length > 0 && (
                                    <ul aria-label="Proje açıkları" className="list-none m-0 mt-3 p-0 flex flex-col gap-1 text-[13.5px]">
                                        {projects.map(p => {
                                            const b = (baseSuggestion.gap[p.id] || []).reduce((s, v) => s + v, 0);
                                            const s = (scenarioSuggestion.gap[p.id] || []).reduce((x, v) => x + v, 0);
                                            const dem = (scenarioInput.demand[p.id] || []).reduce((x, v) => x + v, 0);
                                            return (
                                                <li key={p.id} className="flex justify-between gap-3">
                                                    <span className="m-text-2 truncate">{p.name} · talep {f1(dem)} AA</span>
                                                    <span className={`m-tabular font-semibold ${s > 0.05 ? 'm-ink-bad' : 'm-ink-ok'}`}>{s > 0.05 ? `açık ${f1(s)} AA` : 'karşılanıyor'}{Math.abs(s - b) > 0.05 ? ` (mevcut ${f1(b)})` : ''}</span>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                            <div className="min-w-0">
                                <h3 className="m-0 mb-1 text-[15px] font-semibold m-text">Kişi yükü değişimi (yıl, AA)</h3>
                                {deltas.length === 0 ? (
                                    <p className="m-0 text-[14px] m-text-3">Kişi yükleri değişmiyor.</p>
                                ) : (
                                    <table className="w-full border-collapse">
                                        <caption className="sr-only">Senaryoda yükü değişen kişiler</caption>
                                        <thead>
                                            <tr className="text-[12.5px] m-text-3">
                                                <th scope="col" className="text-left font-semibold py-1">Kişi</th>
                                                <th scope="col" className="text-right font-semibold px-3">Mevcut</th>
                                                <th scope="col" className="text-right font-semibold px-3">Senaryo</th>
                                                <th scope="col" className="text-right font-semibold pl-3">Fark</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {deltas.slice(0, 10).map(d => (
                                                <tr key={d.personId}>
                                                    <th scope="row" className="text-left font-normal text-[14px] m-text py-1 pr-3">
                                                        {nameOf(d.personId)}
                                                        {isHire(d.personId) && <span className="ml-1.5 text-[11.5px] font-semibold px-1.5 py-0.5 rounded-md m-tone-ok whitespace-nowrap">yeni</span>}
                                                        {scenarioSuggestion.newPeople.includes(d.personId) && <span className="ml-1.5 text-[11.5px] font-semibold px-1.5 py-0.5 rounded-md m-tone-warn whitespace-nowrap">bölümden</span>}
                                                    </th>
                                                    <td className="text-right text-[14px] m-tabular m-text-2 px-3">{f1(d.base)}</td>
                                                    <td className="text-right text-[14px] m-tabular font-semibold m-text px-3">{f1(d.scenario)}</td>
                                                    <td className={`text-right text-[14px] m-tabular font-semibold pl-3 ${d.delta > 0 ? 'm-ink-warn' : 'm-text-2'}`}>{d.delta > 0 ? '+' : '−'}{f1(Math.abs(d.delta))}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                                {deltas.length > 10 && <p className="m-0 mt-1 text-[13px] m-text-3">+{deltas.length - 10} kişi daha</p>}
                            </div>
                        </div>
                    )}

                    {onApply && scenarioSuggestion && scenarioInput && active.changes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button type="button" className="m-btn m-btn-gray" onClick={() => onApply(scenarioSuggestion, 'fill', scenarioInput.leavers, active.name)}>Senaryoyla boş ayları doldur</button>
                            <button type="button" className="m-btn m-btn-primary" onClick={() => onApply(scenarioSuggestion, 'overwrite', scenarioInput.leavers, active.name)}>Senaryoyla tahsise yaz (üzerine)</button>
                            <p className="m-0 text-[13px] m-text-3 basis-full">
                                Talep değişiklikleri kayıtlı talebe işlenmez; yalnız dağılım tahsise yazılır.{hireCount > 0 ? ' Yeni kişilerin payı yazılmaz (henüz kişi kaydı yok), o projelerde açık olarak kalır.' : ''}
                            </p>
                        </div>
                    )}
                </>
            )}
        </section>
    );
};

export default YearScenarioPanel;
