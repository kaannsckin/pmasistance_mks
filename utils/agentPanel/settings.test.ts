import { describe, expect, it } from 'vitest';
import { RUNTIMES } from '../../agent-panel/supabase/functions/_shared/core/profil.ts';
import {
    loadSettings, parseHistoryDays, requestSync, RUNTIME_LABELS, saveAgent, saveProject, setHistoryDays, settingsErrorMessage, slugOf, sourceHealth,
    type ProjectRow, type SettingsClient, type SourceRow,
} from './settings';

const SIMDI = Date.parse('2026-12-22T10:00:00Z');
const once = (dakika: number): string => new Date(SIMDI - dakika * 60_000).toISOString();
const kaynak = (ek: Partial<SourceRow> = {}): SourceRow => ({
    id: 'k1', project_id: 'p1', kind: 'github', config: {}, enabled: true, last_event_at: null, last_error: null, last_synced_at: once(60), sync_finished_at: once(60),
    sync_state: null, sync_seq: 2, sync_error: null, updated_at: once(60), ...ek,
});
const proje: ProjectRow = { id: 'p1', slug: 'ornek', name: 'Örnek', profile: {}, notes: '', updated_at: 't1' };

type Istek = { tablo: string; adimlar: [string, ...unknown[]][] };
/** Zincirlenen sorguyu kaydeder; `cevap` tabloya ve adımlara göre döner. */
const sahte = (cevap: (istek: Istek) => { data?: unknown; count?: number; error?: unknown }) => {
    const istekler: Istek[] = [];
    const client = {
        auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
        from: (tablo: string) => {
            const istek: Istek = { tablo, adimlar: [] };
            istekler.push(istek);
            const zincir: unknown = new Proxy({}, {
                get: (_t, ad: string) => (ad === 'then'
                    ? (tamam: (v: unknown) => void) => tamam({ data: null, error: null, ...cevap(istek) })
                    : (...arg: unknown[]) => { istek.adimlar.push([ad, ...arg]); return zincir; }),
            });
            return zincir;
        },
    };
    return { client: client as unknown as SettingsClient, istekler };
};
const adim = (istek: Istek, ad: string) => istek.adimlar.filter(a => a[0] === ad).map(a => a.slice(1));

describe('ayarları okuma', () => {
    const kur = (rol: string | null) => sahte(({ tablo, adimlar }) => ({
        members: { data: rol ? [{ role: rol }] : [] }, projects: { data: [proje] }, sources: { data: [kaynak()] }, agents: { data: [] },
        inbox: { count: adimlar.some(a => a[0] === 'gte') ? 1 : 7 },
    })[tablo]!);

    it('sahip, kaynakların bekleyen ve işlenemeyen olaylarını da görür', async () => {
        const { client, istekler } = kur('owner');
        expect(await loadSettings(client, 'w1')).toEqual({ canEdit: true, projects: [proje], sources: [kaynak()], agents: [], inbox: { k1: { waiting: 7, failed: 1 } } });
        for (const i of istekler.filter(x => x.tablo !== 'inbox')) expect(adim(i, 'eq'), i.tablo).toContainEqual(['workspace_id', 'w1']);
        expect(adim(istekler[0], 'eq')).toContainEqual(['user_id', 'u1']);
        for (const i of istekler.filter(x => x.tablo === 'inbox')) expect(adim(i, 'is')).toEqual([['processed_at', null]]);
    });

    it('görüntüleyici düzenleyemez ve inbox istenmez', async () => {
        for (const rol of ['viewer', null]) {
            const { client, istekler } = kur(rol);
            expect(await loadSettings(client, 'w1')).toMatchObject({ canEdit: false, inbox: {} });
            expect(istekler.some(i => i.tablo === 'inbox')).toBe(false);
        }
    });

    it('herhangi bir sorgunun hatası yutulmaz', async () => {
        await expect(loadSettings(sahte(({ tablo }) => (tablo === 'agents' ? { error: { code: '42501' } } : { data: [] })).client, 'w1')).rejects.toEqual({ code: '42501' });
    });
});

describe('yazma', () => {
    it('yeni proje kısa adıyla eklenir; düzenlemede kısa ad değişmez', async () => {
        const { client, istekler } = sahte(() => ({ data: [{ id: 'p1' }] }));
        const deger = { name: ' Örnek İş ', notes: 'n', profile: { repos: ['o/r'] } };
        await saveProject(client, 'w1', null, deger);
        await saveProject(client, 'w1', proje, deger);
        expect(adim(istekler[0], 'insert')).toEqual([[{ name: 'Örnek İş', notes: 'n', profile: { repos: ['o/r'] }, slug: 'ornek-is', workspace_id: 'w1' }]]);
        expect(adim(istekler[1], 'update')).toEqual([[{ name: 'Örnek İş', notes: 'n', profile: { repos: ['o/r'] } }]]);
        expect(adim(istekler[1], 'eq')).toEqual([['id', 'p1'], ['updated_at', 't1']]);
    });

    it('arada değişen kaydın üzerine yazılmaz', async () => {
        const hata = await saveProject(sahte(() => ({ data: [] })).client, 'w1', proje, { name: 'a', notes: '', profile: { repos: ['o/r'] } }).catch(e => e);
        expect(settingsErrorMessage(hata)).toContain('başka bir yerde değişti');
    });

    it('ajanın boş alanları boş saklanır', async () => {
        const { client, istekler } = sahte(() => ({}));
        await saveAgent(client, 'w1', null, { name: ' A ', runtime: 'codex', project_id: null, model: ' ', role: 'inceleyici', active: true });
        expect(adim(istekler[0], 'insert')).toEqual([[{ name: 'A', runtime: 'codex', project_id: null, model: null, role: 'inceleyici', active: true, workspace_id: 'w1' }]]);
    });

    it('eşitleme isteği kaldığı yeri korur; geçmiş süresi değişince baştan okunur', async () => {
        const { client, istekler } = sahte(() => ({ data: [{ id: 'k1' }] }));
        await requestSync(client, kaynak());
        await setHistoryDays(client, kaynak({ config: { baska: 1 } }), 30);
        expect(adim(istekler[0], 'update')).toEqual([[{ sync_finished_at: null }]]);
        expect(adim(istekler[1], 'update')).toEqual([[{ config: { baska: 1, historyDays: 30 }, last_synced_at: null, sync_finished_at: null, sync_state: null, sync_seq: 3 }]]);
        await expect(requestSync(sahte(() => ({ data: [] })).client, kaynak())).rejects.toThrow('yetkiniz yok');
    });

    it('kısa ad veritabanının kuralına uyar', () => {
        for (const [ad, beklenen] of [['IŞIK Çöğür', 'isik-cogur'], ['  a--b  ', 'a-b'], ['日本', 'proje'], ['é'.repeat(3), 'eee'], [`${'a'.repeat(63)} b`, 'a'.repeat(63)]]) {
            expect(slugOf(ad)).toBe(beklenen);
            expect(slugOf(ad)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        }
    });

    it('geçmiş süresi 1–3650 gün', () => {
        expect(['1', ' 90 ', '3650', '0', '3651', '-5', '1.5', '', 'x'].map(parseHistoryDays)).toEqual([1, 90, 3650, null, null, null, null, null, null]);
    });

    it('bilinen hatalar Türkçe', () => {
        expect(settingsErrorMessage({ code: '23505' })).toContain('zaten kullanılıyor');
        expect(settingsErrorMessage({ code: 'x', message: 'raw' })).not.toContain('raw');
    });

    it('her çalışma ortamının adı var', () => {
        expect(Object.keys(RUNTIME_LABELS).sort()).toEqual([...RUNTIMES].sort());
    });
});

describe('kaynak sağlığı', () => {
    const bak = (ek: Partial<SourceRow>, inbox = { waiting: 0, failed: 0 }) => {
        const { tone, label, pending, details } = sourceHealth(kaynak(ek), inbox, SIMDI);
        return [tone, label, pending, details.length];
    };
    it.each<[string, Partial<SourceRow>, unknown[]]>([
        ['sorunsuz', {}, ['ok', 'Sağlıklı', false, 0]],
        ['kapalı kaynağın hatası gösterilmez', { enabled: false, sync_error: 'x' }, ['hold', 'Kapalı', false, 1]],
        ['eşitleme hatası depo başına satırdır', { sync_error: 'a: x\nb: y' }, ['bad', 'Sorun var', false, 2]],
        ['dosya hatası', { last_error: 'PANO.md: dosya bulunamadı.' }, ['bad', 'Sorun var', false, 1]],
        ['yeni kaynak', { sync_finished_at: null, last_synced_at: null, updated_at: once(1) }, ['hold', 'Eşitleme bekleniyor', true, 0]],
        ['süren', { sync_finished_at: null, sync_state: {}, updated_at: once(1) }, ['hold', 'Eşitleniyor', true, 0]],
        ['GitHub sınırı', { sync_finished_at: null, sync_state: { bekle: once(-30) }, updated_at: once(40) }, ['hold', 'Eşitleme GitHub sınırını bekliyor', true, 0]],
        ['takılan', { sync_finished_at: null, updated_at: once(16) }, ['warn', 'Eşitleme ilerlemiyor', true, 1]],
        ['bekleme bitti ama sürmüyor', { sync_finished_at: null, sync_state: { bekle: once(20) }, updated_at: once(40) }, ['warn', 'Eşitleme ilerlemiyor', true, 1]],
        ['dün gece bitti', { sync_finished_at: once(25 * 60) }, ['ok', 'Sağlıklı', false, 0]],
        ['gece çalışmadı', { sync_finished_at: once(27 * 60) }, ['warn', 'Eşitleme gecikti', false, 1]],
    ])('%s', (_ad, ek, beklenen) => { expect(bak(ek)).toEqual(beklenen); });

    it('denemesi tükenen olay uyarıdır', () => {
        expect(bak({}, { waiting: 0, failed: 2 })).toEqual(['warn', 'İşlenemeyen olay var', false, 1]);
        expect(bak({ sync_error: 'x' }, { waiting: 0, failed: 2 })).toEqual(['bad', 'Sorun var', false, 2]);
    });
});
