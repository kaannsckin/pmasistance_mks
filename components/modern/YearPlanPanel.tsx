import React, { useCallback, useMemo, useState } from 'react';
import { DemandRule, Person, PlanLock, PlanLockStatus, PlanningSettings, ProjectDemand, WorkspaceData } from '../../types';
import { elapsedMonths } from '../../utils/actualsSummary';
import { canApprovePlan, getPlanLockStatus, MONTHS_TR } from '../../utils/allocations';
import { PersonWorkItem } from '../../utils/personWorklog';
import { canEditProjectContent, Identity, visiblePersonIds, visibleProjectIds } from '../../utils/rbac';
import { AllocationSuggestion, ApplyMode } from '../../utils/taskToAllocation';
import { homeDepartment } from '../../utils/teamScope';
import JiraUpdateButton from './JiraUpdateButton';
import YearPlanApproval, { ApprovalRow } from './YearPlanApproval';
import YearScenarioPanel from './YearScenarioPanel';
import { PlanInput, scenarioStorageKey, ScenarioInput, withLeaverRows } from '../../utils/yearScenario';
import {
    baseProfile, BaseProfile, defaultDemand, demandMonths, DemandMonths, demandOf, marginRates, MarginRates, monthRanges,
    parsePastedMonths, personCapacity, PersonCapacity, PlanSuggestion, scaleDemand, setDemandRange, SQUEEZED_CAP, suggestPlan, summarizeMoves, toAllocationSuggestions,
} from '../../utils/yearPlan';

/**
 * Ekip ve kapasite › Yıl planı: proje talebi (yıllık hedef, dağıtım kuralı,
 * sıkışma payı), kişi kapasitesi (başka projeler ve dış yük düşülür), talep ile
 * kapasite arasındaki açık ve dağılım önerisi; öneri tahsis tablosuna yazılır.
 * Talebi projenin PY'si girer; diğerleri girilmiş talebi okur. Senaryo
 * bölümü kayıtsız denemeler yapar; Onay ve kilit bölümü projenin yıl planını
 * onaya gönderir ve kilitler (kilitliyken talep salt okunur).
 */

const MONTH_LONG = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const RULE_LABEL: Record<DemandRule, string> = { profile: 'Taban oranı', equal: 'Eşit', manual: 'Elle' };
const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f2 = (v: number) => (Math.round(v * 100) / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parse = (t: string): number | null => { const n = Number(t.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const fullName = (p: Person) => `${p.firstName} ${p.lastName}`.trim();
const fillTone = (v: number) => (v > 1.0001 ? 'm-tone-bad' : v >= 0.9 ? 'm-tone-warn' : v >= 0.7 ? 'm-tone-ok' : 'm-tone-accent');

/** Yazarken metni korur, alandan çıkınca değeri bildirir */
const NumCell: React.FC<{ label: string; value: number; onCommit: (v: number) => void; disabled?: boolean; className?: string; digits?: 1 | 2 }> = ({ label, value, onCommit, disabled, className, digits = 2 }) => {
    const [text, setText] = useState<string | null>(null);
    const shown = digits === 1 ? f1(value) : f2(value);
    const commit = () => { if (text !== null) { const n = parse(text); if (n !== null && Math.abs(n - value) > 0.001) onCommit(n); } setText(null); };
    return (
        <input aria-label={label} inputMode="decimal" disabled={disabled} value={text ?? shown}
            className={`m-input !h-9 !py-0 !px-0.5 w-full text-center text-[13px] font-semibold m-tabular ${className || ''}`}
            onFocus={e => { setText(shown); e.currentTarget.select(); }}
            onChange={e => setText(e.target.value)} onBlur={commit}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setText(null); e.currentTarget.blur(); } }} />
    );
};

interface Props {
    workspace: WorkspaceData;
    identity: Identity;
    /** Planlanan yıl (taban = bir önceki yıl) */
    year: number;
    people: Person[];
    /** Taban yılın worklog kayıtları (dış yük ortalaması için) */
    baseItems: PersonWorkItem[];
    settings: PlanningSettings;
    planLocks: PlanLock[];
    onSaveDemand?: (projectId: string, demand: ProjectDemand | null) => void;
    onSaveExternalLoad?: (personId: string, year: number, aa: number | null) => void;
    onApply?: (year: number, items: { projectId: string; suggestions: AllocationSuggestion[] }[], mode: ApplyMode) => void;
    onOpenSettings?: () => void;
    /** Taban yılın kişi bazlı Jira worklog'larını getirir (dış yük için) */
    onLoadBase?: (people: Person[]) => Promise<string>;
    onLockAction?: (projectId: string, year: number, status: PlanLockStatus, reason?: string) => void;
}

interface DemandRow {
    projectId: string;
    name: string;
    editable: boolean;
    owned: boolean;
    lock: PlanLockStatus;
    saved: boolean;
    demand: ProjectDemand;
    profile: BaseProfile;
    rates: MarginRates;
    computed: DemandMonths;
}

const YearPlanPanel: React.FC<Props> = ({ workspace, identity, year, people, baseItems, settings, planLocks, onSaveDemand, onSaveExternalLoad, onApply, onOpenSettings, onLoadBase, onLockAction }) => {
    const base = year - 1;
    const through = elapsedMonths(base);
    const visible = useMemo(() => visibleProjectIds(workspace, identity), [workspace, identity]);
    const [selected, setSelected] = useState<string | null>(null);
    const [useDept, setUseDept] = useState(true);
    const [range, setRange] = useState({ from: 1, to: 12, value: '' });
    const [pasteError, setPasteError] = useState('');

    // 1. Talep
    const rows: DemandRow[] = useMemo(() => {
        const owned = workspace.projects.filter(p => canEditProjectContent(workspace, identity, p.id) && p.status !== 'tamamlandi');
        const list = owned.length ? owned : workspace.projects.filter(p => visible.has(p.id) && demandOf(p, year));
        return list.map(p => {
            const profile = baseProfile(workspace, p.id, base, through);
            const stored = demandOf(p, year);
            const demand = stored || defaultDemand(profile, year);
            const rates = marginRates(p, workspace, base, settings);
            const lock = getPlanLockStatus(planLocks, p.id, year);
            const isOwned = owned.includes(p);
            // Onay bekleyen ya da kilitli planın talebi değişmez
            return { projectId: p.id, name: p.name, owned: isOwned, lock, editable: !!onSaveDemand && isOwned && lock === 'draft', saved: !!stored, demand, profile, rates, computed: demandMonths(demand, profile, rates) };
        }).sort((a, b) => b.computed.total - a.computed.total || a.name.localeCompare(b.name, 'tr'));
    }, [workspace, identity, visible, year, base, through, settings, onSaveDemand, planLocks]);
    const editableRows = rows.filter(r => r.editable);
    const sel = rows.find(r => r.projectId === selected && r.editable) || editableRows[0];
    const save = (r: DemandRow, d: ProjectDemand) => onSaveDemand?.(r.projectId, { ...d, year, updatedAt: new Date().toISOString() });
    const totals = useMemo(() => {
        const months = Array.from({ length: 12 }, (_, i) => rows.reduce((s, r) => s + r.computed.months[i], 0));
        return { months, base: rows.reduce((s, r) => s + r.profile.total, 0), target: rows.reduce((s, r) => s + (r.demand.rule === 'manual' ? r.computed.base.reduce((a, b) => a + b, 0) : r.demand.target), 0), margin: rows.reduce((s, r) => s + r.computed.marginTotal, 0), total: rows.reduce((s, r) => s + r.computed.total, 0) };
    }, [rows]);

    // 2. Kapasite
    // Onay bekleyen ya da kilitli proje öneriye girmez: tahsisteki planı kişinin "başka projeler" yükü olur
    const openRows = useMemo(() => rows.filter(r => r.lock === 'draft'), [rows]);
    const frozenRows = rows.filter(r => r.lock !== 'draft');
    const planned = useMemo(() => new Set(openRows.map(r => r.projectId)), [openRows]);
    const openDemand = openRows.reduce((s, r) => s + r.computed.total, 0);
    const visiblePeople = useMemo(() => visiblePersonIds(workspace, identity), [workspace, identity]);
    const team = useMemo(() => {
        const ids = new Set(people.map(p => p.id));
        workspace.allocations.forEach(a => { if (a.year === base && planned.has(a.projectId) && visiblePeople.has(a.personId)) ids.add(a.personId); });
        return workspace.people.filter(p => ids.has(p.id)).sort((a, b) => fullName(a).localeCompare(fullName(b), 'tr'));
    }, [workspace, people, base, planned, visiblePeople]);
    const home = homeDepartment(workspace, identity);
    const candidates = useMemo(() => {
        const ids = new Set(team.map(p => p.id));
        return workspace.people.filter(p => home && p.departmentCode === home && visiblePeople.has(p.id) && !ids.has(p.id) && (p.availableAA ?? 1) > 0);
    }, [workspace.people, team, home, visiblePeople]);
    const capacity = useMemo(() => {
        const out: Record<string, PersonCapacity> = {};
        for (const p of [...team, ...candidates]) out[p.id] = personCapacity(workspace, p, { year, base, through, planned, items: baseItems });
        return out;
    }, [workspace, team, candidates, year, base, through, planned, baseItems]);
    const avg = (c: PersonCapacity, k: 'available' | 'leave' | 'other' | 'external' | 'remaining') => c.months.reduce((s, m) => s + m[k], 0) / 12;
    const teamRemaining = team.reduce((s, p) => s + capacity[p.id].months.reduce((a, m) => a + m.remaining, 0), 0);

    // 3. Öneri
    const planInput: PlanInput = useMemo(() => ({
        capacity,
        demand: Object.fromEntries(openRows.map(r => [r.projectId, r.computed.months])),
        team: team.map(p => p.id),
        candidates: useDept ? candidates.map(p => p.id) : [],
    }), [capacity, openRows, team, candidates, useDept]);
    const run = useCallback((i: PlanInput & { preferred?: Record<string, string[]> }) => suggestPlan(workspace, { base, through, ...i }), [workspace, base, through]);
    const suggestion = useMemo(() => run(planInput), [run, planInput]);
    const moves = useMemo(() => summarizeMoves(suggestion.moves), [suggestion]);
    const byId = useMemo(() => new Map(workspace.people.map(p => [p.id, p])), [workspace.people]);
    const projectName = useMemo(() => new Map(workspace.projects.map(p => [p.id, p.name])), [workspace.projects]);
    const shownPeople = useMemo(() => [...team, ...candidates.filter(p => suggestion.newPeople.includes(p.id))], [team, candidates, suggestion]);
    const locked = rows.filter(r => r.owned && r.lock !== 'draft');
    const applySuggestion = (s: PlanSuggestion, mode: ApplyMode, label?: string) => {
        if (!onApply) return;
        const items = editableRows.map(r => ({ projectId: r.projectId, suggestions: toAllocationSuggestions(s, r.projectId, workspace.people, mode) })).filter(i => i.suggestions.length);
        if (!items.length) return;
        const what = label ? `"${label}" senaryosunun önerisiyle` : 'öneriyle';
        const text = mode === 'fill'
            ? `${year} tahsisinde ${items.length} projenin boş plan ayları ${what} doldurulsun mu? Dolu aylar korunur.`
            : `${year} tahsisinde ${items.length} projede önerideki kişilerin 12 ayı ${what} değiştirilsin mi? Öneride olmayan kişilerin satırlarına dokunulmaz.`;
        if (window.confirm(`${text}${locked.length ? ` ${locked.map(r => r.name).join(', ')} onayda ya da kilitli; yazılmaz.` : ''}`)) onApply(year, items, mode);
    };
    const apply = (mode: ApplyMode) => applySuggestion(suggestion, mode);
    const applyScenarioPlan = (s: PlanSuggestion, mode: ApplyMode, leavers: ScenarioInput['leavers'], label: string) => {
        const had = (personId: string, projectId: string) => workspace.allocations.some(a => a.year === year && a.personId === personId && a.projectId === projectId);
        applySuggestion(mode === 'overwrite' ? withLeaverRows(s, leavers, had, editableRows.map(r => r.projectId)) : s, mode, label);
    };

    // 4–5. Senaryo, onay ve kilit
    const scenarioKey = scenarioStorageKey(workspace.cloudWorkspaceId || 'yerel', identity.personId || identity.role);
    const approvalRows: ApprovalRow[] = useMemo(() => {
        const approver = canApprovePlan(identity);
        const list = workspace.projects.filter(p => p.status !== 'tamamlandi' && (canEditProjectContent(workspace, identity, p.id)
            || (approver && visible.has(p.id) && getPlanLockStatus(planLocks, p.id, year) !== 'draft')));
        return list.map(p => {
            const rowsOf = workspace.allocations.filter(a => a.projectId === p.id && a.year === year);
            const plannedAA = rowsOf.reduce((s, a) => s + (Object.values(a.plan || {}) as number[]).reduce((x, v) => x + (v || 0), 0), 0);
            const stored = demandOf(p, year);
            const row = rows.find(r => r.projectId === p.id);
            return {
                projectId: p.id, name: p.name,
                demand: row && (stored || row.owned) ? row.computed.total : null,
                planned: Math.round(plannedAA * 100) / 100,
                people: new Set(rowsOf.filter(a => (Object.values(a.plan || {}) as number[]).some(v => (v || 0) > 0)).map(a => a.personId)).size,
            };
        }).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    }, [workspace, identity, visible, planLocks, year, rows]);

    const monthCell = (r: DemandRow, i: number) => {
        const v = r.computed.months[i];
        const rate = r.demand.applyMargin ? r.rates.rate[i] : 0;
        const mark = rate > 0 ? '▲' : rate < 0 ? '▼' : '';
        const marginNote = rate ? ` · sıkışma payı ${rate > 0 ? '+' : '−'}%${Math.round(Math.abs(rate) * 100)} (${f2(r.computed.margin[i])} AA, ${base} puanı ${String(r.rates.score[i]).replace('.', ',')})` : '';
        const label = `${r.name}, ${MONTH_LONG[i]} ${year} talebi${marginNote}`;
        return (
            <td key={i} className="p-0 relative" title={rate ? `${f2(r.computed.base[i])} + ${f2(r.computed.margin[i])} sıkışma payı` : undefined}>
                {r.editable ? (
                    <NumCell label={label} value={r.computed.base[i]} className={rate > 0 ? 'm-tone-warn' : rate < 0 ? 'm-tone-accent' : ''}
                        onCommit={n => save(r, setDemandRange(r.demand, r.computed.base, i + 1, i + 1, n))} />
                ) : (
                    <span aria-label={`${label}: ${f2(v)} AA`} role="img" className={`h-9 rounded-lg flex items-center justify-center text-[13.5px] font-semibold m-tabular ${rate > 0 ? 'm-tone-warn' : rate < 0 ? 'm-tone-accent' : 'm-fill-2 m-text'}`}>{v > 0.004 ? f2(v) : '—'}</span>
                )}
                {mark && <span aria-hidden="true" className="absolute top-0.5 right-1 text-[8px] m-text-2 pointer-events-none">{mark}</span>}
            </td>
        );
    };

    return (
        <div className="flex flex-col gap-5">
            <p className="m-0 text-[14.5px] m-text-2 max-w-[880px]">
                {year} planı, {base} tabanından: önce projelerin talebi, sonra kişilerin kalan kapasitesi, ardından dağılım önerisi. Öneri tahsis tablosuna yazılır; senaryolarla denenir, plan oturunca onaya gönderilip kilitlenir.
            </p>

            <section aria-label="Proje talebi" className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="m-0 text-[19px] font-semibold m-text">1 · Proje talebi · {year} (AA)</h2>
                        <p className="m-0 mt-0.5 text-[14px] m-text-3 max-w-[720px]">
                            Satırlar {base} gerçekleşeniyle gelir (tamamlanan aylar tahsis gerçekleşeni, kalanı plan). Yıllık hedefi yazın, aylara seçilen kurala göre dağılsın; bir ayı değiştirince satır "Elle" kurala geçer.
                        </p>
                    </div>
                </div>
                {sel && (
                    <div role="toolbar" aria-label={`Seçili satır: ${sel.name}`} className="flex flex-wrap items-center gap-2 rounded-xl m-fill-2 px-3 py-2">
                        <span className="text-[13px] font-semibold m-text-2">Seçili satır · {sel.name}:</span>
                        <button type="button" className="m-btn m-btn-gray !min-h-[34px]" onClick={() => save(sel, scaleDemand(sel.demand, 1.1))}>%+10</button>
                        <button type="button" className="m-btn m-btn-gray !min-h-[34px]" onClick={() => save(sel, scaleDemand(sel.demand, 0.9))}>%−10</button>
                        <span aria-hidden="true" className="w-px h-6 m-fill" />
                        <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">Ay aralığı
                            <select className="m-input !h-9 !py-0 !w-auto text-[13px]" value={range.from} onChange={e => setRange(r => ({ ...r, from: Number(e.target.value), to: Math.max(r.to, Number(e.target.value)) }))}>
                                {MONTH_LONG.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                            </select>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">–<span className="sr-only">bitiş ayı</span>
                            <select className="m-input !h-9 !py-0 !w-auto text-[13px]" value={range.to} onChange={e => setRange(r => ({ ...r, to: Number(e.target.value), from: Math.min(r.from, Number(e.target.value)) }))}>
                                {MONTH_LONG.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                            </select>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">değer
                            <input className="m-input !h-9 !py-0 !w-[64px] text-center text-[13px]" inputMode="decimal" value={range.value} onChange={e => setRange(r => ({ ...r, value: e.target.value }))} />
                        </label>
                        <button type="button" className="m-btn m-btn-primary !min-h-[34px]" disabled={parse(range.value) === null}
                            onClick={() => { const n = parse(range.value); if (n !== null) save(sel, setDemandRange(sel.demand, sel.computed.base, range.from, range.to, n)); }}>Uygula</button>
                        <span aria-hidden="true" className="w-px h-6 m-fill" />
                        <label className="inline-flex items-center gap-2 text-[13px] font-semibold m-text-2">
                            <input type="checkbox" checked={sel.demand.applyMargin} onChange={e => save(sel, { ...sel.demand, applyMargin: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--m-accent)' }} />
                            Sıkışma payını uygula
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[13px] m-text-2">Excel'den yapıştır
                            <input className="m-input !h-9 !py-0 !w-[150px] text-[13px]" placeholder="12 ayı yapıştırın" value=""
                                onChange={() => undefined}
                                onPaste={e => {
                                    e.preventDefault();
                                    const m = parsePastedMonths(e.clipboardData.getData('text'));
                                    if (!m) { setPasteError("12 ay bekleniyordu: Excel'de bir satırı (Ocak–Aralık) kopyalayın."); return; }
                                    setPasteError('');
                                    save(sel, { ...sel.demand, rule: 'manual', months: Object.fromEntries(m.map((v, i) => [i + 1, v])), target: Math.round(m.reduce((a, b) => a + b, 0) * 100) / 100 });
                                }} />
                        </label>
                        {sel.saved && <button type="button" className="m-btn m-btn-gray !min-h-[34px]" onClick={() => onSaveDemand?.(sel.projectId, null)}>Tabana döndür</button>}
                        {pasteError && <span role="alert" className="text-[13px] m-ink-bad">{pasteError}</span>}
                    </div>
                )}
                {rows.length === 0 ? (
                    <p className="m-0 py-8 text-center text-[15px] m-text-3">Talep girişi projelerin PY'lerine açık; görebildiğin projelerde {year} için girilmiş talep yok.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[940px] border-separate" style={{ borderSpacing: '3px' }}>
                            <caption className="sr-only">{year} proje talebi; ▲ sıkışma payı eklenen ay</caption>
                            <thead>
                                <tr>
                                    <th scope="col" className="text-left text-[13px] font-semibold m-text-3 px-2 py-1.5 min-w-[150px]">Proje</th>
                                    <th scope="col" className="text-center text-[13px] font-semibold m-text-3 px-1 w-[66px]">{year} hedef</th>
                                    <th scope="col" className="text-center text-[13px] font-semibold m-text-3 px-1 w-[100px]">Dağıtım</th>
                                    {MONTHS_TR.map(m => <th key={m} scope="col" className="text-center text-[13px] font-semibold m-text-3 px-0 w-[46px]">{m}</th>)}
                                    <th scope="col" className="text-right text-[13px] font-semibold m-text-3 px-2">Toplam</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map(r => {
                                    const on = r.editable && sel?.projectId === r.projectId;
                                    return (
                                        <tr key={r.projectId} className={on ? 'm-fill-2' : undefined}>
                                            <th scope="row" className="text-left font-normal px-1">
                                                {r.editable ? (
                                                    <button type="button" aria-pressed={on} onClick={() => setSelected(r.projectId)} className="bg-transparent border-0 px-1 py-1 rounded-lg text-left cursor-pointer flex flex-col" style={{ font: 'inherit' }}>
                                                        <span className="text-[14.5px] font-semibold m-text">{r.name}</span>
                                                        <span className="text-[12.5px] m-text-3">{r.profile.source === 'none' ? `${base} verisi yok` : `${base}: ${f1(r.profile.total)} AA${r.saved ? ' · talep girildi' : ''}`}</span>
                                                    </button>
                                                ) : (
                                                    <span className="px-1 py-1 flex flex-col"><span className="text-[14.5px] font-semibold m-text">{r.name}</span><span className={`text-[12.5px] ${r.lock === 'draft' ? 'm-text-3' : 'm-ink-warn font-semibold'}`}>{base}: {f1(r.profile.total)} AA · {r.lock === 'locked' ? 'plan kilitli' : r.lock === 'submitted' ? 'onay bekliyor' : 'yalnız okunur'}</span></span>
                                                )}
                                            </th>
                                            <td className="p-0">
                                                {r.editable && r.demand.rule !== 'manual'
                                                    ? <NumCell label={`${r.name} ${year} yıllık hedef`} digits={1} value={r.demand.target} className="!text-[14.5px]" onCommit={n => save(r, { ...r.demand, target: n })} />
                                                    : <span className="h-9 flex items-center justify-center text-[14.5px] font-bold m-text m-tabular">{f1(r.computed.base.reduce((a, b) => a + b, 0))}</span>}
                                            </td>
                                            <td className="p-0">
                                                {r.editable ? (
                                                    <select aria-label={`${r.name} dağıtım kuralı`} className="m-input !h-9 !py-0 w-full text-[13px]" value={r.demand.rule}
                                                        onChange={e => {
                                                            const rule = e.target.value as DemandRule;
                                                            save(r, rule === 'manual'
                                                                ? { ...r.demand, rule, months: Object.fromEntries(r.computed.base.map((v, i) => [i + 1, v])) }
                                                                : { ...r.demand, rule, target: r.demand.rule === 'manual' ? Math.round(r.computed.base.reduce((a, b) => a + b, 0) * 10) / 10 : r.demand.target });
                                                        }}>
                                                        {(Object.keys(RULE_LABEL) as DemandRule[]).map(k => <option key={k} value={k} disabled={k === 'profile' && r.profile.total <= 0.004}>{RULE_LABEL[k]}</option>)}
                                                    </select>
                                                ) : <span className="text-[13px] m-text-2 flex justify-center">{RULE_LABEL[r.demand.rule]}</span>}
                                            </td>
                                            {MONTHS_TR.map((_, i) => monthCell(r, i))}
                                            <td className="text-right px-2 whitespace-nowrap">
                                                <span className="text-[14.5px] font-bold m-text m-tabular">{f1(r.computed.total)}</span>
                                                {Math.abs(r.computed.marginTotal) > 0.004 && <span className="block text-[12px] m-text-3 m-tabular">pay {r.computed.marginTotal > 0 ? '+' : ''}{f1(r.computed.marginTotal)}</span>}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <th scope="row" className="text-left text-[14px] font-semibold m-text px-2 pt-2">Toplam talep<span className="block text-[12.5px] font-normal m-text-3">{base}: {f1(totals.base)} AA</span></th>
                                    <td className="text-center text-[14px] font-bold m-text m-tabular pt-2">{f1(totals.target)}</td>
                                    <td />
                                    {totals.months.map((v, i) => <td key={i} className="text-center text-[13px] font-semibold m-text m-tabular pt-2">{f1(v)}</td>)}
                                    <td className="text-right px-2 text-[14.5px] font-bold m-text m-tabular pt-2">{f1(totals.total)}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}
                {rows.length > 0 && (
                    <p className="m-0 text-[13px] m-text-3">
                        Hedef {f1(totals.target)} AA {totals.margin >= 0 ? '+' : '−'} sıkışma payı {f1(Math.abs(totals.margin))} AA = <span className="font-semibold m-text">{f1(totals.total)} AA</span>.
                        {' '}▲ {base}'de sıkışma puanı 4–5 olan ay (pay eklendi), ▼ puanı 1–2 olan ay. Oranlar Planlama ayarlarından değişir{onOpenSettings && <> · <button type="button" className="bg-transparent border-0 p-0 cursor-pointer font-semibold" style={{ color: 'var(--m-accent)', font: 'inherit' }} onClick={onOpenSettings}>Planlama ayarları</button></>}.
                    </p>
                )}
            </section>

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)] items-start">
                <section aria-label="Kişi kapasitesi" className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <h2 className="m-0 text-[17px] font-semibold m-text">2 · Kişi kapasitesi · aylık ortalama AA</h2>
                            <p className="m-0 mt-0.5 text-[13.5px] m-text-3">Kalan = kullanılabilir − izin − başka projeler − dış yük. Dış yük {base} worklog ortalamasıyla gelir; {onSaveExternalLoad ? 'değiştirilebilir' : 'PY ve bölüm sorumlusu değiştirir'}.</p>
                        </div>
                        {onLoadBase && <JiraUpdateButton onUpdate={() => onLoadBase(team)} label={`${base} dış yükünü getir`} hint={`Ekipteki kişilerin ${base} yılında bütün Jira projelerindeki worklog'larını getirir`} />}
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[620px] border-separate" style={{ borderSpacing: '3px' }}>
                            <caption className="sr-only">Kişi başına {year} kapasitesi</caption>
                            <thead>
                                <tr>
                                    {['Kişi', 'Kullanılabilir', 'İzin', 'Başka projeler', 'Dış yük', 'Benim projelerime kalan'].map((h, i) => <th key={h} scope="col" className={`text-[13px] font-semibold m-text-3 px-1 py-1 ${i === 0 || i === 5 ? 'text-left' : 'text-center'}`}>{h}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {team.map(p => {
                                    const c = capacity[p.id];
                                    const rem = avg(c, 'remaining');
                                    return (
                                        <tr key={p.id}>
                                            <th scope="row" className="text-left font-normal text-[14px] m-text px-1">{fullName(p)}{c.squeezed && <span className="ml-1.5 text-[11.5px] font-semibold px-1.5 py-0.5 rounded-md m-tone-warn" title={`${base}'de sıkışma puanı ortalaması 4 ve üstü: kapasitesi %${SQUEEZED_CAP * 100} sayılır`}>sıkışık</span>}</th>
                                            <td className="text-center text-[13.5px] m-tabular m-text-2">{f2(avg(c, 'available'))}</td>
                                            <td className="text-center text-[13.5px] m-tabular m-text-2">{f2(avg(c, 'leave'))}{c.leaveEstimated && <span title={`${year} izni girilmemiş: ${base} ortalaması`}>*</span>}</td>
                                            <td className="text-center text-[13.5px] m-tabular m-text-2">{f2(avg(c, 'other'))}{c.otherFromBase && <span title={`Bir kısmının ${year} planı yok: ${base} planı sürdü`}>†</span>}</td>
                                            <td className="p-0 w-[86px]">
                                                {onSaveExternalLoad
                                                    ? <NumCell label={`${fullName(p)} dış yük (aylık AA)`} value={avg(c, 'external')} className={c.externalSource === 'manual' ? '' : 'm-text-2'}
                                                        onCommit={n => onSaveExternalLoad(p.id, year, n)} />
                                                    : <span className="flex justify-center text-[13.5px] m-tabular m-text-2">{f2(avg(c, 'external'))}</span>}
                                            </td>
                                            <td className="px-1">
                                                <span className="flex items-center gap-2">
                                                    <span className="w-10 text-[14px] font-bold m-text m-tabular">{f2(rem)}</span>
                                                    <span aria-hidden="true" className="flex-1 h-2 rounded-full m-fill overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, (rem / Math.max(0.01, avg(c, 'available'))) * 100)}%`, background: 'var(--m-series-1)' }} /></span>
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <th scope="row" className="text-left text-[13.5px] font-semibold m-text px-1 pt-2">Toplam / ay</th>
                                    {(['available', 'leave', 'other', 'external'] as const).map(k => <td key={k} className="text-center text-[13.5px] font-semibold m-text m-tabular pt-2">{f2(team.reduce((s, p) => s + avg(capacity[p.id], k), 0))}</td>)}
                                    <td className="text-[13.5px] font-semibold m-text m-tabular px-1 pt-2">{f2(teamRemaining / 12)} AA · yılda {f1(teamRemaining)} AA</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <p className="m-0 text-[12.5px] m-text-3">* {year} izni girilmemiş, {base} ortalaması. † Başka projenin {year} planı yok, {base} planı sürdü. Dış yük kutusu elle değiştirilince o değer kullanılır.</p>
                </section>

                <section aria-label="Talep ve kapasite" className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
                    <h2 className="m-0 text-[17px] font-semibold m-text">Talep ve kapasite</h2>
                    <dl className="m-0 flex flex-col gap-2 text-[14.5px]">
                        <div className="flex justify-between"><dt className="m-text-2">Talep{frozenRows.length ? ' (taslak projeler)' : ''}</dt><dd className="m-0 font-bold m-tabular m-text">{f1(openDemand)} AA</dd></div>
                        <div className="flex justify-between"><dt className="m-text-2">Ekibin kalan kapasitesi</dt><dd className="m-0 font-bold m-tabular m-text">{f1(teamRemaining)} AA</dd></div>
                        <div className={`flex justify-between pt-2 border-t m-sep ${suggestion.totalGap > 0.05 ? 'm-ink-bad' : 'm-ink-ok'}`}>
                            <dt className="font-semibold">{suggestion.totalGap > 0.05 ? 'Açık (öneriden sonra)' : 'Talep karşılanıyor'}</dt>
                            <dd className="m-0 font-bold m-tabular">{suggestion.totalGap > 0.05 ? `${f1(suggestion.totalGap)} AA` : '✓'}</dd>
                        </div>
                    </dl>
                    <label className="flex items-start gap-2 text-[14px] m-text">
                        <input type="checkbox" checked={useDept} onChange={e => setUseDept(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: 'var(--m-accent)' }} />
                        <span className="flex flex-col">Bölümden kişi öner<span className="text-[12.5px] m-text-3">{home ? `${home} bölümünde ekip dışındaki ${candidates.length} kişi` : 'Bölümün belli değil'}</span></span>
                    </label>
                    {suggestion.newPeople.length > 0 && (
                        <div className="rounded-xl m-fill-2 px-3 py-2.5 flex flex-col gap-1 text-[13.5px] m-text-2">
                            <span className="font-semibold m-text">Bölümden öneri</span>
                            {suggestion.newPeople.map(id => {
                                const p = byId.get(id)!;
                                const l = suggestion.load[id] || [];
                                const on = l.map((v, i) => (v > 0.004 ? i + 1 : 0)).filter(Boolean);
                                return <span key={id}>{fullName(p)}: {monthRanges(on, MONTH_LONG)} · toplam {f1(l.reduce((a, b) => a + b, 0))} AA</span>;
                            })}
                        </div>
                    )}
                    {suggestion.totalGap > 0.05 && (
                        <ul className="list-none m-0 p-0 flex flex-col gap-1 text-[13px] m-text-2">
                            {(Object.entries(suggestion.gap) as [string, number[]][]).filter(([, g]) => g.some(v => v > 0.004)).map(([pid, g]) => (
                                <li key={pid}>{projectName.get(pid)}: {monthRanges(g.map((v, i) => (v > 0.004 ? i + 1 : 0)).filter(Boolean), MONTHS_TR)} · {f1(g.reduce((a, b) => a + b, 0))} AA açık</li>
                            ))}
                            <li className="m-text-3">Seçenekler: talebi kaydırmak, bölümden kişi eklemek ya da yeni kişi talebi.</li>
                        </ul>
                    )}
                </section>
            </div>

            <section aria-label="Dağılım önerisi" className="m-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="m-0 text-[17px] font-semibold m-text">3 · Dağılım önerisi · {year} doluluk</h2>
                        <p className="m-0 mt-0.5 text-[13.5px] m-text-3 max-w-[720px]">{base} proje oranlarından başlar; kapasitesini aşanın fazlası boşluğu olana kaydırılır. Hücre bütün projelerdeki toplam doluluk: (başka projeler + dış yük + öneri) ÷ (kullanılabilir − izin).</p>
                    </div>
                    {onApply && editableRows.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className="m-btn m-btn-gray" onClick={() => apply('fill')} disabled={!suggestion.rows.length}>Boş ayları doldur</button>
                            <button type="button" className="m-btn m-btn-primary" onClick={() => apply('overwrite')} disabled={!suggestion.rows.length}>Tahsise yaz (üzerine)</button>
                        </div>
                    )}
                </div>
                {frozenRows.length > 0 && <p role="note" className="m-0 text-[13.5px] m-ink-warn">{frozenRows.map(r => r.name).join(', ')}: {year} planı onayda ya da kilitli; öneriye girmez, tahsisteki planı kişilerin başka proje yükü sayılır.</p>}
                {moves.length > 0 && (
                    <ul aria-label="Kaydırmalar" className="list-none m-0 p-0 flex flex-wrap gap-2 text-[13px]">
                        {moves.slice(0, 8).map(m => (
                            <li key={`${m.from}-${m.to}-${m.projectId}`} className={`px-3 py-1.5 rounded-full ${suggestion.newPeople.includes(m.to) ? 'm-tone-warn' : 'm-fill-2 m-text-2'}`}>
                                {m.from ? `${fullName(byId.get(m.from)!)} ` : ''}{monthRanges(m.months, MONTHS_TR)} {f2(m.aa)} AA → {fullName(byId.get(m.to)!)} · {projectName.get(m.projectId)}
                            </li>
                        ))}
                        {moves.length > 8 && <li className="px-3 py-1.5 m-text-3">+{moves.length - 8} kaydırma daha</li>}
                    </ul>
                )}
                {!shownPeople.length ? (
                    <p className="m-0 py-6 text-center text-[14px] m-text-3">Dağıtılacak kişi yok: talep girilmiş bir proje ya da {base} tahsisi olan ekip gerekir.</p>
                ) : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[980px] border-separate" style={{ borderSpacing: '3px' }}>
                        <caption className="sr-only">{year} önerilen aylık doluluk</caption>
                        <thead>
                            <tr>
                                <th scope="col" className="text-left text-[13px] font-semibold m-text-3 px-2 py-1 min-w-[170px]">Kişi</th>
                                {rows.map(r => <th key={r.projectId} scope="col" className="text-center text-[12px] font-semibold m-text-3 px-1 py-1 w-[72px] truncate max-w-[90px]" title={r.name}>{r.name.split(' ')[0]}</th>)}
                                {MONTHS_TR.map(m => <th key={m} scope="col" className="text-center text-[13px] font-semibold m-text-3 px-0 py-1 w-[50px]">{m}</th>)}
                                <th scope="col" className="text-center text-[13px] font-semibold m-text-3 px-1 py-1">Yıl ort.</th>
                            </tr>
                        </thead>
                        <tbody>
                            {shownPeople.map(p => {
                                const c = capacity[p.id];
                                const mine = suggestion.load[p.id] || Array.from({ length: 12 }, () => 0);
                                const fills = c.months.map((m, i) => { const den = m.available - m.leave; return den > 0.004 ? (m.other + m.external + mine[i]) / den : 0; });
                                const isNew = suggestion.newPeople.includes(p.id);
                                return (
                                    <tr key={p.id}>
                                        <th scope="row" className="text-left font-normal text-[14px] m-text px-2">
                                            {fullName(p)}{isNew && <span className="ml-1.5 text-[11.5px] font-semibold px-1.5 py-0.5 rounded-md m-tone-warn whitespace-nowrap">bölümden öneri</span>}
                                        </th>
                                        {rows.map(r => {
                                            const v = suggestion.rows.find(x => x.personId === p.id && x.projectId === r.projectId)?.months.reduce((a, b) => a + b, 0) || 0;
                                            return <td key={r.projectId} className="text-center text-[13px] m-tabular m-text-2" title={`${r.name}: yılda ${f2(v)} AA`}>{v > 0.004 ? f1(v) : '—'}</td>;
                                        })}
                                        {fills.map((v, i) => (
                                            <td key={i} className="p-0">
                                                <span role="img" aria-label={`${fullName(p)}, ${MONTH_LONG[i]}: doluluk %${Math.round(v * 100)}, önerilen ${f2(mine[i])} AA`}
                                                    className={`h-8 rounded-md flex items-center justify-center text-[12.5px] font-semibold m-tabular ${v > 0.004 ? fillTone(v) : 'm-fill m-text-3'}`}>
                                                    {v > 0.004 ? `%${Math.round(v * 100)}` : '—'}
                                                </span>
                                            </td>
                                        ))}
                                        <td className="text-center text-[13.5px] font-bold m-text m-tabular">%{Math.round((fills.reduce((a, b) => a + b, 0) / 12) * 100)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                        {rows.length > 0 && (
                            <tfoot>
                                <tr>
                                    <th scope="row" className="text-left text-[13px] font-semibold m-text px-2 pt-2">Yıllık öneri (AA)</th>
                                    {rows.map(r => <td key={r.projectId} className="text-center text-[13px] font-semibold m-text m-tabular pt-2">{f1(suggestion.rows.filter(x => x.projectId === r.projectId).reduce((s, x) => s + x.months.reduce((a, b) => a + b, 0), 0))}</td>)}
                                    <td colSpan={13} className="text-[12.5px] m-text-3 pt-2 px-1">Proje sütunları kişinin yıllık önerilen AA'sıdır. Renk: %70 altı boşluk var, %70–90 uygun, %90–100 dolu, %100 üstü aşım.</td>
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
                )}
                <p className="m-0 text-[12.5px] m-text-3">"Boş ayları doldur" yalnız planı boş ayları yazar. "Tahsise yaz (üzerine)" önerideki kişilerin 12 ayını değiştirir; öneride olmayan kişilerin satırlarına dokunmaz. İkisi de geri alınabilir.</p>
            </section>

            <YearScenarioPanel
                year={year}
                input={planInput}
                baseSuggestion={suggestion}
                run={run}
                people={byId}
                projects={openRows.map(r => ({ id: r.projectId, name: r.name }))}
                personOptions={team}
                storageKey={scenarioKey}
                onApply={onApply && editableRows.length ? applyScenarioPlan : undefined}
            />

            <YearPlanApproval
                workspace={workspace}
                identity={identity}
                year={year}
                rows={approvalRows}
                deviationThreshold={settings.deviationThreshold}
                onLockAction={onLockAction}
            />
        </div>
    );
};

export default YearPlanPanel;
