import { normalizeCloudConnection, type CloudConnection } from '../cloudConnection';

/**
 * Ajan Paneli bağlantısı (docs/AJAN_PANELI.md › Mimari): Supabase adresi ve publishable anahtar her cihazda
 * ayrıca girilir ve yalnız o cihazda saklanır. Vercel ortamından ya da /api/cloud/config'ten okunmaz; bu yüzden
 * bağlantı girilmemiş cihazda (iş arkadaşlarında) alan hiç görünmez. Bu dosya ana pakettedir: Supabase
 * istemcisini içe almaz (istemci: ./client.ts, ayrı yüklenen alanda).
 */

export const AGENT_PANEL_CONNECTION_KEY = 'PLANASISTAN_AJAN_PANELI_BAGLANTI';
/** Ajan Paneli oturumunun saklandığı anahtar; iş bulutunun oturumuyla karışmaz. */
export const AGENT_PANEL_AUTH_STORAGE_KEY = 'planasistan-ajan-paneli-auth';
/** Bağlantı aynı sekmede değişince yayılır; başka sekmeler tarayıcının `storage` olayını alır. */
export const AGENT_PANEL_CONNECTION_EVENT = 'planasistan:ajan-paneli-baglanti';

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

const browserStore = (): KeyValueStore | null => {
    try {
        return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
        return null;
    }
};

const jwtRole = (key: string): unknown => {
    const parts = key.split('.');
    if (parts.length !== 3) return undefined;
    try {
        return JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))?.role;
    } catch {
        return undefined;
    }
};

const isSecretKey = (key: string): boolean => /^sb_secret_/.test(key) || jwtRole(key) === 'service_role';

const origin = (url: string | null | undefined): string | null => {
    try {
        return url ? new URL(url.trim()).origin.toLowerCase() : null;
    } catch {
        return null;
    }
};

export type AgentPanelConnectionCheck = { ok: true; connection: CloudConnection } | { ok: false; error: string };

/**
 * Girilen bağlantıyı denetler. `workCloudUrls`: bu cihazda bilinen iş bulutu adresleri; Ajan Paneli ayrı bir
 * Supabase projesi ister, aynı adres reddedilir.
 */
export const checkAgentPanelConnection = (
    url: string,
    key: string,
    workCloudUrls: readonly (string | null | undefined)[] = [],
): AgentPanelConnectionCheck => {
    if (!url.trim() || !key.trim()) return { ok: false, error: 'Supabase proje adresini ve publishable anahtarı girin.' };
    if (isSecretKey(key.trim())) {
        return { ok: false, error: 'Gizli (secret ya da service_role) anahtar tarayıcıda kullanılmaz. Publishable anahtarı girin.' };
    }
    const connection = normalizeCloudConnection(url, key);
    if (!connection) {
        return { ok: false, error: 'Adres https:// ile başlamalı; anahtar publishable (sb_publishable_…) ya da anon anahtarı olmalı.' };
    }
    const own = origin(connection.url);
    if (workCloudUrls.some(work => origin(work) === own)) {
        return { ok: false, error: 'Bu adres iş bulutunun adresi. Ajan Paneli ayrı bir Supabase projesi ister.' };
    }
    return { ok: true, connection };
};

export const loadAgentPanelConnection = (store: KeyValueStore | null = browserStore()): CloudConnection | null => {
    try {
        const raw = store?.getItem(AGENT_PANEL_CONNECTION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<CloudConnection>;
        // Elle değiştirilmiş kayıt da yeniden denetlenir
        return normalizeCloudConnection(String(parsed.url ?? ''), String(parsed.anonKey ?? ''));
    } catch {
        return null;
    }
};

export const hasAgentPanelConnection = (store: KeyValueStore | null = browserStore()): boolean =>
    loadAgentPanelConnection(store) !== null;

/** Bu cihazdaki Ajan Paneli oturum kayıtlarını siler (Supabase istemcisi anahtarın türevlerini de yazar). */
export const clearAgentPanelSession = (store: KeyValueStore | null = browserStore()): void => {
    if (!store) return;
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key === AGENT_PANEL_AUTH_STORAGE_KEY || key?.startsWith(`${AGENT_PANEL_AUTH_STORAGE_KEY}-`)) keys.push(key);
    }
    keys.forEach(key => store.removeItem(key));
};

/**
 * Bağlantıyı kaydeder ya da (`null`) kaldırır. Adres değişir ya da bağlantı kaldırılırsa oturum da silinir:
 * başka bir projenin oturumu yeni projeye taşınmaz.
 */
export const saveAgentPanelConnection = (connection: CloudConnection | null, store: KeyValueStore | null = browserStore()): void => {
    if (!store) return;
    const previous = loadAgentPanelConnection(store);
    if (connection) store.setItem(AGENT_PANEL_CONNECTION_KEY, JSON.stringify({ url: connection.url, anonKey: connection.anonKey }));
    else store.removeItem(AGENT_PANEL_CONNECTION_KEY);
    if (previous && (!connection || origin(previous.url) !== origin(connection.url))) clearAgentPanelSession(store);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(AGENT_PANEL_CONNECTION_EVENT));
};
