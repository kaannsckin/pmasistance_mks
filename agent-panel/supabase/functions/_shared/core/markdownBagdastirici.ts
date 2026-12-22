/**
 * `markdown` bağdaştırıcısı: profildeki pano dosyasını (tablo ya da onay kutulu liste) iş gözlemlerine çevirir
 * (docs/AJAN_PANELI.md › Bağdaştırıcılar › Pano dosyaları). Saf fonksiyondur; dosyayı `githubIcerik.ts` okur.
 *
 * Satır sessizce kaybolmaz: okunamayan satır uyarı olur. Dosyadan kalkan satırın işi silinmez, arşivlenir; dosya
 * beklenen biçimde okunamadıysa (ör. sütun adı değişti) hiçbir iş arşivlenmez.
 */
import {
    anahtarYaz, durumBul, EN_UZUN_ANAHTAR, EN_UZUN_BASLIK, EN_UZUN_DURUM, gozlemTopla, kisalt,
    type DosyaGozlemleri, type DosyaIsi,
} from './dosyaGozlemi.ts';
import { issueAnahtari } from './githubBagdastirici.ts';
import { dosyaBuDepoda, profilDeseni, type Board, type ProjectProfile, type TableBoard } from './profil.ts';

export interface PanoIsi extends DosyaIsi {
    /** Dosyadaki satır numarası (1'den başlar). */
    satir: number;
}

export interface PanoUyarisi {
    /** Dosyanın bütünüyle ilgili uyarıda boş. */
    satir: number | null;
    ileti: string;
}

export type PanoGozlemleri = DosyaGozlemleri<PanoIsi, PanoUyarisi>;

const EN_UZUN_ADRES = 2000;

// ── Metin ───────────────────────────────────────────────────────────────────

/**
 * Satır içi biçimlendirmeyi atar: bağlantının ve kodun metni kalır. Kaçışlı işaretler (`GRV\_7`) biçim sayılmasın
 * diye önce özel kullanım alanına taşınır, sonda geri yazılır.
 */
const duzMetin = (ham: string): string => ham
    .replace(/\\([!-/:-@[-`{-~])/g, (_, c: string) => String.fromCharCode(0xe000 + c.charCodeAt(0)))
    .replace(/<!--.*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/!?\[([^[\]]*)\]\([^()]*\)/g, '$1')
    .replace(/(`+)(.+?)\1/g, '$2')
    .replace(/(\*\*|~~)(?=\S)(.+?)\1/g, '$2')
    .replace(/(?<![\p{L}\p{N}*])\*(?=\S)([^*]+)\*(?![\p{L}\p{N}*])/gu, '$1')
    .replace(/(?<![\p{L}\p{N}_])(__?)(?=\S)(.+?)\1(?![\p{L}\p{N}_])/gu, '$2')
    .replace(/[\ue021-\ue07e]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xe000))
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFC');

const ilkAdres = (...metinler: string[]): string | null => {
    for (const metin of metinler) {
        const adres = /(?<!!)\[[^[\]]*\]\((https?:\/\/[^\s()]+)[^()]*\)/.exec(metin)?.[1];
        if (adres && adres.length <= EN_UZUN_ADRES) return adres;
    }
    return null;
};

/** Kod blokları ve blok yorumlar boşaltılır (`null`); satır numaraları korunur. */
const satirlaraAyir = (metin: string): (string | null)[] => {
    let blok: string | null = null;
    let yorum = false;
    return metin.split(/\r\n|\r|\n/).map(satir => {
        const cit = /^\s*(`{3,}|~{3,})(.*)$/.exec(satir);
        if (blok !== null) {
            if (cit && cit[1][0] === blok[0] && cit[1].length >= blok.length && !cit[2].trim()) blok = null;
            return null;
        }
        if (yorum) {
            if (satir.includes('-->')) yorum = false;
            return null;
        }
        if (cit && !(cit[1][0] === '`' && cit[2].includes('`'))) {
            blok = cit[1];
            return null;
        }
        if (/^\s*<!--/.test(satir) && !satir.includes('-->')) {
            yorum = true;
            return null;
        }
        return satir;
    });
};

// ── Satır kimliği ───────────────────────────────────────────────────────────

/** FNV-1a (64 bit): kimliği olmayan satır için kısa ve kararlı özet; güvenlik amacı yoktur. */
const ozet = (metin: string): string => {
    let h = 0xcbf29ce484222325n;
    for (const bayt of new TextEncoder().encode(metin)) h = BigInt.asUintN(64, (h ^ BigInt(bayt)) * 0x100000001b3n);
    return h.toString(16).padStart(16, '0');
};

/** Başlıkta profildeki desenlerden birine uyan ilk kimlik; yalnız rakam yakalayan desen issue numarasıdır. */
const basliktanAnahtar = (baslik: string, profil: ProjectProfile, depo: string): string | null => {
    let ilk: RegExpExecArray | null = null;
    for (const kaynak of profil.workItemKey?.patterns ?? []) {
        const eslesme = profilDeseni(kaynak).exec(baslik);
        if (eslesme?.[1] && (!ilk || eslesme.index < ilk.index)) ilk = eslesme;
    }
    return !ilk ? null : /^\d+$/.test(ilk[1]) ? issueAnahtari(profil, depo, ilk[1]) : ilk[1];
};

interface HamSatir extends Omit<PanoIsi, 'key'> {
    /** Kimlik sütunundaki değer; sütun yoksa boş. */
    key: string | null;
}

/**
 * Kimliği yazılı olmayan satırlara kimlik verir: başlıktaki iş kimliği dosyada tekse o, değilse (aynı işin alt
 * adımları) başlığın özeti. Özetli satırın başlığı değişirse eski iş arşivlenir, yenisi açılır.
 */
const anahtarlariTamamla = (satirlar: HamSatir[], yol: string, profil: ProjectProfile, depo: string): PanoIsi[] => {
    const bulunan = satirlar.map(s => s.key ?? basliktanAnahtar(s.title, profil, depo));
    const sayilar = new Map<string, number>();
    for (const key of bulunan) if (key !== null) sayilar.set(key, (sayilar.get(key) ?? 0) + 1);
    const ozetler = new Map<string, number>();
    return satirlar.map((s, i) => {
        const key = bulunan[i];
        if (s.key !== null) return { ...s, key: s.key };
        if (key !== null && sayilar.get(key) === 1) return { ...s, key };
        const kisa = `satir:${ozet(`${depo.toLowerCase()}\n${yol}\n${s.title}`)}`;
        const sira = (ozetler.get(kisa) ?? 0) + 1;
        ozetler.set(kisa, sira);
        return { ...s, key: sira === 1 ? kisa : `${kisa}-${sira}` };
    });
};

// ── Biçimler ────────────────────────────────────────────────────────────────

interface Okunan {
    satirlar: HamSatir[];
    /** Başlığı boş olduğu için atlanan satırların kimlikleri. */
    atlananAnahtarlar: string[];
    uyarilar: PanoUyarisi[];
    /** Beklenen biçim (sütunları tutan tablo ya da onay kutusu) dosyada bulundu mu. */
    bulundu: boolean;
}

/** GFM: `\|` hücre içi çizgidir, baştaki ve sondaki çizgi isteğe bağlıdır. */
const hucreler = (satir: string): string[] => {
    const parcalar = satir.trim().split(/(?<!\\)\|/);
    if (parcalar.length > 1 && !parcalar[0].trim()) parcalar.shift();
    if (parcalar.length > 1 && !parcalar[parcalar.length - 1].trim()) parcalar.pop();
    return parcalar.map(p => p.trim().replace(/\\\|/g, '|'));
};

const ayiriciMi = (satir: string | null | undefined, sutun: number): boolean => {
    if (!satir) return false;
    const h = hucreler(satir);
    return h.length === sutun && h.every(p => /^:?-+:?$/.test(p));
};

const tabloOku = (satirlar: readonly (string | null)[], pano: TableBoard, profil: ProjectProfile, depo: string): Okunan => {
    const sonuc: Okunan = { satirlar: [], atlananAnahtarlar: [], uyarilar: [], bulundu: false };
    const sutunAdi = (ad: string | undefined): string | null => (ad === undefined ? null : ad.trim().normalize('NFC'));
    const kimlikAdi = sutunAdi(pano.columns.key);
    const durumAdi = sutunAdi(pano.columns.state);

    for (let i = 0; i < satirlar.length; i++) {
        const satir = satirlar[i];
        if (!satir?.includes('|')) continue;
        const basliklar = hucreler(satir).map(duzMetin);
        if (!ayiriciMi(satirlar[i + 1], basliklar.length)) continue;
        const kimlikNo = kimlikAdi === null ? -1 : basliklar.indexOf(kimlikAdi);
        const baslikNo = basliklar.indexOf(sutunAdi(pano.columns.title) as string);
        const durumNo = durumAdi === null ? -1 : basliklar.indexOf(durumAdi);
        // Kimlik ya da başlık sütunu olmayan tablo pano değildir (ör. açıklama tablosu).
        const panoMu = baslikNo >= 0 && (kimlikAdi === null || kimlikNo >= 0);
        if (panoMu) {
            sonuc.bulundu = true;
            if (durumAdi !== null && durumNo < 0) sonuc.uyarilar.push({ satir: i + 1, ileti: `Tabloda "${durumAdi}" sütunu yok; durum okunmadı.` });
        }

        let ust: string[] = [];
        for (i += 2; i < satirlar.length; i++) {
            const govde = satirlar[i];
            // Tablo boş satırda ya da yeni bir blokta biter.
            if (!govde?.trim() || /^\s{0,3}(?:#{1,6}\s|>)/.test(govde)) break;
            if (!panoMu) continue;
            // `^^` üst hücreyle birleşiktir (yaygın Markdown eklentisi); eksik hücre boş sayılır.
            const ham = hucreler(govde).map((h, s) => (h === '^^' ? ust[s] ?? '' : h));
            ust = ham;
            const hucre = (no: number): string => (no < 0 ? '' : ham[no] ?? '');
            const key = duzMetin(hucre(kimlikNo));
            const title = duzMetin(hucre(baslikNo));
            const durum = duzMetin(hucre(durumNo));
            const dolu = ham.filter(h => duzMetin(h)).length;

            if (!title || (kimlikNo >= 0 && !key)) {
                if (key) sonuc.atlananAnahtarlar.push(anahtarYaz(key, profil, depo));
                // Tek hücresi dolu satır ara başlıktır (ör. bütün sütunlara yayılan "Sürüm 1").
                if (dolu > 1) sonuc.uyarilar.push({ satir: i + 1, ileti: title ? 'Kimlik hücresi boş; satır atlandı.' : 'Başlık hücresi boş; satır atlandı.' });
                continue;
            }
            if (key.length > EN_UZUN_ANAHTAR) {
                sonuc.uyarilar.push({ satir: i + 1, ileti: `Kimlik ${EN_UZUN_ANAHTAR} karakterden uzun; satır atlandı.` });
                continue;
            }
            const state = durum ? durumBul(durum, pano.stateMap ?? {}, duzMetin) : null;
            if (durum && state === null) sonuc.uyarilar.push({ satir: i + 1, ileti: `Durum eşlemede yok: "${kisalt(durum, EN_UZUN_DURUM)}".` });
            sonuc.satirlar.push({
                key: kimlikNo < 0 ? null : anahtarYaz(key, profil, depo), title: kisalt(title, EN_UZUN_BASLIK), state,
                sourceState: durum ? kisalt(durum, EN_UZUN_DURUM) : null, url: ilkAdres(hucre(kimlikNo), hucre(baslikNo)), satir: i + 1,
            });
        }
    }
    return sonuc;
};

const listeOku = (satirlar: readonly (string | null)[]): Okunan => {
    const sonuc: Okunan = { satirlar: [], atlananAnahtarlar: [], uyarilar: [], bulundu: false };
    satirlar.forEach((satir, i) => {
        const oge = /^\s*(?:[-*+]|\d{1,9}[.)])\s+\[([ xX])\](?:\s+(.*))?$/.exec(satir ?? '');
        if (!oge) return;
        sonuc.bulundu = true;
        const title = duzMetin(oge[2] ?? '');
        if (!title) {
            sonuc.uyarilar.push({ satir: i + 1, ileti: 'Onay kutusunun metni boş; satır atlandı.' });
            return;
        }
        const isaretli = oge[1] !== ' ';
        sonuc.satirlar.push({
            key: null, title: kisalt(title, EN_UZUN_BASLIK), state: isaretli ? 'done' : 'ready',
            sourceState: isaretli ? 'checked' : 'unchecked', url: ilkAdres(oge[2] ?? ''), satir: i + 1,
        });
    });
    return sonuc;
};

// ── Giriş ───────────────────────────────────────────────────────────────────

/** Pano dosyasının içeriği → işler. Aynı dosya için birden fazla pano tanımı olabilir (farklı sütunlu tablolar). */
export const markdownNormallestir = (
    metin: string, dosya: { repo: string; path: string }, profil: ProjectProfile,
): PanoGozlemleri => {
    const panolar = (profil.boards ?? []).filter((p: Board) => p.path === dosya.path && dosyaBuDepoda(profil, p, dosya.repo));
    const uyarilar: PanoUyarisi[] = [];
    let tamOkundu = panolar.length > 0;
    const satirlar = satirlaraAyir(metin);
    const ham: HamSatir[] = [];
    const atlananlar: string[] = [];
    for (const pano of panolar) {
        const okunan = pano.format === 'table' ? tabloOku(satirlar, pano, profil, dosya.repo) : listeOku(satirlar);
        ham.push(...okunan.satirlar);
        atlananlar.push(...okunan.atlananAnahtarlar);
        uyarilar.push(...okunan.uyarilar);
        if (!okunan.bulundu) {
            tamOkundu = false;
            uyarilar.push({
                satir: null, ileti: pano.format === 'table'
                    ? `Şu sütunları taşıyan tablo bulunamadı: ${[pano.columns.key, pano.columns.title].filter(Boolean).join(', ')}.`
                    : 'Onay kutulu liste bulunamadı.',
            });
        }
    }

    return gozlemTopla({
        isler: anahtarlariTamamla(ham, dosya.path, profil, dosya.repo), atlananAnahtarlar: atlananlar, tamOkundu, uyarilar,
        uyari: (is, ileti) => ({ satir: is?.satir ?? null, ileti }), yer: is => `${is.satir}. satırda da`,
    });
};
