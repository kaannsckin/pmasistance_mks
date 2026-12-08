import { describe, expect, it } from 'vitest';
import { computeWrapped, WrappedRow } from './wrapped';
import { songDuration, taskJokes, yearSong } from './wrappedFun';

const opts = { year: 2026, timeZone: 'Europe/Istanbul', tasks: new Map() };
const row = (o: Partial<WrappedRow>): WrappedRow => ({ issueKey: 'ORNEK-1', summary: 'İş', author: 'Ayşe Kaya', authorEmail: 'ayse@x.com', date: '2026-03-02', hours: 2, ...o });
const days = (k: number, from = 2) => Array.from({ length: k }, (_, i) => `2026-03-${String(from + i).padStart(2, '0')}`);

describe('Wrapped: yılın şarkısı ve görev esprileri', () => {
    it('posta işleri → "Bak Postacı Geliyor" (kapı zili)', () => {
        const rows = days(10).flatMap(d => [row({ date: d, issueKey: 'ORNEK-10', summary: 'SMTP mesaj boyutu', hours: 4 }), row({ date: d, issueKey: 'ORNEK-11', summary: 'IMAP posta kutusu araması', hours: 4 })]);
        const song = yearSong(computeWrapped(rows, opts)!);
        expect(song.title).toBe('Bak Postacı Geliyor');
        expect(song.sound).toBe('doorbell');
        expect(song.plays).toBe(20);
    });
    it('toplantı / koordinasyon → Teams zil sesi', () => {
        const rows = days(10).flatMap(d => [row({ date: d, issueKey: 'ORNEK-20', summary: 'Proje koordinasyonu', hours: 4 }), row({ date: d, issueKey: 'ORNEK-21', summary: 'Haftalık toplantı', hours: 4 })]);
        expect(yearSong(computeWrapped(rows, opts)!).id).toBe('ring');
    });
    it('hiçbiri değilse klavye tıkırtısı; espriler kısa ve en fazla dört', () => {
        const rows = days(10).map(d => row({ date: d, issueKey: 'ORNEK-30', summary: 'Rapor ekranı', hours: 8 }));
        const s = computeWrapped(rows, opts)!;
        expect(yearSong(s).id).toBe('keyboard');
        const jokes = taskJokes(s);
        expect(jokes.length).toBeGreaterThan(0);
        expect(jokes.length).toBeLessThanOrEqual(4);
        expect(jokes.some(j => /ailen/i.test(j))).toBe(false);
        expect(jokes).toContain('Günlerin çoğu tam 8,0 saat: saat mi tutuyorsun, metronom mu?');
        expect(jokes.every(j => j.length < 110)).toBe(true);
    });
    it('sesler birkaç saniyeyi geçmez', () => {
        for (const s of ['doorbell', 'ring', 'keyboard', 'alarm', 'siren', 'lullaby'] as const) expect(songDuration(s)).toBeLessThan(3.5);
    });
});

describe('Wrapped paylaşım kartı içeriği', () => {
    it('saat, persona, ilk 3 görev, şarkı ve bir espri', async () => {
        const { shareCardContent, SHARE_THEMES } = await import('./wrappedShareCard');
        const rows = days(10).flatMap(d => [row({ date: d, issueKey: 'ORNEK-10', summary: 'SMTP mesaj boyutu', hours: 4 }), row({ date: d, issueKey: 'ORNEK-11', summary: 'IMAP posta kutusu', hours: 4 })]);
        const c = shareCardContent(computeWrapped(rows, opts)!, 'Ayşe Kaya');
        expect(c.kicker).toBe('2026 WRAPPED');
        expect(c.hours).toBe('80');
        expect(c.top).toHaveLength(2);
        expect(c.song).toContain('Bak Postacı Geliyor');
        expect(c.joke.length).toBeGreaterThan(5);
        expect(c.hoursValue).toBe(80);
        expect(SHARE_THEMES).toHaveLength(9);
    });
});

describe('Wrapped video zaman çizelgesi', () => {
    it('bölümler sırayla ve video bitmeden belirir; Node\'da video kaydı yok', async () => {
        const { REVEAL, VIDEO_SECONDS, videoSupported } = await import('./wrappedShareCard');
        const order = [REVEAL.kicker, REVEAL.hours, REVEAL.persona, REVEAL.stats, REVEAL.top, REVEAL.song, REVEAL.joke, REVEAL.footer];
        expect(order.every((t, i) => i === 0 || t > order[i - 1])).toBe(true);
        expect(REVEAL.footer + 1).toBeLessThan(VIDEO_SECONDS);
        expect(videoSupported()).toBe(false);
    });
});
