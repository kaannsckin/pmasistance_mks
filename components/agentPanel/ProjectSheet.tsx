import React, { useId, useMemo, useRef, useState } from 'react';
import { formatProfile, readProfileText } from '../../utils/agentPanel/profileText';
import { saveProject, settingsErrorMessage, type ProjectRow, type SettingsClient } from '../../utils/agentPanel/settings';
import { Field, Sheet } from '../modern/ui';

/** Proje ekleme ve düzenleme: ad, notlar ve profil (JSON). Geçersiz profil kaydedilmez; hatalar satırında gösterilir. */

// Boş depo adı geçersizdir: örnek değer yanlışlıkla kaydedilemez
const NEW_PROFILE = formatProfile({ repos: [''] });
const LINE = 21;

const FIELDS: [string, string][] = [
    ['repos', 'İzlenen depolar: "sahip/ad". Tek zorunlu alan.'],
    ['workItemKey', 'İş kimliği desenleri (patterns) ve aranacağı yerler (in: branch, pr_title, pr_body, commit).'],
    ['states', 'Etiket öneki (labelPrefix) ve etiketlerin ortak durumlara eşlemesi (map).'],
    ['boards', 'Markdown pano dosyaları: path, format (table, checklist), columns, stateMap.'],
    ['catalogs', 'JSON kataloglar: path, items, fields, stateMap.'],
    ['decisions', 'Kararların etiketleri (labels) ya da dosyaları (paths).'],
    ['agentRules', 'Dal öneki, trailer ya da bot hesabından çalışma ortamı (runtime).'],
    ['sessionLinks', 'Commit trailer adları (trailers) ve PR gövdesindeki bağlantı desenleri (prBodyPatterns).'],
    ['doneRule', 'Bitti kuralı: merged ya da merged_and_ci_green.'],
    ['signals', 'Sinyallerin açık olması (enabled) ve eşiği (threshold).'],
];

interface Props {
    client: SettingsClient;
    workspaceId: string;
    project: ProjectRow | null;
    canEdit: boolean;
    onClose: () => void;
    onSaved: () => void;
}

const ProjectSheet: React.FC<Props> = ({ client, workspaceId, project, canEdit, onClose, onSaved }) => {
    const id = useId();
    const initial = useMemo(() => ({ name: project?.name ?? '', notes: project?.notes ?? '', text: project ? formatProfile(project.profile) : NEW_PROFILE }), [project]);
    const [name, setName] = useState(initial.name);
    const [notes, setNotes] = useState(initial.notes);
    const [text, setText] = useState(initial.text);
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [leaving, setLeaving] = useState(false);
    const areaRef = useRef<HTMLTextAreaElement>(null);
    const gutterRef = useRef<HTMLDivElement>(null);

    const result = useMemo(() => readProfileText(text), [text]);
    const errors = 'errors' in result ? result.errors : [];
    // Yeni projede boş şablonun hatası, yazmaya başlamadan gösterilmez
    const shown = submitted || text !== initial.text || project ? errors : [];
    const badLines = new Set(shown.map(e => e.line));
    const lines = text.split('\n');
    const nameMissing = submitted && !name.trim();
    const dirty = name !== initial.name || notes !== initial.notes || text !== initial.text;

    const goTo = (line: number) => {
        const area = areaRef.current;
        if (!area) return;
        const start = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
        area.focus();
        area.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
        area.scrollTop = Math.max(0, (line - 4) * LINE);
    };
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitted(true);
        if (!name.trim()) return document.getElementById(`${id}-ad`)?.focus();
        if ('errors' in result) return goTo(result.errors[0].line);
        setBusy(true);
        setError('');
        try {
            await saveProject(client, workspaceId, project, { name, notes, profile: result.profile });
            onSaved();
        } catch (failure) {
            setError(settingsErrorMessage(failure));
            setBusy(false);
        }
    };
    const close = () => { if (canEdit && dirty && !leaving) setLeaving(true); else onClose(); };

    return (
        <Sheet title={project ? project.name : 'Proje ekle'} wide onClose={close} footer={leaving ? (
            <>
                <span role="alert" className="text-[15px] m-text flex-1 min-w-[12rem]">Kaydedilmemiş değişiklikler var.</span>
                <button type="button" className="m-btn m-btn-danger" onClick={onClose}>Değişiklikleri at</button>
                <button type="button" className="m-btn m-btn-gray" onClick={() => setLeaving(false)}>Düzenlemeye dön</button>
            </>
        ) : canEdit ? (
            <>
                <button type="submit" form={`${id}-form`} className="m-btn m-btn-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
                <button type="button" className="m-btn m-btn-plain" onClick={close}>Vazgeç</button>
                {project && text !== initial.text && <span className="basis-full text-[13px] m-text-3">Profil değişince geçmiş olaylar yeni kurallarla yeniden işlenir.</span>}
            </>
        ) : undefined}>
            <form id={`${id}-form`} className="flex flex-col gap-4" onSubmit={save} noValidate>
                <Field label="Proje adı" htmlFor={`${id}-ad`}>
                    <input id={`${id}-ad`} className="m-input" maxLength={200} value={name} readOnly={!canEdit} onChange={e => setName(e.target.value)}
                        aria-invalid={nameMissing} aria-describedby={nameMissing ? `${id}-ad-hata` : undefined} />
                    {nameMissing && <span id={`${id}-ad-hata`} role="alert" className="text-[14px] m-ink-bad">Proje adını girin.</span>}
                </Field>
                <Field label="Profil (JSON)" htmlFor={`${id}-profil`}>
                    <div className="flex rounded-xl border m-sep overflow-hidden focus-within:[box-shadow:0_0_0_3px_var(--app-ring)]" style={{ borderStyle: 'solid' }}>
                        <div ref={gutterRef} aria-hidden="true" className="flex-none overflow-hidden m-fill-2 m-text-3 text-right select-none font-mono text-[13px] h-[19rem] py-2.5" style={{ lineHeight: `${LINE}px` }}>
                            {lines.map((_, i) => <div key={i} data-satir={i + 1} className={`px-2 min-w-[2.4rem] ${badLines.has(i + 1) ? 'm-tone-bad font-bold' : ''}`}>{i + 1}</div>)}
                            <div className="h-6" />
                        </div>
                        <textarea ref={areaRef} id={`${id}-profil`} className="flex-1 min-w-0 h-[19rem] px-3 py-2.5 border-0 resize-none m-surface m-text font-mono text-[13px]" wrap="off" spellCheck={false}
                            autoComplete="off" autoCapitalize="off" style={{ lineHeight: `${LINE}px`, outline: 'none' }} value={text} readOnly={!canEdit} onChange={e => setText(e.target.value)}
                            onScroll={e => { if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop; }}
                            aria-invalid={shown.length > 0} aria-describedby={`${id}-profil-durum`} />
                    </div>
                </Field>
                <div id={`${id}-profil-durum`} role="status" className="flex flex-col gap-1 text-[14px]">
                    {shown.length > 0 ? (
                        <>
                            <span className="font-semibold m-ink-bad">{shown.length === 1 ? 'Profilde bir hata var.' : `Profilde ${shown.length} hata var.`}</span>
                            <ul className="list-none m-0 p-0 flex flex-col">
                                {shown.slice(0, 20).map((e, i) => (
                                    <li key={i}>
                                        <button type="button" className="m-row-link rounded-lg px-2 py-1.5 text-[14px] break-words" onClick={() => goTo(e.line)}>
                                            <strong className="m-tabular">Satır {e.line}</strong>{e.path && <> · <code>{e.path}</code></>}: {e.message}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : 'profile' in result && <span className="m-ink-ok">Profil geçerli.</span>}
                </div>
                <details className="text-[14px] m-text-2">
                    <summary className="cursor-pointer min-h-[32px] font-semibold">Profil alanları</summary>
                    <dl className="m-0 mt-1 flex flex-col gap-1.5">
                        {FIELDS.map(([field, hint]) => <div key={field}><dt className="inline font-mono text-[13px] font-semibold m-text">{field}</dt> <dd className="inline m-0">{hint}</dd></div>)}
                    </dl>
                </details>
                <Field label="Notlar" htmlFor={`${id}-not`} hint="Yalnız burada durur; ör. elle ölçülmüş başlangıç değerleri.">
                    <textarea id={`${id}-not`} className="m-input py-2.5" rows={4} value={notes} readOnly={!canEdit} onChange={e => setNotes(e.target.value)} />
                </Field>
                {error && <p role="alert" className="m-0 text-[14px] m-ink-bad">{error}</p>}
            </form>
        </Sheet>
    );
};

export default ProjectSheet;
