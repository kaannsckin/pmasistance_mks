import { describe, expect, it, vi } from 'vitest';
import { buildShareLink, cleanSharePayload, decodeSharePayload, encodeSharePayload, publicWrappedSharingEnabled, SHARE_PAGE, sharePayloadFor } from './wrappedShareLink';
import type { ShareCardContent } from './wrappedShareCard';

const content: ShareCardContent = {
    kicker: '2026 WRAPPED', name: 'Ayşe Çınar', hours: '1.234', hoursValue: 1234, persona: '🛠️ Usta',
    stats: [['Görev', '42'], ['Gün', '180'], ['En uzun seri', '12 gün'], ['En yoğun ay', 'Mart']],
    top: ['1. ORNEK-1 · Gizli iş', '2. ORNEK-2 · İkinci', '3. ORNEK-3 · Üçüncü'],
    song: '📬 Bak Postacı Geliyor — Hande Çalık', joke: 'DEMO-6608 ile 12 aydır birliktesiniz.', footer: 'PlanAsistan Wrapped',
};

describe('Wrapped paylaşım bağlantısı', () => {
    it('herkese açık bağlantılar yalnız açık derleme ayarıyla etkinleşir', () => {
        try {
            vi.stubEnv('VITE_ENABLE_PUBLIC_WRAPPED_SHARING', undefined);
            expect(publicWrappedSharingEnabled()).toBe(false);
            vi.stubEnv('VITE_ENABLE_PUBLIC_WRAPPED_SHARING', '1');
            expect(publicWrappedSharingEnabled()).toBe(true);
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it('içerik bağlantıda gidip gelir (Türkçe karakter, emoji)', async () => {
        const p = sharePayloadFor(content, 3, 'doorbell', true);
        const hash = await encodeSharePayload(p);
        expect(hash).toMatch(/^w1\.[zj][A-Za-z0-9_-]+$/);
        expect(await decodeSharePayload(`#${hash}`)).toEqual(p);
    });
    it('görevler kapalıyken iş adları bağlantıya yazılmaz', async () => {
        const link = await buildShareLink(sharePayloadFor(content, 0, 'ring', false), 'https://ornek.app');
        expect(link.startsWith(`https://ornek.app${SHARE_PAGE}#w1.`)).toBe(true);
        const back = await decodeSharePayload(new URL(link).hash);
        expect(back?.content.top).toEqual([]);
        expect(back?.content.joke).toBe('');
        expect(JSON.stringify(back)).not.toMatch(/Gizli iş|ORNEK-/);
        const plain = sharePayloadFor({ ...content, joke: 'Kahve molası rekoru' }, 0, 'ring', false);
        expect(plain.content.joke).toBe('Kahve molası rekoru');
    });
    it('bozuk / yabancı bağlantı reddedilir', async () => {
        expect(await decodeSharePayload('')).toBeNull();
        expect(await decodeSharePayload('#w1.zbozuk!!')).toBeNull();
        expect(await decodeSharePayload('#w2.jabc')).toBeNull();
        expect(await decodeSharePayload(`#w1.j${'A'.repeat(7000)}`)).toBeNull();
    });
    it('güvenilmez veri süzülür ve sınırlanır', () => {
        const p = cleanSharePayload({ c: { n: 'x'.repeat(500), h: '1', hv: 1e12, st: [[1, 2], 'x', ['a', 'b'], ['c', 'd'], ['e', 'f'], ['g', 'h']], t: Array(9).fill('t'), j: 'a\u0000b' }, th: 99, so: 'constructor' });
        expect(p?.content.name.length).toBe(60);
        expect(p?.content.hoursValue).toBe(1_000_000);
        expect(p?.content.stats).toHaveLength(4);
        expect(p?.content.top).toHaveLength(3);
        expect(p?.content.joke).toBe('a b');
        expect(p?.content.footer).toBe('PlanAsistan Wrapped');
        expect(p?.theme).toBe(0);
        expect(p?.sound).toBe('keyboard');
        expect(cleanSharePayload({ c: {} })).toBeNull();
        expect(cleanSharePayload(null)).toBeNull();
    });
});
