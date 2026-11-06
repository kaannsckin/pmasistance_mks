import WorkflowSelect from './WorkflowSelect';
import { defaultAssigneeFor } from '../../utils/projectLists';
import { allowedIssueTypes, missingRequiredFields, REQUIRED_FIELD_LABELS } from '../../utils/projectScheme';
import React, { useEffect, useMemo, useState } from 'react';
import { Objective, Person, Project, ProjectComponent, ProjectScheme, ProjectVersion, Resource, Task, TaskStatus, WorkPackage } from '../../types';
import { EMBED_SYSTEM, parsePertEstimate, pertEstimatePrompt } from '../../utils/ai/embedded';
import { buildHistory } from '../../utils/planning/history';
import { ISSUE_TYPE_LABELS } from '../../utils/planning/lifecycle';
import { estimateFromHistory } from '../../utils/planning/referenceClass';
import { calculatePertFuzzyPert } from '../../utils/timeline';
import { useAiRun } from '../assistant/AiButton';
import { activeVersion } from '../../utils/projectOverview';
import DecimalInput from '../DecimalInput';
import { useUnsavedGuard } from '../useUnsavedGuard';
import { Icon } from './icons';
import { PRIORITY_META, sprintLabel, TASK_STATUS_LABELS, uniq } from './taskMeta';
import { Field, Sheet } from './ui';
import { MAX_SPRINT_SPAN, requestedSprintSpan } from '../../utils/sprintSpan';
import { taskProgressPercent } from '../../utils/progress';

/**
 * Modern görev formu (ekle/düzenle). Sık kullanılanlar üstte; süre, bağlantılar
 * ve ayrıntılar ayrı başlıklarda. Klasik formdan farklı olarak termin de girilir.
 */

interface TaskFormSheetProps {
    task: Task | null;
    tasks: Task[];
    resources: Resource[];
    people: Person[];
    workPackages: WorkPackage[];
    objectives: Objective[];
    sprintNames?: Record<number, string>;
    /** AI süre tahmini için geçmiş: tüm projeler (kapanmış kayıtların gerçek eforları) ve görünür projeler */
    history?: { projects: Project[]; projectId: string; visibleProjectIds: ReadonlySet<string> };
    onClose: () => void;
    onSave: (task: Task) => void;
    /** Admin'in projeye atadığı yapılandırma şeması: iş akışı, kayıt türleri, zorunlu alanlar */
    scheme?: ProjectScheme;
    /** Projenin bileşen ve sürüm listeleri */
    projectComponents?: ProjectComponent[];
    projectVersions?: ProjectVersion[];
}

type Draft = Omit<Task, 'id' | 'availability'>;

const PRIORITIES: Task['priority'][] = ['Blocker', 'High', 'Medium', 'Low'];

// Varsayılan sürüm, proje kartının "Şu anki sürüm"üyle aynıdır (UI-AKS-01)
const emptyDraft = (resources: Resource[], tasks: Task[]): Draft => ({
    name: '', priority: 'Medium', version: activeVersion(tasks) ?? 1, predecessor: null, unit: resources[0]?.unit || '', resourceName: resources[0]?.name || '',
    time: { best: 0, avg: 0, worst: 0 }, jiraId: '', notes: '', status: TaskStatus.ToDo, labels: [], includeInSprints: true,
    issueType: undefined, estimateSource: undefined,
});

const fromTask = (t: Task): Draft => ({
    name: t.name, priority: t.priority, version: t.version, sprintSpan: t.sprintSpan, predecessor: t.predecessor, unit: t.unit, resourceName: t.resourceName,
    time: { ...t.time }, jiraId: t.jiraId, notes: t.notes, status: t.status, labels: t.labels || [], includeInSprints: t.includeInSprints ?? true,
    keyResultId: t.keyResultId, workPackageId: t.workPackageId, dueDate: t.dueDate, subtasks: t.subtasks, comments: t.comments,
    issueType: t.issueType, estimateSource: t.estimateSource, jiraStatus: t.jiraStatus, components: t.components, fixVersion: t.fixVersion,
    remainingEstimateHours: t.remainingEstimateHours,
});

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <fieldset className="m-0 p-0 border-0 flex flex-col gap-3.5">
        <legend className="p-0 mb-1 text-[13px] font-semibold uppercase tracking-[0.04em] m-text-3">{title}</legend>
        {children}
    </fieldset>
);

const TaskFormSheet: React.FC<TaskFormSheetProps> = ({ task, tasks, resources, people, workPackages, objectives, sprintNames, history, onClose, onSave, scheme, projectComponents = [], projectVersions = [] }) => {
    const openVersions = projectVersions.filter(v => v.status === 'unreleased');
    // Müşteri isteğinden açılan taslak listede yoktur → "yeni görev" sayılır
    const isNew = !task || !tasks.some(t => t.id === task.id);
    const wf = scheme?.workflow;
    const [d, setD] = useState<Draft>(() => {
        const base = task ? fromTask(task) : emptyDraft(resources, tasks);
        // Yeni kayıt şemanın başlangıç durumuyla açılır (müşteri isteğinden gelen taslak da)
        if (isNew && wf) {
            const init = wf.statuses.find(x => x.key === wf.initial);
            if (init) return { ...base, status: init.category, jiraStatus: init.key };
        }
        return base;
    });
    const typeOptions = scheme ? allowedIssueTypes(scheme) : (Object.keys(ISSUE_TYPE_LABELS) as NonNullable<Task['issueType']>[]);
    const [missing, setMissing] = useState<string[]>([]);
    const [objectiveId, setObjectiveId] = useState(() => (task?.keyResultId ? objectives.find(o => o.keyResults.some(kr => kr.id === task.keyResultId))?.id || '' : ''));
    const [labelText, setLabelText] = useState(() => (task?.labels || []).join(', '));
    // Yazılanlar Esc, arka plana tıklama ya da Vazgeç ile sessizce kaybolmasın (UI-KRC-09);
    // hedef ve etiket alanları taslağın dışında tutulduğu için karşılaştırmaya katılır
    const [initialDraft] = useState(() => JSON.stringify([d, objectiveId, labelText]));
    const dirty = JSON.stringify([d, objectiveId, labelText]) !== initialDraft;
    useUnsavedGuard('gorev-formu', dirty, 'Görev kaydedilmedi. Yazdıklarınız silinsin mi?');
    const requestClose = () => {
        if (dirty && !window.confirm('Görev kaydedilmedi. Yazdıklarınız silinsin mi?')) return;
        onClose();
    };
    const [touched, setTouched] = useState(false);
    const ai = useAiRun();
    const [aiNote, setAiNote] = useState<string | null>(null);
    const set = (patch: Partial<Draft>) => setD(prev => ({ ...prev, ...patch }));

    // Havuz kişileri (projede kaynağı olmayanlar ayrı grupta)
    const poolCandidates = useMemo(() => {
        const existing = new Set(resources.map(r => r.name.trim().toLocaleLowerCase('tr-TR')));
        return people
            .map(p => ({ id: p.id, name: `${p.firstName} ${p.lastName}`.trim(), unit: p.departmentCode || '' }))
            .filter(p => p.name && !existing.has(p.name.toLocaleLowerCase('tr-TR')))
            .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    }, [people, resources]);

    // Sorumlu değişince birim kaynaktan ya da kişinin bölümünden dolar
    useEffect(() => {
        const r = resources.find(x => x.name === d.resourceName);
        const unit = r?.unit || poolCandidates.find(p => p.name === d.resourceName)?.unit;
        if (unit && unit !== d.unit) set({ unit });
    }, [d.resourceName]); // eslint-disable-line react-hooks/exhaustive-deps

    const versions = useMemo(() => {
        const used = uniq<number>(tasks.map(t => t.version || 0));
        const max = Math.max(0, ...used, d.version || 0);
        return Array.from({ length: max + 2 }, (_, i) => i);
    }, [tasks, d.version]);
    const keyResults = objectives.find(o => o.id === objectiveId)?.keyResults || [];
    const predecessors = tasks.filter(t => t.id !== task?.id);
    const pert = d.time.avg > 0 ? calculatePertFuzzyPert(d.time).pert : 0;
    const timeError = d.time.worst > 0 && (d.time.best > d.time.avg || d.time.avg > d.time.worst) ? 'En iyi ≤ olası ≤ en kötü olmalı.' : '';
    const nameError = touched && !d.name.trim() ? 'Görev adı gerekli.' : '';

    const estimate = async () => {
        // Benzer kapanmış kayıtların GERÇEK eforları bağlama verilir (yoksa projedeki tahminler)
        const ref = history ? estimateFromHistory(
            { name: d.name, notes: d.notes, issueType: d.issueType, unit: d.unit, priority: d.priority, projectId: history.projectId, workPackageId: d.workPackageId },
            buildHistory(history.projects),
            { visibleProjectIds: history.visibleProjectIds },
        ) : undefined;
        const est = await ai.run(EMBED_SYSTEM, pertEstimatePrompt({ name: d.name, notes: d.notes }, tasks, ref), parsePertEstimate);
        if (est) {
            set({ time: { best: est.best, avg: est.avg, worst: est.worst }, estimateSource: 'ai' });
            const outside = ref?.effort && (est.avg < ref.effort.best * 0.67 || est.avg > ref.effort.worst * 1.5);
            setAiNote([
                est.rationale || 'AI tahmini uygulandı; değerleri değiştirebilirsiniz.',
                outside ? `Dikkat: benzer kapanmış kayıtlarda gerçek efor ${ref!.effort!.best}–${ref!.effort!.worst} gün; bu tahmin o aralığın çok dışında.` : '',
            ].filter(Boolean).join(' '));
        }
    };

    const save = () => {
        setTouched(true);
        if (!d.name.trim() || timeError) return;
        const labels = labelText.split(',').map(s => s.trim()).filter(Boolean);
        const miss = scheme ? missingRequiredFields(scheme, { ...d, labels }) : [];
        setMissing(miss);
        if (miss.length) return;
        onSave({
            ...d,
            name: d.name.trim(),
            labels,
            dueDate: d.dueDate || undefined,
            id: task?.id || `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            availability: d.time.avg > 0,
            estimateSource: d.time.avg > 0 ? d.estimateSource || 'user' : undefined,
        });
    };

    const num = (key: keyof Task['time'], label: string) => (
        <label className="flex flex-col gap-1.5 min-w-0">
            <span className="text-[13px] font-semibold m-text-2">{label}</span>
            <DecimalInput className="m-input m-tabular" value={d.time[key]} placeholder="0"
                onValue={n => set({ time: { ...d.time, [key]: n }, estimateSource: 'user' })} />
        </label>
    );

    return (
        <Sheet
            title={isNew ? 'Yeni görev' : 'Görevi düzenle'}
            subtitle={scheme && (scheme.requiredFields?.length || scheme.id !== 'default') ? `Proje yapılandırması: ${scheme.name}${scheme.requiredFields?.length ? ` · zorunlu: ${scheme.requiredFields.map(f => REQUIRED_FIELD_LABELS[f].toLocaleLowerCase('tr-TR')).join(', ')}` : ''}` : undefined}
            onClose={requestClose}
            wide
            footer={<>
                {missing.length > 0 ? <span role="alert" className="flex-1 text-[13.5px] m-ink-bad">Zorunlu alan eksik: {missing.join(', ')}</span> : <span className="flex-1"></span>}
                <button type="button" className="m-btn m-btn-plain" onClick={requestClose}>Vazgeç</button>
                <button type="button" className="m-btn m-btn-primary" onClick={save}>{isNew ? 'Görevi ekle' : 'Kaydet'}</button>
            </>}
        >
            <form className="flex flex-col gap-6" onSubmit={e => { e.preventDefault(); save(); }}>
                <Field label="Görev adı" htmlFor="tf-name">
                    <input id="tf-name" className="m-input" autoFocus={isNew} value={d.name} aria-invalid={!!nameError} placeholder="Ör. Kimlik doğrulama servisini yaz"
                        onChange={e => set({ name: e.target.value })} onBlur={() => setTouched(true)} />
                    {nameError && <span role="alert" className="text-[13px] m-ink-bad">{nameError}</span>}
                </Field>

                <Section title="Plan">
                    <Field label="Durum" htmlFor="tf-status" hint="Jira'daki gibi ayrıntılı durum; ilerleme ve tahmin hesapları kategorisini (Bekleyen / Yapılacak / Süreçte / Tamamlandı) kullanır">
                        <WorkflowSelect id="tf-status" value={d} tasks={tasks} onChange={set} workflow={wf} from={!isNew && task ? task : undefined} />
                    </Field>
                    <Field label="Kayıt türü" htmlFor="tf-type" hint="Planlama simülasyonu ve AI tahmini benzer kayıtları türüne göre karşılaştırır">
                        <select id="tf-type" className="m-input" value={d.issueType || ''} onChange={e => set({ issueType: (e.target.value || undefined) as Task['issueType'] })}>
                            <option value="">Belirtilmedi</option>
                            {typeOptions.map(k => <option key={k} value={k}>{ISSUE_TYPE_LABELS[k]}</option>)}
                        </select>
                    </Field>
                    {(projectComponents.length > 0 || (d.components || []).length > 0) && (
                        <div className="flex flex-col gap-1.5">
                            <span className="text-[13px] font-semibold m-text-2">İş paketleri (bileşen)</span>
                            <div className="flex flex-wrap gap-1.5" role="group" aria-label="İş paketleri (bileşen)">
                                {[...new Set([...projectComponents.map(c => c.name), ...(d.components || [])])].map(n => {
                                    const on = (d.components || []).includes(n);
                                    return (
                                        <button key={n} type="button" aria-pressed={on} className={`m-pill ${on ? 'is-active' : ''}`}
                                            onClick={() => {
                                                const next = on ? (d.components || []).filter(x => x !== n) : [...(d.components || []), n];
                                                // Jira: bileşen sorumlusu atanmamış göreve varsayılan atanan olur
                                                const lead = !on && !d.resourceName ? defaultAssigneeFor(projectComponents, [n]) : undefined;
                                                set({ components: next.length ? next : undefined, ...(lead ? { resourceName: lead } : {}) });
                                            }}>{n}</button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                    {(openVersions.length > 0 || d.fixVersion) && (
                        <Field label="Hedef sürüm" htmlFor="tf-fixver" hint="Projenin sürüm listesinden (yayınlanmamış sürümler)">
                            <select id="tf-fixver" className="m-input" value={d.fixVersion || ''} onChange={e => set({ fixVersion: e.target.value || undefined })}>
                                <option value="">Belirtilmedi</option>
                                {[...new Set([...openVersions.map(v => v.name), ...(d.fixVersion ? [d.fixVersion] : [])])].map(n => <option key={n} value={n}>{n}</option>)}
                            </select>
                        </Field>
                    )}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[13px] font-semibold m-text-2">Öncelik</span>
                        <div className="m-segmented self-start" role="group" aria-label="Öncelik">
                            {PRIORITIES.map(p => <button key={p} type="button" className="m-segment" aria-pressed={d.priority === p} onClick={() => set({ priority: p })}>{PRIORITY_META[p].label}</button>)}
                        </div>
                    </div>
                    <div className="grid gap-3.5 sm:grid-cols-2">
                        <Field label="Sorumlu" htmlFor="tf-owner">
                            <select id="tf-owner" className="m-input" value={d.resourceName} onChange={e => set({ resourceName: e.target.value })}>
                                <option value="">Atanmadı</option>
                                {resources.length > 0 && <optgroup label="Proje ekibi">{resources.map(r => <option key={r.id} value={r.name}>{r.name}</option>)}</optgroup>}
                                {poolCandidates.length > 0 && <optgroup label="Personel havuzu">{poolCandidates.map(p => <option key={p.id} value={p.name}>{p.name}{p.unit ? ` (${p.unit})` : ''}</option>)}</optgroup>}
                            </select>
                        </Field>
                        <Field label="Birim" htmlFor="tf-unit">
                            <input id="tf-unit" className="m-input" value={d.unit} onChange={e => set({ unit: e.target.value })} />
                        </Field>
                        <Field label="Sprint" htmlFor="tf-version">
                            <select id="tf-version" className="m-input" value={d.version} onChange={e => set({ version: parseInt(e.target.value, 10) || 0 })}>
                                {versions.map(v => <option key={v} value={v}>{sprintLabel(v, sprintNames)}</option>)}
                            </select>
                        </Field>
                        <Field label="Sprint sayısı" htmlFor="tf-span" hint={requestedSprintSpan(d) > 1 ? `Görev ${requestedSprintSpan(d)} sprint sürer; efor sprintlere eşit bölünür.` : 'Birden fazlaysa görev sonraki sprintlerde de devam eder.'}>
                            <select id="tf-span" className="m-input" value={requestedSprintSpan(d)} onChange={e => set({ sprintSpan: parseInt(e.target.value, 10) > 1 ? parseInt(e.target.value, 10) : undefined })}>
                                {Array.from({ length: MAX_SPRINT_SPAN }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n === 1 ? 'Tek sprint' : `${n} sprint`}</option>)}
                            </select>
                        </Field>
                        <Field label="Termin" htmlFor="tf-due">
                            <input id="tf-due" type="date" className="m-input" value={d.dueDate?.slice(0, 10) || ''} onChange={e => set({ dueDate: e.target.value || undefined })} />
                        </Field>
                    </div>
                    <label className="flex items-center gap-2.5 text-[15px] m-text cursor-pointer self-start">
                        <input type="checkbox" className="w-4 h-4" checked={d.includeInSprints !== false} onChange={e => set({ includeInSprints: e.target.checked })} />
                        Sprint planlamasına dahil
                    </label>
                </Section>

                <Section title="Süre tahmini (gün)">
                    <div className="grid gap-3 grid-cols-3">
                        {num('best', 'En iyi')}
                        {num('avg', 'Olası')}
                        {num('worst', 'En kötü')}
                    </div>
                    {d.jiraId.trim() && (
                        <Field label="Jira kalan süre (saat)" htmlFor="tf-remaining" hint="Yerel kalan süreyi düzenler. Jira’ya yazmak için eşitleme yönünü seçin.">
                            <input id="tf-remaining" type="number" min={0} max={10000} step="any" className="m-input" value={d.remainingEstimateHours ?? ''}
                                onChange={e => set({ remainingEstimateHours: e.target.value === '' ? undefined : Math.min(10000, Math.max(0, e.target.valueAsNumber)) })} />
                        </Field>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="İlerleme (%)" htmlFor="tf-progress" hint={`Boşsa durumdan otomatik: şu an %${taskProgressPercent({ status: d.status, jiraStatus: d.jiraStatus })} (geliştirmede %50, testte %75). PoC katsayısı ve plan kalan eforu bunu kullanır.`}>
                            <input id="tf-progress" type="number" min={0} max={100} step={5} className="m-input m-tabular" placeholder={String(taskProgressPercent({ status: d.status, jiraStatus: d.jiraStatus }))}
                                value={d.progressPct ?? ''}
                                onChange={e => set({ progressPct: e.target.value === '' || !Number.isFinite(e.target.valueAsNumber) ? undefined : Math.min(100, Math.max(0, Math.round(e.target.valueAsNumber))) })} />
                        </Field>
                        <Field label="Ekip tahmini" htmlFor="tf-estimate-text" hint="Serbest metin (ör. 2-3 gün, 1 hafta); panodan aktarılır.">
                            <input id="tf-estimate-text" className="m-input" value={d.estimateText ?? ''} onChange={e => set({ estimateText: e.target.value || undefined })} />
                        </Field>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-[14px] ${timeError ? 'm-ink-bad' : 'm-text-3'}`} role={timeError ? 'alert' : undefined}>
                            {timeError || (pert > 0 ? `PERT süresi ≈ ${pert.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} gün` : 'Tahmin girilmezse planlamada süre 0 sayılır.')}
                        </span>
                        {ai.available && (
                            <button type="button" className="m-btn m-btn-gray" disabled={ai.loading || !d.name.trim()} onClick={estimate}>
                                <Icon name="activity" size={16} />
                                {ai.loading ? 'Tahmin ediliyor…' : 'AI ile tahmin et'}
                            </button>
                        )}
                    </div>
                    {aiNote && <span className="text-[13px] m-accent">{aiNote}</span>}
                    {ai.error && <span role="alert" className="text-[13px] m-ink-bad">{ai.error}</span>}
                </Section>

                <Section title="Bağlantılar">
                    <div className="grid gap-3.5 sm:grid-cols-2">
                        <Field label="Öncül görev" htmlFor="tf-pred">
                            <select id="tf-pred" className="m-input" value={d.predecessor || ''} onChange={e => set({ predecessor: e.target.value || null })}>
                                <option value="">Yok</option>
                                {predecessors.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Epic" htmlFor="tf-wp">
                            <select id="tf-wp" className="m-input" value={d.workPackageId || ''} disabled={workPackages.length === 0} onChange={e => set({ workPackageId: e.target.value || undefined })}>
                                <option value="">{workPackages.length ? 'Atanmamış' : 'Epic tanımlı değil'}</option>
                                {workPackages.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Hedef" htmlFor="tf-obj">
                            <select id="tf-obj" className="m-input" value={objectiveId} disabled={objectives.length === 0} onChange={e => { setObjectiveId(e.target.value); set({ keyResultId: undefined }); }}>
                                <option value="">{objectives.length ? 'Hedefe bağlı değil' : 'Hedef tanımlı değil'}</option>
                                {objectives.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Anahtar sonuç" htmlFor="tf-kr">
                            <select id="tf-kr" className="m-input" value={d.keyResultId || ''} disabled={!objectiveId} onChange={e => set({ keyResultId: e.target.value || undefined })}>
                                <option value="">{objectiveId ? 'Seçin' : 'Önce hedef seçin'}</option>
                                {keyResults.map(kr => <option key={kr.id} value={kr.id}>{kr.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Jira kayıt no" htmlFor="tf-jira">
                            <input id="tf-jira" className="m-input" value={d.jiraId} placeholder="Ör. DEMO-123" onChange={e => set({ jiraId: e.target.value })} />
                        </Field>
                        <Field label="Etiketler" htmlFor="tf-labels" hint="Virgülle ayırın">
                            <input id="tf-labels" className="m-input" value={labelText} placeholder="arayüz, güvenlik" onChange={e => setLabelText(e.target.value)} />
                        </Field>
                    </div>
                </Section>

                <Field label="Açıklama" htmlFor="tf-notes">
                    <textarea id="tf-notes" className="m-input py-2.5" rows={3} value={d.notes} onChange={e => set({ notes: e.target.value })} />
                </Field>
                <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1}></button>
            </form>
        </Sheet>
    );
};

export default TaskFormSheet;
