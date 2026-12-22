/**
 * `github-sync` işleyicisi: veritabanının zamanlayıcısı (şema 5, `private.tick`) iş varken dakikada bir çağırır. Bir çağrı
 * önce bekleyen eşitlemeleri ilerletir, sonra inbox'ı işler; süre dolunca durur, kalanı sonraki çağrı sürdürür.
 */
import { esitle, type EsitlemeDeposu } from './esitleme.ts';
import type { GithubIstemcisi } from './githubApi.ts';
import { inboxIsle, type IslemeDeposu } from './inboxIsle.ts';

/** Bir çağrının süresi; Edge Function sınırının (150 sn) ve üstlenme süresinin (3 dk) altında. */
const SURE = 60_000;
const ESITLEME_SURESI = 30_000;
const PARTI = 20;

export interface IsciOrtami {
    api: GithubIstemcisi;
    esitleme: EsitlemeDeposu;
    isleme: IslemeDeposu;
    /** Çağrı anahtarını doğrular ve işi üstlenir (`begin_work`). */
    basla(anahtar: string): Promise<'started' | 'busy' | 'unauthorized'>;
    bitir(): Promise<void>;
    /** Yanıttan sonra süren iş (EdgeRuntime.waitUntil). */
    arkaPlanda(is: Promise<void>): void;
    simdi?: () => number;
}

const calis = async (ortam: IsciOrtami): Promise<void> => {
    const simdi = ortam.simdi ?? Date.now;
    const basladi = simdi();
    try {
        try {
            await esitle(ortam.api, ortam.esitleme, { son: basladi + ESITLEME_SURESI, simdi });
        } catch (hata) {
            // Eşitlemenin hatası gelen olayların işlenmesini durdurmaz
            console.error('github-sync:', hata instanceof Error ? hata.message : hata);
        }
        const surdur = (): boolean => simdi() < basladi + SURE;
        while (surdur()) {
            const { islenen, basarisiz } = await inboxIsle(ortam.isleme, PARTI, surdur);
            if (islenen + basarisiz === 0) break;
        }
    } catch (hata) {
        console.error('github-sync:', hata instanceof Error ? hata.message : hata);
    } finally {
        await ortam.bitir().catch((hata: unknown) => console.error('github-sync:', hata instanceof Error ? hata.message : hata));
    }
};

const yanit = (status: number, durum: string): Response =>
    new Response(JSON.stringify({ durum }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/** Yanıtlar: 405 yanlış yöntem, 401 anahtar yok ya da yanlış, 200 başka işleyici çalışıyor, 202 başladı, 500 veritabanı hatası. */
export const isciIstegi = async (istek: Request, ortam: IsciOrtami): Promise<Response> => {
    if (istek.method !== 'POST') return yanit(405, 'yalnız POST');
    const anahtar = istek.headers.get('x-worker-token');
    if (!anahtar) return yanit(401, 'yetkisiz');
    try {
        const sonuc = await ortam.basla(anahtar);
        if (sonuc === 'unauthorized') return yanit(401, 'yetkisiz');
        if (sonuc === 'busy') return yanit(200, 'meşgul');
    } catch (hata) {
        console.error('github-sync:', hata instanceof Error ? hata.message : hata);
        return yanit(500, 'başlatılamadı');
    }
    ortam.arkaPlanda(calis(ortam));
    return yanit(202, 'başladı');
};
