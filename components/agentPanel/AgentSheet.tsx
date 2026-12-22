import React, { useId, useState } from 'react';
import { RUNTIMES, type Runtime } from '../../agent-panel/supabase/functions/_shared/core/profil.ts';
import { RUNTIME_LABELS, saveAgent, settingsErrorMessage, type AgentRow, type ProjectRow, type SettingsClient } from '../../utils/agentPanel/settings';
import { Field, Sheet, ToggleSwitch } from '../modern/ui';

/** Ajan tanımı: ad, çalışma ortamı, proje, model ve rol. Silinmez, etkinliği kapatılır: geçmiş koşular ajanını korur. */
interface Props {
    client: SettingsClient;
    workspaceId: string;
    agent: AgentRow | null;
    projects: ProjectRow[];
    onClose: () => void;
    onSaved: () => void;
}

const AgentSheet: React.FC<Props> = ({ client, workspaceId, agent, projects, onClose, onSaved }) => {
    const id = useId();
    const [value, setValue] = useState({
        name: agent?.name ?? '', runtime: agent?.runtime ?? 'claude_code' as Runtime, project_id: agent?.project_id ?? null,
        model: agent?.model ?? '', role: agent?.role ?? '', active: agent?.active ?? true,
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const set = (patch: Partial<typeof value>) => { setValue({ ...value, ...patch }); setError(''); };
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!value.name.trim()) return setError('Ajanın adını girin.');
        setBusy(true);
        try {
            await saveAgent(client, workspaceId, agent, value);
            onSaved();
        } catch (failure) {
            setError(settingsErrorMessage(failure));
            setBusy(false);
        }
    };
    return (
        <Sheet title={agent ? agent.name : 'Ajan ekle'} onClose={onClose} footer={
            <>
                <button type="submit" form={`${id}-form`} className="m-btn m-btn-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
                <button type="button" className="m-btn m-btn-plain" onClick={onClose}>Vazgeç</button>
            </>
        }>
            <form id={`${id}-form`} className="flex flex-col gap-4" onSubmit={save} noValidate>
                <Field label="Ad" htmlFor={`${id}-ad`}>
                    <input id={`${id}-ad`} className="m-input" maxLength={100} value={value.name} onChange={e => set({ name: e.target.value })} aria-describedby={error ? `${id}-hata` : undefined} />
                </Field>
                <Field label="Çalışma ortamı" htmlFor={`${id}-ortam`}>
                    <select id={`${id}-ortam`} className="m-input" value={value.runtime} onChange={e => set({ runtime: e.target.value as Runtime })}>
                        {RUNTIMES.filter(r => r !== 'unknown' || value.runtime === 'unknown').map(r => <option key={r} value={r}>{RUNTIME_LABELS[r]}</option>)}
                    </select>
                </Field>
                <Field label="Proje" htmlFor={`${id}-proje`}>
                    <select id={`${id}-proje`} className="m-input" value={value.project_id ?? ''} onChange={e => set({ project_id: e.target.value || null })}>
                        <option value="">Bütün projeler</option>
                        {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </Field>
                <Field label="Model" htmlFor={`${id}-model`} hint="İsteğe bağlı">
                    <input id={`${id}-model`} className="m-input" maxLength={100} autoComplete="off" spellCheck={false} value={value.model} onChange={e => set({ model: e.target.value })} />
                </Field>
                <Field label="Rol" htmlFor={`${id}-rol`} hint="İsteğe bağlı; ör. uygulayıcı, inceleyici">
                    <input id={`${id}-rol`} className="m-input" maxLength={100} value={value.role} onChange={e => set({ role: e.target.value })} />
                </Field>
                <div className="flex items-center justify-between gap-3 text-[15px] m-text">
                    <span aria-hidden="true">Etkin</span>
                    <ToggleSwitch label="Etkin" checked={value.active} onChange={active => set({ active })} />
                </div>
                {error && <p id={`${id}-hata`} role="alert" className="m-0 text-[14px] m-ink-bad">{error}</p>}
            </form>
        </Sheet>
    );
};

export default AgentSheet;
