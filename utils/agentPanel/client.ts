import { createClient, type SupabaseClient, type SupabaseClientOptions } from '@supabase/supabase-js';
import type { CloudConnection } from '../cloudConnection';
import { AGENT_PANEL_AUTH_STORAGE_KEY, loadAgentPanelConnection } from './connection';

/**
 * Ajan Paneli'nin Supabase istemcisi: iş bulutunun istemcisinden (utils/cloudSync.ts) ayrı bir örnek, kendi oturum
 * anahtarıyla. Yalnız ayrı yüklenen Ajan Paneli alanından içe alınır.
 */
export const agentPanelClientOptions = (): SupabaseClientOptions<'public'> => ({
    auth: {
        storageKey: AGENT_PANEL_AUTH_STORAGE_KEY,
        persistSession: true,
        autoRefreshToken: true,
        // Oturum adresle gelmez (e-posta bağlantısı yok); başka bir akışın adres parçası yanlışlıkla okunmasın
        detectSessionInUrl: false,
    },
});

let cached: { connection: CloudConnection; client: SupabaseClient } | null = null;

/**
 * Önbellekteki istemciyi bırakır ve oturum yenilemesini durdurur: bağlantı kaldırılınca silinen oturumu eski
 * istemci yeniden yazmasın.
 */
export const resetAgentPanelClient = (): void => {
    if (cached) void cached.client.auth.stopAutoRefresh();
    cached = null;
};

/** Bağlantı yoksa `null`; bağlantı değişmedikçe aynı istemciyi döner. */
export const getAgentPanelClient = (load: () => CloudConnection | null = loadAgentPanelConnection): SupabaseClient | null => {
    const connection = load();
    if (cached && connection && cached.connection.url === connection.url && cached.connection.anonKey === connection.anonKey) return cached.client;
    resetAgentPanelClient();
    if (!connection) return null;
    cached = { connection, client: createClient(connection.url, connection.anonKey, agentPanelClientOptions()) };
    return cached.client;
};
