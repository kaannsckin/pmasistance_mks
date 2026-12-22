import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IcerikSonucu } from './githubIcerik.ts';
import { denemeArasi, inboxIsle, type BekleyenKayit, type IslemeDeposu } from './inboxIsle.ts';
import type { Yazim } from './yazim.ts';

const oku = (ad: string): any => JSON.parse(readFileSync(new URL(`./fixtures/${ad}`, import.meta.url), 'utf8'));
const PROFIL = oku('ornek-profil.json');
const PANO = '| Kimlik | İş | Durum |\n|---|---|---|\n| GRV-1 | İş | Bitti |\n';
/** Panoyu değiştiren, varsayılan dala push */
const PUSH = { ...oku('github/push.json'), ref: 'refs/heads/main' };

const kayit = (id: number, ek: Partial<BekleyenKayit> = {}): BekleyenKayit =>
    ({ id, kaynak: 'github', kind: 'push', payload: PUSH, received_at: '2026-12-05T10:00:00Z', attempts: 0, profil: PROFIL, profil_surumu: 1, ...ek });

const sahteDepo = (kayitlar: BekleyenKayit[], icerik: IcerikSonucu = { durum: 'okundu', metin: PANO }, uygula?: (id: number) => void) => {
    const yazilan: { id: number; yazim: Yazim; kaynakHatasi: string | null | undefined }[] = [];
    const hatalar: { id: number; ileti: string }[] = [];
    const okunan: string[] = [];
    const depo: IslemeDeposu = {
        bekleyenler: async enCok => kayitlar.slice(0, enCok),
        dosyaOku: async dosya => { okunan.push(`${dosya.path}@${dosya.sha}`); return icerik; },
        uygula: async ({ id }, yazim, kaynakHatasi) => { uygula?.(id); yazilan.push({ id, yazim, kaynakHatasi }); },
        basarisiz: async (k, ileti) => { hatalar.push({ id: k.id, ileti }); },
    };
    return { depo, yazilan, hatalar, okunan };
};

afterEach(() => vi.restoreAllMocks());

describe('inbox işleme', () => {
    it('değişen panoyu push commit\'inden okur ve olayla birlikte yazar', async () => {
        const s = sahteDepo([kayit(1)]);
        expect(await inboxIsle(s.depo)).toEqual({ islenen: 1, basarisiz: 0 });
        expect(s.okunan).toEqual([`docs/PANO.md@${PUSH.after}`]);
        expect(s.yazilan[0]).toMatchObject({
            id: 1, kaynakHatasi: null,
            yazim: { work_items: [{ origin: 'file', key: 'GRV-1', occurred_at: '2026-12-05T10:00:00Z' }], files: [{ complete: true, keys: ['GRV-1'] }] },
        });
        expect(s.yazilan[0].yazim.artifacts.map(a => a.kind)).toContain('commit');
    });

    it('JSON kataloğu kendi bağdaştırıcısıyla okunur', async () => {
        const profil = { repos: PROFIL.repos, catalogs: [{ path: 'docs/katalog.json', items: 'isler', fields: { key: 'k', title: 't' } }] };
        const payload = { ...PUSH, commits: [{ ...PUSH.commits[0], modified: ['docs/katalog.json'] }] };
        const s = sahteDepo([kayit(1, { profil, payload })], { durum: 'okundu', metin: '{"isler":[{"k":"A","t":"İş"}]}' });
        await inboxIsle(s.depo);
        expect(s.yazilan[0].yazim.work_items).toMatchObject([{ key: 'A' }]);
    });

    it('dosya okumayan olay kaynağın hatasına dokunmaz', async () => {
        const s = sahteDepo([kayit(1, { kind: 'issues.labeled', payload: oku('github/issues.labeled.json') })]);
        await inboxIsle(s.depo);
        expect(s.okunan).toEqual([]);
        expect(s.yazilan[0].kaynakHatasi).toBeUndefined();
    });

    it('bulunamayan dosya ve pano uyarısı kaynağın son hatası olur; iş arşivlenmez', async () => {
        const yok = sahteDepo([kayit(1)], { durum: 'yok' });
        await inboxIsle(yok.depo);
        expect(yok.yazilan[0]).toMatchObject({ kaynakHatasi: 'docs/PANO.md: dosya bulunamadı.', yazim: { files: [] } });
        const uyarili = sahteDepo([kayit(1)], { durum: 'okundu', metin: `${PANO}| GRV-2 | İş | Askıda |\n| GRV-1 | İş | Bitti |\n` });
        await inboxIsle(uyarili.depo);
        expect(uyarili.yazilan[0].kaynakHatasi).toBe('docs/PANO.md › satır 4: Durum eşlemede yok: "Askıda". (1 uyarı daha)');
    });

    it('dosya okunamazsa kayıt yazılmaz, yeniden denenir', async () => {
        const s = sahteDepo([kayit(1)], { durum: 'hata', ileti: 'GitHub 502 döndü.' });
        expect(await inboxIsle(s.depo)).toEqual({ islenen: 0, basarisiz: 1 });
        expect(s.yazilan).toEqual([]);
        expect(s.hatalar).toEqual([{ id: 1, ileti: 'docs/PANO.md: GitHub 502 döndü.' }]);
    });

    it('bir kaydın hatası ötekileri durdurmaz; beklenmeyen hatanın ayrıntısı kayda yazılmaz', async () => {
        const gunluk = vi.spyOn(console, 'error').mockImplementation(() => {});
        const s = sahteDepo([kayit(1), kayit(2, { profil: { repos: [] } }), kayit(3, { kaynak: 'otlp' }), kayit(4)], undefined, id => {
            if (id === 1) throw new Error('iç ayrıntı');
        });
        expect(await inboxIsle(s.depo)).toEqual({ islenen: 1, basarisiz: 3 });
        expect(s.yazilan.map(y => y.id)).toEqual([4]);
        expect(s.hatalar.map(h => h.ileti)).toEqual([
            'Kayıt işlenemedi; ayrıntı fonksiyon günlüğünde.', expect.stringMatching(/^Proje profili geçersiz: repos/), expect.stringContaining('otlp'),
        ]);
        expect(gunluk).toHaveBeenCalledWith('inbox 1: iç ayrıntı');
    });

    it('süre dolunca kalan kayıtlara dokunmaz; deneme aralığı büyür', async () => {
        const s = sahteDepo([kayit(1), kayit(2), kayit(3)]);
        let n = 0;
        expect(await inboxIsle(s.depo, 50, () => n++ < 2)).toEqual({ islenen: 2, basarisiz: 0 });
        expect(s.yazilan.map(y => y.id)).toEqual([1, 2]);
        expect([0, 1, 2, 3].map(denemeArasi)).toEqual([1, 4, 16, 64].map(dakika => dakika * 60_000));
    });
});
