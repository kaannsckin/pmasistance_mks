import React, { useCallback, useEffect, useState } from 'react';
import { profilDogrula } from '../../agent-panel/supabase/functions/_shared/core/profil.ts';
import {
    connectGithub, historyDays, loadSettings, parseHistoryDays, requestSync, RUNTIME_LABELS, setHistoryDays, setSourceEnabled,
    settingsErrorMessage, sourceHealth, type AgentRow, type InboxCounts, type PanelSettings, type ProjectRow, type SettingsClient, type SourceRow,
} from '../../utils/agentPanel/settings';
import { relativeTime } from '../../utils/recentChanges';
import { Card, rowSep, ToggleSwitch } from '../modern/ui';
import AgentSheet from './AgentSheet';
import ProjectSheet from './ProjectSheet';

/** Kaynaklar ve ayarlar: projeler ve GitHub kaynakları (sağlığıyla), ajanlar (docs/AJAN_PANELI.md › Ekranlar, AP-1.10). */

const TONE = { ok: 'm-tone-ok', warn: 'm-tone-warn', bad: 'm-tone-bad', hold: 'm-tone-hold' } as const;
const REFRESH_MS = 20_000;

const When: React.FC<{ label: string; at: string | null }> = ({ label, at }) => (
    <div className="flex gap-1.5">
        <dt className="m-text-3">{label}</dt>
        <dd className="m-0 m-text-2">{at ? <time dateTime={at} title={new Date(at).toLocaleString('tr-TR')}>{relativeTime(at)}</time> : 'yok'}</dd>
    </div>
);

type Run = (action: () => Promise<void>) => Promise<boolean>;

const SourceBlock: React.FC<{ source: SourceRow; project: string; inbox?: InboxCounts; canEdit: boolean; busy: boolean; run: Run; client: SettingsClient }> = ({ source, project, inbox, canEdit, busy, run, client }) => {
    const [days, setDays] = useState<string | null>(null);
    const health = sourceHealth(source, inbox);
    const parsed = days === null ? null : parseHistoryDays(days);
    const fieldId = `ap-gecmis-${source.id}`;
    const saveDays = async (e: React.FormEvent) => {
        e.preventDefault();
        if (parsed !== null && await run(() => setHistoryDays(client, source, parsed))) setDays(null);
    };
    return (
        <div className="rounded-xl m-fill-2 p-3.5 flex flex-col gap-2.5" role="group" aria-label={`${project}: GitHub kaynağı`}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="text-[15px] font-semibold m-text">GitHub</span>
                <span className={`inline-flex items-center h-6 px-2.5 rounded-full text-[13px] font-semibold ${TONE[health.tone]}`}>{health.label}</span>
                <span className="flex-1" />
                {canEdit && <ToggleSwitch label={`${project}: GitHub kaynağı açık`} checked={source.enabled} disabled={busy} onChange={on => void run(() => setSourceEnabled(client, source, on))} />}
            </div>
            {health.details.length > 0 && (
                <ul className={`list-none m-0 p-0 flex flex-col gap-0.5 text-[14px] break-words ${health.tone === 'bad' ? 'm-ink-bad' : health.tone === 'warn' ? 'm-ink-warn' : 'm-text-2'}`}>
                    {health.details.map((d, i) => <li key={i}>{d}</li>)}
                </ul>
            )}
            <dl className="m-0 flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
                <When label="Son olay" at={source.last_event_at} />
                <When label="Son eşitleme" at={source.last_synced_at} />
                {inbox && inbox.waiting > 0 && <div className="flex gap-1.5"><dt className="m-text-3">İşlenmeyi bekleyen</dt><dd className="m-0 m-text-2 m-tabular">{inbox.waiting.toLocaleString('tr-TR')}</dd></div>}
                <div className="flex gap-1.5"><dt className="m-text-3">Geçmiş</dt><dd className="m-0 m-text-2 m-tabular">{historyDays(source)} gün</dd></div>
            </dl>
            {canEdit && source.enabled && (days === null ? (
                <div className="flex flex-wrap gap-1 -ml-4">
                    <button type="button" className="m-btn m-btn-plain" disabled={busy || source.sync_finished_at === null} onClick={() => void run(() => requestSync(client, source))}>Şimdi eşitle</button>
                    <button type="button" className="m-btn m-btn-plain" disabled={busy} onClick={() => setDays(String(historyDays(source)))}>Geçmiş süresini değiştir</button>
                </div>
            ) : (
                <form className="flex flex-wrap items-center gap-2 text-[14px]" onSubmit={saveDays} noValidate>
                    <label htmlFor={fieldId} className="m-text-2">Geçmiş (gün)</label>
                    <input id={fieldId} className="m-input m-tabular !w-[6.5rem]" inputMode="numeric" maxLength={4} autoFocus value={days} onChange={e => setDays(e.target.value)}
                        aria-invalid={parsed === null} aria-describedby={`${fieldId}-not`} />
                    <button type="submit" className="m-btn m-btn-primary" disabled={busy || parsed === null}>Kaydet</button>
                    <button type="button" className="m-btn m-btn-plain" onClick={() => setDays(null)}>Vazgeç</button>
                    <span id={`${fieldId}-not`} className={`basis-full text-[13px] ${parsed === null ? 'm-ink-bad' : 'm-text-3'}`}>
                        {parsed === null ? '1 ile 3650 arasında bir sayı girin.' : 'Kaydedince geçmiş bu süreyle baştan okunur.'}
                    </span>
                </form>
            ))}
        </div>
    );
};

const reposOf = (project: ProjectRow): string[] | null => {
    const result = profilDogrula(project.profile);
    return 'profil' in result ? result.profil.repos : null;
};

const AgentPanelSettings: React.FC<{ client: SettingsClient; workspaceId: string }> = ({ client, workspaceId }) => {
    const [data, setData] = useState<PanelSettings | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    // undefined: kapalı, null: yeni kayıt
    const [project, setProject] = useState<ProjectRow | null | undefined>();
    const [agent, setAgent] = useState<AgentRow | null | undefined>();

    const load = useCallback(async () => {
        try {
            setData(await loadSettings(client, workspaceId));
            setError('');
        } catch (e) {
            setError(settingsErrorMessage(e));
        }
    }, [client, workspaceId]);
    useEffect(() => { void load(); }, [load]);

    const pending = !!data?.sources.some(s => sourceHealth(s, data.inbox[s.id]).pending || (data.inbox[s.id]?.waiting ?? 0) > 0);
    useEffect(() => {
        if (!pending) return;
        const timer = setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
        return () => clearInterval(timer);
    }, [pending, load]);

    const run: Run = async action => {
        setBusy(true);
        try {
            await action();
            await load();
            return true;
        } catch (e) {
            setError(settingsErrorMessage(e));
            return false;
        } finally {
            setBusy(false);
        }
    };

    if (!data) {
        return error ? (
            <div role="alert" className="m-surface rounded-2xl p-5 flex flex-wrap items-center gap-3">
                <span className="flex-1 min-w-[16rem] text-[15px] m-text">{error}</span>
                <button type="button" className="m-btn m-btn-primary" onClick={() => void load()}>Yeniden dene</button>
            </div>
        ) : <p role="status" className="m-0 text-[15px] m-text-3">Ayarlar yükleniyor…</p>;
    }
    const { canEdit, projects, sources, agents, inbox } = data;
    const projectName = (id: string | null): string => (id ? projects.find(p => p.id === id)?.name ?? '' : 'Bütün projeler');
    return (
        <>
            {error && <p role="alert" className="m-0 m-surface rounded-2xl p-4 text-[15px] m-ink-bad">{error}</p>}
            {!canEdit && <p role="note" className="m-0 text-[14px] m-text-2">Bu çalışma alanını yalnız görüntüleyebilirsiniz.</p>}
            <Card title="Projeler ve kaynaklar" labelledBy="ap-projeler" subtitle="Profil, projenin depolarını, iş kimliği desenlerini ve durum eşlemelerini tanımlar."
                action={canEdit && <button type="button" className="m-btn m-btn-gray flex-none" onClick={() => setProject(null)}>Proje ekle</button>}>
                {projects.length === 0 && <p className="m-0 text-[15px] m-text-2">Henüz proje yok.</p>}
                <ul className="list-none m-0 p-0 flex flex-col">
                    {projects.map((p, i) => {
                        const repos = reposOf(p);
                        const own = sources.filter(s => s.project_id === p.id && s.kind === 'github');
                        const sep = rowSep(i);
                        return (
                            <li key={p.id} className={`flex flex-col gap-3 py-4 ${sep.className}`} style={sep.style}>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <div className="flex-1 min-w-[12rem]">
                                        <h3 className="m-0 text-[16px] font-semibold m-text break-words">{p.name}</h3>
                                        <p className={`m-0 text-[14px] break-words ${repos ? 'm-text-3' : 'm-ink-bad'}`}>{repos ? repos.join(' · ') : 'Profil geçersiz: olaylar işlenmez.'}</p>
                                    </div>
                                    <button type="button" className="m-btn m-btn-plain flex-none" aria-label={`${p.name}: ${canEdit ? 'düzenle' : 'görüntüle'}`} onClick={() => setProject(p)}>{canEdit ? 'Düzenle' : 'Görüntüle'}</button>
                                </div>
                                {own.map(s => <SourceBlock key={s.id} source={s} project={p.name} inbox={inbox[s.id]} canEdit={canEdit} busy={busy} run={run} client={client} />)}
                                {own.length === 0 && (
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="text-[14px] m-text-2">GitHub kaynağı bağlı değil; depolar izlenmiyor.</span>
                                        {canEdit && <button type="button" className="m-btn m-btn-gray" aria-label={`${p.name}: GitHub'ı bağla`} disabled={busy || !repos} onClick={() => void run(() => connectGithub(client, workspaceId, p.id))}>GitHub'ı bağla</button>}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </Card>
            <Card title="Ajanlar" labelledBy="ap-ajanlar" subtitle="Bir çalışma ortamında tek etkin ajan varsa oradaki koşular ona bağlanır; projenin ajanı ortak ajandan önce gelir."
                action={canEdit && <button type="button" className="m-btn m-btn-gray flex-none" onClick={() => setAgent(null)}>Ajan ekle</button>}>
                {agents.length === 0 && <p className="m-0 text-[15px] m-text-2">Henüz ajan yok.</p>}
                <ul className="list-none m-0 p-0 flex flex-col">
                    {agents.map((a, i) => {
                        const sep = rowSep(i);
                        return (
                            <li key={a.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-3 ${sep.className}`} style={sep.style}>
                                <div className="flex-1 min-w-[12rem]">
                                    <h3 className="m-0 text-[16px] font-semibold m-text break-words">{a.name}</h3>
                                    <p className="m-0 text-[14px] m-text-3 break-words">{[RUNTIME_LABELS[a.runtime] ?? a.runtime, a.model, a.role, projectName(a.project_id)].filter(Boolean).join(' · ')}</p>
                                </div>
                                {!a.active && <span className="inline-flex items-center h-6 px-2.5 rounded-full text-[13px] font-semibold m-tone-hold">Etkin değil</span>}
                                {canEdit && <button type="button" className="m-btn m-btn-plain flex-none" aria-label={`${a.name}: düzenle`} onClick={() => setAgent(a)}>Düzenle</button>}
                            </li>
                        );
                    })}
                </ul>
            </Card>
            {project !== undefined && <ProjectSheet key={project?.id ?? 'yeni'} client={client} workspaceId={workspaceId} project={project} canEdit={canEdit} onClose={() => setProject(undefined)} onSaved={() => { setProject(undefined); void load(); }} />}
            {agent !== undefined && <AgentSheet key={agent?.id ?? 'yeni'} client={client} workspaceId={workspaceId} agent={agent} projects={projects} onClose={() => setAgent(undefined)} onSaved={() => { setAgent(undefined); void load(); }} />}
        </>
    );
};

export default AgentPanelSettings;
