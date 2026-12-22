import { afterEach, describe, expect, it, vi } from 'vitest';
import { isciIstegi, type IsciOrtami } from './isci.ts';
import type { BekleyenKayit } from './inboxIsle.ts';

const istek = (anahtar: string | null = 'a', yontem = 'POST'): Request =>
    new Request('https://ornekpanel.supabase.co/functions/v1/github-sync', { method: yontem, headers: anahtar ? { 'X-Worker-Token': anahtar } : {} });

const kur = (ek: Partial<IsciOrtami> = {}, kayitSayisi = 0) => {
    const adimlar: string[] = [];
    let is: Promise<void> | null = null;
    let kalan = kayitSayisi;
    const ortam: IsciOrtami = {
        api: { oku: async () => null, dosyaOku: async () => ({ durum: 'yok' }) },
        esitleme: {
            kaynaklar: async () => { adimlar.push('eşitleme'); return []; },
            inboxaYaz: async () => 0, durumYaz: async () => true, bitir: async () => {}, dosyalariKapat: async () => {},
        },
        isleme: {
            bekleyenler: async enCok => {
                adimlar.push('inbox');
                const n = Math.min(enCok, kalan);
                kalan -= n;
                return Array.from({ length: n }, (_, id): BekleyenKayit =>
                    ({ id, kaynak: 'ornek', kind: 'x', payload: {}, received_at: '', attempts: 0, profil: {}, profil_surumu: 1 }));
            },
            dosyaOku: async () => ({ durum: 'yok' }), uygula: async () => {}, basarisiz: async () => { adimlar.push('kayıt'); },
        },
        basla: async anahtar => (anahtar === 'a' ? 'started' : 'unauthorized'),
        bitir: async () => { adimlar.push('bitti'); },
        arkaPlanda: p => { is = p; },
        ...ek,
    };
    return { ortam, adimlar, bekle: async () => { await is; } };
};
afterEach(() => vi.restoreAllMocks());

describe('eşitleme işleyicisi', () => {
    it('önce eşitler, sonra inbox boşalana dek işler, sonunda işi bırakır', async () => {
        const s = kur({}, 25);
        expect((await isciIstegi(istek(), s.ortam)).status).toBe(202);
        await s.bekle();
        expect(s.adimlar.filter(a => a !== 'kayıt')).toEqual(['eşitleme', 'inbox', 'inbox', 'inbox', 'bitti']);
        expect(s.adimlar.filter(a => a === 'kayıt')).toHaveLength(25);
    });

    it('anahtar yok ya da yanlışsa 401, yöntem yanlışsa 405; hiçbir iş yapılmaz', async () => {
        const s = kur();
        expect((await isciIstegi(istek(null), s.ortam)).status).toBe(401);
        expect((await isciIstegi(istek('b'), s.ortam)).status).toBe(401);
        expect((await isciIstegi(istek('a', 'GET'), s.ortam)).status).toBe(405);
        expect(s.adimlar).toEqual([]);
    });

    it('başka işleyici çalışırken başlamaz ve onun işini bırakmaz', async () => {
        const s = kur({ basla: async () => 'busy' });
        expect((await isciIstegi(istek(), s.ortam)).status).toBe(200);
        expect(s.adimlar).toEqual([]);
    });

    it('veritabanı hatası 500 döner, ayrıntı yalnız günlükte', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const s = kur({ basla: async () => { throw new Error('begin_work: ayrıntı'); } });
        const yanit = await isciIstegi(istek(), s.ortam);
        expect(yanit.status).toBe(500);
        expect(await yanit.text()).not.toContain('ayrıntı');
        expect(log).toHaveBeenCalled();
    });

    it('eşitleme hatası inbox\'ı durdurmaz; inbox hatasında da iş bırakılır', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const s = kur();
        s.ortam.esitleme.kaynaklar = async () => { throw new Error('x'); };
        s.ortam.isleme.bekleyenler = async () => { s.adimlar.push('inbox'); throw new Error('y'); };
        await isciIstegi(istek(), s.ortam);
        await s.bekle();
        expect(s.adimlar).toEqual(['inbox', 'bitti']);
    });

    it('süre dolunca yarıda durur', async () => {
        let t = 0;
        const s = kur({ simdi: () => (t += 1000) }, 1000);
        await isciIstegi(istek(), s.ortam);
        await s.bekle();
        const n = s.adimlar.filter(a => a === 'kayıt').length;
        expect(n).toBeGreaterThan(20);
        expect(n).toBeLessThan(65);
        expect(s.adimlar.at(-1)).toBe('bitti');
    });
});
