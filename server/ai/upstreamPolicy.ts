import type { Env } from './config.js';
import { corporateAiOrigin } from './corporatePreset.js';

const httpsOrigin = (value: string, originOnly = false): string | undefined => {
    try {
        const url = new URL(value);
        if (url.protocol === 'https:' && !url.username && !url.password && !url.hash && !url.search && (!originOnly || url.pathname === '/')) return url.origin;
    } catch { /* geçersiz adres */ }
};

/** Kurumsal bağlantılar, sunucu tarafından onaylanmış HTTPS kökenleriyle sınırlıdır. */
export const aiUpstreamAllowed = (env: Env, url: string): boolean => {
    if (!env.PLANASISTAN_INTEGRATION_WORKSPACE_ID?.trim() && env.AI_ALLOWED_UPSTREAM_ORIGINS === undefined) return true;
    const origin = httpsOrigin(url);
    if (!origin) return false;
    // Kurum ön ayarındaki ağ geçidi sunucu yöneticisinin tanımıdır: onaylı sayılır
    if (origin === corporateAiOrigin(env)) return true;
    return (env.AI_ALLOWED_UPSTREAM_ORIGINS || '').split(',').some(value => httpsOrigin(value.trim(), true) === origin);
};

export const AI_UPSTREAM_DENIED = 'Sağlayıcı adresi onaylı HTTPS kökenleri listesinde bulunmuyor (AI_ALLOWED_UPSTREAM_ORIGINS).';
