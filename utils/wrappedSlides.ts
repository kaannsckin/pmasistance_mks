/**
 * Wrapped hikâyesinin slayt düzeni (Yönetici konsolu › Wrapped): hazır slaytlar gizlenir ve
 * sıralanır, yöneticinin yazdığı slaytlar eklenir. Ayar çalışma alanında (bulutla herkese) tutulur.
 * Yönetici slaytları yalnız düz metindir; `{alan}` yer tutucuları kişinin verisiyle doldurulur.
 */
import { WrappedCustomSlide, WrappedSlidesConfig } from '../types';
import { MONTHS_TR, WrappedSummary } from './wrapped';

/** Hazır slaytlar (ModernWrapped buildSlides sırasıyla) ve yönetici ekranındaki adları */
export const BUILTIN_SLIDES: { id: string; label: string; note?: string }[] = [
    { id: 'intro', label: 'Açılış' },
    { id: 'welcome', label: 'Hoş geldin', note: 'yalnız yıl içinde katılanlar' },
    { id: 'hours', label: 'Toplam saat' },
    { id: 'issues', label: 'Görev sayısı' },
    { id: 'top1', label: 'Yılın bir numaralı görevi' },
    { id: 'top5', label: 'En çok çalışılan görevler' },
    { id: 'song', label: 'Yılın şarkısı', note: 'gizlenirse şarkı çalmaz' },
    { id: 'genres', label: 'Türler (kayıt türleri)' },
    { id: 'labels', label: 'Etiketler' },
    { id: 'priority', label: 'Öncelik karnesi' },
    { id: 'months', label: 'Yılın ritmi (aylar)' },
    { id: 'capacity', label: 'Doluluk' },
    { id: 'peakday', label: 'En dolu gün' },
    { id: 'clock', label: 'Biyolojik saat' },
    { id: 'style', label: 'Kayıt stili' },
    { id: 'timing', label: 'Ne zaman yazıyorsun' },
    { id: 'silence', label: 'Sessiz günler' },
    { id: 'notes', label: 'Not defteri' },
    { id: 'streak', label: 'En uzun seri' },
    { id: 'loyal', label: 'Uzun soluklu ilişki' },
    { id: 'offdays', label: 'Gizli mesai (hafta sonu / tatil)' },
    { id: 'words', label: 'Yılın kelimesi' },
    { id: 'duet', label: 'En sık düet' },
    { id: 'fan', label: 'En büyük hayran' },
    { id: 'rank', label: 'Ekipteki yeri' },
    { id: 'marathon', label: 'Maraton seansı' },
    { id: 'bookends', label: 'Açılış ve kapanış görevleri' },
    { id: 'jokes', label: 'Kısa kısa (espriler)' },
    { id: 'awards', label: 'Yılın ödülleri' },
    { id: 'persona', label: 'Persona' },
    { id: 'card', label: 'Özet kartı' },
];
const BUILTIN_IDS = new Set(BUILTIN_SLIDES.map(s => s.id));
export const CUSTOM_PREFIX = 'custom:';
export const THEME_COUNT = 9;
export const EMPTY_WRAPPED_SLIDES: WrappedSlidesConfig = { hidden: [], order: [], custom: [] };

/** Yer tutucular: yönetici ekranında listelenir, slaytta kişinin verisiyle dolar */
export const SLIDE_FIELDS: { key: string; label: string; sample: string }[] = [
    { key: 'ad', label: 'Ad', sample: 'Ayşe' },
    { key: 'adSoyad', label: 'Ad soyad', sample: 'Ayşe Çınar' },
    { key: 'yıl', label: 'Yıl', sample: '2026' },
    { key: 'saat', label: 'Toplam saat', sample: '1.832' },
    { key: 'görev', label: 'Görev sayısı', sample: '42' },
    { key: 'gün', label: 'Kayıtlı gün', sample: '180' },
    { key: 'seri', label: 'En uzun seri (gün)', sample: '12' },
    { key: 'enYoğunAy', label: 'En yoğun ay', sample: 'Haziran' },
    { key: 'persona', label: 'Persona', sample: 'Romancı' },
    { key: 'yılınGörevi', label: 'Yılın görevi (kod)', sample: 'DEMO-6608' },
];

const num = (n: number) => Math.round(n).toLocaleString('tr-TR');

/** Kişinin özetinden yer tutucu değerleri */
export const slideVars = (s: WrappedSummary, name: string, firstName: string): Record<string, string> => ({
    ad: firstName || name,
    adSoyad: name,
    yıl: String(s.year),
    saat: num(s.totalHours),
    görev: num(s.distinctIssues),
    gün: num(s.activeDays),
    seri: num(s.longestStreak.days),
    enYoğunAy: MONTHS_TR[s.peakMonth] || '',
    persona: s.persona.title,
    yılınGörevi: s.topIssues[0]?.key || '',
});
export const sampleVars = (): Record<string, string> => Object.fromEntries(SLIDE_FIELDS.map(f => [f.key, f.sample]));

/** `{alan}` yer tutucularını doldurur; bilinmeyen alan olduğu gibi kalır */
export const fillTemplate = (text: string, vars: Record<string, string>): string =>
    text.replace(/\{([\p{L}\p{N}]+)\}/gu, (m, key: string) => (Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : m));

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, max) : '');
const LIMITS = { kicker: 60, title: 120, text: 400, emoji: 8 };

/** Kaydedilmeden önce süzer: geçersiz / yinelenen kimlikler atılır, metinler sınırlanır */
export const cleanWrappedSlides = (cfg: WrappedSlidesConfig | undefined): WrappedSlidesConfig => {
    const custom: WrappedCustomSlide[] = [];
    const seen = new Set<string>();
    for (const c of cfg?.custom || []) {
        const id = str(c?.id, 40);
        const title = str(c?.title, LIMITS.title).trim();
        if (!/^[a-z0-9-]{1,40}$/.test(id) || seen.has(id) || !title) continue;
        seen.add(id);
        const theme = Number(c.theme);
        custom.push({
            id, title,
            ...(str(c.kicker, LIMITS.kicker).trim() ? { kicker: str(c.kicker, LIMITS.kicker).trim() } : {}),
            ...(str(c.text, LIMITS.text).trim() ? { text: str(c.text, LIMITS.text).trim() } : {}),
            ...(str(c.emoji, LIMITS.emoji).trim() ? { emoji: str(c.emoji, LIMITS.emoji).trim() } : {}),
            theme: Number.isInteger(theme) && theme >= 0 && theme < THEME_COUNT ? theme : 0,
        });
    }
    const valid = (id: string) => BUILTIN_IDS.has(id) || (id.startsWith(CUSTOM_PREFIX) && seen.has(id.slice(CUSTOM_PREFIX.length)));
    const order = [...new Set((cfg?.order || []).filter(id => typeof id === 'string' && valid(id)))];
    const hidden = [...new Set((cfg?.hidden || []).filter(id => typeof id === 'string' && valid(id)))];
    return { hidden, order, custom };
};

/** Varsayılan sıra: hazır slaytlar, sonra yönetici slaytları (özet kartından önce) */
const defaultOrder = (cfg: WrappedSlidesConfig): string[] => {
    const builtins = BUILTIN_SLIDES.map(s => s.id).filter(id => id !== 'card');
    return [...builtins, ...(cfg.custom || []).map(c => CUSTOM_PREFIX + c.id), 'card'];
};

/**
 * Bütün slaytların sırası: yöneticinin sırası esas; sırada olmayan (yeni eklenmiş) slayt
 * varsayılan sıradaki komşusunun ardına girer.
 */
export const slideOrder = (cfg: WrappedSlidesConfig | undefined): string[] => {
    const c = cfg || EMPTY_WRAPPED_SLIDES;
    const defaults = defaultOrder(c);
    const all = new Set(defaults);
    const out = (c.order || []).filter(id => all.has(id));
    const placed = new Set(out);
    defaults.forEach((id, i) => {
        if (placed.has(id)) return;
        // varsayılan sırada kendinden önceki ilk yerleşmiş slaytın ardına
        // (özet kartı sırada yoksa her zaman sona)
        let at = id === 'card' ? out.length : 0;
        for (let k = i - 1; k >= 0 && id !== 'card'; k--) { const p = out.indexOf(defaults[k]); if (p >= 0) { at = p + 1; break; } }
        out.splice(at, 0, id);
        placed.add(id);
    });
    return out;
};

/**
 * Hikâyenin slaytlarını yönetici düzenine göre dizer: gizlenenler çıkar, yönetici slaytları
 * (`makeCustom` ile) eklenir. Hepsi gizlenirse varsayılan slaytlar gösterilir.
 */
export const arrangeSlides = <T extends { id: string }>(builtin: T[], cfg: WrappedSlidesConfig | undefined, makeCustom: (c: WrappedCustomSlide) => T): T[] => {
    if (!cfg || (!cfg.hidden?.length && !cfg.order?.length && !cfg.custom?.length)) return builtin;
    const hidden = new Set(cfg.hidden || []);
    const byId = new Map<string, T>(builtin.map(s => [s.id, s]));
    (cfg.custom || []).forEach(c => byId.set(CUSTOM_PREFIX + c.id, makeCustom(c)));
    const out = slideOrder(cfg).filter(id => !hidden.has(id)).map(id => byId.get(id)).filter((s): s is T => !!s);
    return out.length ? out : builtin;
};

export const newCustomSlideId = (cfg: WrappedSlidesConfig): string => {
    const used = new Set((cfg.custom || []).map(c => c.id));
    let n = (cfg.custom || []).length + 1;
    while (used.has(`slayt-${n}`)) n++;
    return `slayt-${n}`;
};
