import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
    type AlisDeposu, EN_COK_OGE, GITHUB_KIRPMA, type GithubKaynagi, githubAlisIsle, githubImzasiGecerli, type InboxKaydi,
    kirp, profilDepoyuIzliyor, type Sema,
} from './githubAlis.ts';
import { GITHUB_OLAYLARI } from './githubUygulamasi.ts';

const fikstur = (ad: string): Record<string, unknown> =>
    JSON.parse(readFileSync(new URL(`./fixtures/github/${ad}.json`, import.meta.url), 'utf8'));

const GIZLI = 'ornek-gizli-deger';
const DEPO = 'ornek-kurum/ornek-uygulama';
const KAYNAK_A: GithubKaynagi = { id: 'kaynak-a', workspace_id: 'alan-a' };
const KAYNAK_B: GithubKaynagi = { id: 'kaynak-b', workspace_id: 'alan-b' };

const tampon = (metin: string): ArrayBuffer => new TextEncoder().encode(metin).buffer as ArrayBuffer;

const imzala = async (govde: string, gizli = GIZLI): Promise<string> => {
    const anahtar = await crypto.subtle.importKey('raw', new TextEncoder().encode(gizli), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const imza = new Uint8Array(await crypto.subtle.sign('HMAC', anahtar, new TextEncoder().encode(govde)));
    return `sha256=${[...imza].map(b => b.toString(16).padStart(2, '0')).join('')}`;
};

/** Veritabanının tekilleştirmesini (source_id, dedupe_key) taklit eden depo. */
const sahteDepo = (kaynaklar: GithubKaynagi[] = [KAYNAK_A]) => {
    const kayitlar: InboxKaydi[] = [];
    const cagrilar: string[] = [];
    const depo: AlisDeposu = {
        async kaynaklariBul(depoAdi) {
            cagrilar.push(`bul:${depoAdi}`);
            return kaynaklar;
        },
        async inboxaYaz(yeni) {
            cagrilar.push('yaz');
            let sayi = 0;
            for (const kayit of yeni) {
                if (kayitlar.some(k => k.source_id === kayit.source_id && k.dedupe_key === kayit.dedupe_key)) continue;
                kayitlar.push(kayit);
                sayi++;
            }
            return sayi;
        },
    };
    return { depo, kayitlar, cagrilar };
};

const istek = async (
    olay: string, yuk: unknown, ek: { teslim?: string | null; imza?: string | null; yontem?: string; ham?: string } = {},
): Promise<Request> => {
    const govde = ek.ham ?? JSON.stringify(yuk);
    const basliklar: Record<string, string> = { 'content-type': 'application/json', 'x-github-event': olay };
    const teslim = ek.teslim === undefined ? 'teslim-1' : ek.teslim;
    if (teslim !== null) basliklar['x-github-delivery'] = teslim;
    const imza = ek.imza === undefined ? await imzala(govde) : ek.imza;
    if (imza !== null) basliklar['x-hub-signature-256'] = imza;
    return new Request('https://ornekpanel.supabase.co/functions/v1/ingest-github', {
        method: ek.yontem ?? 'POST', headers: basliklar, body: ek.yontem === 'GET' ? undefined : govde,
    });
};

/** Çıktıdaki her alan yolunun şemada izinli olduğunu denetler; izin dışı yolları döner. */
const izinDisi = (deger: unknown, sema: Sema, yol = ''): string[] => {
    if (typeof sema === 'number') return typeof deger === 'object' && deger !== null ? [yol] : [];
    if (Array.isArray(sema)) return Array.isArray(deger) ? deger.flatMap((oge, i) => izinDisi(oge, sema[0], `${yol}[${i}]`)) : [];
    if (typeof deger !== 'object' || deger === null) return [];
    return Object.entries(deger).flatMap(([alan, alt]) => {
        const altSema = (sema as Record<string, Sema>)[alan];
        return altSema === undefined ? [`${yol}.${alan}`] : izinDisi(alt, altSema, `${yol}.${alan}`);
    });
};

const anahtarlar = (deger: unknown): string[] =>
    typeof deger !== 'object' || deger === null ? []
        : Object.entries(deger).flatMap(([alan, alt]) => [alan, ...anahtarlar(alt)]);

describe('kirp', () => {
    it('yalnız şemadaki alanlar kalır; metin kısalır, dizi sınırlanır, tür uymayan atılır', () => {
        const sema: Sema = { a: 3, b: { c: 10 }, d: [{ e: 10 }], f: 10, g: 10 };
        expect(kirp({ a: 'abcdef', b: { c: 'x', z: 1 }, d: [{ e: 'y', z: 2 }, 'metin'], f: { ic: 1 }, g: null, h: 1 }, sema))
            .toEqual({ a: 'abc', b: { c: 'x' }, d: [{ e: 'y' }], g: null });
        expect(kirp(Array.from({ length: EN_COK_OGE + 5 }, (_, i) => i), [10])).toHaveLength(EN_COK_OGE);
        expect(kirp({ b: null, d: null }, sema)).toEqual({ b: null, d: null });
        expect(kirp('metin', { a: 1 })).toBeUndefined();
        expect(kirp(Object.create({ a: 'kalıtılan' }), { a: 10 })).toEqual({});
    });

    it('PostgreSQL\'in kabul etmediği karakterler atılır; kesme emojiyi bölmez', () => {
        expect(kirp('a\0b', 10)).toBe('ab');
        expect(kirp('ab😀', 3)).toBe('ab');
        expect(kirp('ab😀', 4)).toBe('ab😀');
        expect(kirp('\ude00a', 10)).toBe('a');
    });

    it('her olayın şeması ortak alanları içerir; abone olunan her olayın şeması var', () => {
        expect(Object.keys(GITHUB_KIRPMA).sort()).toEqual([...GITHUB_OLAYLARI].sort());
        for (const olay of GITHUB_OLAYLARI) {
            expect(Object.keys(GITHUB_KIRPMA[olay]), olay).toEqual(expect.arrayContaining(['action', 'repository', 'sender', 'installation']));
        }
    });

    it('kırpılmış yükte izin dışı alan yok; bağdaştırıcının gereği kalır', () => {
        for (const [olay, ad] of [['pull_request', 'pull_request.opened'], ['push', 'push']] as const) {
            const yuk = kirp(fikstur(ad), GITHUB_KIRPMA[olay]);
            expect(izinDisi(yuk, GITHUB_KIRPMA[olay]), ad).toEqual([]);
            expect(anahtarlar(yuk).filter(alan => ['email', 'avatar_url', 'node_id', 'permissions', 'owner', 'id_token'].includes(alan)), ad).toEqual([]);
        }
        const pr = kirp(fikstur('pull_request.opened'), GITHUB_KIRPMA.pull_request) as any;
        expect(pr.pull_request).toMatchObject({ number: 12, title: 'GRV-7: örnek değişiklik', head: { ref: 'claude/grv-7' }, user: { login: 'ornek-gelistirici', type: 'User' } });
        expect(pr.pull_request.body).toContain('session_ornek123');
        expect(pr.organization).toBeUndefined();
        const push = kirp(fikstur('push'), GITHUB_KIRPMA.push) as any;
        expect(push.commits[0].message).toContain('Claude-Session:');
        expect(push.commits[0].author).toEqual({ name: 'Örnek Geliştirici', username: 'ornek-gelistirici' });
        expect(push.commits[0].modified).toEqual(['docs/PANO.md']);
        expect(push.pusher).toEqual({ name: 'ornek-gelistirici' });
    });
});

describe('githubImzasiGecerli', () => {
    it('doğru imzayı kabul eder, değişen gövdeyi, yanlış gizli değeri ve bozuk başlığı reddeder', async () => {
        const govde = '{"a":1}';
        const imza = await imzala(govde);
        expect(await githubImzasiGecerli(tampon(govde), imza, GIZLI)).toBe(true);
        expect(await githubImzasiGecerli(tampon(govde), imza.toUpperCase().replace('SHA256=', 'sha256='), GIZLI)).toBe(true);
        expect(await githubImzasiGecerli(tampon('{"a":2}'), imza, GIZLI)).toBe(false);
        expect(await githubImzasiGecerli(tampon(govde), imza, 'baska-gizli')).toBe(false);
        expect(await githubImzasiGecerli(tampon(govde), imza.replace('sha256=', 'sha1='), GIZLI)).toBe(false);
        expect(await githubImzasiGecerli(tampon(govde), imza.slice(0, -2), GIZLI)).toBe(false);
        expect(await githubImzasiGecerli(tampon(govde), null, GIZLI)).toBe(false);
        expect(await githubImzasiGecerli(tampon(govde), imza, '')).toBe(false);
    });
});

describe('profilDepoyuIzliyor', () => {
    it('repos listesinde büyük-küçük harf duyarsız arar', () => {
        expect(profilDepoyuIzliyor({ repos: ['Ornek-Kurum/Ornek-Uygulama'] }, DEPO)).toBe(true);
        expect(profilDepoyuIzliyor({ repos: ['ornek-kurum/diger'] }, DEPO)).toBe(false);
        expect(profilDepoyuIzliyor({}, DEPO)).toBe(false);
        expect(profilDepoyuIzliyor(null, DEPO)).toBe(false);
        expect(profilDepoyuIzliyor({ repos: DEPO }, DEPO)).toBe(false);
    });
});

describe('githubAlisIsle', () => {
    const pr = fikstur('pull_request.opened');

    it('imzalı olayı kırpıp izleyen her kaynağın inbox\'ına yazar', async () => {
        const { depo, kayitlar, cagrilar } = sahteDepo([KAYNAK_A, KAYNAK_B]);
        const yanit = await githubAlisIsle(await istek('pull_request', pr), { gizli: GIZLI, depo });
        expect(yanit.status).toBe(202);
        expect(await yanit.json()).toEqual({ durum: 'alındı', tur: 'pull_request.opened', yeni: 2, tekrar: 0 });
        expect(cagrilar).toEqual([`bul:${DEPO}`, 'yaz']);
        expect(kayitlar.map(k => [k.workspace_id, k.source_id, k.kind, k.dedupe_key])).toEqual([
            ['alan-a', 'kaynak-a', 'pull_request.opened', 'teslim-1'],
            ['alan-b', 'kaynak-b', 'pull_request.opened', 'teslim-1'],
        ]);
        expect(kayitlar[0].payload).toEqual(kirp(pr, GITHUB_KIRPMA.pull_request));
    });

    it('tekrar teslim tek kayıt', async () => {
        const { depo, kayitlar } = sahteDepo();
        await githubAlisIsle(await istek('pull_request', pr), { gizli: GIZLI, depo });
        const ikinci = await githubAlisIsle(await istek('pull_request', pr), { gizli: GIZLI, depo });
        expect(await ikinci.json()).toMatchObject({ durum: 'alındı', yeni: 0, tekrar: 1 });
        expect(kayitlar).toHaveLength(1);
        await githubAlisIsle(await istek('pull_request', pr, { teslim: 'teslim-2' }), { gizli: GIZLI, depo });
        expect(kayitlar).toHaveLength(2);
    });

    it('yanlış ya da eksik imza 401; depoya dokunulmaz', async () => {
        const { depo, cagrilar } = sahteDepo();
        for (const imza of [await imzala(JSON.stringify(pr), 'baska-gizli'), null, 'sha256=xyz']) {
            const yanit = await githubAlisIsle(await istek('pull_request', pr, { imza }), { gizli: GIZLI, depo });
            expect(yanit.status).toBe(401);
        }
        // Gövde imzadan sonra değişirse
        const degisen = await istek('pull_request', pr, { imza: await imzala('{}') });
        expect((await githubAlisIsle(degisen, { gizli: GIZLI, depo })).status).toBe(401);
        expect(cagrilar).toEqual([]);
    });

    it('gizli değer tanımsızsa 500, yanlış yöntem 405, çok büyük gövde 413', async () => {
        const { depo, cagrilar } = sahteDepo();
        expect((await githubAlisIsle(await istek('pull_request', pr), { gizli: undefined, depo })).status).toBe(500);
        expect((await githubAlisIsle(await istek('pull_request', pr, { yontem: 'GET' }), { gizli: GIZLI, depo })).status).toBe(405);
        expect((await githubAlisIsle(await istek('pull_request', pr), { gizli: GIZLI, depo, enBuyukGovde: 100 })).status).toBe(413);
        expect(cagrilar).toEqual([]);
    });

    it('ping 200; abone olunmayan, deposuz ve izlenmeyen olay 202 ile yok sayılır', async () => {
        const { depo, kayitlar } = sahteDepo();
        expect((await githubAlisIsle(await istek('ping', { zen: 'ornek' }), { gizli: GIZLI, depo })).status).toBe(200);
        const yoksay = async (olay: string, yuk: unknown, ortamDepo = depo) =>
            (await (await githubAlisIsle(await istek(olay, yuk), { gizli: GIZLI, depo: ortamDepo })).json()).neden;
        expect(await yoksay('star', pr)).toBe('abone olunmayan olay');
        expect(await yoksay('issues', { action: 'opened', installation: { id: 1 } })).toBe('depo bilgisi yok');
        expect(await yoksay('pull_request', pr, sahteDepo([]).depo)).toBe('depoyu izleyen kaynak yok');
        expect(kayitlar).toEqual([]);
    });

    it('eksik başlık ya da bozuk gövde 400', async () => {
        const { depo } = sahteDepo();
        expect((await githubAlisIsle(await istek('pull_request', pr, { teslim: null }), { gizli: GIZLI, depo })).status).toBe(400);
        expect((await githubAlisIsle(await istek('pull_request', pr, { teslim: 'a b' }), { gizli: GIZLI, depo })).status).toBe(400);
        expect((await githubAlisIsle(await istek('pull_request', null, { ham: 'json değil' }), { gizli: GIZLI, depo })).status).toBe(400);
        expect((await githubAlisIsle(await istek('pull_request', [1]), { gizli: GIZLI, depo })).status).toBe(400);
    });

    it('eylemi olmayan ya da biçimsiz eylemde tür yalnız olay adıdır', async () => {
        const { depo, kayitlar } = sahteDepo();
        await githubAlisIsle(await istek('push', fikstur('push')), { gizli: GIZLI, depo });
        await githubAlisIsle(await istek('issues', { action: 'Garip Eylem', repository: { full_name: DEPO } }, { teslim: 'teslim-2' }), { gizli: GIZLI, depo });
        expect(kayitlar.map(k => k.kind)).toEqual(['push', 'issues']);
    });

    it('veritabanı hatası 500; ayrıntı yanıta girmez', async () => {
        const depo: AlisDeposu = {
            kaynaklariBul: async () => [KAYNAK_A],
            inboxaYaz: async () => { throw new Error('bağlantı: gizli-ayrinti'); },
        };
        const hataGunlugu = console.error;
        console.error = () => {};
        try {
            const yanit = await githubAlisIsle(await istek('pull_request', pr), { gizli: GIZLI, depo });
            expect(yanit.status).toBe(500);
            expect(await yanit.text()).not.toContain('gizli-ayrinti');
        } finally {
            console.error = hataGunlugu;
        }
    });
});
