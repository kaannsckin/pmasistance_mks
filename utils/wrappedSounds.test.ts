import { afterEach, describe, expect, it, vi } from 'vitest';

const cloud = vi.hoisted(() => ({
    files: new Map<string, ArrayBuffer>(),
}));
vi.mock('./cloudSounds', () => ({
    fetchCloudSound: vi.fn(async (name: string) => (cloud.files.has(name) ? { name, type: 'audio/mpeg', data: cloud.files.get(name)! } : undefined)),
    findCloudSoundById: vi.fn(async (id: string) => [...cloud.files.keys()].find(n => n.slice(0, n.lastIndexOf('.')).toLowerCase() === id.toLowerCase())),
}));

import { getSongSound } from './wrappedSounds';

afterEach(() => {
    cloud.files.clear();
    vi.unstubAllGlobals();
});

describe('getSongSound buluttan', () => {
    it('atanmış şarkı: klasörde yoksa buluttaki aynı adlı dosya, yöneticinin başlangıç ve süresiyle', async () => {
        cloud.files.set('Hande Çalık - Postacı.mp3', new ArrayBuffer(4));
        const hit = await getSongSound({ id: 'custom:s1', file: 'Hande Çalık - Postacı.mp3', start: 12, duration: 30, managed: true });
        expect(hit).toMatchObject({ id: 'custom:s1', name: 'Hande Çalık - Postacı.mp3', start: 12, duration: 30 });
    });

    it('atanmamış şarkı: buluttaki <kimlik>.<uzantı> dosyası baştan çalar', async () => {
        cloud.files.set('Postman.m4a', new ArrayBuffer(4));
        const hit = await getSongSound({ id: 'postman' });
        expect(hit).toMatchObject({ id: 'postman', name: 'Postman.m4a', start: 0 });
        expect(hit?.duration).toBeUndefined();
    });

    it('masaüstünde klasördeki dosya buluttakinden önce gelir', async () => {
        vi.stubGlobal('location', { hostname: '127.0.0.1' });
        const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'audio/mpeg' } }));
        vi.stubGlobal('fetch', fetchMock);
        cloud.files.set('ring.mp3', new ArrayBuffer(4));
        const hit = await getSongSound({ id: 'ring' });
        expect(fetchMock).toHaveBeenCalledWith('/api/local-sounds/ring', expect.anything());
        expect(hit?.data.byteLength).toBe(2);
    });

    it('hiçbir yerde yoksa undefined (ton çalar)', async () => {
        expect(await getSongSound({ id: 'bug' })).toBeUndefined();
        expect(await getSongSound({ id: 'custom:x', file: 'yok.mp3', managed: true })).toBeUndefined();
    });
});
