import { describe, expect, it } from 'vitest';
import { computeWrapped, WrappedRow } from './wrapped';
import { addSong, assignSong, cleanWrappedSongs, EMPTY_WRAPPED_SONGS, removeSong, songForPerson, songFromFileName, updateSong, validSoundFileName } from './wrappedSongs';
import { shareCardContent } from './wrappedShareCard';

const opts = { year: 2026, timeZone: 'Europe/Istanbul', tasks: new Map() };
const row = (o: Partial<WrappedRow>): WrappedRow => ({ issueKey: 'ORNEK-1', summary: 'SMTP mesaj boyutu', author: 'Ayşe Kaya', authorEmail: 'ayse@x.com', date: '2026-03-02', hours: 4, ...o });
const summary = computeWrapped(Array.from({ length: 10 }, (_, i) => [row({ date: `2026-03-${String(2 + i).padStart(2, '0')}` }), row({ date: `2026-03-${String(2 + i).padStart(2, '0')}`, issueKey: 'ORNEK-2', summary: 'IMAP posta kutusu' })]).flat(), opts)!;

describe('Wrapped şarkıları (yönetici atamaları)', () => {
    it('dosya adı: düz ad ve ses uzantısı; yol / gizli dosya yok', () => {
        expect(validSoundFileName('Hande Çalık - Bak Postacı Geliyor.mp3')).toBe(true);
        expect(validSoundFileName('ring.ogg')).toBe(true);
        for (const bad of ['../x.mp3', 'a/b.mp3', 'a\\b.mp3', '.gizli.mp3', 'not.txt', '']) expect(validSoundFileName(bad)).toBe(false);
        expect(songFromFileName('Hande Çalık - Bak Postacı Geliyor.mp3')).toEqual({ artist: 'Hande Çalık', title: 'Bak Postacı Geliyor' });
        expect(songFromFileName('teams_zil.mp3')).toEqual({ title: 'teams zil' });
    });

    it('şarkı ekle, kişiye ata, sil → atama da düşer', () => {
        let cfg = addSong(EMPTY_WRAPPED_SONGS, { file: 'Postacı.mp3', title: 'Bak Postacı Geliyor', artist: 'Hande Çalık' });
        cfg = addSong(cfg, { file: '../kaçak.mp3', title: 'x' });
        expect(cfg.songs).toHaveLength(1);
        const id = cfg.songs[0].id;
        cfg = assignSong(cfg, 'p1', id);
        cfg = assignSong(cfg, 'p2', 'olmayan');
        expect(cfg.assignments).toEqual({ p1: id });
        cfg = updateSong(cfg, id, { title: '', start: 7.4 });
        const clean = cleanWrappedSongs(cfg);
        expect(clean.songs[0]).toMatchObject({ title: 'Postacı', start: 7 });
        expect(removeSong(clean, id)).toEqual({ songs: [], assignments: {} });
        expect(assignSong(clean, 'p1').assignments).toEqual({});
    });

    it('atanan kişide yöneticinin şarkısı; atanmamışta işin karakterine göre', () => {
        let cfg = addSong(EMPTY_WRAPPED_SONGS, { file: 'Teams.mp3', title: 'Teams Zil Sesi', emoji: '📞', start: 2 });
        cfg = assignSong(cfg, 'p1', cfg.songs[0].id);
        const mine = songForPerson(summary, cfg, 'p1');
        expect(mine).toMatchObject({ title: 'Teams Zil Sesi', emoji: '📞', file: 'Teams.mp3', start: 2, managed: true, plays: summary.entries });
        expect(mine.sound).toBe('doorbell');
        expect(songForPerson(summary, cfg, 'p2').title).toBe('Bak Postacı Geliyor');
        expect(songForPerson(summary, undefined, undefined).managed).toBeUndefined();
        expect(shareCardContent(summary, 'Ayşe', mine).song).toContain('Teams Zil Sesi');
    });
});
