import React, { useMemo, useRef, useState } from 'react';
import type { Project, Task, WorkspaceData } from '../../../types';
import { buildPocPlanModel, PocPlanModel, GTask, loadMatrix, pocRows, trDate } from '../../../utils/export/pocPlan/model';
import { teamColor, teamLabel, teamsOf, weeklyCalendar, takeCalendarSnapshot, loadFill } from '../../../utils/export/pocPlan/calendar';
import type { PocPlanImportResult } from '../../../utils/export/pocPlan/importPlan';
import { addSnapshot, RcCellStyle, RcPlan, RcSnapshotRow } from '../../../utils/planning/rcPlanStore';
import { downloadPocPlanWorkbook } from '../../../utils/export/pocPlan/download';
import { dateWeek, finishWeeks, rcPlanFromModel, reportCompletion, weekOverdue } from '../../../utils/planning/rcWeekTransition';
import RcWeekFinishSheet from './RcWeekFinishSheet';
import { suggestRcNames } from '../../../utils/planning/rcNaming';
import WeekReportView from './WeekReportView';
import TaskKeyButton from '../TaskKeyButton';
import JiraKeyLink from '../JiraKeyLink';
import { Icon } from '../icons';
import { Sheet } from '../ui';
import { useTablistKeys } from '../useMenuKeys';

type Tab = 'ozet' | 'takvim' | 'plan' | 'test' | 'yuk' | 'poc' | 'rapor' | 'goruntu';
const TABS: [Tab, string][] = [['ozet', 'Özet'], ['takvim', 'Haftalık takvim'], ['plan', 'Plan'], ['test', 'Test'], ['yuk', 'Kişi yükü'], ['poc', 'PoC'], ['rapor', 'Hafta raporları'], ['goruntu', 'Anlık görüntüler']];

interface Props {
    project: Project;
    workspace: Pick<WorkspaceData, 'people' | 'leaves'>;
    canEdit: boolean;
    me?: string;
    onViewTask: (task: Task) => void;
    /** İçe aktarılan planı projeye uygular (görevler, kaynaklar, rcPlan) */
    onApplyImport?: (project: Project, label: string) => void;
    /** Yalnız RC planını kaydeder (anlık görüntü) */
    onSaveRcPlan?: (plan: RcPlan, label: string) => void;
    /** Proje ayarları › Jira (haftayı bitir filtresi) */
    onOpenJiraSettings?: () => void;
    /** RC takvimi yoksa sprintleri RC1, RC2 … olarak adlandırır (UI-AKS-03) */
    onNameSprints?: (names: Record<number, string>, label: string) => void;
}

/**
 * RC adlı sprint yokken RC planı ve "Haftayı bitir" çalışmaz. Eskiden yalnız var olmayan bir
 * ayarı gösteren bir cümle vardı (UI-AKS-03); şimdi nedeni, önerilen adları ve iki yolu söyler.
 */
const RcNamingSetup: React.FC<{ project: Project; canEdit: boolean; onNameSprints?: Props['onNameSprints'] }> = ({ project, canEdit, onNameSprints }) => {
    const [count, setCount] = useState(3);
    const suggestion = useMemo(() => suggestRcNames(project, new Date(), count), [project, count]);
    const apply = () => {
        if (!onNameSprints || !suggestion.length) return;
        onNameSprints(Object.fromEntries(suggestion.map(x => [x.version, x.name])), `Sprintler RC olarak adlandırıldı (${suggestion.map(x => `Sprint ${x.version} → ${x.name}`).join(', ')})`);
    };
    return (
        <div className="m-surface rounded-2xl p-5 flex flex-col gap-3">
            <h3 className="m-0 text-[17px] font-semibold m-text">RC takvimi yok</h3>
            <p className="m-0 text-[15px] m-text-2">
                RC planı ve "Haftayı bitir" sürüm adayı (RC) takvimiyle çalışır: sprintlerin adı RC1, RC2 … olmalı. Bu projede böyle adlandırılmış sprint yok.
            </p>
            {canEdit && onNameSprints && suggestion.length > 0 ? (
                <>
                    <div className="flex flex-wrap items-center gap-2 text-[15px] m-text">
                        <label htmlFor="rc-count">Önümüzdeki</label>
                        <select id="rc-count" className="m-input !w-auto" value={count} onChange={e => setCount(Number(e.target.value))}>
                            {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                        <span>sprint RC olarak adlandırılsın:</span>
                    </div>
                    <ul className="m-0 pl-5 text-[14px] m-text">
                        {suggestion.map(x => (
                            <li key={x.version}><b>Sprint {x.version} → {x.name}</b> · {trDate(x.start)} – {trDate(x.end)}{x.previous ? ` · şimdiki adı "${x.previous}" yerine` : ''}</li>
                        ))}
                    </ul>
                    <div><button type="button" className="m-btn m-btn-primary" onClick={apply}>Sprintleri RC olarak adlandır</button></div>
                </>
            ) : (
                <p className="m-0 text-[14px] m-text-3">Sprintleri yalnız projenin yöneticisi adlandırabilir.</p>
            )}
            <p className="m-0 text-[13px] m-text-3">Elle adlandırmak için: Zaman çizelgesi › Planı düzenle › sprint başlığındaki ⋯ › Yeniden adlandır.</p>
        </div>
    );
};

const pct = (v: number) => `%${Math.round(v * 100)}`;
const num = (v: number) => v.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
const STYLE: Record<string, string> = { b: 'font-semibold', red: 'font-semibold text-[#C00000]', gray: 'opacity-60', act: 'font-semibold text-[#375623]', null: '' };
const bg = (hex: string | null) => (hex ? { background: `#${hex}`, color: '#1f2937' } : undefined);

const CellLines: React.FC<{ lines: [string, RcCellStyle][] }> = ({ lines }) => (
    <div className="flex flex-col gap-0.5 text-[12px] leading-snug">
        {lines.map(([t, s], i) => <span key={i} className={STYLE[String(s)]}>{t}</span>)}
    </div>
);

const CalendarGrid: React.FC<{ weeks: string[]; cur: string; teams: { team: string; rows: RcSnapshotRow[] }[] }> = ({ weeks, cur, teams }) => (
    <div className="overflow-auto max-h-[75vh] rounded-2xl m-surface">
        <table className="border-collapse text-[13px] min-w-[1100px]">
            <thead className="sticky top-0 z-10">
                <tr>
                    <th className="sticky left-0 z-20 m-bg text-left p-2 min-w-[170px]">Kişi</th>
                    {weeks.map(w => <th key={w} className="p-2 text-left min-w-[240px]" style={w === cur ? { background: '#C00000', color: '#fff' } : { background: '#1F3864', color: '#fff' }}>{w === 'TEST' ? 'Final test' : w}{w === cur ? ' · bu hafta' : ''}</th>)}
                </tr>
            </thead>
            <tbody>
                {teams.map(({ team, rows }) => (
                    <React.Fragment key={team}>
                        <tr><td colSpan={weeks.length + 1} className="p-1.5 font-semibold" style={{ background: `#${teamColor(team)[1]}`, color: '#1f2937' }}>{teamLabel(team)}</td></tr>
                        {rows.map(r => (
                            <tr key={r.person} className="align-top border-b m-sep">
                                <td className="sticky left-0 z-[5] m-bg p-2"><div className="font-semibold m-text">{r.person}</div><div className="text-[12px] m-text-3">{r.role}</div></td>
                                {r.cells.map(c => <td key={c.week} className="p-2 border-l m-sep" style={bg(c.fill)}><CellLines lines={c.lines} /></td>)}
                            </tr>
                        ))}
                    </React.Fragment>
                ))}
            </tbody>
        </table>
    </div>
);

const RcPlanView: React.FC<Props> = ({ project, workspace, canEdit, me, onViewTask, onApplyImport, onSaveRcPlan, onOpenJiraSettings, onNameSprints }) => {
    const [tab, setTab] = useState<Tab>('takvim');
    // Sekmeler okla gezilir, Tab'da yalnız seçili sekme durak (UI-ERS-08)
    const tablistRef = useRef<HTMLDivElement>(null);
    useTablistKeys(tablistRef);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [preview, setPreview] = useState<{ result: PocPlanImportResult; file: string } | null>(null);
    const [snapId, setSnapId] = useState<string | null>(null);
    /** Haftayı bitir açıkken üzerinde çalışılan proje: plan Excel'i yoksa plan ekrandaki takvimden kurulur */
    const [finishProject, setFinishProject] = useState<Project | null>(null);
    const [reportId, setReportId] = useState<string | null>(null);
    const tasksByKey = useMemo(() => new Map(project.tasks.filter(t => t.jiraId).map(t => [t.jiraId!.trim().toUpperCase(), t] as const)), [project.tasks]);
    const fileRef = useRef<HTMLInputElement>(null);
    const plan = project.rcPlan;

    const model = useMemo<PocPlanModel | null>(() => {
        try { return buildPocPlanModel(project, { people: workspace.people, leaves: workspace.leaves || [] }); } catch { return null; }
    }, [project, workspace.people, workspace.leaves]);
    const calendar = useMemo(() => (model ? weeklyCalendar(model) : null), [model]);
    const byId = useMemo(() => new Map(project.tasks.map(t => [t.id, t] as const)), [project.tasks]);
    const keyOf = (t: GTask) => {
        const task = byId.get(t.id);
        return task ? <TaskKeyButton task={task} onOpen={() => onViewTask(task)} /> : <JiraKeyLink issueKey={t.key} />;
    };

    const onFile = async (f: File) => {
        setBusy(true); setError(null);
        try {
            const [{ default: ExcelJS }, imp] = await Promise.all([import('exceljs'), import('../../../utils/export/pocPlan/importPlan')]);
            const wb = new ExcelJS.Workbook();
            await wb.xlsx.load(await f.arrayBuffer());
            const parsed = imp.readPocPlanWorkbook(wb);
            setPreview({ result: imp.planPocPlanImport(project, workspace.people, parsed, { source: f.name }), file: f.name });
        } catch (e) {
            setError(`Excel okunamadı: ${e instanceof Error ? e.message : String(e)}`);
        } finally { setBusy(false); }
    };
    const exportExcel = async () => {
        setBusy(true); setError(null);
        try { await downloadPocPlanWorkbook(project, workspace); } catch (e) { setError(`Excel üretilemedi: ${e instanceof Error ? e.message : String(e)}`); } finally { setBusy(false); }
    };
    const snapshot = () => {
        if (!model || !plan || !onSaveRcPlan) return;
        const snap = takeCalendarSnapshot(model, { id: `rcs-${Date.now().toString(36)}`, now: new Date(), by: me });
        onSaveRcPlan(addSnapshot(plan, snap), `Haftalık takvim anlık görüntüsü (${snap.week})`);
        setTab('goruntu'); setSnapId(snap.id);
    };

    if (!model || !calendar) {
        return <RcNamingSetup project={project} canEdit={canEdit} onNameSprints={onNameSprints} />;
    }
    const { W, cur } = model;
    const today = new Date();
    const finish = finishWeeks(plan, model, today);
    const overdue = !!plan && weekOverdue(plan, model, today);
    const lastTransition = plan?.transitions?.[plan.transitions.length - 1];
    const canFinish = canEdit && !!onApplyImport && !!finish;
    // Düğme hep görünür; açılamıyorsa nedeni yazılır
    const finishBlock = !canEdit || !onApplyImport ? 'Haftayı proje sorumlusu bitirir (düzenleme yetkisi gerekir).' : !finish ? 'Bitirilecek hafta yok: takvim son haftada.' : null;
    const startFinish = () => {
        if (!model) return;
        setFinishProject(plan ? project : { ...project, rcPlan: rcPlanFromModel(model, new Date().toISOString()) });
    };
    const LW = W.slice(W.indexOf(cur));
    const lm = loadMatrix(model);
    const poc = pocRows(model);
    const score = (() => { let s = 0, e = 0; poc.forEach(r => { if (r.score !== null) { s += r.item.w * r.score; e += r.item.w; } }); return e ? s / e : 0; })();
    const teams = teamsOf(model).filter(t => model.resources.some(r => r[1] === t) || model.tasks.some(x => x.team === t));
    const teamLoad = (team: string, w: string) => {
        const ppl = model.resources.filter(r => r[1] === team).map(r => r[0]);
        const l = model.load.filter(x => x.team === team && x.w === w).reduce((a, x) => a + x.d, 0);
        const c = ppl.reduce((a, p) => a + lm.cap(p, w), 0);
        return { l, c };
    };

    return (
        <div className="flex flex-col gap-4 min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="m-0 text-[19px] font-bold m-text">RC planı · {cur} haftası</h3>
                    <p className="m-0 mt-0.5 text-[14px] m-text-3">
                        {plan ? `Plan: ${plan.source} · ${new Date(plan.importedAt).toLocaleString('tr-TR')} · durumlar canlı (Jira)` : 'Plan içe aktarılmadı: haftalık yük kurallarla hesaplanıyor. Güncel plan Excel\'ini içe aktarın.'}
                        {lastTransition && ` · ${lastTransition.from} haftası ${new Date(lastTransition.at).toLocaleDateString('tr-TR')} tarihinde bitirildi`}
                    </p>
                    {!plan && finish && !finishBlock && (
                        <p className="m-0 mt-1 text-[14px] m-ink-warn">"Haftayı bitir" ile {finish.from} haftasının son durumunu Jira'dan okuyup raporlayın ve {finish.to === 'TEST' ? 'final test' : finish.to} haftasını başlatın. Plan Excel'i gerekmez: plan bu takvimden (Jira etiketlerinden) kurulur.</p>
                    )}
                    {finishBlock && <p className="m-0 mt-1 text-[14px] m-text-3">{finishBlock}</p>}
                    {overdue && finish && (
                        <p className="m-0 mt-1 text-[14px] m-ink-warn">Takvim {finish.from} haftasında; bugün {dateWeek(model, today) === 'TEST' ? 'final test' : dateWeek(model, today)} haftası. {canFinish ? `"Haftayı bitir" ile ${finish.from} haftasının son durumunu Jira'dan okuyup raporlayın ve ${finish.to === 'TEST' ? 'final test' : finish.to} haftasını başlatın.` : 'Haftayı proje sorumlusu bitirir.'}</p>
                    )}
                </div>
                <div className="flex flex-wrap gap-2">
                    <button type="button" className={`m-btn ${overdue || (!plan && !finishBlock) ? 'm-btn-primary' : 'm-btn-gray'}`} disabled={busy || !!finishBlock} onClick={startFinish}
                        title={finishBlock || "Haftanın son durumunu Jira'dan okur ve düzenletir, raporunu çıkarır, yeni haftayı başlatır"}>
                        <Icon name="calendarCheck" size={18} />Haftayı bitir{finish ? ` · ${finish.from}` : ''}
                    </button>
                    {canEdit && onApplyImport && <button type="button" className="m-btn m-btn-gray" disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="upload" size={18} />Excel'den içe aktar</button>}
                    <button type="button" className="m-btn m-btn-gray" disabled={busy} onClick={() => void exportExcel()}><Icon name="download" size={18} />Excel'e aktar</button>
                    {canEdit && plan && onSaveRcPlan && <button type="button" className="m-btn m-btn-primary" onClick={snapshot} title="Haftalık takvimin bugünkü hâlini saklar"><Icon name="calendar" size={18} />Bu haftanın görüntüsünü al</button>}
                    <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ''; }} />
                </div>
            </div>
            {error && <div role="alert" className="rounded-2xl px-4 py-3 m-tone-bad text-[15px]">{error}</div>}

            <div ref={tablistRef} className="m-segmented self-start flex-wrap" role="tablist" aria-label="RC planı görünümü">
                {TABS.map(([k, l]) => <button key={k} type="button" role="tab" className="m-segment" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
            </div>

            {tab === 'ozet' && (
                <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {[['Güncel PoC skoru', pct(score)], ['Aralık sonu hedefi', pct(model.target)], ['Hedefe kalan', `${score - model.target >= 0 ? '+' : ''}${num((score - model.target) * 100)} puan`], ['Plandaki iş', `${model.tasks.filter(t => W.includes(t.rc)).length} · ${model.tasks.filter(t => t.done && W.includes(t.rc)).length} bitti`]].map(([l, v]) => (
                            <div key={l} className="m-surface rounded-2xl p-4"><div className="text-[13px] m-text-3">{l}</div><div className="text-[22px] font-bold m-text">{v}</div></div>
                        ))}
                    </div>
                    <div className="m-surface rounded-2xl p-4 overflow-auto">
                        <h4 className="m-0 mb-2 text-[16px] font-semibold m-text">Takım doluluğu (yük / kapasite)</h4>
                        <table className="w-full text-[14px] border-collapse">
                            <thead><tr className="text-left m-text-3 text-[13px]"><th className="py-1 pr-3">Takım</th>{LW.map(w => <th key={w} className="py-1 pr-3">{w === 'TEST' ? 'Final' : w}</th>)}</tr></thead>
                            <tbody>{teams.map(t => (
                                <tr key={t} className="border-t m-sep"><td className="py-1.5 pr-3 font-semibold m-text">{teamLabel(t)}</td>
                                    {LW.map(w => { const { l, c } = teamLoad(t, w); return <td key={w} className="py-1.5 pr-3" style={bg(loadFill(l, c, false, false))}>{c ? pct(l / c) : '—'} <span className="text-[12px] opacity-70">{num(l)}/{num(c)} g</span></td>; })}
                                </tr>))}
                            </tbody>
                        </table>
                    </div>
                    <div className="m-surface rounded-2xl p-4 overflow-auto">
                        <h4 className="m-0 mb-2 text-[16px] font-semibold m-text">İş sayısı ve kalan efor (bitiş RC'sine göre)</h4>
                        <table className="w-full text-[14px] border-collapse">
                            <thead><tr className="text-left m-text-3 text-[13px]"><th className="py-1 pr-3">Takım</th>{[...W.slice(0, -1), 'RC1 bulgusu', 'Havuz', 'Backlog'].map(w => <th key={w} className="py-1 pr-3" style={w === cur ? { color: '#C00000' } : undefined}>{w}</th>)}</tr></thead>
                            <tbody>{teams.map(t => (
                                <tr key={t} className="border-t m-sep"><td className="py-1.5 pr-3 font-semibold m-text">{teamLabel(t)}</td>
                                    {[...W.slice(0, -1), 'RC1 bulgusu', 'Havuz', 'Backlog'].map(w => { const ts = model.tasks.filter(x => x.team === t && x.rc === w); const rem = ts.reduce((a, x) => a + (x.remaining || 0), 0); return <td key={w} className="py-1.5 pr-3 m-text">{ts.length || '—'}{rem ? <span className="text-[12px] m-text-3"> · {num(rem)} g</span> : null}</td>; })}
                                </tr>))}
                            </tbody>
                        </table>
                    </div>
                    <div className="m-surface rounded-2xl p-4">
                        <h4 className="m-0 mb-2 text-[16px] font-semibold m-text">RC takvimi</h4>
                        <ul className="m-0 pl-5 text-[14px] m-text">{model.weeks.map(w => <li key={w.code}><b>{w.code === 'TEST' ? 'Final test' : w.code}</b> · geliştirme {trDate(w.mon)}–{trDate(w.fri)}{w.relFrom ? ` · yayın ◆ ${trDate(w.relFrom)}–${trDate(w.relTo!)} · test ${trDate(w.testFrom!)}–${trDate(w.testTo!)}` : ''}{w.factor < 1 ? ` · kapasite ${pct(w.factor)}` : ''}</li>)}</ul>
                    </div>
                </div>
            )}

            {tab === 'takvim' && (
                <>
                    <p className="m-0 text-[13px] m-text-3">■ grup · • açık iş · ✓ tamamlandı (· testte: Jira'da Testing) · → sonraki haftaya devam · ↪ önceki RC'den devreden · ▶ Destek testi · ◆ aktivite. Renk: yük/kapasite (yeşil &lt; %95 · sarı ≤ %100 · turuncu ≤ %150 · kırmızı &gt; %150); geçmiş haftalar gri.</p>
                    <CalendarGrid weeks={calendar.weeks} cur={cur} teams={calendar.teams} />
                </>
            )}

            {tab === 'plan' && (
                <div className="overflow-auto max-h-[75vh] rounded-2xl m-surface">
                    <table className="border-collapse text-[13px] w-full min-w-[1000px]">
                        <thead className="sticky top-0 z-10 m-bg"><tr className="text-left m-text-3">
                            <th className="p-2">Jira</th><th className="p-2">İş</th><th className="p-2">Sorumlu</th><th className="p-2">Durum</th><th className="p-2">%</th><th className="p-2">Kalan</th>
                            {W.map(w => <th key={w} className="p-2 text-center" style={w === cur ? { color: '#C00000' } : undefined}>{w === 'TEST' ? 'Final' : w}</th>)}
                        </tr></thead>
                        <tbody>
                            {teams.map(team => {
                                const ts = model.tasks.filter(t => t.team === team);
                                if (!ts.length) return null;
                                const groups = new Map<string, GTask[]>();
                                ts.forEach(t => { const g = t.rc1Finding ? "RC1 test bulguları" : t.backlog ? 'Backlog — Aralık dışı' : t.rc === 'Havuz' ? 'Havuz' : t.group || 'Diğer işler'; groups.set(g, [...(groups.get(g) || []), t]); });
                                const ord = (t: GTask) => (W.includes(t.rc) ? W.indexOf(t.rc) : 99);
                                return (
                                    <React.Fragment key={team}>
                                        <tr><td colSpan={6 + W.length} className="p-1.5 font-semibold" style={{ background: `#${teamColor(team)[1]}`, color: '#1f2937' }}>{teamLabel(team)} — {ts.length} kayıt</td></tr>
                                        {[...groups.entries()].sort((a, b) => Math.min(...a[1].map(ord)) - Math.min(...b[1].map(ord))).map(([g, list]) => (
                                            <React.Fragment key={g}>
                                                <tr><td colSpan={6 + W.length} className="p-1.5 pl-3 font-semibold m-text-3">▸ {g} ({list.length})</td></tr>
                                                {[...list].sort((a, b) => ord(a) - ord(b) || a.key.localeCompare(b.key)).map(t => {
                                                    const s = W.indexOf(t.startRc || t.rc), e = W.indexOf(t.rc);
                                                    return (
                                                        <tr key={t.id} className={`border-t m-sep ${t.done ? 'opacity-60' : ''}`} style={t.backlog ? { background: '#FFC7CE33' } : undefined}>
                                                            <td className="p-1.5 whitespace-nowrap" style={!t.scope && !t.backlog ? { boxShadow: 'inset 3px 0 0 #FFE699' } : undefined}>{keyOf(t)}</td>
                                                            <td className="p-1.5 m-text">{t.summary}</td>
                                                            <td className="p-1.5 whitespace-nowrap m-text">{t.assignee || '—'}</td>
                                                            <td className="p-1.5 whitespace-nowrap m-text-3">{t.status}{t.jiraStatus && t.jiraStatus.toLocaleLowerCase('tr-TR') !== t.status.toLocaleLowerCase('tr-TR') ? ` · Jira: ${t.jiraStatus}` : ''}</td>
                                                            <td className="p-1.5 m-text">{t.pct}%</td>
                                                            <td className="p-1.5 m-text">{t.remaining ? num(t.remaining) : '—'}</td>
                                                            {W.map((w, i) => (
                                                                <td key={w} className="p-0.5 text-center">
                                                                    {s >= 0 && e >= 0 && i >= s && i <= e
                                                                        ? <div className="h-4 rounded" style={{ background: `#${teamColor(team)[t.done ? 1 : 0]}` }} title={`${t.startRc || t.rc}–${t.rc}`}>{i === e && !t.done ? <span className="text-[10px] text-white">◆</span> : null}</div>
                                                                        : null}
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    );
                                                })}
                                            </React.Fragment>
                                        ))}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {tab === 'test' && (
                <div className="flex flex-col gap-4">
                    {[cur, ...W.slice(1).filter(w => w !== cur)].map(w => {
                        const rows = model.tests.filter(x => x.week === w);
                        if (!rows.length) return null;
                        const testers = [...new Set(rows.map(x => x.tester))];
                        return (
                            <div key={w} className="m-surface rounded-2xl p-4 overflow-auto">
                                <h4 className="m-0 mb-1 text-[16px] font-semibold" style={w === cur ? { color: '#C00000' } : undefined}>{w === 'TEST' ? 'Final test' : w} haftası · {W[W.indexOf(w) - 1]} testi{w === cur ? ' · bu hafta' : ''} — {rows.length} iş · {num(rows.reduce((a, x) => a + x.eff, 0))} g</h4>
                                <p className="m-0 mb-2 text-[13px] m-text-3">{testers.map(p => `${p}: ${rows.filter(x => x.tester === p).length} iş · ${num(rows.filter(x => x.tester === p).reduce((a, x) => a + x.eff, 0))} g`).join(' · ')}</p>
                                <table className="w-full text-[13px] border-collapse">
                                    <thead><tr className="text-left m-text-3"><th className="py-1 pr-2">Jira</th><th className="py-1 pr-2">İş</th><th className="py-1 pr-2">Geliştiren</th><th className="py-1 pr-2">Test sorumlusu</th><th className="py-1 pr-2">Efor</th><th className="py-1 pr-2">Test durumu</th></tr></thead>
                                    <tbody>{rows.map(x => {
                                        const t = model.tasks.find(y => y.key === x.key)!;
                                        const tone = x.tstatus === 'Test geçti' ? '#C6EFCE' : x.tstatus === 'Testte' ? '#FFEB9C' : x.tstatus.startsWith('Geliştirme') ? '#F8CBAD' : x.tstatus === 'Test bekliyor' ? '#DDEBF7' : undefined;
                                        return (<tr key={x.key} className="border-t m-sep"><td className="py-1 pr-2 whitespace-nowrap">{keyOf(t)}</td><td className="py-1 pr-2 m-text">{x.summary}</td><td className="py-1 pr-2 m-text">{x.dev}</td><td className="py-1 pr-2 m-text">{x.tester}</td><td className="py-1 pr-2 m-text">{num(x.eff)} g</td><td className="py-1 pr-2" style={tone ? { background: tone, color: '#1f2937' } : undefined}>{x.tstatus}</td></tr>);
                                    })}</tbody>
                                </table>
                            </div>
                        );
                    })}
                </div>
            )}

            {tab === 'yuk' && (
                <div className="overflow-auto rounded-2xl m-surface">
                    <table className="border-collapse text-[13px] w-full">
                        <thead><tr className="text-left m-text-3"><th className="p-2">Takım</th><th className="p-2">Kişi</th><th className="p-2">Rol</th>{LW.map(w => <th key={w} className="p-2 text-center" style={w === cur ? { color: '#C00000' } : undefined}>{w === 'TEST' ? 'Final' : w}<div className="text-[11px] font-normal">yük / kap.</div></th>)}</tr></thead>
                        <tbody>{teams.map(team => model.resources.filter(r => r[1] === team).map(([p, , role], i) => (
                            <tr key={p} className="border-t m-sep">
                                <td className="p-2 m-text-3">{i === 0 ? teamLabel(team) : ''}</td><td className="p-2 font-semibold m-text">{p}</td><td className="p-2 m-text-3">{role}</td>
                                {LW.map(w => { const l = lm.load(p, w), c = lm.cap(p, w); return <td key={w} className="p-2 text-center" style={bg(loadFill(l, c, false, c === 0 && (model.avail.get(`${p}|${w}`) ?? 1) === 0))}>{c ? `${num(l)} / ${num(c)} · ${pct(l / c)}` : l ? `${num(l)} g · izin` : 'İZİN'}</td>; })}
                            </tr>)))}
                        </tbody>
                    </table>
                </div>
            )}

            {tab === 'poc' && (
                <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {[['Güncel PoC skoru', pct(score)], ['Hedef', pct(model.target)], ['Kapatıldı / mutabık (%100)', String(poc.filter(r => r.coverage === 1).length)], ['Testte (%50) · geliştirmede (%25)', `${poc.filter(r => r.coverage === 0.5).length} · ${poc.filter(r => r.coverage === 0.25).length}`]].map(([l, v]) => (
                            <div key={l} className="m-surface rounded-2xl p-4"><div className="text-[13px] m-text-3">{l}</div><div className="text-[22px] font-bold m-text">{v}</div></div>
                        ))}
                    </div>
                    <div className="overflow-auto max-h-[70vh] rounded-2xl m-surface">
                        <table className="border-collapse text-[13px] w-full">
                            <thead className="sticky top-0 m-bg"><tr className="text-left m-text-3"><th className="p-2">No</th><th className="p-2">Kalem</th><th className="p-2">Önem</th><th className="p-2">Ağırlık</th><th className="p-2">PoC sonucu</th><th className="p-2">Jira</th><th className="p-2">Plan RC</th><th className="p-2">Durum</th><th className="p-2">Güncel karşılanma</th><th className="p-2">Puan</th></tr></thead>
                            <tbody>{poc.map(r => (
                                <tr key={r.item.no} className="border-t m-sep">
                                    <td className="p-1.5 m-text">{r.item.no}</td><td className="p-1.5 m-text">{r.item.title}</td><td className="p-1.5 m-text-3">{r.item.onem}</td><td className="p-1.5 m-text">{r.item.w}</td><td className="p-1.5 m-text-3">{r.item.poc}</td>
                                    <td className="p-1.5 whitespace-nowrap">{r.task ? keyOf(r.task) : r.item.keys[0] ? <JiraKeyLink issueKey={r.item.keys[0]} /> : '—'}</td>
                                    <td className="p-1.5 m-text">{r.task?.rc || (r.item.keys[0] ? 'Plan dışı' : 'Takip dışı')}</td><td className="p-1.5 m-text-3">{r.task?.status || ''}</td>
                                    <td className="p-1.5" style={r.coverage >= 1 ? { background: '#C6EFCE', color: '#1f2937' } : r.coverage >= 0.5 ? { background: '#FFEB9C', color: '#1f2937' } : r.coverage > 0 ? { background: '#FCE4D6', color: '#1f2937' } : undefined}>{pct(r.coverage)}</td>
                                    <td className="p-1.5 m-text">{r.score === null ? '—' : num(r.score)}</td>
                                </tr>))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {tab === 'rapor' && (
                <div className="flex flex-col gap-3">
                    {!(plan?.reports || []).length
                        ? <p className="m-0 m-text-3">Henüz hafta raporu yok. "Haftayı bitir" ile biten haftanın son durumu Jira'dan okunur, rapor burada saklanır.</p>
                        : (() => {
                            const reports = plan!.reports!;
                            const sel = reports.find(x => x.id === reportId) || reports[reports.length - 1];
                            return (
                                <>
                                    <div className="flex flex-wrap gap-2">
                                        {[...reports].reverse().map(x => (
                                            <button key={x.id} type="button" className="m-btn m-btn-gray" aria-pressed={sel.id === x.id} onClick={() => setReportId(x.id)}>
                                                {x.week} · {new Date(x.at).toLocaleDateString('tr-TR')} · %{reportCompletion(x)} tamamlandı
                                            </button>
                                        ))}
                                    </div>
                                    <div className="m-surface rounded-2xl p-4"><WeekReportView report={sel} projectName={project.name} tasksByKey={tasksByKey} onViewTask={onViewTask} /></div>
                                </>
                            );
                        })()}
                </div>
            )}

            {tab === 'goruntu' && (
                <div className="flex flex-col gap-3">
                    {!(plan?.snapshots || []).length
                        ? <p className="m-0 m-text-3">Henüz anlık görüntü yok. Haftalık takvimin o haftaki hâlini saklamak için "Bu haftanın görüntüsünü al".</p>
                        : (
                            <>
                                <div className="flex flex-wrap gap-2">
                                    {[...plan!.snapshots!].reverse().map(s => (
                                        <button key={s.id} type="button" className="m-btn m-btn-gray" aria-pressed={snapId === s.id} onClick={() => setSnapId(s.id)}>
                                            {s.week} · {new Date(s.takenAt).toLocaleDateString('tr-TR')} · PoC {pct(s.pocScore)}
                                        </button>
                                    ))}
                                </div>
                                {(() => {
                                    const s = plan!.snapshots!.find(x => x.id === snapId) || plan!.snapshots![plan!.snapshots!.length - 1];
                                    const tms = [...new Set(s.rows.map(r => r.team))].map(team => ({ team, rows: s.rows.filter(r => r.team === team) }));
                                    return (
                                        <>
                                            <p className="m-0 text-[13px] m-text-3">{s.week} haftası · {new Date(s.takenAt).toLocaleString('tr-TR')}{s.takenBy ? ` · ${s.takenBy}` : ''} · PoC {pct(s.pocScore)}</p>
                                            <CalendarGrid weeks={s.weeks} cur={s.week} teams={tms} />
                                        </>
                                    );
                                })()}
                            </>
                        )}
                </div>
            )}

            {finishProject && onApplyImport && (
                <RcWeekFinishSheet project={finishProject} workspace={workspace} model={model} me={me} onViewTask={onViewTask} onOpenSettings={onOpenJiraSettings}
                    onApply={(next, label) => { onApplyImport(next, label); setTab('takvim'); }} onClose={() => setFinishProject(null)} />
            )}

            {preview && (
                <Sheet title="Plan Excel'ini içe aktar" subtitle={preview.file} xl onClose={() => setPreview(null)}
                    footer={(
                        <div className="flex justify-end gap-2">
                            <button type="button" className="m-btn m-btn-gray" onClick={() => setPreview(null)}>Vazgeç</button>
                            <button type="button" className="m-btn m-btn-primary" onClick={() => { onApplyImport?.(preview.result.project, `Plan Excel'i içe aktarıldı (${preview.file})`); setPreview(null); }}>Uygula</button>
                        </div>
                    )}>
                    <div className="flex flex-col gap-3 text-[14px] m-text">
                        <p className="m-0">{preview.result.changes.length} değişiklik · {preview.result.added.length} yeni görev · {preview.result.newPeople.length} yeni kaynak · haftalık yük {preview.result.project.rcPlan?.loads.length} satır · test ataması {preview.result.project.rcPlan?.tests.length} · PoC kalemi {preview.result.project.rcPlan?.poc.length}</p>
                        <p className="m-0 m-text-3">İçe aktarılan görevlere plan kilidi konur: Jira eşitlemesi RC etiketini, sorumluyu, eforu ve sprint sayısını ezmez; durum ve ilerleme Jira'dan gelmeye devam eder.</p>
                        {Object.keys(preview.result.aliases).length > 0 && <p className="m-0 m-text-3">Ad eşlemesi: {Object.entries(preview.result.aliases).map(([a, b]) => `${a} → ${b}`).join(', ')}</p>}
                        {preview.result.warnings.length > 0 && <div className="rounded-xl p-3 m-tone-warn">{preview.result.warnings.map(w => <div key={w}>{w}</div>)}</div>}
                        <div className="overflow-auto max-h-[50vh]">
                            <table className="w-full text-[13px] border-collapse">
                                <thead><tr className="text-left m-text-3"><th className="py-1 pr-2">Kayıt</th><th className="py-1 pr-2">Alan</th><th className="py-1 pr-2">Şimdi</th><th className="py-1">Excel</th></tr></thead>
                                <tbody>{preview.result.changes.map((c, i) => <tr key={i} className="border-t m-sep"><td className="py-1 pr-2 whitespace-nowrap">{c.key}</td><td className="py-1 pr-2">{c.field}</td><td className="py-1 pr-2 m-text-3">{c.from}</td><td className="py-1">{c.to}</td></tr>)}</tbody>
                            </table>
                        </div>
                    </div>
                </Sheet>
            )}
        </div>
    );
};

export default RcPlanView;
