/**
 * GitHub uygulaması olarak API'ye erişim: uygulama JWT'si → depo kurulumunun kısa ömürlü tokeni → GET istekleri.
 * Token yalnız istenen depoya ve salt okumaya daraltılır, bellekte kalır, hiçbir yere yazılmaz. `fetch` ve saat
 * dışarıdan verilir.
 */
import { githubDosyasiOku, type IcerikSonucu } from './githubIcerik.ts';
import { GITHUB_IZINLERI } from './githubUygulamasi.ts';

/** İletisi kullanıcıya gösterilebilir (kaynağın son hatası). */
export class GithubHatasi extends Error {
    readonly tur: 'erisim' | 'yok' | 'sinir' | 'gecici';
    /** İstek sınırı aşıldıysa yeniden denenebilecek zaman (ms). */
    readonly bekle: number | null;

    constructor(tur: GithubHatasi['tur'], ileti: string, bekle: number | null = null) {
        super(ileti);
        this.tur = tur;
        this.bekle = bekle;
    }
}

export interface GithubIstemcisi {
    /** `/repos/<depo><yol>` adresinden JSON okur. */
    oku(depo: string, yol: string): Promise<unknown>;
    dosyaOku(dosya: { repo: string; path: string; sha: string }): Promise<IcerikSonucu>;
}

// ── Uygulama JWT'si ─────────────────────────────────────────────────────────

const b64url = (baytlar: Uint8Array): string => {
    let ikili = '';
    for (const bayt of baytlar) ikili += String.fromCharCode(bayt);
    return btoa(ikili).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const derParcasi = (etiket: number, ...icerik: Uint8Array[]): Uint8Array => {
    const boy = icerik.reduce((toplam, parca) => toplam + parca.length, 0);
    const sonuc = new Uint8Array(4 + boy);
    sonuc.set([etiket, 0x82, boy >> 8, boy & 255]); // RSA anahtarı her zaman 256 bayttan uzundur
    let konum = 4;
    for (const parca of icerik) {
        sonuc.set(parca, konum);
        konum += parca.length;
    }
    return sonuc;
};
// PKCS#8 başı: sürüm 0 ve rsaEncryption algoritması
const PKCS8_BASI = Uint8Array.from([2, 1, 0, 48, 13, 6, 9, 42, 134, 72, 134, 247, 13, 1, 1, 1, 5, 0]);

/**
 * PEM → WebCrypto'nun istediği PKCS#8. GitHub anahtarı PKCS#1 (`BEGIN RSA PRIVATE KEY`) verir, sarılır. Gizli değer
 * tek satırda (`\n` yazılı ya da satır sonları boşluğa dönmüş) yapıştırılmış olabilir.
 */
export const pemCoz = (pem: string): Uint8Array<ArrayBuffer> => {
    const eslesme = /-----BEGIN (RSA )?PRIVATE KEY-----([\s\S]+?)-----END (?:RSA )?PRIVATE KEY-----/.exec(pem.replace(/\\n/g, '\n'));
    let baytlar: Uint8Array;
    try {
        baytlar = Uint8Array.from(atob((eslesme?.[2] ?? '').replace(/\s/g, '')), harf => harf.charCodeAt(0));
    } catch {
        baytlar = new Uint8Array();
    }
    if (!baytlar.length) throw new GithubHatasi('erisim', 'GITHUB_APP_PRIVATE_KEY geçerli bir PEM değil.');
    return new Uint8Array(eslesme![1] ? derParcasi(48, PKCS8_BASI, derParcasi(4, baytlar)) : baytlar);
};

export const uygulamaJwt = async (appId: string, pem: string, simdi: number): Promise<string> => {
    const metin = new TextEncoder();
    const saniye = Math.floor(simdi / 1000);
    // GitHub en çok 10 dakika kabul eder; saat kaymasına karşı bir dakika önceden başlar
    const govde = [{ alg: 'RS256', typ: 'JWT' }, { iat: saniye - 60, exp: saniye + 480, iss: appId }]
        .map(parca => b64url(metin.encode(JSON.stringify(parca)))).join('.');
    let anahtar: CryptoKey;
    try {
        anahtar = await crypto.subtle.importKey('pkcs8', pemCoz(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    } catch (hata) {
        throw hata instanceof GithubHatasi ? hata : new GithubHatasi('erisim', 'GITHUB_APP_PRIVATE_KEY okunamadı.');
    }
    return `${govde}.${b64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', anahtar, metin.encode(govde))))}`;
};

// ── İstekler ────────────────────────────────────────────────────────────────

const API = 'https://api.github.com';

/** İstek sınırında ne zaman yeniden denenebileceği; sınır değilse boş. */
const sinirSonu = (yanit: Response, simdi: number): number | null => {
    if (yanit.status !== 403 && yanit.status !== 429) return null;
    const bekle = Number(yanit.headers.get('retry-after'));
    if (bekle > 0) return simdi + bekle * 1000;
    if (yanit.headers.get('x-ratelimit-remaining') === '0') return Math.max(Number(yanit.headers.get('x-ratelimit-reset')) * 1000, simdi + 60_000);
    return yanit.status === 429 ? simdi + 60_000 : null;
};

export const githubIstemcisi = (ayar: {
    appId: string | undefined; ozelAnahtar: string | undefined; getir: typeof fetch; simdi?: () => number;
}): GithubIstemcisi => {
    const simdi = ayar.simdi ?? Date.now;
    const tokenlar = new Map<string, { token: string; son: number }>();

    const istek = async (yol: string, yetki: string, govde?: unknown): Promise<unknown> => {
        let yanit: Response;
        try {
            yanit = await ayar.getir(`${API}${yol}`, {
                method: govde === undefined ? 'GET' : 'POST',
                headers: {
                    Accept: 'application/vnd.github+json', Authorization: `Bearer ${yetki}`, 'User-Agent': 'ajan-paneli',
                    'X-GitHub-Api-Version': '2022-11-28',
                },
                ...(govde === undefined ? {} : { body: JSON.stringify(govde) }),
            });
        } catch {
            throw new GithubHatasi('gecici', 'GitHub\'a ulaşılamadı.');
        }
        const sinir = sinirSonu(yanit, simdi());
        if (sinir !== null) throw new GithubHatasi('sinir', 'GitHub istek sınırı doldu.', sinir);
        // 409: boş depo; 410: issue'ları kapalı depo; 422: artık olmayan commit
        if ([404, 409, 410, 422].includes(yanit.status)) throw new GithubHatasi('yok', `GitHub ${yanit.status} döndü.`);
        if (yanit.status === 401 || yanit.status === 403) throw new GithubHatasi('erisim', `GitHub erişimi reddetti (${yanit.status}).`);
        if (!yanit.ok) throw new GithubHatasi('gecici', `GitHub ${yanit.status} döndü.`);
        try {
            return await yanit.json();
        } catch {
            throw new GithubHatasi('gecici', 'GitHub yanıtı okunamadı.');
        }
    };

    const tokenAl = async (depo: string): Promise<string> => {
        const kayitli = tokenlar.get(depo);
        if (kayitli && kayitli.son > simdi() + 60_000) return kayitli.token;
        if (!ayar.appId || !ayar.ozelAnahtar) throw new GithubHatasi('erisim', 'GITHUB_APP_ID ya da GITHUB_APP_PRIVATE_KEY tanımlı değil.');
        const jwt = await uygulamaJwt(ayar.appId, ayar.ozelAnahtar, simdi());
        let kurulum: { id?: unknown };
        try {
            kurulum = await istek(`/repos/${depo}/installation`, jwt) as { id?: unknown };
        } catch (hata) {
            if (hata instanceof GithubHatasi && hata.tur === 'yok') throw new GithubHatasi('erisim', 'GitHub uygulaması bu depoya kurulu değil.');
            throw hata;
        }
        const yanit = await istek(`/app/installations/${Number(kurulum.id)}/access_tokens`, jwt, {
            repositories: [depo.split('/')[1]], permissions: GITHUB_IZINLERI,
        }) as { token?: unknown; expires_at?: unknown };
        if (typeof yanit.token !== 'string') throw new GithubHatasi('gecici', 'GitHub yanıtı okunamadı.');
        tokenlar.set(depo, { token: yanit.token, son: Date.parse(String(yanit.expires_at)) || simdi() + 600_000 });
        return yanit.token;
    };

    return {
        oku: async (depo, yol) => istek(`/repos/${depo}${yol}`, await tokenAl(depo)),
        dosyaOku: async dosya => {
            try {
                return await githubDosyasiOku(dosya, await tokenAl(dosya.repo), ayar.getir);
            } catch (hata) {
                if (hata instanceof GithubHatasi) return { durum: 'hata', ileti: hata.message };
                throw hata;
            }
        },
    };
};
