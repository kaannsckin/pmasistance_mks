import { describe, expect, it } from 'vitest';
import { PRESENTATION_H, PRESENTATION_W, presentationTimeline, slideAt } from './wrappedPresentationVideo';

describe('wrappedPresentationVideo', () => {
    it('slaytlar kendi süreleriyle art arda; şarkı, şarkı slaytı açılınca başlar', () => {
        const tl = presentationTimeline([7000, 7000, 9000, 7000], 2);
        expect(tl.starts).toEqual([0, 7, 14, 23]);
        expect(tl.total).toBe(30);
        expect(tl.songAt).toBe(14);
        // şarkı videonun sonuna dek: 30 - 14 = 16 sn
        expect(tl.total - tl.songAt!).toBe(16);
    });

    it('şarkı slaytı yoksa şarkı çalmaz', () => {
        expect(presentationTimeline([7000, 7000], -1).songAt).toBeUndefined();
    });

    it('anlık slayt ve slayt içindeki süre', () => {
        const tl = presentationTimeline([7000, 7000, 7000], -1);
        expect(slideAt(tl, 0)).toEqual({ index: 0, local: 0 });
        expect(slideAt(tl, 6.9).index).toBe(0);
        expect(slideAt(tl, 7)).toEqual({ index: 1, local: 0 });
        expect(slideAt(tl, 15.5)).toEqual({ index: 2, local: 1.5 });
        // son slayt sonrasında son slaytta kalır
        expect(slideAt(tl, 99).index).toBe(2);
    });

    it('video boyutu hikâye kutusunun oranında ve çift sayı', () => {
        expect(PRESENTATION_W % 2).toBe(0);
        expect(PRESENTATION_H % 2).toBe(0);
        expect(Math.abs(PRESENTATION_H / PRESENTATION_W - 820 / 440)).toBeLessThan(0.002);
    });
});

describe('eqLevels', () => {
    it('sessizlikte sıfır, tam seste bir; çubuk sayısı kadar', async () => {
        const { eqLevels, EQ_BARS } = await import('./wrappedPresentationVideo');
        expect(eqLevels(new Uint8Array(128))).toEqual(Array(EQ_BARS).fill(0));
        expect(eqLevels(new Uint8Array(128).fill(255))).toEqual(Array(EQ_BARS).fill(1));
        const lows = new Uint8Array(128); lows.fill(255, 0, 2);
        const lv = eqLevels(lows);
        expect(lv[0]).toBeGreaterThan(0.5);
        expect(lv[EQ_BARS - 1]).toBe(0);
    });
});
