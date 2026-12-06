/**
 * Wrapped paylaşım bağlantısı ("magic link"). Kartın içeriği bağlantının `#` kısmına sıkıştırılarak
 * yazılır: sunucuya / veritabanına hiçbir şey kaydedilmez, `#` sonrası tarayıcıdan sunucuya da gitmez.
 * Bağlantıyı açan yalnız `wrapped-paylas.html` sayfasındaki kartı görür; sayfa uygulamayı yüklemez,
 * uygulamaya giden bağlantı ya da düğme içermez.
 * Bağlantıdan gelen veri güvenilmez kabul edilir: `decodeShareLink` her alanı süzer ve sınırlar.
 */
import { SHARE_THEMES, ShareCardContent } from './wrappedShareCard';
import { PATTERNS, SongSound } from './wrappedFun';

export const SHARE_PAGE = '/wrapped-paylas.html';
export const publicWrappedSharingEnabled = () => import.meta.env.VITE_ENABLE_PUBLIC_WRAPPED_SHARING === '1';

export interface SharePayload {
    content: ShareCardContent;
    theme: number;
    /** Sayfada çalınacak kısa ton (şarkı dosyaları paylaşılmaz) */
    sound: SongSound;
}

const VERSION = 'w1';
const MAX_HASH = 6000;

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max);
const isSound = (v: unknown): v is SongSound => typeof v === 'string' && Object.prototype.hasOwnProperty.call(PATTERNS, v);

/** Bağlantıdan gelen (güvenilmez) veriyi süzer; geçersizse null */
export const cleanSharePayload = (raw: unknown): SharePayload | null => {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const c = (r.c && typeof r.c === 'object' ? r.c : null) as Record<string, unknown> | null;
    if (!c) return null;
    const stats = (Array.isArray(c.st) ? c.st : [])
        .filter((p): p is unknown[] => Array.isArray(p)).slice(0, 4)
        .map(p => [str(p[0], 30), str(p[1], 30)] as [string, string]);
    const hoursValue = Number(c.hv);
    const content: ShareCardContent = {
        kicker: str(c.k, 40),
        name: str(c.n, 60),
        hours: str(c.h, 16),
        hoursValue: Number.isFinite(hoursValue) ? Math.max(0, Math.min(1_000_000, Math.round(hoursValue))) : 0,
        persona: str(c.p, 80),
        stats,
        top: (Array.isArray(c.t) ? c.t : []).slice(0, 3).map(x => str(x, 140)).filter(Boolean),
        song: str(c.s, 120),
        joke: str(c.j, 220),
        footer: 'PlanAsistan Wrapped',
    };
    if (!content.name && !content.hours) return null;
    const theme = Number(r.th);
    return { content, theme: Number.isInteger(theme) && theme >= 0 && theme < SHARE_THEMES.length ? theme : 0, sound: isSound(r.so) ? r.so : 'keyboard' };
};

const toCompact = (p: SharePayload) => ({
    c: { k: p.content.kicker, n: p.content.name, h: p.content.hours, hv: p.content.hoursValue, p: p.content.persona, st: p.content.stats, t: p.content.top, s: p.content.song, j: p.content.joke },
    th: p.theme, so: p.sound,
});

const b64url = (bytes: Uint8Array): string => {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string): Uint8Array => {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    return Uint8Array.from(bin, ch => ch.charCodeAt(0));
};
const pipe = async (bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> =>
    new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());
const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

/** `#` sonrası: `w1.z<sıkıştırılmış>` ya da (sıkıştırma yoksa) `w1.j<json>` */
export const encodeSharePayload = async (p: SharePayload): Promise<string> => {
    const json = new TextEncoder().encode(JSON.stringify(toCompact(p)));
    return canCompress() ? `${VERSION}.z${b64url(await pipe(json, new CompressionStream('deflate-raw')))}` : `${VERSION}.j${b64url(json)}`;
};

export const decodeSharePayload = async (hash: string): Promise<SharePayload | null> => {
    const h = hash.replace(/^#/, '');
    if (h.length > MAX_HASH || !h.startsWith(`${VERSION}.`)) return null;
    const kind = h[VERSION.length + 1], body = h.slice(VERSION.length + 2);
    try {
        let bytes = fromB64url(body);
        if (kind === 'z') {
            if (!canCompress()) return null;
            bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
            if (bytes.length > 20_000) return null;
        } else if (kind !== 'j') return null;
        return cleanSharePayload(JSON.parse(new TextDecoder().decode(bytes)));
    } catch {
        return null;
    }
};

/** Paylaşım sayfasının HTTPS kökü. Masaüstü kurulumu için açıkça tanımlanır. */
export const shareBaseUrl = (): string | undefined => {
    const configured = import.meta.env.VITE_SHARE_BASE_URL?.trim();
    try {
        const url = new URL(configured || location.origin);
        if (url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash
            && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) return url.href.replace(/\/+$/, '');
    } catch { /* Paylaşım adresi yapılandırılmamış. */ }
};

export const buildShareLink = async (p: SharePayload, base: string): Promise<string> =>
    `${base}${SHARE_PAGE}#${await encodeSharePayload(p)}`;

/** Görev adları bağlantıya eklenmesin mi? (iç iş adları dışarı gitmesin diye varsayılan: gizli) */
/** Jira anahtarı (DEMO-6608) geçen metin */
const JIRA_KEY = /\b[A-Z][A-Z0-9_]+-\d+\b/;
export const sharePayloadFor = (content: ShareCardContent, theme: number, sound: SongSound, includeTasks: boolean): SharePayload =>
    ({ content: includeTasks ? content : { ...content, top: [], joke: JIRA_KEY.test(content.joke) ? '' : content.joke }, theme, sound });
