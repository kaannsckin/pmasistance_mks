import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    AGENT_PANEL_AUTH_STORAGE_KEY, AGENT_PANEL_CONNECTION_EVENT, AGENT_PANEL_CONNECTION_KEY, checkAgentPanelConnection,
    clearAgentPanelSession, hasAgentPanelConnection, loadAgentPanelConnection, saveAgentPanelConnection,
} from './connection';

const ADRES = 'https://ornekpanel.supabase.co';
const ANAHTAR = 'sb_publishable_OrnekAnahtar_123';
const IS_BULUTU = 'https://ornekis.supabase.co';

const b64url = (deger: unknown) => Buffer.from(JSON.stringify(deger)).toString('base64url');
const jwt = (iddialar: Record<string, unknown>) => [b64url({ alg: 'HS256', typ: 'JWT' }), b64url(iddialar), 'imza'].join('.');

/** Sahte yerel depo: yalnız gerçekten kullanılan Storage yöntemleri. */
const bellek = (baslangic: Record<string, string> = {}) => {
    const veri = new Map(Object.entries(baslangic));
    return {
        veri,
        get length() { return veri.size; },
        key: (i: number) => [...veri.keys()][i] ?? null,
        getItem: (k: string) => veri.get(k) ?? null,
        setItem: (k: string, v: string) => { veri.set(k, String(v)); },
        removeItem: (k: string) => { veri.delete(k); },
    };
};

afterEach(() => { vi.unstubAllGlobals(); });

describe('checkAgentPanelConnection', () => {
    const hata = (url: string, key: string, is: string[] = []) => {
        const sonuc = checkAgentPanelConnection(url, key, is);
        return 'error' in sonuc ? sonuc.error : null;
    };

    it('geçerli publishable ve anon anahtarı kabul eder, adresi düzgünler', () => {
        expect(checkAgentPanelConnection(`  ${ADRES}/ `, ` ${ANAHTAR} `)).toEqual({ ok: true, connection: { url: ADRES, anonKey: ANAHTAR } });
        const anon = jwt({ role: 'anon', ref: 'ornekpanel' });
        expect(checkAgentPanelConnection(ADRES, anon)).toEqual({ ok: true, connection: { url: ADRES, anonKey: anon } });
        // Yerel Supabase (geliştirme) http ile çalışır
        expect(checkAgentPanelConnection('http://127.0.0.1:54321', ANAHTAR).ok).toBe(true);
    });

    it('boş alanı reddeder', () => {
        expect(hata('', ANAHTAR)).toMatch(/girin/);
        expect(hata(ADRES, '   ')).toMatch(/girin/);
    });

    it('gizli anahtarı ayrı bir iletiyle reddeder', () => {
        expect(hata(ADRES, 'sb_secret_OrnekGizli_123')).toMatch(/Gizli/);
        expect(hata(ADRES, jwt({ role: 'service_role' }))).toMatch(/Gizli/);
    });

    it('güvensiz ya da tarayıcıya uygun olmayan bağlantıyı reddeder', () => {
        for (const [url, key] of [
            ['http://ornekpanel.supabase.co', ANAHTAR],
            [`${ADRES}?apikey=x`, ANAHTAR],
            [`${ADRES}#x`, ANAHTAR],
            ['https://kim:parola@ornekpanel.supabase.co', ANAHTAR],
            ['adres-degil', ANAHTAR],
            [ADRES, 'rastgele-anahtar'],
            [ADRES, jwt({ role: 'authenticated' })],
            [ADRES, 'a.b'],
        ]) {
            expect(hata(url, key), `${url} ${key}`).toMatch(/https:\/\//);
        }
    });

    it('iş bulutunun adresini reddeder', () => {
        expect(hata(ADRES, ANAHTAR, [null, undefined, `${ADRES.toUpperCase()}/`])).toMatch(/iş bulutunun/);
        expect(hata(ADRES, ANAHTAR, [IS_BULUTU, 'bozuk adres', null])).toBeNull();
    });
});

describe('Ajan Paneli bağlantısının saklanması', () => {
    it('kendi anahtarına yazar, iş bulutunun kaydına dokunmaz', () => {
        const depo = bellek({ PLANASISTAN_CLOUD_CONFIG: JSON.stringify({ url: IS_BULUTU, anonKey: ANAHTAR }) });
        expect(hasAgentPanelConnection(depo)).toBe(false);
        saveAgentPanelConnection({ url: ADRES, anonKey: ANAHTAR }, depo);
        expect(JSON.parse(depo.veri.get(AGENT_PANEL_CONNECTION_KEY)!)).toEqual({ url: ADRES, anonKey: ANAHTAR });
        expect(loadAgentPanelConnection(depo)).toEqual({ url: ADRES, anonKey: ANAHTAR });
        expect(hasAgentPanelConnection(depo)).toBe(true);
        expect(JSON.parse(depo.veri.get('PLANASISTAN_CLOUD_CONFIG')!).url).toBe(IS_BULUTU);
    });

    it('bozuk ya da elle değiştirilmiş kaydı yok sayar', () => {
        for (const kayit of ['{', 'null', '[]', JSON.stringify({ url: ADRES, anonKey: 'sb_secret_OrnekGizli_123' }), JSON.stringify({ url: 'http://ornek.org', anonKey: ANAHTAR })]) {
            expect(loadAgentPanelConnection(bellek({ [AGENT_PANEL_CONNECTION_KEY]: kayit })), kayit).toBeNull();
        }
    });

    it('yerel depo yoksa bağlantı da yok', () => {
        expect(loadAgentPanelConnection(null)).toBeNull();
        expect(hasAgentPanelConnection(null)).toBe(false);
        expect(() => saveAgentPanelConnection({ url: ADRES, anonKey: ANAHTAR }, null)).not.toThrow();
        expect(() => clearAgentPanelSession(null)).not.toThrow();
    });

    it('varsayılan olarak tarayıcının yerel deposunu kullanır', () => {
        const depo = bellek();
        vi.stubGlobal('localStorage', depo);
        saveAgentPanelConnection({ url: ADRES, anonKey: ANAHTAR });
        expect(depo.veri.has(AGENT_PANEL_CONNECTION_KEY)).toBe(true);
        expect(hasAgentPanelConnection()).toBe(true);
    });

    const oturumlu = () => bellek({
        [AGENT_PANEL_CONNECTION_KEY]: JSON.stringify({ url: ADRES, anonKey: ANAHTAR }),
        [AGENT_PANEL_AUTH_STORAGE_KEY]: '{"access_token":"x"}',
        [`${AGENT_PANEL_AUTH_STORAGE_KEY}-code-verifier`]: 'y',
        [`${AGENT_PANEL_AUTH_STORAGE_KEY}-user`]: 'z',
        'sb-ornekis-auth-token': 'is-oturumu',
        [`${AGENT_PANEL_AUTH_STORAGE_KEY}x`]: 'benzer-ama-baska',
    });
    const panelOturumu = (depo: ReturnType<typeof bellek>) =>
        [...depo.veri.keys()].filter(k => k === AGENT_PANEL_AUTH_STORAGE_KEY || k.startsWith(`${AGENT_PANEL_AUTH_STORAGE_KEY}-`));

    it('bağlantı kaldırılınca bu cihazdaki panel oturumunu da siler', () => {
        const depo = oturumlu();
        saveAgentPanelConnection(null, depo);
        expect(depo.veri.has(AGENT_PANEL_CONNECTION_KEY)).toBe(false);
        expect(panelOturumu(depo)).toEqual([]);
        expect(depo.veri.get('sb-ornekis-auth-token')).toBe('is-oturumu');
        expect(depo.veri.has(`${AGENT_PANEL_AUTH_STORAGE_KEY}x`)).toBe(true);
    });

    it('adres değişince oturumu siler, yalnız anahtar yenilenince korur', () => {
        const yenilenen = oturumlu();
        saveAgentPanelConnection({ url: ADRES, anonKey: 'sb_publishable_YeniAnahtar_456' }, yenilenen);
        expect(panelOturumu(yenilenen)).toHaveLength(3);

        const tasinan = oturumlu();
        saveAgentPanelConnection({ url: 'https://baskapanel.supabase.co', anonKey: ANAHTAR }, tasinan);
        expect(panelOturumu(tasinan)).toEqual([]);
        expect(loadAgentPanelConnection(tasinan)?.url).toBe('https://baskapanel.supabase.co');
    });

    it('değişikliği aynı sekmeye olayla duyurur', () => {
        const pencere = new EventTarget();
        vi.stubGlobal('window', pencere);
        const dinleyici = vi.fn();
        pencere.addEventListener(AGENT_PANEL_CONNECTION_EVENT, dinleyici);
        const depo = bellek();
        saveAgentPanelConnection({ url: ADRES, anonKey: ANAHTAR }, depo);
        saveAgentPanelConnection(null, depo);
        expect(dinleyici).toHaveBeenCalledTimes(2);
    });
});

describe('Ajan Paneli bağlantısının kaynağı', () => {
    const DIZIN = 'utils/agentPanel';
    const kaynaklar = readdirSync(DIZIN)
        .filter(ad => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad))
        // Yorumlar ayıklanır: açıklamada iş bulutunun adı geçebilir
        .map(ad => ({ ad, kaynak: readFileSync(join(DIZIN, ad), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1') }));

    it('dağıtım ortamından ya da iş bulutunun ayarından okunmaz', () => {
        expect(kaynaklar.length).toBeGreaterThan(0);
        for (const { ad, kaynak } of kaynaklar) {
            for (const yasak of ['import.meta.env', 'process.env', 'CLOUD_CONFIG_PATH', '/api/cloud/config', 'getDeploymentCloudConnection', 'loadCloudConfig', 'CLOUD_CONFIG_KEY', 'cloudSync']) {
                expect(kaynak.includes(yasak), `${ad}: ${yasak}`).toBe(false);
            }
        }
    });

    it('bağlantı modülü Supabase istemcisini ana pakete çekmez', () => {
        const baglanti = kaynaklar.find(k => k.ad === 'connection.ts')!.kaynak;
        expect(baglanti).not.toMatch(/@supabase\/|['"]\.\/client['"]/);
    });

    it('istemci modülünü yalnız Ajan Paneli alanı içe alır', () => {
        const tara = (dizin: string): string[] => readdirSync(dizin, { withFileTypes: true }).flatMap(g =>
            g.isDirectory() ? tara(join(dizin, g.name)) : /\.tsx?$/.test(g.name) ? [join(dizin, g.name)] : []);
        const dosyalar = [...tara('components'), ...tara('utils'), 'App.tsx', 'index.tsx'];
        const ihlaller = dosyalar.filter(dosya =>
            !/(^|\/)agentPanel\//.test(dosya) && /agentPanel\/client['"]/.test(readFileSync(dosya, 'utf8')));
        expect(ihlaller).toEqual([]);
    });
});
