import { describe, expect, it } from 'vitest';
import { agentPanelClientOptions, getAgentPanelClient } from './client';
import { AGENT_PANEL_AUTH_STORAGE_KEY } from './connection';

const BAGLANTI = { url: 'https://ornekpanel.supabase.co', anonKey: 'sb_publishable_OrnekAnahtar_123' };

describe('getAgentPanelClient', () => {
    it('bağlantı yoksa istemci kurmaz', () => {
        expect(getAgentPanelClient(() => null)).toBeNull();
    });

    it('kendi oturum anahtarını kullanır ve adresten oturum okumaz', () => {
        expect(agentPanelClientOptions().auth).toEqual({
            storageKey: AGENT_PANEL_AUTH_STORAGE_KEY,
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
        });
        const istemci = getAgentPanelClient(() => BAGLANTI)!;
        expect((istemci.auth as unknown as { storageKey: string }).storageKey).toBe(AGENT_PANEL_AUTH_STORAGE_KEY);
    });

    it('bağlantı değişmedikçe aynı örneği döner', () => {
        const ilk = getAgentPanelClient(() => ({ ...BAGLANTI }));
        expect(getAgentPanelClient(() => ({ ...BAGLANTI }))).toBe(ilk);
        const yeni = getAgentPanelClient(() => ({ ...BAGLANTI, url: 'https://baskapanel.supabase.co' }));
        expect(yeni).not.toBe(ilk);
        expect(getAgentPanelClient(() => ({ ...BAGLANTI, url: 'https://baskapanel.supabase.co', anonKey: 'sb_publishable_YeniAnahtar_456' }))).not.toBe(yeni);
    });
});
