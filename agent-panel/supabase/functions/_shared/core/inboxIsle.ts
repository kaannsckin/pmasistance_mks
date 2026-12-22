/**
 * Inbox'taki işlenmemiş kayıtları işler: bağdaştırıcı → değişen pano ve katalogların okunması → tek işlemde yazma.
 * Veritabanı ve GitHub `IslemeDeposu` ile dışarıdan verilir. Bir kaydın hatası ötekileri durdurmaz; kayıt
 * `EN_COK_DENEME` kez, aralığı büyüyerek denenir. Çağıran: isci.ts.
 */
import { githubNormallestir } from './githubBagdastirici.ts';
import type { IcerikSonucu } from './githubIcerik.ts';
import { jsonKatalogNormallestir } from './jsonKatalogBagdastirici.ts';
import { markdownNormallestir } from './markdownBagdastirici.ts';
import { profilDogrula, type ProjectProfile } from './profil.ts';
import { yazimHazirla, type OkunanDosya, type Yazim } from './yazim.ts';

export const EN_COK_DENEME = 5;
/** Başarısız denemeden sonraki bekleme (ms): 1, 4, 16 ve 64 dakika. */
export const denemeArasi = (oncekiDeneme: number): number => 60_000 * 4 ** oncekiDeneme;

export interface BekleyenKayit {
    id: number;
    /** Kaynağın türü (`github`). */
    kaynak: string;
    kind: string;
    payload: unknown;
    received_at: string;
    attempts: number;
    profil: unknown;
    profil_surumu: number;
}

export interface IslemeDeposu {
    /** İşlenmemiş ve deneme hakkı kalmış kayıtlar, geliş sırasıyla. */
    bekleyenler(enCok: number): Promise<BekleyenKayit[]>;
    dosyaOku(dosya: { repo: string; path: string; sha: string }): Promise<IcerikSonucu>;
    /** `apply_observations`; `kaynakHatasi` tanımlıysa kaynağın son hatasını yazar (boşsa siler). */
    uygula(kayit: BekleyenKayit, yazim: Yazim, kaynakHatasi: string | null | undefined): Promise<void>;
    /** Denemeyi sayar; kayıt `denemeArasi` kadar sonra yeniden denenir. */
    basarisiz(kayit: BekleyenKayit, ileti: string): Promise<void>;
}

/** Kullanıcıya gösterilebilecek hata; öteki hataların ayrıntısı inbox'a yazılmaz. */
class IslemeHatasi extends Error {}

const okunanlar = async (
    dosyalar: readonly { repo: string; path: string; sha: string }[], profil: ProjectProfile, kayit: BekleyenKayit,
    yapan: OkunanDosya['yapan'], depo: IslemeDeposu,
): Promise<{ dosyalar: OkunanDosya[]; sorunlar: string[] }> => {
    const sonuc: OkunanDosya[] = [];
    const sorunlar: string[] = [];
    // Aynı dosya hem birden fazla pano hem katalog tanımında geçebilir; bir kez okunur.
    for (const dosya of new Map(dosyalar.map(d => [`${d.repo}:${d.path}`, d])).values()) {
        const icerik = await depo.dosyaOku(dosya);
        if (icerik.durum === 'hata') throw new IslemeHatasi(`${dosya.path}: ${icerik.ileti}`);
        if (icerik.durum === 'yok') {
            sorunlar.push(`${dosya.path}: dosya bulunamadı.`);
            continue;
        }
        const normallestir = dosya.path.toLowerCase().endsWith('.json') ? jsonKatalogNormallestir : markdownNormallestir;
        const gozlem = normallestir(icerik.metin, dosya, profil);
        const [ilk] = gozlem.uyarilar;
        if (ilk) {
            const yer = 'yer' in ilk ? ilk.yer : ilk.satir === null ? null : `satır ${ilk.satir}`;
            const kalan = gozlem.uyarilar.length > 1 ? ` (${gozlem.uyarilar.length - 1} uyarı daha)` : '';
            sorunlar.push(`${dosya.path}${yer ? ` › ${yer}` : ''}: ${ilk.ileti}${kalan}`);
        }
        sonuc.push({ repo: dosya.repo, path: dosya.path, zaman: kayit.received_at, yapan, gozlem });
    }
    return { dosyalar: sonuc, sorunlar };
};

const kaydiIsle = async (kayit: BekleyenKayit, depo: IslemeDeposu): Promise<void> => {
    if (kayit.kaynak !== 'github') throw new IslemeHatasi(`Bu kaynak türünün bağdaştırıcısı yok: ${kayit.kaynak}.`);
    const profil = profilDogrula(kayit.profil);
    if ('hatalar' in profil) {
        const [ilk] = profil.hatalar;
        throw new IslemeHatasi(`Proje profili geçersiz: ${ilk.yol ? `${ilk.yol}: ` : ''}${ilk.ileti}`);
    }
    const gozlemler = githubNormallestir(kayit.kind, kayit.payload, profil.profil);
    const repo = (kayit.payload as { repository?: { full_name?: unknown } } | null)?.repository?.full_name;
    const okunan = await okunanlar(gozlemler.okunacakDosyalar, profil.profil, kayit,
        gozlemler.ciktilar.find(c => c.kind === 'branch')?.yapan ?? null, depo);
    await depo.uygula(kayit, yazimHazirla(gozlemler, okunan.dosyalar, profil.profil, typeof repo === 'string' ? repo : ''),
        gozlemler.okunacakDosyalar.length ? okunan.sorunlar.join('\n').slice(0, 2000) || null : undefined);
};

/** Bekleyen kayıtları sırayla, `surdur` izin verdikçe işler. */
export const inboxIsle = async (depo: IslemeDeposu, enCok = 50, surdur: () => boolean = () => true): Promise<{ islenen: number; basarisiz: number }> => {
    const sonuc = { islenen: 0, basarisiz: 0 };
    for (const kayit of await depo.bekleyenler(enCok)) {
        if (!surdur()) break;
        try {
            await kaydiIsle(kayit, depo);
            sonuc.islenen++;
        } catch (hata) {
            sonuc.basarisiz++;
            await depo.basarisiz(kayit, hata instanceof IslemeHatasi ? hata.message : 'Kayıt işlenemedi; ayrıntı fonksiyon günlüğünde.');
            if (!(hata instanceof IslemeHatasi)) console.error(`inbox ${kayit.id}: ${hata instanceof Error ? hata.message : String(hata)}`);
        }
    }
    return sonuc;
};
