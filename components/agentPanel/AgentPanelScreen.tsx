import React, { useEffect, useId, useState } from 'react';
import { AJAN_PANELI_SURUMU } from '@/agent-panel/supabase/functions/_shared/core/surum.ts';
import {
    AGENT_PANEL_CONNECTION_EVENT, checkAgentPanelConnection, loadAgentPanelConnection, saveAgentPanelConnection,
} from '../../utils/agentPanel/connection';
import type { CloudConnection } from '../../utils/cloudConnection';
import { Card, Field } from '../modern/ui';

/**
 * Ajan Paneli ekranı: ayrı yüklenen parça (AgentPanelEntry.tsx). Bağlantı yoksa bu cihaz için bağlantı formu,
 * varsa alan. Giriş ve iki aşamalı doğrulama AP-0.7, ekran kabuğu AP-0.8 (docs/AJAN_PANELI_PLANI.md).
 */
export interface AgentPanelScreenProps {
    /** Bu cihazda bilinen iş bulutu adresleri: Ajan Paneli bunlardan ayrı bir Supabase projesi ister. */
    workCloudUrls: readonly (string | null | undefined)[];
}

const ConnectionForm: React.FC<AgentPanelScreenProps> = ({ workCloudUrls }) => {
    const id = useId();
    const [url, setUrl] = useState('');
    const [key, setKey] = useState('');
    const [error, setError] = useState('');
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const result = checkAgentPanelConnection(url, key, workCloudUrls);
        if ('error' in result) setError(result.error);
        else saveAgentPanelConnection(result.connection);
    };
    return (
        <Card title="Bu cihazı bağla" labelledBy={`${id}-baslik`}
            subtitle="Ajan Paneli ayrı bir Supabase projesinde çalışır. Bağlantı yalnız bu cihazda saklanır; iş bulutuna ve sunucu ayarlarına yazılmaz.">
            <form className="flex flex-col gap-4 max-w-[40rem]" onSubmit={submit} noValidate>
                <Field label="Supabase proje adresi" htmlFor={`${id}-adres`}>
                    <input id={`${id}-adres`} className="m-input" type="url" inputMode="url" autoComplete="off" spellCheck={false}
                        placeholder="https://<proje>.supabase.co" value={url} onChange={e => { setUrl(e.target.value); setError(''); }}
                        aria-invalid={!!error} aria-describedby={error ? `${id}-hata` : undefined} />
                </Field>
                <Field label="Publishable anahtar" htmlFor={`${id}-anahtar`} hint="Supabase › Project Settings › API Keys. Gizli (secret) anahtar girilmez.">
                    <input id={`${id}-anahtar`} className="m-input" autoComplete="off" spellCheck={false}
                        placeholder="sb_publishable_…" value={key} onChange={e => { setKey(e.target.value); setError(''); }}
                        aria-invalid={!!error} aria-describedby={error ? `${id}-hata` : undefined} />
                </Field>
                {error && <p id={`${id}-hata`} role="alert" className="m-0 text-[14px] m-ink-bad">{error}</p>}
                <div><button type="submit" className="m-btn m-btn-primary">Bağlan</button></div>
            </form>
        </Card>
    );
};

const Connected: React.FC<{ connection: CloudConnection }> = ({ connection }) => {
    const id = useId();
    const [confirming, setConfirming] = useState(false);
    return (
        <Card title="Bu cihaz bağlı" labelledBy={`${id}-baslik`} subtitle={new URL(connection.url).host}>
            <p className="m-0 text-[15px] m-text-2">Giriş ekranı henüz yok: bu sürüm yalnız bağlantıyı kurar.</p>
            <div className="flex flex-wrap items-center gap-2">
                {confirming ? (
                    <>
                        <span className="text-[14px] m-text-2">Bağlantı ve bu cihazdaki oturum silinsin mi?</span>
                        <button type="button" className="m-btn m-btn-danger" onClick={() => saveAgentPanelConnection(null)}>Kaldır</button>
                        <button type="button" className="m-btn m-btn-plain" onClick={() => setConfirming(false)}>Vazgeç</button>
                    </>
                ) : (
                    <button type="button" className="m-btn m-btn-gray" onClick={() => setConfirming(true)}>Bağlantıyı kaldır</button>
                )}
            </div>
        </Card>
    );
};

const AgentPanelScreen: React.FC<AgentPanelScreenProps> = ({ workCloudUrls }) => {
    const [connection, setConnection] = useState(() => loadAgentPanelConnection());
    useEffect(() => {
        const update = () => setConnection(loadAgentPanelConnection());
        window.addEventListener(AGENT_PANEL_CONNECTION_EVENT, update);
        window.addEventListener('storage', update);
        return () => {
            window.removeEventListener(AGENT_PANEL_CONNECTION_EVENT, update);
            window.removeEventListener('storage', update);
        };
    }, []);
    return (
        <div data-testid="ajan-paneli-ekrani" className="flex flex-col gap-6">
            <header className="max-w-[70ch]">
                <h1 className="m-0 text-[34px] leading-tight font-bold tracking-[-0.02em] m-text">Ajan Paneli</h1>
                <p className="m-0 mt-1 text-[15px] m-text-3">Yapay zekâ ajanlarıyla yürüyen projeler · sürüm {AJAN_PANELI_SURUMU}</p>
            </header>
            {connection ? <Connected connection={connection} /> : <ConnectionForm workCloudUrls={workCloudUrls} />}
        </div>
    );
};

export default AgentPanelScreen;
