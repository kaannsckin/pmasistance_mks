import { describe, expect, it } from 'vitest';
import { saglikIsle } from './saglik.ts';
import { AJAN_PANELI_SURUMU } from './surum.ts';

const istek = (method: string) => new Request('https://ornek.supabase.co/functions/v1/health', { method });

describe('health', () => {
    it('GET modül sürümünü önbelleğe alınmadan döner', async () => {
        const yanit = saglikIsle(istek('GET'));
        expect(yanit.status).toBe(200);
        expect(yanit.headers.get('Cache-Control')).toBe('no-store');
        expect(yanit.headers.get('Access-Control-Allow-Origin')).toBe('*');
        expect(await yanit.json()).toEqual({ durum: 'ok', modul: 'ajan-paneli', surum: AJAN_PANELI_SURUMU });
    });

    it('tarayıcı ön isteğine gövdesiz yanıt verir ve istemci başlıklarına izin verir', () => {
        const yanit = saglikIsle(istek('OPTIONS'));
        expect(yanit.status).toBe(204);
        expect(yanit.headers.get('Access-Control-Allow-Headers')).toContain('apikey');
    });

    it('GET dışındaki yöntemleri 405 ile reddeder', async () => {
        const yanit = saglikIsle(istek('POST'));
        expect(yanit.status).toBe(405);
        expect(yanit.headers.get('Allow')).toBe('GET, OPTIONS');
        expect(await yanit.json()).toEqual({ hata: 'Yalnız GET desteklenir.' });
    });

    it('modül sürümü semver', () => {
        expect(AJAN_PANELI_SURUMU).toMatch(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
    });
});
