import { describe, expect, it } from 'vitest';
import { WrappedSlidesConfig } from '../types';
import { arrangeSlides, BUILTIN_SLIDES, cleanWrappedSlides, CUSTOM_PREFIX, fillTemplate, newCustomSlideId, slideOrder } from './wrappedSlides';

const builtin = BUILTIN_SLIDES.map(s => ({ id: s.id }));
const make = (c: { id: string }) => ({ id: CUSTOM_PREFIX + c.id });
const ids = (xs: { id: string }[]) => xs.map(x => x.id);

describe('wrappedSlides', () => {
    it('ayar yoksa hazır slaytlar olduğu gibi kalır', () => {
        expect(arrangeSlides(builtin, undefined, make)).toBe(builtin);
        expect(arrangeSlides(builtin, { hidden: [], order: [], custom: [] }, make)).toBe(builtin);
    });

    it('gizlenen slayt çıkar, yeni slayt özet kartından önce girer', () => {
        const cfg: WrappedSlidesConfig = { hidden: ['song', 'jokes'], order: [], custom: [{ id: 'slayt-1', title: 'Teşekkürler {ad}', theme: 2 }] };
        const out = ids(arrangeSlides(builtin, cfg, make));
        expect(out).not.toContain('song');
        expect(out).not.toContain('jokes');
        expect(out.slice(-2)).toEqual(['custom:slayt-1', 'card']);
        expect(out).toHaveLength(builtin.length - 2 + 1);
    });

    it('yöneticinin sırası esas; sırada olmayan slayt varsayılan komşusunun ardına girer', () => {
        // eski kayıtta "card" ve yeni eklenen hazır slaytlar yok
        const cfg: WrappedSlidesConfig = { hidden: [], order: ['hours', 'intro'], custom: [] };
        const o = slideOrder(cfg);
        expect(o[0]).toBe('hours');
        expect(o.indexOf('intro')).toBeGreaterThan(o.indexOf('hours'));
        expect(o.indexOf('welcome')).toBe(o.indexOf('intro') + 1);
        expect(o.indexOf('issues')).toBe(o.indexOf('hours') + 1);
        expect(o[o.length - 1]).toBe('card');
        expect(new Set(o).size).toBe(BUILTIN_SLIDES.length);
    });

    it('veride olmayan hazır slayt (ör. kişide yok) atlanır', () => {
        const some = builtin.filter(s => s.id !== 'welcome');
        const out = ids(arrangeSlides(some, { hidden: ['hours'], order: [], custom: [] }, make));
        expect(out).not.toContain('welcome');
        expect(out[0]).toBe('intro');
        expect(out[1]).toBe('issues');
    });

    it('hepsi gizlenirse varsayılana döner', () => {
        const cfg = { hidden: BUILTIN_SLIDES.map(s => s.id), order: [], custom: [] };
        expect(arrangeSlides(builtin, cfg, make)).toBe(builtin);
    });

    it('cleanWrappedSlides: geçersiz kimlik, başlıksız slayt, bilinmeyen sıra atılır; metin sınırlanır', () => {
        const c = cleanWrappedSlides({
            hidden: ['song', 'yok', 'custom:x', 'song'],
            order: ['card', 'custom:slayt-1', 'custom:bos', 'custom:Kötü'],
            custom: [
                { id: 'slayt-1', title: '  Merhaba  ', text: 'a'.repeat(500), theme: 99, kicker: '  ', emoji: '🎉' },
                { id: 'slayt-1', title: 'Yinelenen', theme: 1 },
                { id: 'bos', title: '   ', theme: 1 },
                { id: 'Kötü', title: 'x', theme: 1 },
            ],
        } as WrappedSlidesConfig);
        expect(c.custom).toEqual([{ id: 'slayt-1', title: 'Merhaba', text: 'a'.repeat(400), emoji: '🎉', theme: 0 }]);
        expect(c.hidden).toEqual(['song']);
        expect(c.order).toEqual(['card', 'custom:slayt-1']);
    });

    it('fillTemplate alanları doldurur, bilinmeyeni bırakır', () => {
        expect(fillTemplate('{ad}, {yıl} yılında {saat} saat · {yok}', { ad: 'Ayşe', yıl: '2026', saat: '1.832' })).toBe('Ayşe, 2026 yılında 1.832 saat · {yok}');
    });

    it('newCustomSlideId kullanılmayan bir kimlik üretir', () => {
        expect(newCustomSlideId({ hidden: [], order: [], custom: [] })).toBe('slayt-1');
        expect(newCustomSlideId({ hidden: [], order: [], custom: [{ id: 'slayt-2', title: 'a', theme: 0 }] })).toBe('slayt-3');
    });
});
