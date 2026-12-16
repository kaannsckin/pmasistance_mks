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

/** Bağlantı yoksa `null`; bağlantı değişmedikçe aynı istemciyi döner. */
export const getAgentPanelClient = (load: () => CloudConnection | null = loadAgentPanelConnection): SupabaseClient | null => {
    const connection = load();
    if (!connection) return null;
    if (cached && cached.connection.url === connection.url && cached.connection.anonKey === connection.anonKey) return cached.client;
    cached = { connection, client: createClient(connection.url, connection.anonKey, agentPanelClientOptions()) };
    return cached.client;
};
