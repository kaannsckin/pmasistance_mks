import { describe, expect, it } from 'vitest';
import { mainScriptOf } from './appUpdate';

describe('yeni sürüm denetimi', () => {
    it('index.html içindeki ana betiği bulur', () => {
        const html = '<head><script type="module" crossorigin src="/assets/index-AbC123.js"></script><link rel="stylesheet" href="/assets/index-x.css"></head>';
        expect(mainScriptOf(html)).toBe('/assets/index-AbC123.js');
        expect(mainScriptOf('<script type="module" src="https://x.vercel.app/assets/index-Q.js"></script>')).toBe('/assets/index-Q.js');
        expect(mainScriptOf('<html></html>')).toBeNull();
    });
});
