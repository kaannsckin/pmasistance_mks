import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findLocalSound, prepareSoundDir, readLocalSound } from './sounds';

describe('exe ses klasörü', () => {
    it('yalnız bilinen kimlik ve ses uzantıları; yol dışına çıkılamaz', () => {
        const dir = mkdtempSync(join(tmpdir(), 'sesler-'));
        prepareSoundDir(dir, d => mkdirSync(d, { recursive: true }));
        expect(readFileSync(join(dir, 'BENIOKU.txt'), 'utf8')).toContain('postman.mp3');
        writeFileSync(join(dir, 'postman.mp3'), 'ID3');
        writeFileSync(join(dir, 'ring.ogg'), 'OggS');
        writeFileSync(join(dir, 'gizli.mp3'), 'x');
        expect(findLocalSound(dir, 'postman')?.mime).toBe('audio/mpeg');
        expect(readLocalSound(dir, 'ring')?.mime).toBe('audio/ogg');
        expect(readLocalSound(dir, 'bug')).toBeNull();
        expect(readLocalSound(dir, 'gizli')).toBeNull();
        expect(readLocalSound(dir, '../postman')).toBeNull();
    });
});

describe('exe ses klasörü: serbest adlı şarkılar', () => {
    it('dosya adıyla okunur ve listelenir; yol dışı / ses olmayan dosya yok', async () => {
        const { listLocalSounds } = await import('./sounds');
        const dir = mkdtempSync(join(tmpdir(), 'sesler-'));
        writeFileSync(join(dir, 'Hande Çalık - Postacı.mp3'), 'ID3');
        writeFileSync(join(dir, 'not.txt'), 'x');
        expect(readLocalSound(dir, 'Hande Çalık - Postacı.mp3')?.mime).toBe('audio/mpeg');
        expect(readLocalSound(dir, 'not.txt')).toBeNull();
        expect(readLocalSound(dir, '../Hande Çalık - Postacı.mp3')).toBeNull();
        expect(listLocalSounds(dir).map(f => f.name)).toEqual(['Hande Çalık - Postacı.mp3']);
        expect(listLocalSounds(join(dir, 'yok'))).toEqual([]);
    });
});
