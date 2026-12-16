import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Özel terim taraması (docs/AJAN_PANELI_PLANI.md › AP-0.9). Depoya ve dağıtıma girmemesi gereken sözcükler (izlenen
 * projelerin adları gibi) yalnız SHA-256 özetleriyle verilir: PLANASISTAN_PRIVATE_TERMS_SHA256, virgül ya da boşlukla
 * ayrılmış liste. Metin sözcüklere ayrılır, her sözcük katlanır (küçük harf; Türkçe harfler ve aksanlar ASCII'ye) ve
 * özeti listeyle karşılaştırılır. Bulgu terimin kendisiyle değil listedeki sırasıyla (#1, #2…) bildirilir.
 *
 * Kısa terimler (en çok 3 karakter) yalnız depodaki dosyalarda aranır: küçültülmüş derleme çıktısı üç harfli değişken
 * adlarının hemen hepsini üretir. Hangi özetin kısa olduğu, bütün kısa sözcükler denenerek bulunur.
 *
 * Özetler de gizlidir: kısa bir sözcüğün özeti kaba kuvvetle bulunur (yukarıdaki gibi). Liste yalnız GitHub gizli
 * değişkeninde ve yerel ortamda durur; depoda bir özet görülürse tarama bunu da bildirir.
 *
 *   node scripts/private-terms.mjs < terimler.txt      her satırda bir terim; virgüllü özet listesini yazar
 */

export const PRIVATE_TERMS_ENV = 'PLANASISTAN_PRIVATE_TERMS_SHA256';
const MIN_TERM_LENGTH = 3;
const SHORT_TERM_LENGTH = 3;
const SHORT_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** Bundan çok parçalı sözcük (ör. base64 öbeği) yalnız bütün olarak aranır: rastgele kısa parçalar yanlış alarm verir */
const MAX_PARTS = 8;

const WORD = /[\p{L}\p{M}\p{N}]+/gu;
// camelCase, kısaltma + sözcük (HTMLParser) ve harf-rakam sınırları
const PART_BOUNDARY = /(?<=[\p{Ll}\p{M}])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})|(?<=[\p{L}\p{M}])(?=\p{N})|(?<=\p{N})(?=\p{L})/u;
const DIGEST = /(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/gi;

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');

/** Karşılaştırma biçimi: aksan ve noktalar atılır, küçük harfe çevrilir, ı → i ("İŞÇİ", "işçi", "isci" aynı) */
export const foldWord = word => word.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ı/g, 'i');

/** Bir sözcüğün aranan biçimleri: kendisi, parçaları ve ardışık parçaların birleşimleri (KaplanPano → kaplan, pano…) */
export const wordForms = word => {
    const forms = new Set([foldWord(word)]);
    const parts = word.split(PART_BOUNDARY);
    if (parts.length <= MAX_PARTS) {
        for (let i = 0; i < parts.length; i++) {
            let joined = '';
            for (let j = i; j < parts.length; j++) forms.add(foldWord(joined += parts[j]));
        }
    }
    return [...forms];
};

/** Terim listesinin özetleri; değişken yoksa ya da boşsa null. Geçersiz öğe değeri yazılmadan, sırasıyla bildirilir. */
export const parseDigests = value => {
    const items = (value ?? '').split(/[\s,]+/).filter(Boolean);
    if (!items.length) return null;
    const bad = items.flatMap((d, i) => (/^[0-9a-f]{64}$/i.test(d) ? [] : [`#${i + 1}`]));
    if (bad.length) throw new Error(`${PRIVATE_TERMS_ENV} içinde geçersiz özet: ${bad.join(', ')} (64 haneli onaltılık SHA-256 beklenir).`);
    return items.map(d => d.toLowerCase());
};

/** İkili içerik (NUL baytı) sözcük taramasına girmez: görsel ve yazı tipi baytları rastgele kısa sözcükler üretir */
export const isTextContent = buffer => !buffer.subarray(0, 8000).includes(0);

/** Listede kısa (en çok SHORT_TERM_LENGTH karakterlik, katlanmış harf ve rakam) terimlerin sıraları */
const shortTermOrders = order => {
    const short = new Set();
    const visit = prefix => {
        for (const c of SHORT_ALPHABET) {
            const word = prefix + c;
            const n = order.get(sha256(word));
            if (n) short.add(n);
            if (word.length < SHORT_TERM_LENGTH) visit(word);
        }
    };
    visit('');
    return short;
};

const lineAt = (text, index) => {
    let line = 1;
    for (let i = text.indexOf('\n'); i !== -1 && i < index; i = text.indexOf('\n', i + 1)) line++;
    return line;
};

export const createPrivateTermMatcher = digests => {
    const order = new Map();
    digests.forEach((d, i) => { if (!order.has(d)) order.set(d, i + 1); });
    const short = shortTermOrders(order);
    const cache = new Map();
    const termsOf = word => {
        let hits = cache.get(word);
        if (!hits) {
            hits = [...new Set(wordForms(word).map(form => order.get(sha256(form))).filter(Boolean))];
            cache.set(word, hits);
        }
        return hits;
    };
    return {
        size: order.size,
        shortCount: short.size,
        /** Metinde geçen terimler: listedeki sıra → ilk geçtiği satır. Derleme çıktısında (withShort: false) kısa terim aranmaz. */
        find: (text, { withShort = true } = {}) => {
            const found = new Map();
            for (const m of text.matchAll(WORD)) {
                for (const n of termsOf(m[0])) {
                    if (!found.has(n) && (withShort || !short.has(n))) found.set(n, lineAt(text, m.index));
                }
            }
            return found;
        },
        /** Metinde listedeki bir özet yazılı mı (liste depoya girmemeli) */
        leaksDigest: text => [...text.matchAll(DIGEST)].some(m => order.has(m[0].toLowerCase())),
    };
};

/** Her satırda bir terim (boş ve # ile başlayan satırlar atlanır); sıra korunur, tekrar atılır */
export const hashTerms = text => {
    const digests = [], errors = [];
    text.split(/\r?\n/).forEach((line, i) => {
        const term = line.trim();
        if (!term || term.startsWith('#')) return;
        const words = term.match(WORD) ?? [];
        if (words.length !== 1 || words[0] !== term) return errors.push(`Satır ${i + 1}: terim tek sözcük olmalı (yalnız harf ve rakam). Birleşik adlarda ayırt edici sözcüğü verin.`);
        if (foldWord(term).length < MIN_TERM_LENGTH) return errors.push(`Satır ${i + 1}: terim en az ${MIN_TERM_LENGTH} karakter olmalı.`);
        const digest = sha256(foldWord(term));
        if (!digests.includes(digest)) digests.push(digest);
    });
    return { digests, errors };
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    if (process.stdin.isTTY) console.error('Her satıra bir terim yazın; bitirince Ctrl-D (Windows: Ctrl-Z, Enter).');
    const { digests, errors } = hashTerms(readFileSync(0, 'utf8'));
    if (errors.length || !digests.length) {
        console.error(errors.length ? errors.join('\n') : 'Terim verilmedi.');
        process.exit(1);
    }
    console.log(digests.join(','));
}
