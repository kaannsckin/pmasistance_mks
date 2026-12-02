import { describe, expect, it } from 'vitest';
import { computeWrapped, funEquivalents, yearDative, localClock, longestStreak, topWords, WrappedRow, wrappedPeople, wrappedPersonKey, WrappedTaskInfo } from './wrapped';
import { Person } from '../types';

const row = (r: Partial<WrappedRow> & Pick<WrappedRow, 'issueKey' | 'date' | 'hours'>): WrappedRow => ({ author: 'Ayşe Yılmaz', authorEmail: 'ayse@x.com', ...r });
const tasks = new Map<string, WrappedTaskInfo>([
    ['MPS-1', { projectId: 'p1', taskId: 't1', name: 'Giriş ekranı', issueType: 'story', components: ['Web'] }],
    ['MPS-2', { projectId: 'p1', taskId: 't2', name: 'Oturum hatası', issueType: 'bug', components: ['API'] }],
]);
const opts = { year: 2026, timeZone: 'Europe/Istanbul', tasks };

describe('computeWrapped', () => {
    it('kayıt yoksa ya da yıl dışındaysa null döner', () => {
        expect(computeWrapped([], opts)).toBeNull();
        expect(computeWrapped([row({ issueKey: 'MPS-1', date: '2025-12-31', hours: 3 })], opts)).toBeNull();
    });

    it('toplamları, en çok çalışılan görevi ve ayları hesaplar', () => {
        const s = computeWrapped([
            row({ issueKey: 'MPS-1', date: '2026-01-05', hours: 6 }),
            row({ issueKey: 'mps-1', date: '2026-03-02', hours: 4 }),
            row({ issueKey: 'MPS-2', date: '2026-03-03', hours: 2 }),
            row({ issueKey: 'MPS-9', summary: 'Dış kayıt', date: '2026-03-03', hours: 1 }),
        ], opts)!;
        expect(s.totalHours).toBe(13);
        expect(s.distinctIssues).toBe(3);
        expect(s.activeDays).toBe(3);
        expect(s.topIssues[0]).toMatchObject({ key: 'MPS-1', title: 'Giriş ekranı', hours: 10, entries: 2 });
        expect(s.topIssues[2].title).toBe('Dış kayıt');
        expect(s.peakMonth).toBe(2);
        expect(s.byMonth[0]).toBe(6);
        expect(s.first).toMatchObject({ date: '2026-01-05', issueKey: 'MPS-1' });
        expect(s.last.date).toBe('2026-03-03');
        expect(s.loyal).toMatchObject({ key: 'MPS-1', spanDays: 56, months: 2 });
        expect(s.oneHitWonders).toBe(2);
        expect(s.genres[0]).toMatchObject({ name: 'story', hours: 10 });
        expect(s.longestEntry).toMatchObject({ hours: 6, issueKey: 'MPS-1' });
    });

    it('gece kayıtlarında gece kuşu personası verir', () => {
        const rows = Array.from({ length: 6 }, (_, i) => row({ issueKey: 'MPS-1', date: `2026-02-0${i + 2}`, hours: 2, started: `2026-02-0${i + 2}T21:30:00.000+03:00` }));
        const s = computeWrapped(rows, opts)!;
        expect(s.persona.id).toBe('night');
        expect(s.peakHour).toBe(21);
        expect(s.latest?.time).toBe('21:30');
        expect(s.nightShare).toBe(1);
    });

    it('hafta sonu ve resmi tatil günlerini ayırır', () => {
        const s = computeWrapped([
            row({ issueKey: 'MPS-1', date: '2026-01-03', hours: 1 }), // Cumartesi
            row({ issueKey: 'MPS-1', date: '2026-04-23', hours: 1 }), // Perşembe, resmi tatil
            row({ issueKey: 'MPS-1', date: '2026-04-24', hours: 1 }),
        ], opts)!;
        expect(s.offDays).toEqual({ weekend: 1, holiday: 1, holidayDates: ['2026-04-23'] });
    });

    it('ekiple karşılaştırma: düet, en büyük hayran ve sıra', () => {
        const all = [
            row({ issueKey: 'MPS-1', date: '2026-01-05', hours: 8 }),
            row({ issueKey: 'MPS-2', date: '2026-01-06', hours: 2 }),
            row({ issueKey: 'MPS-1', date: '2026-01-05', hours: 3, author: 'Mehmet Kaya', authorEmail: 'mehmet@x.com' }),
            row({ issueKey: 'MPS-2', date: '2026-01-06', hours: 5, author: 'Mehmet Kaya', authorEmail: 'mehmet@x.com' }),
            row({ issueKey: 'MPS-3', date: '2026-01-06', hours: 1, author: 'Zeynep Ak', authorEmail: 'zeynep@x.com' }),
        ];
        const me = 'ayse@x.com';
        const s = computeWrapped(all.filter(r => wrappedPersonKey(r) === me), { ...opts, allRows: all, personKey: me })!;
        expect(s.duet).toMatchObject({ name: 'Mehmet Kaya', sharedIssues: 2, sharedHours: 5 });
        expect(s.topFan).toMatchObject({ count: 1, example: { key: 'MPS-1', hours: 8 } });
        expect(s.teamSize).toBe(3);
        expect(s.topPercent).toBe(34);
    });

    it('ekibin alt yarısındaki kişiye sıra göstermez', () => {
        const all = [
            row({ issueKey: 'MPS-1', date: '2026-01-05', hours: 1 }),
            row({ issueKey: 'MPS-1', date: '2026-01-05', hours: 5, author: 'B', authorEmail: 'b@x.com' }),
            row({ issueKey: 'MPS-1', date: '2026-01-05', hours: 6, author: 'C', authorEmail: 'c@x.com' }),
        ];
        const s = computeWrapped(all.slice(0, 1), { ...opts, allRows: all, personKey: 'ayse@x.com' })!;
        expect(s.topPercent).toBeUndefined();
        expect(s.topFan).toBeUndefined();
    });
});

describe('yardımcılar', () => {
    it('seri hafta sonu ve tatillerle bozulmaz, boş iş günüyle bozulur', () => {
        // Cuma 2 Ocak, Pazartesi 5 Ocak, Salı 6 Ocak; Perşembe 8 Ocak (7'si boş)
        expect(longestStreak(['2026-01-02', '2026-01-05', '2026-01-06', '2026-01-08'])).toEqual({ days: 3, start: '2026-01-02', end: '2026-01-06' });
        expect(longestStreak([])).toEqual({ days: 0, start: '', end: '' });
    });

    it('yorumlardaki en sık kelimeler: dolgu kelimeleri ve Jira anahtarlarını atlar', () => {
        expect(topWords(['Test ve düzeltme MPS-12', 'düzeltme yapıldı', 'Toplantı ve test', 'tek'])).toEqual([
            { word: 'düzeltme', count: 2 }, { word: 'test', count: 2 },
        ]);
    });

    it('saati verilen saat diliminde okur', () => {
        expect(localClock('2026-06-01T06:15:00.000Z', 'Europe/Istanbul')).toEqual({ hour: 9, minute: 15 });
        expect(localClock(undefined, 'UTC')).toBeUndefined();
    });

    it('yılı doğru yönelme ekiyle yazar', () => {
        expect([2026, 2025, 2027, 2029, 2030, 2020, 2000].map(yearDative)).toEqual(["2026'ya", "2025'e", "2027'ye", "2029'a", "2030'a", "2020'ye", "2000'e"]);
    });

    it('eğlenceli karşılıklar en çok üç satır', () => {
        expect(funEquivalents(900)).toEqual(['200 kez Ankara–İstanbul hızlı tren yolculuğu', '450 uzun metraj film', '514 futbol maçı (uzatmasız)']);
        expect(funEquivalents(1)).toHaveLength(2);
    });

    it('kişi listesi veri havuzundaki adla eşlenir', () => {
        const people = [{ id: 'a', firstName: 'Ayşe', lastName: 'Yılmaz', email: 'AYSE@x.com' } as Person];
        const list = wrappedPeople([row({ issueKey: 'MPS-1', date: '2026-01-05', hours: 2, author: 'ayilmaz' }), row({ issueKey: 'MPS-1', date: '2026-01-06', hours: 1, author: 'Ali', authorEmail: undefined })], people);
        expect(list.map(p => [p.name, p.hours, p.person?.id])).toEqual([['Ali', 1, undefined], ['Ayşe Yılmaz', 2, 'a']]);
    });
});
