import React, { useEffect, useMemo, useState } from 'react';
import type { Project, Task, WorkspaceData } from '../../../types';
import { buildGibModel, GibModel } from '../../../utils/export/gibAralik/model';
import { loadFill, takeCalendarSnapshot } from '../../../utils/export/gibAralik/calendar';
import { fetchIntegrationHealth, fetchJiraSyncPage, JiraIssueRecord, JiraSyncSource } from '../../../utils/integrations';
import { jiraSettingsOf } from '../../../utils/planning/jiraProjectSettings';
import {
    analyzeWeek, Decision, finishWeek, finishWeeks, makeDecision, Outcome, OUTCOME_LABEL, OUTCOMES, rcSpan, TransitionInput, TransitionItem, WeekAnalysis,
} from '../../../utils/planning/rcWeekTransition';
import { Icon } from '../icons';
import JiraKeyLink from '../JiraKeyLink';
import TaskKeyButton from '../TaskKeyButton';
import { Sheet } from '../ui';
import WeekReportView from './WeekReportView';

/**
 * RC planı › Haftayı bitir: üç adım.
 *  1. Son durum — biten haftanın işleri Jira'dan okunur (RC etiketleri, Closed / Testing /
 *     Resolved, test filtresindeki yeni kayıtlar); her iş için önerilen karar düzeltilebilir.
 *  2. Rapor — kararlarla biten haftanın raporu (not eklenir, kopyalanır, indirilir).
 *  3. Yeni hafta — yeni haftanın işleri ve yükü; "Yeni haftayı başlat" ile uygulanır,
 *     takvim yeni haftaya geçer, rapor ve biten haftanın takvim görüntüsü saklanır.
 * Hesap: utils/planning/rcWeekTransition.ts.
 */

type Health = Awaited<ReturnType<typeof fetchIntegrationHealth>>;
type Step = 1 | 2 | 3;
const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{1,19}-\d{1,9}$/;
const KEYS_PER_CALL = 100;
const weekName = (w: string) => (w === 'TEST' ? 'Final test' : w);

const readSource = async (source: JiraSyncSource, authMode: Health['authMode'], signal: AbortSignal): Promise<JiraIssueRecord[]> => {
    const out: JiraIssueRecord[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 50; page++) {
        const r = await fetchJiraSyncPage({ source, cursor, openOnly: false }, authMode, signal);
        out.push(...r.issues);
        if (!r.next) break;
        cursor = r.next;
    }
    return out;
};

const readKeys = async (keys: string[], authMode: Health['authMode'], signal: AbortSignal): Promise<{ issues: JiraIssueRecord[]; missing: string[] }> => {
    const issues: JiraIssueRecord[] = [], missing: string[] = [];
    for (let i = 0; i < keys.length; i += KEYS_PER_CALL) {
        const r = await fetchJiraSyncPage({ keys: keys.slice(i, i + KEYS_PER_CALL) }, authMode, signal);
        issues.push(...r.issues); missing.push(...r.missing);
    }
    return { issues, missing };
};

type State =
    | { status: 'loading'; text: string }
    | { status: 'error'; error: string }
    | { status: 'ready'; input: TransitionInput; analysis: WeekAnalysis; filterRead: number };

const ORDER: Record<Outcome, number> = { carry: 0, replan: 1, pool: 2, testing: 3, resolved: 4, closed: 5, keep: 6 };
const TONE: Partial<Record<Outcome, string>> = { closed: 'm-ink-ok', carry: 'm-ink-warn', replan: 'm-ink-warn', pool: 'm-ink-bad' };
const CHANGE_NOTE: Record<string, string> = {
    spilled: 'Jira: sarktı', replanned: 'Jira: RC değişti', stale: 'Jira: etiket güncellenmedi', removed: 'Jira: RC etiketi yok', same: '', none: '',
};

const Steps: React.FC<{ step: Step; from: string; to: string }> = ({ step, from, to }) => (
    <ol className="m-0 p-0 list-none flex flex-wrap gap-2" aria-label="Adımlar">
        {[`Son durum · ${weekName(from)}`, 'Rapor', `Yeni hafta · ${weekName(to)}`].map((l, i) => (
            <li key={l} aria-current={step === i + 1 ? 'step' : undefined}
                className={`rounded-full px-3 py-1 text-[13px] ${step === i + 1 ? 'font-semibold' : 'm-fill-2 m-text-3'}`}
                style={step === i + 1 ? { background: 'var(--m-accent)', color: '#fff' } : undefined}>
                {i + 1}. {l}
            </li>
        ))}
    </ol>
);

interface Props {
    project: Project;
    workspace: Pick<WorkspaceData, 'people' | 'leaves'>;
    model: GibModel;
    me?: string;
    onApply: (project: Project, label: string) => void;
    onViewTask: (task: Task) => void;
    onOpenSettings?: () => void;
    onClose: () => void;
}

const RcWeekFinishSheet: React.FC<Props> = ({ project, workspace, model, me, onApply, onViewTask, onOpenSettings, onClose }) => {
    const plan = project.rcPlan;
    const suggested = useMemo(() => finishWeeks(plan, model, new Date()), [plan, model]);
    const [from, setFrom] = useState(suggested?.from || '');
    const to = from ? model.W[model.W.indexOf(from) + 1] : undefined;
    const filter = jiraSettingsOf(project).sync.rcPlanFilter;
    const [state, setState] = useState<State>({ status: 'loading', text: 'Jira bağlantısı denetleniyor…' });
    const [refresh, setRefresh] = useState(0);
    const [step, setStep] = useState<Step>(1);
    const [decisions, setDecisions] = useState<Record<string, Decision>>({});
    const [exclude, setExclude] = useState<Set<string>>(new Set());
    const [note, setNote] = useState('');
    const [showAll, setShowAll] = useState(false);
    const tasksById = useMemo(() => new Map(project.tasks.map(t => [t.id, t] as const)), [project.tasks]);
    const tasksByKey = useMemo(() => new Map(project.tasks.filter(t => t.jiraId).map(t => [t.jiraId!.trim().toUpperCase(), t] as const)), [project.tasks]);
    const rcOptions = useMemo(() => model.W.filter(w => w !== 'TEST'), [model.W]);

    useEffect(() => {
        if (!from || !to) return;
        const ctrl = new AbortController();
        setState({ status: 'loading', text: 'Jira bağlantısı denetleniyor…' });
        setDecisions({}); setExclude(new Set()); setStep(1);
        void (async () => {
            try {
                const health = await fetchIntegrationHealth(ctrl.signal);
                if (!health.jira) throw new Error('Jira bağlantısı yapılandırılmadı.');
                let filterRecords: JiraIssueRecord[] = [];
                if (filter) {
                    setState({ status: 'loading', text: `Test filtresi (${filter.name || `#${filter.id}`}) okunuyor…` });
                    filterRecords = await readSource({ filterId: filter.id }, health.authMode, ctrl.signal);
                }
                const inFilter = new Set(filterRecords.map(r => r.key.toUpperCase()));
                const keys = [...new Set<string>(model.tasks.map(t => t.key.toUpperCase()).filter(k => KEY_RE.test(k) && !inFilter.has(k)))];
                setState({ status: 'loading', text: `Plandaki ${keys.length + inFilter.size} kaydın Jira'daki hâli okunuyor…` });
                const read = await readKeys(keys, health.authMode, ctrl.signal);
                // Biten haftanın takvimi, kararlar uygulanmadan önceki hâliyle saklanır
                const prev = buildGibModel(project, { week: from, people: workspace.people, leaves: workspace.leaves || [] });
                const now = new Date();
                const snapshot = takeCalendarSnapshot(prev, { id: `rcs-${now.getTime().toString(36)}`, now, by: me, note: `Haftayı bitir öncesi (${from} → ${to})` });
                const input: TransitionInput = { project, model, from, to, records: read.issues, filterRecords, filterName: filter?.name, missing: read.missing, now, by: me, snapshot };
                const analysis = analyzeWeek(input);
                if (!ctrl.signal.aborted) setState({ status: 'ready', input, analysis, filterRead: filterRecords.length });
            } catch (e) {
                if ((e as Error)?.name !== 'AbortError') setState({ status: 'error', error: e instanceof Error ? e.message : String(e) });
            }
        })();
        return () => ctrl.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refresh, from, filter?.id]);

    const ready = state.status === 'ready' ? state : undefined;
    const decisionOf = (i: TransitionItem) => decisions[i.key] || i.decision;
    const result = useMemo(() => {
        if (!ready) return null;
        try { return finishWeek(ready.input, ready.analysis, { decisions, exclude: [...exclude], note }); } catch { return null; }
    }, [ready, decisions, exclude, note]);
    const nextModel = useMemo(() => {
        if (!result) return null;
        try { return buildGibModel(result.project, { people: workspace.people, leaves: workspace.leaves || [] }); } catch { return null; }
    }, [result, workspace.people, workspace.leaves]);

    const review = useMemo(() => {
        if (!ready) return [];
        return ready.analysis.items
            .filter(i => showAll || i.inWeek || i.decision.outcome !== 'keep' || decisions[i.key])
            .sort((a, b) => ORDER[decisionOf(a).outcome] - ORDER[decisionOf(b).outcome] || a.key.localeCompare(b.key, 'tr', { numeric: true }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, showAll]);
    const edited = Object.keys(decisions).length;

    const keyOf = (i: TransitionItem) => {
        const t = tasksById.get(i.taskId);
        return t ? <TaskKeyButton task={t} onOpen={() => onViewTask(t)} /> : <JiraKeyLink issueKey={i.key} className="text-[13px] font-semibold m-tabular whitespace-nowrap" />;
    };
    const setDecision = (i: TransitionItem, outcome: Outcome, rc?: string) => {
        const d = makeDecision(i, outcome, rc);
        setDecisions(prev => {
            const next = { ...prev };
            if (JSON.stringify(d) === JSON.stringify(i.decision)) delete next[i.key]; else next[i.key] = d;
            return next;
        });
    };
    const start = () => {
        if (!result || !to) return;
        onApply(result.project, `Hafta bitirildi: ${from} → ${weekName(to)} başladı`);
        onClose();
    };

    const counts = useMemo(() => {
        const c: Record<Outcome, number> = { keep: 0, closed: 0, testing: 0, resolved: 0, carry: 0, replan: 0, pool: 0 };
        ready?.analysis.items.forEach(i => { const o = decisionOf(i).outcome; if (o !== 'closed' && o !== 'testing' && o !== 'resolved' || i.inWeek) c[o]++; });
        return c;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, decisions]);

    const footer = from && to && (
        <div className="flex flex-wrap items-center justify-end gap-2 w-full">
            {step === 1 && <span className="mr-auto text-[13px] m-text-3">{edited ? `${edited} karar elle düzeltildi` : 'Kararlar Jira\'dan önerildi; gerekirse düzeltin.'}</span>}
            {step === 3 && <span className="mr-auto text-[13px] m-text-3">Rapor ve {weekName(from)} takviminin görüntüsü saklanır; plan kilidi korunur.</span>}
            {step === 1 ? <button type="button" className="m-btn m-btn-gray" onClick={onClose}>Vazgeç</button>
                : <button type="button" className="m-btn m-btn-gray" onClick={() => setStep(s => (s - 1) as Step)}>Geri</button>}
            {step < 3 && <button type="button" className="m-btn m-btn-primary" disabled={!result} onClick={() => setStep(s => (s + 1) as Step)}>{step === 1 ? 'Raporu çıkar' : `${weekName(to)} haftasına geç`}</button>}
            {step === 3 && <button type="button" className="m-btn m-btn-primary" disabled={!result} onClick={start}><Icon name="calendar" size={18} />Yeni haftayı başlat · {weekName(to)}</button>}
        </div>
    );

    return (
        <Sheet xxl title={from ? `Haftayı bitir · ${weekName(from)}` : 'Haftayı bitir'} subtitle={`${project.name} · son durum Jira'dan, rapor, yeni hafta`} onClose={onClose}
            headerAction={from ? <button type="button" className="m-icon-btn" aria-label="Jira'dan yeniden oku" title="Jira'dan yeniden oku" disabled={state.status === 'loading'} onClick={() => setRefresh(n => n + 1)}><Icon name="refresh" /></button> : undefined}
            footer={footer || undefined}>
            {!suggested && !from && <p className="m-0 text-[14px] m-text-3">RC takviminin ilk haftasındasınız ya da takvimin sonuna gelindi; bitirilecek hafta yok.</p>}
            {from && to && <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Steps step={step} from={from} to={to} />
                    {step === 1 && (
                        <label className="flex items-center gap-2 text-[14px] m-text">
                            Biten hafta
                            <select className="m-input !w-auto" value={from} onChange={e => setFrom(e.target.value)}>
                                {model.W.slice(0, -1).map(w => <option key={w} value={w}>{weekName(w)} → {weekName(model.W[model.W.indexOf(w) + 1])}{w === suggested?.from ? ' (önerilen)' : ''}</option>)}
                            </select>
                        </label>
                    )}
                </div>
                {!filter && step === 1 && (
                    <div role="status" className="rounded-xl m-tone-warn px-3 py-2 text-[14px]">
                        Testler ve yeni kayıtlar için filtre seçilmedi; yalnız plandaki kayıtlar okunur.
                        {onOpenSettings && <> <button type="button" className="m-btn m-btn-plain !min-h-[32px] !px-1" onClick={() => { onClose(); onOpenSettings(); }}>Ayarlar › Jira</button> › RC planı filtresini seçin (ör. gib_test_aralık).</>}
                    </div>
                )}
                {state.status === 'loading' && <p className="m-0 text-[14px] m-text-3" role="status">{state.text}</p>}
                {state.status === 'error' && <div role="alert" className="rounded-xl m-tone-bad px-3 py-2 text-[14px]">Jira'dan okunamadı: {state.error}</div>}

                {ready && step === 1 && <>
                    <p className="m-0 text-[15px] m-text leading-snug">
                        {weekName(from)} planındaki {ready.analysis.items.length} kayıt{filter ? ` ve ${filter.name || `#${filter.id}`} filtresindeki ${ready.filterRead} kayıt` : ''} Jira'dan okundu.
                        {' '}Tamamlanan {counts.closed}, testte {counts.testing + counts.resolved}, {weekName(to)} haftasına devreden {counts.carry}, planı değişen {counts.replan}, Havuz'a {counts.pool}.
                    </p>
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="m-0 text-[15px] font-semibold m-text">İşlerin son durumu <span className="m-text-3 font-normal m-tabular">{review.length}</span></h3>
                        <label className="flex items-center gap-2 text-[13px] m-text-3 cursor-pointer">
                            <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} />Plana uygun gelecek haftaların işleri de
                        </label>
                    </div>
                    <div className="overflow-auto max-h-[52vh] rounded-xl border m-sep">
                        <table className="w-full text-[13px] border-collapse min-w-[1000px]">
                            <thead className="sticky top-0 z-[1] m-bg"><tr className="text-left m-text-3">
                                <th className="p-2">Kayıt</th><th className="p-2">İş</th><th className="p-2">Sorumlu</th><th className="p-2">Jira</th><th className="p-2">Plan</th><th className="p-2">Karar</th><th className="p-2">RC</th>
                            </tr></thead>
                            <tbody>{review.map(i => {
                                const d = decisionOf(i);
                                const changed = !!decisions[i.key];
                                const rcChoices = d.outcome === 'carry' ? rcOptions.filter(w => model.W.indexOf(w) >= model.W.indexOf(to)) : rcOptions;
                                return (
                                    <tr key={i.key} className="border-t m-sep align-middle" style={changed ? { boxShadow: 'inset 3px 0 0 var(--m-accent)' } : undefined}>
                                        <td className="p-1.5 whitespace-nowrap">{keyOf(i)}</td>
                                        <td className="p-1.5 m-text max-w-[240px] truncate" title={i.summary}>{i.summary}</td>
                                        <td className="p-1.5 m-text-2 whitespace-nowrap">{i.assignee || '—'}</td>
                                        <td className="p-1.5 m-text-2" title={i.addedLabels.length ? `Yeni etiket: ${i.addedLabels.join(', ')}` : undefined}>
                                            <div className="whitespace-nowrap">{i.status} · {i.jiraRcs.join(', ') || 'RC yok'}</div>
                                            {CHANGE_NOTE[i.change] && <div className="text-[12px] m-text-3">{CHANGE_NOTE[i.change]}{i.addedLabels.length ? ` (${i.addedLabels.join(', ')})` : ''}</div>}
                                        </td>
                                        <td className="p-1.5 m-text-2 whitespace-nowrap">{i.planRc ? rcSpan(i.planStartRc, i.planRc) : 'plan dışı'}</td>
                                        <td className="p-1.5">
                                            <select className={`m-input !min-h-[34px] !py-1 !text-[13px] min-w-[210px] ${TONE[d.outcome] || ''}`} aria-label={`${i.key} kararı`} value={d.outcome} onChange={e => setDecision(i, e.target.value as Outcome)}>
                                                {OUTCOMES.map(o => <option key={o} value={o}>{OUTCOME_LABEL[o]}</option>)}
                                            </select>
                                        </td>
                                        <td className="p-1.5">
                                            {d.outcome === 'carry' || d.outcome === 'replan' ? (
                                                <select className="m-input !min-h-[34px] !py-1 !text-[13px] min-w-[120px]" aria-label={`${i.key} bitiş RC'si`} value={d.rc || ''} onChange={e => setDecision(i, d.outcome, e.target.value)}>
                                                    {!d.rc && <option value="">— seçin —</option>}
                                                    {rcChoices.map(w => <option key={w} value={w}>{d.outcome === 'carry' && d.startRc && d.startRc !== w ? `${d.startRc}–${w}` : w}</option>)}
                                                </select>
                                            ) : <span className="m-text-3">{d.outcome === 'pool' ? 'Havuz' : rcSpan(d.startRc ?? i.planStartRc, d.rc ?? i.planRc)}</span>}
                                        </td>
                                    </tr>
                                );
                            })}</tbody>
                        </table>
                    </div>
                    {ready.analysis.added.length > 0 && (
                        <section className="flex flex-col gap-1.5" aria-label="Yeni kayıtlar">
                            <h3 className="m-0 text-[15px] font-semibold m-text">Yeni kayıtlar (test filtresinden) <span className="m-text-3 font-normal m-tabular">{ready.analysis.added.length - exclude.size} / {ready.analysis.added.length}</span></h3>
                            <p className="m-0 text-[13px] m-text-3">Planda olmayan kayıtlar plana eklenir; RC etiketi yoksa Havuz'da durur. Eklenmeyecekleri işaretten çıkarın.</p>
                            <div className="flex flex-col">
                                {ready.analysis.added.map(x => (
                                    <label key={x.key} className="flex items-center gap-2.5 py-1.5 border-t m-sep cursor-pointer">
                                        <input type="checkbox" checked={!exclude.has(x.key)} onChange={e => setExclude(prev => { const n = new Set(prev); if (e.target.checked) n.delete(x.key); else n.add(x.key); return n; })} aria-label={`${x.key} plana eklensin`} />
                                        <JiraKeyLink issueKey={x.key} className="text-[13px] font-semibold m-tabular whitespace-nowrap" />
                                        <span className="flex-1 min-w-0 truncate text-[14px] m-text" title={x.summary}>{x.summary}</span>
                                        <span className="flex-none text-[13px] m-text-3">{[x.status, x.rc || 'RC yok', x.created && `açıldı ${new Date(`${x.created}T00:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}`, x.assignee || 'atanmamış'].filter(Boolean).join(' · ')}</span>
                                    </label>
                                ))}
                            </div>
                        </section>
                    )}
                    {filter && <p className="m-0 text-[14px] m-text-2">Testler ({filter.name || `#${filter.id}`}): sürüyor {ready.analysis.tests.testing.length} · tamamlandı {ready.analysis.tests.closed.length} · bekliyor (Resolved) {ready.analysis.tests.resolved.length} · geliştirmede {ready.analysis.tests.open.length}</p>}
                    {ready.analysis.missing.length > 0 && <p className="m-0 text-[13px] m-ink-warn">Jira'da bulunamayan plan kayıtları (silinmiş ya da taşınmış): {ready.analysis.missing.join(', ')}</p>}
                </>}

                {result && step === 2 && <>
                    <label className="flex flex-col gap-1 text-[14px] m-text">
                        Haftanın notu (rapora girer)
                        <textarea className="m-input min-h-[72px]" value={note} placeholder="Ör. kurulum gecikmesi, müşteri kararı, risk…" onChange={e => setNote(e.target.value)} />
                    </label>
                    <WeekReportView report={result.report} projectName={project.name} tasksByKey={tasksByKey} onViewTask={onViewTask} />
                </>}

                {result && step === 3 && (() => {
                    const wk = to;
                    const inWeek = nextModel ? nextModel.tasks.filter(t => {
                        const W = nextModel.W, s = W.indexOf(t.startRc || t.rc), e = W.indexOf(t.rc), w = W.indexOf(wk);
                        return s >= 0 && e >= 0 && s <= w && w <= e;
                    }) : [];
                    const carried = inWeek.filter(t => (t.startRc || t.rc) !== wk);
                    const tests = nextModel ? nextModel.tests.filter(x => x.week === wk) : [];
                    return (
                        <div className="flex flex-col gap-4">
                            <p className="m-0 text-[15px] m-text leading-snug">
                                <b>{weekName(wk)} haftası</b> başlatılınca takvimde "bu hafta" {weekName(wk)} olur. Haftada {inWeek.length} iş var
                                {carried.length ? ` (${carried.length} tanesi önceki haftalardan devam ediyor)` : ''}{tests.length ? `; ${tests.length} test ataması` : ''}.
                            </p>
                            <ul className="m-0 pl-5 text-[14px] m-text-2 flex flex-col gap-1">
                                <li>{weekName(from)} raporu "Hafta raporları" sekmesine kaydedilir.</li>
                                <li>{weekName(from)} takviminin kararlar öncesi hâli "Anlık görüntüler" sekmesine saklanır.</li>
                                <li>Devreden ve planı değişen işlerin kalan eforu yeni haftalarına taşınır; kapanan ve testteki işlerin geliştirme yükü silinir.</li>
                                {edited > 0 && <li>Elle düzeltilen {edited} kararda durum plan kilidiyle korunur; Jira'yı da güncellemeyi unutmayın.</li>}
                            </ul>
                            {result.report.nextLoad.length > 0 && (
                                <section aria-label={`${weekName(wk)} yükü`} className="flex flex-col gap-1">
                                    <h3 className="m-0 text-[15px] font-semibold m-text">{weekName(wk)} haftası yükü</h3>
                                    <div className="flex flex-wrap gap-2">
                                        {result.report.nextLoad.map(x => {
                                            const fill = loadFill(x.load, x.cap, false, x.cap === 0);
                                            return <span key={x.person} className="rounded-lg px-2.5 py-1 text-[13px] m-fill-2" style={fill ? { background: `#${fill}`, color: '#1f2937' } : undefined}>{x.person} · {x.load.toLocaleString('tr-TR')} / {x.cap.toLocaleString('tr-TR')} g</span>;
                                        })}
                                    </div>
                                </section>
                            )}
                        </div>
                    );
                })()}
            </>}
        </Sheet>
    );
};

export default RcWeekFinishSheet;
