import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { GithubHatasi, githubIstemcisi, pemCoz, uygulamaJwt } from './githubApi.ts';
import { GITHUB_IZINLERI } from './githubUygulamasi.ts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PKCS1 = privateKey.export({ type: 'pkcs1', format: 'pem' }) as string; // GitHub'ın verdiği biçim
const PKCS8 = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
const DEPO = 'ornek-kurum/ornek-uygulama';
const SIMDI = Date.parse('2026-12-05T10:00:00Z');

type Yanitlar = (yol: string, n: number) => Response | undefined;
const json = (govde: unknown, status = 200, headers: Record<string, string> = {}): Response =>
    new Response(JSON.stringify(govde), { status, headers });

const kur = (yanitlar: Yanitlar = () => undefined, ek: { appId?: string; ozelAnahtar?: string; saat?: () => number } = {}) => {
    const istekler: { yol: string; yetki: string; yontem: string; govde: any }[] = [];
    const getir = (async (adres: string, secenek: RequestInit) => {
        const yol = String(adres).replace('https://api.github.com', '');
        const basliklar = secenek.headers as Record<string, string>;
        istekler.push({ yol, yetki: basliklar.Authorization, yontem: secenek.method ?? 'GET', govde: secenek.body ? JSON.parse(String(secenek.body)) : null });
        const ozel = yanitlar(yol, istekler.length);
        if (ozel) return ozel;
        if (yol.endsWith('/installation')) return json({ id: 3001 });
        if (yol.endsWith('/access_tokens')) return json({ token: `t${istekler.length}`, expires_at: '2026-12-05T11:00:00Z' }, 201);
        return json([{ number: 1 }]);
    }) as typeof fetch;
    const api = githubIstemcisi({ appId: '42', ozelAnahtar: PKCS1, getir, simdi: ek.saat ?? (() => SIMDI), ...ek });
    return { api, istekler };
};
const hatasi = async (is: Promise<unknown>): Promise<GithubHatasi> => {
    const hata = await is.then(() => null, (h: unknown) => h);
    expect(hata).toBeInstanceOf(GithubHatasi);
    return hata as GithubHatasi;
};

describe('uygulama JWT\'si', () => {
    it.each([
        ['PKCS#1', PKCS1], ['PKCS#8', PKCS8], ['\\n yazılı tek satır', PKCS1.replace(/\n/g, '\\n')], ['boşluğa dönmüş satır sonları', PKCS1.replace(/\n/g, ' ')],
    ])('%s anahtarla imzalar', async (_ad, pem) => {
        const [bas, govde, imza] = (await uygulamaJwt('42', pem, SIMDI)).split('.');
        expect(createVerify('RSA-SHA256').update(`${bas}.${govde}`).verify(publicKey, imza, 'base64url')).toBe(true);
        expect(JSON.parse(Buffer.from(bas, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
        const s = SIMDI / 1000;
        expect(JSON.parse(Buffer.from(govde, 'base64url').toString())).toEqual({ iat: s - 60, exp: s + 480, iss: '42' });
    });

    it('PKCS#1 sarması Node\'un PKCS#8 çıktısıyla birebir aynı', () => {
        expect(Buffer.from(pemCoz(PKCS1)).equals(Buffer.from(pemCoz(PKCS8)))).toBe(true);
    });

    it.each(['', 'anahtar', '-----BEGIN PRIVATE KEY-----\n***\n-----END PRIVATE KEY-----', '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----'])(
        'bozuk anahtar açık hata verir (%#)', async pem => {
            const hata = await hatasi(uygulamaJwt('42', pem, SIMDI));
            expect(hata.tur).toBe('erisim');
            expect(hata.message).toContain('GITHUB_APP_PRIVATE_KEY');
        });
});

describe('GitHub istemcisi', () => {
    it('tokeni yalnız o depoya ve salt okumaya daraltır, süresi dolana dek yeniden kullanır', async () => {
        let saat = SIMDI;
        const { api, istekler } = kur(undefined, { saat: () => saat });
        expect(await api.oku(DEPO, '/issues?page=1')).toEqual([{ number: 1 }]);
        await api.oku(DEPO, '/issues?page=2');
        expect(istekler.map(i => `${i.yontem} ${i.yol}`)).toEqual([
            `GET /repos/${DEPO}/installation`, 'POST /app/installations/3001/access_tokens',
            `GET /repos/${DEPO}/issues?page=1`, `GET /repos/${DEPO}/issues?page=2`,
        ]);
        expect(istekler[1].govde).toEqual({ repositories: ['ornek-uygulama'], permissions: GITHUB_IZINLERI });
        expect(istekler[0].yetki).toMatch(/^Bearer ey/);
        expect(istekler[2].yetki).toBe('Bearer t2');
        saat += 59.5 * 60_000; // bitmesine bir dakikadan az kaldı
        await api.oku(DEPO, '');
        expect(istekler.at(-1)!.yetki).toBe('Bearer t6');
    });

    it('gizli değer yoksa istek yapmaz', async () => {
        const { api, istekler } = kur(undefined, { ozelAnahtar: '' });
        expect((await hatasi(api.oku(DEPO, ''))).message).toContain('GITHUB_APP_ID');
        expect(istekler).toEqual([]);
    });

    it('kurulu olmayan depo erişim hatasıdır', async () => {
        const { api } = kur(yol => (yol.endsWith('/installation') ? json({}, 404) : undefined));
        expect(await hatasi(api.oku(DEPO, ''))).toMatchObject({ tur: 'erisim', message: 'GitHub uygulaması bu depoya kurulu değil.' });
    });

    it.each([
        [404, {}, 'yok', null], [409, {}, 'yok', null], [410, {}, 'yok', null], [422, {}, 'yok', null], [401, {}, 'erisim', null], [403, {}, 'erisim', null],
        [500, {}, 'gecici', null], [429, {}, 'sinir', SIMDI + 60_000], [403, { 'retry-after': '30' }, 'sinir', SIMDI + 30_000],
        [403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(SIMDI / 1000 + 600) }, 'sinir', SIMDI + 600_000],
        [403, { 'x-ratelimit-remaining': '10' }, 'erisim', null],
    ])('%i %j → %s', async (status, basliklar, tur, bekle) => {
        const { api } = kur(yol => (yol.includes('/issues') ? json({}, status, basliklar as Record<string, string>) : undefined));
        expect(await hatasi(api.oku(DEPO, '/issues'))).toMatchObject({ tur, bekle });
    });

    it('ağ hatası ve bozuk yanıt geçicidir; ileti adres taşımaz', async () => {
        const ag = kur(yol => { if (yol.includes('/issues')) throw new Error(`fetch ${yol}`); return undefined; });
        const hata = await hatasi(ag.api.oku(DEPO, '/issues'));
        expect(hata.tur).toBe('gecici');
        expect(hata.message).not.toContain('ornek');
        expect((await hatasi(kur(yol => (yol.includes('/issues') ? new Response('<html>') : undefined)).api.oku(DEPO, '/issues'))).tur).toBe('gecici');
    });

    it('dosyayı depo tokeniyle okur; token alınamazsa hata sonucu döner', async () => {
        const { api, istekler } = kur(yol => (yol.includes('/contents/') ? new Response('içerik') : undefined));
        expect(await api.dosyaOku({ repo: DEPO, path: 'docs/PANO.md', sha: 'a1' })).toEqual({ durum: 'okundu', metin: 'içerik' });
        expect(istekler.at(-1)).toMatchObject({ yetki: 'Bearer t2', yol: `/repos/${DEPO}/contents/docs/PANO.md?ref=a1` });
        const kurulmamis = kur(yol => (yol.endsWith('/installation') ? json({}, 404) : undefined));
        expect(await kurulmamis.api.dosyaOku({ repo: DEPO, path: 'a', sha: 'b' })).toEqual({ durum: 'hata', ileti: 'GitHub uygulaması bu depoya kurulu değil.' });
    });
});
