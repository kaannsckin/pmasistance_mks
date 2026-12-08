import { describe, expect, it } from 'vitest';
import { defaultCapacity, analyzeHabits, analyzeSilence, analyzeTiming, analyzeUtilization, assignPersonas, computeWrapped, funEquivalents, yearDative, localClock, longestStreak, topWords, WrappedRow, wrappedPeople, wrappedPersonKey, WrappedTaskInfo } from './wrapped';
import { Person } from '../types';

const row = (r: Partial<WrappedRow> & Pick<WrappedRow, 'issueKey' | 'date' | 'hours'>): WrappedRow => ({ author: 'Ayşe Yılmaz', authorEmail: 'ayse@x.com', ...r });
const tasks = new Map<string, WrappedTaskInfo>([
    ['ORNEK-1', { projectId: 'p1', taskId: 't1', name: 'Giriş ekranı', issueType: 'story', components: ['Web'] }],
    ['ORNEK-2', { projectId: 'p1', taskId: 't2', name: 'Oturum hatası', issueType: 'bug', components: ['API'] }],
]);
const opts = { year: 2026, timeZone: 'Europe/Istanbul', tasks };

describe('computeWrapped', () => {
    it('kayıt yoksa ya da yıl dışındaysa null döner', () => {
        expect(computeWrapped([], opts)).toBeNull();
        expect(computeWrapped([row({ issueKey: 'ORNEK-1', date: '2025-12-31', hours: 3 })], opts)).toBeNull();
    });

    it('toplamları, en çok çalışılan görevi ve ayları hesaplar', () => {
        const s = computeWrapped([
            row({ issueKey: 'ORNEK-1', date: '2026-01-05', hours: 6 }),
            row({ issueKey: 'ornek-1', date: '2026-03-02', hours: 4 }),
            row({ issueKey: 'ORNEK-2', date: '2026-03-03', hours: 2 }),
            row({ issueKey: 'ORNEK-9', summary: 'Dış kayıt', date: '2026-03-03', hours: 1 }),
        ], opts)!;
        expect(s.totalHours).toBe(13);
        expect(s.distinctIssues).toBe(3);
        expect(s.activeDays).toBe(3);
        expect(s.topIssues[0]).toMatchObject({ key: 'ORNEK-1', title: 'Giriş ekranı', hours: 10, entries: 2 });
        expect(s.topIssues[2].title).toBe('Dış kayıt');
        expect(s.peakMonth).toBe(2);
        expect(s.byMonth[0]).toBe(6);
        expect(s.first).toMatchObject({ date: '2026-01-05', issueKey: 'ORNEK-1' });
        expect(s.last.date).toBe('2026-03-03');
        expect(s.loyal).toMatchObject({ key: 'ORNEK-1', spanDays: 56, months: 2 });
        expect(s.oneHitWonders).toBe(2);
        expect(s.genres[0]).toMatchObject({ name: 'story', hours: 10 });
        expect(s.longestEntry).toMatchObject({ hours: 6, issueKey: 'ORNEK-1' });
    });

    it('gece kayıtlarında gece kuşu personası verir', () => {
        const rows = Array.from({ length: 6 }, (_, i) => row({ issueKey: 'ORNEK-1', date: `2026-02-0${i + 2}`, hours: 2, started: `2026-02-0${i + 2}T21:30:00.000+03:00` }));
        const s = computeWrapped(rows, opts)!;
        expect(s.persona.id).toBe('night');
        expect(s.peakHour).toBe(21);
        expect(s.latest?.time).toBe('21:30');
        expect(s.nightShare).toBe(1);
    });

    it('hafta sonu ve resmi tatil günlerini ayırır', () => {
        const s = computeWrapped([
            row({ issueKey: 'ORNEK-1', date: '2026-01-03', hours: 1 }), // Cumartesi
            row({ issueKey: 'ORNEK-1', date: '2026-04-23', hours: 1 }), // Perşembe, resmi tatil
            row({ issueKey: 'ORNEK-1', date: '2026-04-24', hours: 1 }),
        ], opts)!;
        expect(s.offDays).toEqual({ weekend: 1, holiday: 1, holidayDates: ['2026-04-23'] });
    });

    it('ekiple karşılaştırma: düet, en büyük hayran ve sıra', () => {
        const all = [
            row({ issueKey: 'ORNEK-1', date: '2026-01-05', hours: 8 }),
            row({ issueKey: 'ORNEK-2', date: '2026-01-06', hours: 2 }),
            row({ issueKey: 'ORNEK-1', date: '2026-01-05', hours: 3, author: 'Mehmet Kaya', authorEmail: 'mehmet@x.com' }),
            row({ issueKey: 'ORNEK-2', date: '2026-01-06', hours: 5, author: 'Mehmet Kaya', authorEmail: 'mehmet@x.com' }),
            row({ issueKey: 'ORNEK-3', date: '2026-01-06', hours: 1, author: 'Zeynep Ak', authorEmail: 'zeynep@x.com' }),
        ];
        const me = 'ayse@x.com';
        const s = computeWrapped(all.filter(r => wrappedPersonKey(r) === me), { ...opts, allRows: all, personKey: me })!;
        expect(s.duet).toMatchObject({ name: 'Mehmet Kaya', sharedIssues: 2, sharedHours: 5 });
        expect(s.topFan).toMatchObject({ count: 1, example: { key: 'ORNEK-1', hours: 8 } });
        expect(s.teamSize).toBe(3);
        expect(s.topPercent).toBe(34);
    });

    it('ekibin alt yarısındaki kişiye sıra göstermez', () => {
        const all = [
            row({ issueKey: 'ORNEK-1', date: '2026-01-05', hours: 1 }),
            row({ issueKey: 'ORNEK-1', date: '2026-01-05', hours: 5, author: 'B', authorEmail: 'b@x.com' }),
            row({ issueKey: 'ORNEK-1', date: '2026-01-05', hours: 6, author: 'C', authorEmail: 'c@x.com' }),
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
        expect(topWords(['Test ve düzeltme ORNEK-12', 'düzeltme yapıldı', 'Toplantı ve test', 'tek'])).toEqual([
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
        const list = wrappedPeople([row({ issueKey: 'ORNEK-1', date: '2026-01-05', hours: 2, author: 'ayilmaz' }), row({ issueKey: 'ORNEK-1', date: '2026-01-06', hours: 1, author: 'Ali', authorEmail: undefined })], people);
        expect(list.map(p => [p.name, p.hours, p.person?.id])).toEqual([['Ali', 1, undefined], ['Ayşe Yılmaz', 2, 'a']]);
    });
});

describe('kayıt alışkanlıkları', () => {
    it('parça, tam 8 saat, dakika hassasiyeti ve notlar', () => {
        const h = analyzeHabits([
            row({ issueKey: 'ORNEK-1', date: '2026-03-02', hours: 8, comment: 'Kısa' }),
            row({ issueKey: 'ORNEK-1', date: '2026-03-03', hours: 2.2 }),
            row({ issueKey: 'ORNEK-2', date: '2026-03-03', hours: 3, comment: 'Daha uzun bir not' }),
            row({ issueKey: 'ORNEK-2', date: '2026-03-03', hours: 4.5 }),
        ]);
        expect(h.piecesPerDay).toBe(2);
        expect(h.singleEntryDayShare).toBe(0.5);
        expect(h.exactDayShare).toBe(0.5);
        expect(h.longDayShare).toBe(0.5);
        expect(h.minuteShare).toBe(0.25);
        expect(h.tasksPerDay).toBe(1.5);
        expect(h.commentRate).toBe(0.5);
        expect(h.longestComment).toMatchObject({ text: 'Daha uzun bir not', issueKey: 'ORNEK-2' });
    });

    it('giriş zamanı: aynı gün, Cuma toplu, ay sonu, gecikme ve önceden giriş', () => {
        const at = (day: string) => `${day}T17:00:00.000+03:00`;
        const t = analyzeTiming([
            row({ issueKey: 'ORNEK-1', date: '2026-03-02', hours: 8, created: at('2026-03-02') }), // aynı gün (Pzt)
            row({ issueKey: 'ORNEK-1', date: '2026-03-03', hours: 8, created: at('2026-03-06') }), // aynı haftanın Cuma'sı
            row({ issueKey: 'ORNEK-1', date: '2026-03-04', hours: 8, created: at('2026-03-06') }),
            row({ issueKey: 'ORNEK-1', date: '2026-03-09', hours: 8, created: at('2026-03-31') }), // ay sonu, 22 gün sonra
            row({ issueKey: 'ORNEK-1', date: '2026-03-11', hours: 8, created: at('2026-03-10') }), // bir gün önce
        ], 'Europe/Istanbul')!;
        expect(t.source).toBe('created');
        expect(t.sameDayShare).toBe(0.2);
        expect(t.fridayShare).toBe(0.4);
        expect(t.monthEndShare).toBe(0.2);
        expect(t.advanceShare).toBe(0.2);
        expect(t.medianLagDays).toBe(2);
        expect(t.favoriteEntryWeekday).toBe(1); // Salı ve Cuma ikişer: haftanın önceki günü
        expect(t.bulkRecord).toEqual({ day: '2026-03-06', count: 2 });
        expect(t.maxLag).toMatchObject({ days: 22, date: '2026-03-09', enteredOn: '2026-03-31' });
    });

    it('girildiği an bilinmiyorsa son düzenlemeyi kullanır, ikisi de yoksa hesaplamaz', () => {
        const rows = ['2026-03-02', '2026-03-03', '2026-03-04'].map(date => row({ issueKey: 'ORNEK-1', date, hours: 8, updated: `${date}T15:00:00.000Z` }));
        expect(analyzeTiming(rows, 'UTC')?.source).toBe('updated');
        expect(analyzeTiming(rows.map(r => ({ ...r, updated: undefined })), 'UTC')).toBeUndefined();
    });

    it('sessiz günler: ilk kayıttan dönem sonuna kayıtsız iş günleri', () => {
        // Pzt 2 Mart ve Cuma 6 Mart; dönem sonu Salı 10 Mart → boş: 3, 4, 5, 9, 10 Mart
        expect(analyzeSilence(['2026-03-02', '2026-03-06'], '2026-03-10')).toEqual({
            missingWorkdays: 5, workdays: 7, longestGap: { days: 3, start: '2026-03-03', end: '2026-03-05' },
        });
    });
});

describe('ekibe göre persona', () => {
    const at = (day: string) => `${day}T17:00:00.000+03:00`;
    const days = Array.from({ length: 20 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`).filter(d => ![1, 0, 6].includes(new Date(`${d}T00:00:00`).getDay()) || d === '2026-03-02');
    const person = (name: string, f: (date: string, i: number) => Partial<WrappedRow>[]) =>
        days.flatMap((date, i) => f(date, i).map(p => row({ issueKey: 'ORNEK-1', date, hours: 8, author: name, authorEmail: `${name}@x.com`, created: at(date), ...p })));

    it('herkesin ortak özelliği yerine kişiyi ayıran özellik seçilir ve personalar farklıdır', () => {
        const all = [
            // Herkes 08:00'de başlar, her gün tam 8 saat
            ...person('a', () => [{ started: undefined }]),
            ...person('b', date => [{ created: at(date.replace(/-\d\d$/, '-31')) }]),
            ...person('c', () => [{ hours: 2 }, { hours: 2, issueKey: 'ORNEK-2' }, { hours: 2, issueKey: 'ORNEK-3' }, { hours: 2, issueKey: 'ORNEK-4' }]),
            ...person('d', () => [{ comment: 'Uzun ve ayrıntılı bir çalışma notu: neler yapıldı, neden yapıldı ve sırada ne var.' }]),
        ];
        const team = assignPersonas(all, { year: 2026, timeZone: 'Europe/Istanbul', tasks });
        const ids = ['a', 'b', 'c', 'd'].map(k => team.get(`${k}@x.com`)!.persona.id);
        expect(new Set(ids).size).toBe(4);
        expect(ids[1]).toBe('archaeologist');
        expect(ids[2]).toBe('meticulous');
        expect(ids[3]).toBe('novelist');
        expect(ids).not.toContain('clockwork');
    });
});

describe('kısa not, katılım, doluluk ve ödüller', () => {
    it('üç kelimeden kısa notlar da "kısa" sayılır', () => {
        const h = analyzeHabits([
            row({ issueKey: 'ORNEK-1', date: '2026-03-02', hours: 8 }),
            row({ issueKey: 'ORNEK-1', date: '2026-03-03', hours: 8, comment: 'Test yapıldı' }),
            row({ issueKey: 'ORNEK-1', date: '2026-03-04', hours: 8, comment: 'Giriş ekranının hatası düzeltildi' }),
            row({ issueKey: 'ORNEK-1', date: '2026-03-05', hours: 8, comment: 'ORNEK-1 - ok' }),
        ]);
        expect(h.terseShare).toBe(0.75);
        expect(h.avgCommentWords).toBeCloseTo(7 / 3);
    });

    it('doluluk: kapasite AA ve izinle verilebilir; bir aydan kısa dönemde hesaplanmaz', () => {
        const days = ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06'];
        const rows = days.map(date => row({ issueKey: 'ORNEK-1', date, hours: 6 }));
        expect(analyzeUtilization(rows, '2026-03-02', '2026-03-06')).toBeUndefined();
        // Mart 2026: 21 iş günü (20 Mart bayram); 2 Mart izinli
        expect(analyzeUtilization(rows, '2026-03-01', '2026-03-31')!.months[0].capacity).toBe(20 * 8 + 4); // 19 Mart arife
        const u = analyzeUtilization(rows, '2026-03-01', '2026-03-31', day => (defaultCapacity(day) && !day.endsWith('-02') ? 8 : 0))!;
        expect(u.months).toHaveLength(1);
        expect(u.months[0].capacity).toBe(20 * 8);
        expect(u.ratio).toBeCloseTo(30 / 160);
        expect(u.aboveMonths).toBe(0);
    });

    it('ocaktan beri %80 üstü: Dinamo ve Kusursuz Yoklama; sonradan katılan Hızlı Başlangıç alır', () => {
        const workdays = (from: string, to: string) => {
            const out: string[] = [];
            for (const d = new Date(`${from}T00:00:00`); d <= new Date(`${to}T00:00:00`); d.setDate(d.getDate() + 1)) {
                const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                if (d.getDay() % 6 !== 0 && !['2026-01-01', '2026-03-20', '2026-04-23', '2026-05-01', '2026-05-19', '2026-05-27', '2026-05-28', '2026-05-29'].includes(day)) out.push(day);
            }
            return out;
        };
        const mk = (name: string, from: string, hours: number) => workdays(from, '2026-06-30').map(date => row({ issueKey: 'ORNEK-1', date, hours, author: name, authorEmail: `${name}@x.com` }));
        const all = [...mk('eski', '2026-01-02', 8), ...mk('yavas', '2026-01-02', 5), ...mk('yeni', '2026-04-01', 8)];
        const sum = (key: string) => computeWrapped(all.filter(r => r.authorEmail === key), { ...opts, allRows: all, personKey: key, today: '2026-06-30' })!;
        const eski = sum('eski@x.com'), yavas = sum('yavas@x.com'), yeni = sum('yeni@x.com');
        expect(eski.newcomer).toBeUndefined();
        expect(eski.utilization!.ratio).toBeGreaterThan(0.95);
        expect(eski.awards.map(a => a.id)).toEqual(expect.arrayContaining(['dinamo', 'attendance', 'marathon']));
        expect(yavas.awards.map(a => a.id)).not.toContain('dinamo');
        expect(yeni.newcomer).toMatchObject({ joined: '2026-04-01', months: 3, topPercent: 34 });
        expect(yeni.utilization!.from).toBe('2026-04-01');
        expect(yeni.awards.map(a => a.id)).toEqual(expect.arrayContaining(['dinamo', 'rookie']));
        expect(yeni.awards.find(a => a.id === 'rookie')!.reason).toMatch(/^Nisan ayında katıldın; 3 ayda/);
    });
});

describe('etiketler ve öncelik', () => {
    const lt = new Map<string, WrappedTaskInfo>([
        ['ORNEK-1', { projectId: 'p1', taskId: 't1', name: 'Giriş', labels: ['performans', 'RC1'], priority: 'High' }],
        ['ORNEK-2', { projectId: 'p1', taskId: 't2', name: 'Çökme', labels: ['acil', 'prod-hotfix'], priority: 'Blocker' }],
        ['ORNEK-3', { projectId: 'p1', taskId: 't3', name: 'Doküman', labels: ['dokuman'], priority: 'Low' }],
    ]);
    const o = { year: 2026, timeZone: 'Europe/Istanbul', tasks: lt };
    const all = [
        row({ issueKey: 'ORNEK-1', date: '2026-02-02', hours: 6 }),
        row({ issueKey: 'ORNEK-2', date: '2026-02-03', hours: 3 }),
        row({ issueKey: 'ORNEK-3', date: '2026-02-04', hours: 1 }),
        row({ issueKey: 'ORNEK-9', date: '2026-02-04', hours: 2 }), // projede yok: etiket ve öncelik dışı
        row({ issueKey: 'ORNEK-1', date: '2026-02-02', hours: 4, author: 'B', authorEmail: 'b@x.com' }),
        row({ issueKey: 'ORNEK-3', date: '2026-02-05', hours: 5, author: 'B', authorEmail: 'b@x.com' }),
    ];
    it('etiket saatleri, şampiyonluk ve öncelik dağılımı', () => {
        const s = computeWrapped(all.filter(r => r.authorEmail === 'ayse@x.com'), { ...o, allRows: all, personKey: 'ayse@x.com' })!;
        expect(s.labels[0]).toMatchObject({ name: 'performans', hours: 6, share: 0.5 });
        expect(s.labels.map(l => l.name)).toEqual(['performans', 'RC1', 'acil', 'prod-hotfix', 'dokuman']);
        expect(s.distinctLabels).toBe(5);
        expect(s.labelChampion.map(c => c.name)).toEqual(['performans', 'RC1']);
        expect(s.labelChampion[0]).toMatchObject({ hours: 6, runnerUp: 4 });
        expect(s.priorities.map(p => [p.name, p.hours, p.issues])).toEqual([['Blocker', 3, 1], ['High', 6, 1], ['Medium', 0, 0], ['Low', 1, 1]]);
        expect(s.highShare).toBeCloseTo(0.9);
    });
    it('acil etiketler İtfaiyeci, yüksek öncelik Kriz Masası, düşük öncelik Görünmez Kahraman personası adayıdır', () => {
        const fire = computeWrapped([row({ issueKey: 'ORNEK-2', date: '2026-02-03', hours: 8 }), row({ issueKey: 'ORNEK-2', date: '2026-02-04', hours: 8, comment: 'Prod çökmesi giderildi, kök neden analizi yapıldı' })], o)!;
        expect([fire.persona.id, ...fire.badges.map(b => b.id)]).toEqual(expect.arrayContaining(['firefighter', 'crisis']));
        expect(fire.persona.reason + fire.badges.map(b => b.reason).join()).toMatch(/1 blocker kaydına el attın/);
        const calm = computeWrapped([row({ issueKey: 'ORNEK-3', date: '2026-02-03', hours: 8 }), row({ issueKey: 'ORNEK-3', date: '2026-02-04', hours: 8, comment: 'Kullanıcı rehberi güncellendi ve ekran görüntüleri yenilendi' })], o)!;
        expect([calm.persona.id, ...calm.badges.map(b => b.id)]).toContain('unsung');
    });
});
