/**
 * `json-catalog` bağdaştırıcısı: profildeki JSON kataloğu iş gözlemlerine çevirir
 * (docs/AJAN_PANELI.md › Bağdaştırıcılar › JSON kataloglar). Saf fonksiyondur; dosyayı `githubIcerik.ts` okur.
 * Arşivleme kuralı panolarla aynıdır: katalog beklenen biçimde okunamadıysa hiçbir iş arşivlenmez.
 */
import {
    anahtarYaz, durumBul, EN_UZUN_ANAHTAR, EN_UZUN_BASLIK, EN_UZUN_DURUM, gozlemTopla, kisalt,
    type DosyaGozlemleri, type DosyaIsi,
} from './dosyaGozlemi.ts';
import { dosyaBuDepoda, yolYaz, type ProjectProfile } from './profil.ts';

export interface KatalogIsi extends DosyaIsi {
    /** Öğenin dosyadaki yolu (`paketler[0].isler[2]`). */
    yer: string;
}

export interface KatalogUyarisi {
    /** Dosyanın bütünüyle ilgili uyarıda boş. */
    yer: string | null;
    ileti: string;
}

export type KatalogGozlemleri = DosyaGozlemleri<KatalogIsi, KatalogUyarisi>;

type Yol = readonly (string | number)[];

const alan = (deger: unknown, ad: string): unknown =>
    typeof deger === 'object' && deger !== null && !Array.isArray(deger) && Object.hasOwn(deger, ad)
        ? (deger as Record<string, unknown>)[ad] : undefined;

/** Metin, sayı ve doğru/yanlış değerleri metne çevirir; öteki değerler ve boş metin boştur. */
const duzDeger = (oge: unknown, yol: string): string => {
    const deger = yol.split('.').reduce(alan, oge);
    return typeof deger === 'string' || typeof deger === 'number' || typeof deger === 'boolean' ? temiz(String(deger)) : '';
};
const temiz = (metin: string): string => metin.replace(/\s+/g, ' ').trim().normalize('NFC');

interface Ogeler {
    ogeler: { yol: Yol; deger: unknown }[];
    /** Öğe dizisine (ya da boş bir üst diziye) ulaşıldı mı. */
    bulundu: boolean;
    /** Dizi beklenen yerde başka türde değer olan yollar. */
    bozuk: Yol[];
}

/**
 * `paketler[*].isler` gibi bir yoldaki öğeler. Bir üst öğede dizi hiç yazılmamışsa o öğe boş sayılır; dizi yerine
 * başka türde değer varsa katalog eksik okunmuştur.
 */
const ogeleriBul = (kok: unknown, yol: string): Ogeler => {
    const sonuc: Ogeler = { ogeler: [], bulundu: false, bozuk: [] };
    // Son parçadaki `[*]` isteğe bağlıdır: `isler` ile `isler[*]` aynı öğeleri seçer.
    const parcalar = (yol.endsWith('[*]') ? yol : `${yol}[*]`).split('.');
    const yuru = (deger: unknown, no: number, konum: Yol): void => {
        if (no === parcalar.length) {
            sonuc.ogeler.push({ yol: konum, deger });
            return;
        }
        const dizi = parcalar[no].endsWith('[*]');
        const ad = dizi ? parcalar[no].slice(0, -3) : parcalar[no];
        const alt = ad ? alan(deger, ad) : deger;
        const yeni = ad ? [...konum, ad] : konum;
        if (!dizi) {
            yuru(alt, no + 1, yeni);
        } else if (Array.isArray(alt)) {
            if (alt.length === 0 || no === parcalar.length - 1) sonuc.bulundu = true;
            alt.forEach((oge, i) => yuru(oge, no + 1, [...yeni, i]));
        } else if (alt !== undefined && alt !== null) {
            sonuc.bozuk.push(yeni);
        }
    };
    yuru(kok, 0, []);
    return sonuc;
};

/** Katalog dosyasının içeriği → işler. Aynı dosya için birden fazla katalog tanımı olabilir (farklı öğe yolları). */
export const jsonKatalogNormallestir = (
    metin: string, dosya: { repo: string; path: string }, profil: ProjectProfile,
): KatalogGozlemleri => {
    const kataloglar = (profil.catalogs ?? []).filter(k => k.path === dosya.path && dosyaBuDepoda(profil, k, dosya.repo));
    const isler: KatalogIsi[] = [];
    const atlananAnahtarlar: string[] = [];
    const uyarilar: KatalogUyarisi[] = [];
    let tamOkundu = kataloglar.length > 0;
    let kok: unknown;
    try {
        kok = JSON.parse(metin.replace(/^\uFEFF/, ''));
    } catch {
        // Ayrıştırıcının iletisi dosya içeriğinden parça taşır; yazılmaz.
        tamOkundu = false;
        uyarilar.push({ yer: null, ileti: 'Dosya geçerli JSON değil.' });
        kataloglar.length = 0;
    }

    for (const katalog of kataloglar) {
        const { ogeler, bulundu, bozuk } = ogeleriBul(kok, katalog.items);
        if (!bulundu || bozuk.length) tamOkundu = false;
        if (!bulundu && !bozuk.length) uyarilar.push({ yer: null, ileti: `"${katalog.items}" yolunda öğe dizisi bulunamadı.` });
        for (const yol of bozuk) uyarilar.push({ yer: yolYaz(yol) || null, ileti: 'Dizi bekleniyordu; okunmadı.' });

        // Hiçbir öğede kimlik yoksa alanın adı değişmiştir; dosya boşalmış sayılmaz.
        if (ogeler.length && !ogeler.some(o => duzDeger(o.deger, katalog.fields.key))) tamOkundu = false;

        for (const { yol, deger } of ogeler) {
            const yer = yolYaz(yol);
            const key = duzDeger(deger, katalog.fields.key);
            const title = duzDeger(deger, katalog.fields.title);
            const durum = katalog.fields.state === undefined ? '' : duzDeger(deger, katalog.fields.state);
            if (!key || !title) {
                if (key) atlananAnahtarlar.push(anahtarYaz(key, profil, dosya.repo));
                uyarilar.push({ yer, ileti: `"${key ? katalog.fields.title : katalog.fields.key}" alanı yok ya da boş; öğe atlandı.` });
                continue;
            }
            if (key.length > EN_UZUN_ANAHTAR) {
                uyarilar.push({ yer, ileti: `Kimlik ${EN_UZUN_ANAHTAR} karakterden uzun; öğe atlandı.` });
                continue;
            }
            const state = durum ? durumBul(durum, katalog.stateMap ?? {}, temiz) : null;
            if (durum && state === null) uyarilar.push({ yer, ileti: `Durum eşlemede yok: "${kisalt(durum, EN_UZUN_DURUM)}".` });
            isler.push({
                key: anahtarYaz(key, profil, dosya.repo), title: kisalt(title, EN_UZUN_BASLIK), state,
                sourceState: durum ? kisalt(durum, EN_UZUN_DURUM) : null, url: null, yer,
            });
        }
    }
    return gozlemTopla({
        isler, atlananAnahtarlar, tamOkundu, uyarilar,
        uyari: (is, ileti) => ({ yer: is?.yer ?? null, ileti }), yer: is => `${is.yer} öğesinde de`,
    });
};
