/** Depodaki dosyalardan (pano, katalog) okunan işlerin ortak biçimi ve kuralları. */
import { issueAnahtari } from './githubBagdastirici.ts';
import type { ProjectProfile, StateMap } from './profil.ts';
import type { WorkItemState } from './states.ts';

export interface DosyaIsi {
    key: string;
    title: string;
    /** Ortak durum; dosya durum göstermiyorsa ya da değer eşlemede yoksa boş: önceki durum korunur. */
    state: WorkItemState | null;
    /** Dosyadaki durum metni; onay kutulu listede `checked` ya da `unchecked`. */
    sourceState: string | null;
    /** Panoda kimlik ya da başlık hücresindeki ilk bağlantı. */
    url: string | null;
}

export interface DosyaGozlemleri<Is extends DosyaIsi, Uyari> {
    isler: Is[];
    /** Dosyada görülen bütün kimlikler; başlığı boş diye atlanan işinki de buradadır, o iş arşivlenmez. */
    gorulenler: string[];
    /** Dosya eksiksiz okundu mu; değilse hiçbir iş arşivlenmez. */
    tamOkundu: boolean;
    uyarilar: Uyari[];
}

export const EN_COK_IS = 2000;
export const EN_COK_UYARI = 100;
// work_items sütun sınırları
export const EN_UZUN_ANAHTAR = 100;
export const EN_UZUN_BASLIK = 500;
export const EN_UZUN_DURUM = 100;

export const kisalt = (metin: string, en: number): string => (metin.length <= en ? metin : [...metin].slice(0, en).join(''));

/** Dosyadaki `#12` issue'dur ve `github` bağdaştırıcısıyla aynı kimliği alır. */
export const anahtarYaz = (key: string, profil: ProjectProfile, depo: string): string => {
    const numara = /^#(\d+)$/.exec(key)?.[1];
    return numara ? issueAnahtari(profil, depo, numara) : key;
};

/** "BİTTİ", "Bitti" ve "bitti" aynıdır; I/ı/İ/i ayrımı dile göre değiştiğinden sayılmaz. */
const sade = (metin: string): string => metin.replace(/[İIı]/g, 'i').toLowerCase();

/** Önce harfi harfine, sonra büyük-küçük harf ayrımı olmadan. `durum`, `temizle`'den geçmiş metindir. */
export const durumBul = (durum: string, eslemeler: StateMap, temizle: (metin: string) => string): WorkItemState | null => {
    const adlar = Object.keys(eslemeler);
    const ad = adlar.find(a => a.trim().normalize('NFC') === durum) ?? adlar.find(a => sade(temizle(a)) === sade(durum));
    return ad === undefined ? null : eslemeler[ad];
};

/** Yinelenen kimlikte ilk iş geçerlidir; iş sınırı aşılırsa dosya eksik okunmuş sayılır. */
export const gozlemTopla = <Is extends DosyaIsi, Uyari>(g: {
    isler: readonly Is[];
    atlananAnahtarlar: readonly string[];
    tamOkundu: boolean;
    uyarilar: readonly Uyari[];
    /** Uyarıyı işin yeriyle yazar; `null` dosyanın bütünüdür. */
    uyari: (is: Is | null, ileti: string) => Uyari;
    /** Yinelenen kimlik iletisinde ilk işin yeri (ör. "3. satırda da"). */
    yer: (is: Is) => string;
}): DosyaGozlemleri<Is, Uyari> => {
    const ilk = new Map<string, Is>();
    const uyarilar = [...g.uyarilar];
    let { tamOkundu } = g;
    for (const is of g.isler) {
        const onceki = ilk.get(is.key);
        if (onceki) {
            uyarilar.push(g.uyari(is, `"${is.key}" kimliği ${g.yer(onceki)} var; ilki geçerli.`));
        } else if (ilk.size >= EN_COK_IS) {
            tamOkundu = false;
            uyarilar.push(g.uyari(is, `Dosyada ${EN_COK_IS} işten fazlası var; kalanı okunmadı.`));
            break;
        } else {
            ilk.set(is.key, is);
        }
    }
    const fazla = uyarilar.length - EN_COK_UYARI;
    return {
        isler: [...ilk.values()], gorulenler: [...new Set([...ilk.keys(), ...g.atlananAnahtarlar])], tamOkundu,
        uyarilar: fazla > 0 ? [...uyarilar.slice(0, EN_COK_UYARI), g.uyari(null, `${fazla} uyarı daha var.`)] : uyarilar,
    };
};

/**
 * Dosyadan kalktığı için arşivlenecek kimlikler. `oncekiler` yalnız daha önce aynı dosyadan okunmuş işlerdir:
 * issue'dan gelen bir iş dosyada geçmiyor diye arşivlenmez.
 */
export const arsivlenecekler = (
    oncekiler: readonly string[], gozlem: Pick<DosyaGozlemleri<DosyaIsi, unknown>, 'gorulenler' | 'tamOkundu'>,
): string[] => {
    if (!gozlem.tamOkundu) return [];
    const gorulen = new Set(gozlem.gorulenler);
    return oncekiler.filter(key => !gorulen.has(key));
};
