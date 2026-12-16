import { afterEach, describe, expect, it, vi } from 'vitest';
import { View, WorkspaceData } from '../../types';
import { buildToolContext } from '../../utils/ai/scope';
import { APP_MAP, buildSystemPrompt, VIEW_LABELS } from '../../utils/ai/systemPrompt';
import { SCREENS } from '../../utils/ai/uiActions';
import { createEmptyWorkspace, createProject } from '../../utils/workspace';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

describe('Ajan Paneli ve kurumsal asistan', () => {
    const ws = (): WorkspaceData => ({ ...createEmptyWorkspace(), currentRole: 'py', projects: [createProject('Örnek')] });

    it('asistanın ekran listelerinde yok', () => {
        expect(Object.keys(VIEW_LABELS)).not.toContain(String(View.AgentPanel));
        for (const ekran of Object.values(SCREENS)) {
            expect([ekran.modern, ekran.classic]).not.toContain(View.AgentPanel);
        }
        expect(APP_MAP).not.toMatch(/ajan paneli/i);
    });

    it('Ajan Paneli açıkken asistana ekran bilgisi gitmez', () => {
        const ctx = buildToolContext(ws(), new Date('2026-12-16T09:00:00Z'));
        const panelde = buildSystemPrompt(ctx, { view: View.AgentPanel });
        expect(panelde).not.toContain('Şu anki ekran');
        expect(panelde).not.toMatch(/ajan paneli/i);
        expect(buildSystemPrompt(ctx, { view: View.Portfolio })).toContain('Şu anki ekran: Portföy');
    });
});

describe('VITE_AJAN_PANELI', () => {
    it('varsayılan olarak açık', async () => {
        expect((await import('./AgentPanelEntry')).AGENT_PANEL_ENABLED).toBe(true);
    });

    it('0 iken menü girişi, adres girişi ve ekran yok; yerel depoya bakılmaz', async () => {
        vi.stubEnv('VITE_AJAN_PANELI', '0');
        const depo = { getItem: vi.fn(() => JSON.stringify({ url: 'https://ornekpanel.supabase.co', anonKey: 'sb_publishable_Ornek_1' })) };
        vi.stubGlobal('localStorage', depo);
        const giris = await import('./AgentPanelEntry');
        const ac = vi.fn();
        expect(giris.AGENT_PANEL_ENABLED).toBe(false);
        expect(giris.useAgentPanelConnected()).toBe(false);
        giris.useAgentPanelHashEntry(ac);
        expect(ac).not.toHaveBeenCalled();
        expect(giris.AgentPanelArea({ workCloudUrls: [] })).toBeNull();
        expect(depo.getItem).not.toHaveBeenCalled();
    });
});
