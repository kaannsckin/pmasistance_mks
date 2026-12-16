import React, { lazy, Suspense, useEffect, useState } from 'react';
import type { AgentPanelScreenProps } from './AgentPanelScreen';
import { AGENT_PANEL_CONNECTION_EVENT, AGENT_PANEL_CONNECTION_KEY, hasAgentPanelConnection } from '../../utils/agentPanel/connection';

/**
 * Ajan Paneli'nin ana paketteki tek parçası (docs/AJAN_PANELI.md › Mimari): derleme bayrağı, menü görünürlüğü,
 * adres girişi ve ayrı yüklenen ekran. VITE_AJAN_PANELI=0 ile derlenirse bayrak sabit `false` olur; ekran ve
 * bağlantı modülü çıktıya girmez (CI denetler).
 */
export const AGENT_PANEL_ENABLED = import.meta.env.VITE_AJAN_PANELI !== '0';
/** Bağlantı yokken alana tek giriş: uygulama adresinin sonuna yazılır. */
export const AGENT_PANEL_HASH = '#ajan-paneli';

const useConnected = (): boolean => {
    const [connected, setConnected] = useState(() => hasAgentPanelConnection());
    useEffect(() => {
        const update = () => setConnected(hasAgentPanelConnection());
        const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === AGENT_PANEL_CONNECTION_KEY) update(); };
        window.addEventListener(AGENT_PANEL_CONNECTION_EVENT, update);
        window.addEventListener('storage', onStorage);
        return () => {
            window.removeEventListener(AGENT_PANEL_CONNECTION_EVENT, update);
            window.removeEventListener('storage', onStorage);
        };
    }, []);
    return connected;
};

const useHashEntry = (open: () => void): void => {
    useEffect(() => {
        const check = () => {
            if (window.location.hash !== AGENT_PANEL_HASH) return;
            // Adres temizlenir: aynı giriş yeniden yazılınca yine çalışır, paylaşılan adreste iz kalmaz
            window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
            open();
        };
        check();
        window.addEventListener('hashchange', check);
        return () => window.removeEventListener('hashchange', check);
    }, [open]);
};

// Bayrak derlemede sabittir: kapalıyken aşağıdaki işlevler ve ekranın yükleyicisi çıktıdan atılır
/** Menü girişleri yalnız bu cihazda bağlantı varken görünür. */
export const useAgentPanelConnected: () => boolean = AGENT_PANEL_ENABLED ? useConnected : () => false;
/** Adres `#ajan-paneli` olunca `open` çağrılır (bağlantı olsun olmasın). */
export const useAgentPanelHashEntry: (open: () => void) => void = AGENT_PANEL_ENABLED ? useHashEntry : () => undefined;

const Screen = AGENT_PANEL_ENABLED ? lazy(() => import('./AgentPanelScreen')) : null;

/** Ayrı parça indirilemezse (çevrimdışı, yeni sürüm yayınlanmış) uygulamanın geri kalanı çalışmayı sürdürür. */
class LoadBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
    // Projede React tip paketi yok (bkz. ErrorBoundary.tsx): kullanılan üye burada bildirilir
    declare props: Readonly<{ children: React.ReactNode }>;
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error: Error) { console.error('Ajan Paneli hatası', error); }
    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <div role="alert" className="m-surface rounded-2xl p-5 flex flex-wrap items-center gap-3">
                <span className="flex-1 min-w-[16rem] text-[15px] m-text">Ajan Paneli yüklenemedi. Bağlantınızı denetleyip sayfayı yenileyin.</span>
                <button type="button" className="m-btn m-btn-primary" onClick={() => window.location.reload()}>Yenile</button>
            </div>
        );
    }
}

export const AgentPanelArea: React.FC<AgentPanelScreenProps> = props => Screen ? (
    <LoadBoundary>
        <Suspense fallback={<div role="status" className="h-[40vh] flex items-center justify-center m-text-3">Ajan Paneli yükleniyor…</div>}>
            <Screen {...props} />
        </Suspense>
    </LoadBoundary>
) : null;
