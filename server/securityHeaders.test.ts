import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INLINE_SCRIPT_HASHES, SECURITY_HEADERS } from './securityHeaders';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('sayfa güvenlik başlıkları', () => {
    it('vercel.json yerel sunucuyla aynı başlıkları tüm yollara gönderir', () => {
        const vercel = JSON.parse(read('vercel.json')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
        const all = vercel.headers.find(h => h.source === '/(.*)');
        expect(all).toBeDefined();
        expect(Object.fromEntries(all!.headers.map(h => [h.key, h.value]))).toEqual(SECURITY_HEADERS);
    });

    it('index.html içindeki her satır içi betiğin özeti izinli listede', () => {
        const html = read('index.html');
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `sha256-${createHash('sha256').update(m[1]).digest('base64')}`);
        expect(inline.length).toBeGreaterThan(0);
        expect(inline.sort()).toEqual([...INLINE_SCRIPT_HASHES].sort());
    });

    it('çerçeveleme, eklenti ve dış form gönderimi kapalı', () => {
        const csp = SECURITY_HEADERS['Content-Security-Policy'];
        expect(csp).toContain("frame-ancestors 'none'");
        expect(csp).toContain("object-src 'none'");
        expect(csp).toContain("form-action 'self'");
        expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
    });
});
