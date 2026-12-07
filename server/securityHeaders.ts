/**
 * Sayfa güvenlik başlıkları: Vercel'de vercel.json "headers" ile, yerel Windows
 * uygulamasında server/local/main.ts ile aynı değerler gönderilir
 * (server/securityHeaders.test.ts ikisinin eşleştiğini denetler).
 *
 * - Betik yalnız uygulamanın kendi dosyalarından ve index.html'deki gece modu
 *   betiğinden (özeti aşağıda) çalışır. O betik değişirse özet de güncellenir;
 *   test özetin index.html ile eşleştiğini denetler.
 * - Bağlantılar HTTPS/WSS ile sınırlıdır: Supabase, tarayıcıdan AI sağlayıcısı ve
 *   kurum adresleri derlemede bilinmediği için alan adı listesi tutulmaz.
 * - Sayfa başka sitede çerçeve içinde açılamaz; form ve <base> dışarı yönlendiremez.
 */
export const INLINE_SCRIPT_HASHES = ['sha256-XIunfSTiqu+wYyUYBfTKTbVVnIAleJClZyS92JwLZYw='];

export const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    `script-src 'self' ${INLINE_SCRIPT_HASHES.map(h => `'${h}'`).join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https: wss:",
    "media-src 'self' data: blob: https:",
    "worker-src 'self' blob:",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
].join('; ');

export const SECURITY_HEADERS: Record<string, string> = {
    'Content-Security-Policy': CONTENT_SECURITY_POLICY,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), geolocation=(), payment=(), usb=()',
};
