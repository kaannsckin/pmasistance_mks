/**
 * Kayıtları bağlama: metinlerdeki iş kimlikleri (docs/AJAN_PANELI.md › Kayıtları bağlama). Burada yalnız adaylar
 * bulunur; adayın bir işe karşılık gelip gelmediğine ve bağın güvenine veritabanı karar verir
 * (`apply_observations`): iş, çıktıdan sonra da gelebilir.
 */
import { issueAnahtari } from './githubBagdastirici.ts';
import { profilDeseni, type ProjectProfile, type WorkItemKeyPlace } from './profil.ts';

const EN_COK_ADAY = 50;
const EN_UZUN_ADAY = 100;

/** Desenin yakaladığı değer → iş kimliği; yalnız rakam issue numarasıdır. */
export const yakalananAnahtar = (deger: string, profil: ProjectProfile, depo: string): string =>
    /^\d+$/.test(deger) ? issueAnahtari(profil, depo, deger) : deger;

/**
 * Profilin aradığı yerlerdeki iş kimlikleri, tekrarsız. İki desen aynı metin parçasını yakalarsa profilde önce yazılan
 * geçerlidir. Dal adları çoğunlukla küçük harfli yazıldığından dalda büyük-küçük harf ayrımı yapılmaz.
 */
export const isKimlikleriniBul = (
    metinler: Partial<Record<WorkItemKeyPlace, string>>, profil: ProjectProfile, depo: string,
): string[] => {
    const bulunan = new Map<string, string>();
    for (const yer of profil.workItemKey?.in ?? []) {
        const metin = metinler[yer];
        if (!metin) continue;
        const parcalar: { bas: number; son: number; deger: string }[] = [];
        for (const kaynak of profil.workItemKey!.patterns) {
            const desen = new RegExp(profilDeseni(kaynak).source, yer === 'branch' ? 'giu' : 'gu');
            for (const eslesme of metin.matchAll(desen)) {
                const bas = eslesme.index;
                const son = bas + eslesme[0].length;
                if (!eslesme[1] || eslesme[1].length > EN_UZUN_ADAY || parcalar.some(p => bas < p.son && p.bas < son)) continue;
                parcalar.push({ bas, son, deger: eslesme[1] });
            }
        }
        for (const { deger } of parcalar.sort((a, b) => a.bas - b.bas)) {
            const key = yakalananAnahtar(deger, profil, depo);
            if (!bulunan.has(key.toLowerCase())) bulunan.set(key.toLowerCase(), key);
        }
    }
    return [...bulunan.values()].slice(0, EN_COK_ADAY);
};

/** Oturum bağlantısı → oturum kimliği: adresin son parçası (`…/code/session_x` → `session_x`), adres değilse kendisi. */
export const oturumKimligi = (baglanti: string): string => {
    const deger = baglanti.trim();
    if (!/^https?:\/\//i.test(deger)) return deger;
    return deger.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() || deger;
};
