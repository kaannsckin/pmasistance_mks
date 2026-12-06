import { describe, expect, it } from 'vitest';
import { soundFileNameOf, soundMime, soundObjectPath } from './cloudSounds';

const WS = '0f8fad5b-d9cb-469f-a165-70867728950e';
// Supabase Storage anahtarlarında izin verilen karakterler (Türkçe harf yok)
const STORAGE_KEY = /^[\w/!\-.*'() &$@=;:+,?]+$/;

describe('cloudSounds', () => {
    it('Türkçe ve boşluklu dosya adı Storage anahtarına çevrilir ve geri okunur', () => {
        for (const name of ['Hande Çalık - Bak Postacı Geliyor.mp3', 'ğüşiöç ĞÜŞİÖÇ (canlı) #1.m4a', 'a.wav', 'Şarkı+Ünlem!.OGG']) {
            const path = soundObjectPath(WS, name);
            expect(path.startsWith(`${WS}/`)).toBe(true);
            expect(path).toMatch(STORAGE_KEY);
            // sunucudaki wrapped_sound_workspace() yalnız bu biçimi kabul eder
            expect(path).toMatch(/^[0-9a-f-]{36}\/[A-Za-z0-9_-]+$/);
            expect(soundFileNameOf(path.slice(WS.length + 1))).toBe(name);
        }
    });

    it('bizim yazmadığımız ya da ses olmayan nesneler listelenmez', () => {
        expect(soundFileNameOf('.emptyFolderPlaceholder')).toBeUndefined();
        expect(soundFileNameOf(soundObjectPath(WS, 'notlar.txt').split('/')[1])).toBeUndefined();
        expect(soundFileNameOf('%%%')).toBeUndefined();
    });

    it('içerik türü uzantıdan', () => {
        expect(soundMime('a.MP3')).toBe('audio/mpeg');
        expect(soundMime('a.m4a')).toBe('audio/mp4');
        expect(soundMime('a.oga')).toBe('audio/ogg');
        expect(soundMime('a.flac')).toBeUndefined();
    });
});
