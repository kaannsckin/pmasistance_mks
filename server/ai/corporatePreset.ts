import type { Env } from './config.js';

/**
 * Kurum ön ayarı: kurumsal AI ağ geçidinin adresi, kurum sertifika zinciri ve
 * eski kayıtlardaki sağlayıcı adları. Depoda tutulmaz; yalnız sunucu ortamında,
 * `PLANASISTAN_KURUM` değişkeninde (JSON ya da base64 kodlu JSON) bulunur:
 *
 *   {
 *     "aiBaseUrl": "https://ai.example.org/v1",
 *     "caCerts": "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----",
 *     "caHosts": ["example.org"],
 *     "legacyProviders": ["eski-ad"]
 *   }
 *
 *  - aiBaseUrl: `kurum` sağlayıcısının varsayılan adresi (yalnız HTTPS). Onaylı
 *    AI kökenlerine de kendiliğinden eklenir.
 *  - caCerts + caHosts: zincir yalnız bu alan adlarına (ve alt alanlarına) giden
 *    HTTPS isteklerinde, Node.js güven listesine ek olarak kullanılır (AI ve Jira).
 *  - legacyProviders: eski sürümlerin kaydettiği sağlayıcı adları `kurum` sayılır.
 *
 * Vercel'de proje ortam değişkeni, masaüstü sürümünde derleme sırasında gömülen
 * değer ya da planasistan.env dosyası kaynaktır.
 */
export interface CorporatePreset {
    aiBaseUrl?: string;
    caCerts: string[];
    caHosts: string[];
    legacyProviders: string[];
}

const PEM_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g;
const HOST = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

const httpsUrl = (value: unknown): string | undefined => {
    if (typeof value !== 'string') return undefined;
    try {
        const url = new URL(value.trim());
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return undefined;
        return url.href.replace(/\/+$/, '');
    } catch { return undefined; }
};

const strings = (value: unknown): string[] =>
    (Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [])
        .flatMap(v => (typeof v === 'string' && v.trim() ? [v.trim().toLowerCase()] : []));

export const parseCorporatePreset = (raw: string | undefined): CorporatePreset | undefined => {
    const text = raw?.trim();
    if (!text) return undefined;
    try {
        const json = text.startsWith('{') ? text : Buffer.from(text, 'base64').toString('utf8');
        const input = JSON.parse(json) as Record<string, unknown>;
        if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
        const caCerts = typeof input.caCerts === 'string'
            ? input.caCerts.replace(/\\n/g, '\n').match(PEM_BLOCK)?.map(p => p.trim()) || []
            : [];
        return {
            aiBaseUrl: httpsUrl(input.aiBaseUrl),
            caCerts,
            caHosts: strings(input.caHosts).map(h => h.replace(/^\*?\./, '')).filter(h => HOST.test(h)),
            legacyProviders: strings(input.legacyProviders),
        };
    } catch {
        return undefined;
    }
};

let cache: { raw: string; preset: CorporatePreset | undefined } | undefined;

export const corporatePreset = (env: Env): CorporatePreset | undefined => {
    const raw = env.PLANASISTAN_KURUM || '';
    if (cache?.raw !== raw) cache = { raw, preset: parseCorporatePreset(raw) };
    return cache.preset;
};

/** Eski kayıtlardaki sağlayıcı adı kurum ön ayarında geçiyorsa `kurum` */
export const normalizeProviderName = (raw: string, env: Env): string => {
    const name = raw.trim().toLowerCase();
    return corporatePreset(env)?.legacyProviders.includes(name) ? 'kurum' : name;
};

/** Kurum zinciri bu adrese uygulanır mı: yalnız HTTPS ve ön ayardaki alan adları */
export const corporateCaFor = (url: string, env: Env): string[] => {
    const preset = corporatePreset(env);
    if (!preset?.caCerts.length || !preset.caHosts.length) return [];
    try {
        const { hostname, protocol } = new URL(url);
        if (protocol !== 'https:') return [];
        const host = hostname.toLowerCase();
        return preset.caHosts.some(domain => host === domain || host.endsWith('.' + domain)) ? preset.caCerts : [];
    } catch { return []; }
};

/** Kurum ağ geçidinin kökeni (onaylı AI kökenlerine eklenir) */
export const corporateAiOrigin = (env: Env): string | undefined => {
    const base = corporatePreset(env)?.aiBaseUrl;
    return base ? new URL(base).origin : undefined;
};
