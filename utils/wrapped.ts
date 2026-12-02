import { Person } from '../types';
import { isWorkday, trHolidays } from './planning/workdays';
import { matchWorklogPerson } from './workforce';

/**
 * Wrapped: bir kişinin yıl boyunca Jira'ya girdiği çalışma kayıtlarından
 * (worklog) Spotify Wrapped tarzı yıl özeti. Saf hesap; veri çekme ve ekran
 * `components/modern/ModernWrapped.tsx` içindedir.
 */

export interface WrappedRow {
    issueKey: string;
    summary?: string;
    author: string;
    authorEmail?: string;
    accountId?: string;
    /** Çalışma günü (YYYY-AA-GG, seçili saat diliminde) */
    date: string;
    /** Jira "started" anı (ISO, ofsetli); saat dağılımı için */
    started?: string;
    hours: number;
    comment?: string;
    projectId?: string;
}

/** Jira anahtarına karşılık gelen uygulama görevi */
export interface WrappedTaskInfo {
    projectId: string;
    taskId: string;
    name: string;
    /** Türün gösterim adı (Hata, Görev, Sub-task …) */
    issueType?: string;
    components?: string[];
}

export interface WrappedIssue {
    key: string;
    title: string;
    hours: number;
    entries: number;
    /** Kişinin yılındaki payı (0–1) */
    share: number;
    first: string;
    last: string;
    projectId?: string;
}

export type WrappedPersonaId = 'night' | 'early' | 'bug' | 'focus' | 'explorer' | 'marathon' | 'weekend' | 'steady';

export interface WrappedPersona {
    id: WrappedPersonaId;
    title: string;
    emoji: string;
    reason: string;
}

export interface WrappedSummary {
    year: number;
    totalHours: number;
    entries: number;
    activeDays: number;
    distinctIssues: number;
    topIssues: WrappedIssue[];
    /** 12 ay, saat */
    byMonth: number[];
    peakMonth: number;
    /** Pazartesi = 0 … Pazar = 6 */
    byWeekday: number[];
    favoriteWeekday: number;
    peakDay: { date: string; hours: number; issues: number };
    /** 24 saatlik kayıt başlangıç dağılımı (kayıt sayısı); started yoksa boş */
    byHour: number[];
    peakHour?: number;
    earliest?: { time: string; date: string; issueKey: string };
    latest?: { time: string; date: string; issueKey: string };
    nightShare: number;
    earlyShare: number;
    /** Hafta sonu ve resmi tatilde kayıt girilen günler */
    offDays: { weekend: number; holiday: number; holidayDates: string[] };
    longestStreak: { days: number; start: string; end: string };
    longestEntry: { hours: number; issueKey: string; date: string };
    /** İlk ve son kaydın arası en uzun görev */
    loyal?: WrappedIssue & { spanDays: number; months: number };
    oneHitWonders: number;
    first: { date: string; issueKey: string; title: string };
    last: { date: string; issueKey: string; title: string };
    /** Kayıt türü (Jira issue type) → saat; azalan */
    genres: { name: string; hours: number; share: number }[];
    components: { name: string; hours: number }[];
    words: { word: string; count: number }[];
    duet?: { name: string; sharedIssues: number; sharedHours: number };
    topFan?: { count: number; example: { key: string; title: string; hours: number } };
    /** Ekipteki sıra (yalnız ilk yarıdaysa): "ilk %N" */
    topPercent?: number;
    teamSize: number;
    persona: WrappedPersona;
    badges: WrappedPersona[];
}

export const MONTHS_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const WEEKDAYS_TR = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

/** Kişi anahtarı (zaman çizelgesiyle aynı sıra: hesap kimliği, e-posta, ad) */
export const wrappedPersonKey = (row: Pick<WrappedRow, 'accountId' | 'authorEmail' | 'author'>): string =>
    row.accountId || row.authorEmail?.trim().toLowerCase() || `ad:${row.author.trim().toLocaleLowerCase('tr-TR')}`;

export interface WrappedPersonOption {
    key: string;
    name: string;
    person?: Person;
    hours: number;
}

/** Kayıtlarda görünen kişiler (ada göre) */
export const wrappedPeople = (rows: WrappedRow[], people: Person[]): WrappedPersonOption[] => {
    const map = new Map<string, WrappedPersonOption>();
    for (const row of rows) {
        const key = wrappedPersonKey(row);
        const hit = map.get(key) || { key, name: row.author || 'Eşlenmemiş', person: matchWorklogPerson(people, row.author, row.authorEmail), hours: 0 };
        hit.hours += row.hours;
        map.set(key, hit);
    }
    return [...map.values()].map(o => o.person ? { ...o, name: `${o.person.firstName} ${o.person.lastName}`.trim() || o.name } : o)
        .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
};

const parseDay = (day: string) => new Date(`${day}T00:00:00`);
const pad = (n: number) => String(n).padStart(2, '0');
const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayDiff = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
const argmax = (values: number[]) => values.reduce((best, v, i) => (v > values[best] ? i : best), 0);

const clockFormats = new Map<string, Intl.DateTimeFormat>();
/** "started" anının seçili saat dilimindeki saat:dakika'sı */
export const localClock = (started: string | undefined, timeZone: string): { hour: number; minute: number } | undefined => {
    if (!started) return undefined;
    const date = new Date(started);
    if (!Number.isFinite(date.getTime())) return undefined;
    let format = clockFormats.get(timeZone);
    if (!format) {
        format = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
        clockFormats.set(timeZone, format);
    }
    const parts = format.formatToParts(date);
    const hour = Number(parts.find(p => p.type === 'hour')?.value);
    const minute = Number(parts.find(p => p.type === 'minute')?.value);
    return Number.isFinite(hour) && Number.isFinite(minute) ? { hour: hour % 24, minute } : undefined;
};

/** Yorumlarda sayılmayan dolgu kelimeleri (Türkçe ve İngilizce) */
const STOP_WORDS = new Set([
    've', 'ile', 'için', 'icin', 'bir', 'bu', 'şu', 'su', 'da', 'de', 'ta', 'te', 'ki', 'mi', 'mı', 'mu', 'mü', 'ya', 'ama', 'fakat', 'gibi', 'olarak', 'olan',
    'daha', 'çok', 'cok', 'her', 'hem', 'ise', 'veya', 'yada', 'kadar', 'sonra', 'önce', 'once', 'göre', 'gore', 'üzerinde', 'uzerinde', 'ilgili', 'tüm', 'tum',
    'the', 'and', 'for', 'with', 'from', 'into', 'that', 'this', 'are', 'was', 'were', 'has', 'have', 'not', 'but', 'its', 'via', 'per',
]);

/** Yorumlardan en sık kelimeler (her kayıtta bir kez sayılır) */
export const topWords = (comments: string[], limit = 5): { word: string; count: number }[] => {
    const counts = new Map<string, number>();
    for (const comment of comments) {
        const words = new Set(comment.toLocaleLowerCase('tr-TR').replace(/\b[a-z]+-\d+\b/gi, ' ').split(/[^\p{L}]+/u)
            .filter(w => w.length >= 3 && !STOP_WORDS.has(w)));
        words.forEach(w => counts.set(w, (counts.get(w) || 0) + 1));
    }
    return [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).slice(0, limit).map(([word, count]) => ({ word, count }));
};

/** Ard arda kayıt girilen iş günleri (hafta sonu ve tatiller seriyi bozmaz) */
export const longestStreak = (days: Iterable<string>): { days: number; start: string; end: string } => {
    const set = new Set(days);
    const sorted = [...set].sort();
    if (!sorted.length) return { days: 0, start: '', end: '' };
    let best = { days: 0, start: '', end: '' };
    let run = 0, start = '', lastLogged = '';
    const end = parseDay(sorted[sorted.length - 1]);
    for (const d = parseDay(sorted[0]); d <= end; d.setDate(d.getDate() + 1)) {
        const day = toDay(d);
        if (set.has(day)) {
            if (!run) start = day;
            run++;
            lastLogged = day;
            if (run > best.days) best = { days: run, start, end: lastLogged };
        } else if (isWorkday(d)) run = 0;
    }
    return best;
};

/** Toplam saatin eğlenceli karşılıkları */
export const funEquivalents = (hours: number): string[] => {
    const fmt = (n: number) => Math.floor(n).toLocaleString('tr-TR');
    const out: string[] = [];
    if (hours >= 4.5) out.push(`${fmt(hours / 4.5)} kez Ankara–İstanbul hızlı tren yolculuğu`);
    if (hours >= 2) out.push(`${fmt(hours / 2)} uzun metraj film`);
    if (hours >= 1.75) out.push(`${fmt(hours / 1.75)} futbol maçı (uzatmasız)`);
    out.push(`${fmt(hours * 60 / 25)} pomodoro`);
    out.push(`${fmt(hours * 2)} bardak çay (yarım saatte bir)`);
    return out.slice(0, 3);
};

const PERSONAS: Record<WrappedPersonaId, Omit<WrappedPersona, 'reason'>> = {
    night: { id: 'night', title: 'Gece Yarısı Mimarı', emoji: '🦉' },
    early: { id: 'early', title: 'Şafak Sökücü', emoji: '🌅' },
    bug: { id: 'bug', title: 'Bug Avcısı', emoji: '🐞' },
    focus: { id: 'focus', title: 'Odak Ustası', emoji: '🎯' },
    explorer: { id: 'explorer', title: 'Çok Yönlü Gezgin', emoji: '🧭' },
    marathon: { id: 'marathon', title: 'Maratoncu', emoji: '🏃' },
    weekend: { id: 'weekend', title: 'Hafta Sonu Kahramanı', emoji: '🦸' },
    steady: { id: 'steady', title: 'İstikrar Abidesi', emoji: '🧱' },
};

const pct = (n: number) => `%${Math.round(n * 100)}`;
const BUG_TYPES = /^(bug|hata|defect)/i;

/** Yılın yönelme ekiyle yazımı: 2026'ya, 2025'e, 2030'a (okunuştaki son ünlüye göre) */
const DATIVE_ONES = ['', 'e', 'ye', 'e', 'e', 'e', 'ya', 'ye', 'e', 'a'];
const DATIVE_TENS = ['', 'a', 'ye', 'a', 'a', 'ye', 'a', 'e', 'e', 'a'];
export const yearDative = (year: number): string => {
    const ones = year % 10, tens = Math.floor(year / 10) % 10;
    const suffix = ones ? DATIVE_ONES[ones] : tens ? DATIVE_TENS[tens] : 'e'; // 2000 "bin", 2100 "yüz"
    return `${year}'${suffix}`;
};

interface Options {
    year: number;
    timeZone: string;
    tasks: Map<string, WrappedTaskInfo>;
    /** Karşılaştırmalar (düet, sıra, en büyük hayran) için ekibin tüm kayıtları */
    allRows?: WrappedRow[];
    personKey?: string;
}

/** Kişinin (ya da verilen tüm kayıtların) yıl özeti; kayıt yoksa null */
export const computeWrapped = (input: WrappedRow[], opts: Options): WrappedSummary | null => {
    const rows = input.filter(r => r.date.startsWith(`${opts.year}-`) && r.hours > 0).sort((a, b) => a.date.localeCompare(b.date) || (a.started || '').localeCompare(b.started || ''));
    if (!rows.length) return null;
    const titleOf = (key: string, fallback?: string) => opts.tasks.get(key.toUpperCase())?.name || fallback || key;
    const totalHours = rows.reduce((n, r) => n + r.hours, 0);

    // Görevler
    const issues = new Map<string, WrappedIssue>();
    for (const r of rows) {
        const key = r.issueKey.toUpperCase();
        const hit = issues.get(key) || { key, title: titleOf(key, r.summary), hours: 0, entries: 0, share: 0, first: r.date, last: r.date, projectId: opts.tasks.get(key)?.projectId || r.projectId };
        hit.hours += r.hours;
        hit.entries++;
        hit.last = r.date;
        issues.set(key, hit);
    }
    issues.forEach(i => { i.share = i.hours / totalHours; });
    const ranked = [...issues.values()].sort((a, b) => b.hours - a.hours || a.key.localeCompare(b.key, 'tr', { numeric: true }));

    // Takvim
    const byMonth = Array(12).fill(0);
    const byWeekday = Array(7).fill(0);
    const byDay = new Map<string, { hours: number; issues: Set<string> }>();
    for (const r of rows) {
        const d = parseDay(r.date);
        byMonth[d.getMonth()] += r.hours;
        byWeekday[(d.getDay() + 6) % 7] += r.hours;
        const day = byDay.get(r.date) || { hours: 0, issues: new Set<string>() };
        day.hours += r.hours;
        day.issues.add(r.issueKey);
        byDay.set(r.date, day);
    }
    const [peakDate, peak] = [...byDay].sort((a, b) => b[1].hours - a[1].hours || a[0].localeCompare(b[0]))[0];

    // Saat dağılımı
    const byHour = Array(24).fill(0);
    let clocked = 0, night = 0, early = 0;
    let earliest: WrappedSummary['earliest'], latest: WrappedSummary['latest'];
    let earliestMin = Infinity, latestMin = -Infinity;
    for (const r of rows) {
        const c = localClock(r.started, opts.timeZone);
        if (!c) continue;
        clocked++;
        byHour[c.hour]++;
        if (c.hour >= 19 || c.hour < 5) night++;
        if (c.hour >= 5 && c.hour < 9) early++;
        // Gece yarısından sonraki (05:00'e kadar) kayıtlar "en geç" sayılır
        const minutes = c.hour * 60 + c.minute;
        const lateness = c.hour < 5 ? minutes + 24 * 60 : minutes;
        const time = `${pad(c.hour)}:${pad(c.minute)}`;
        if (c.hour >= 5 && minutes < earliestMin) { earliestMin = minutes; earliest = { time, date: r.date, issueKey: r.issueKey }; }
        if (lateness > latestMin) { latestMin = lateness; latest = { time, date: r.date, issueKey: r.issueKey }; }
    }

    // Hafta sonu ve tatil
    const holidays = trHolidays(opts.year);
    let weekend = 0;
    const holidayDates: string[] = [];
    for (const day of byDay.keys()) {
        const dow = parseDay(day).getDay();
        if (holidays.has(day) && dow !== 0 && dow !== 6) holidayDates.push(day);
        else if (dow === 0 || dow === 6) weekend++;
    }

    const longest = rows.reduce((best, r) => (r.hours > best.hours ? r : best), rows[0]);
    const loyalBase = [...issues.values()].filter(i => i.first !== i.last).sort((a, b) => dayDiff(b.first, b.last) - dayDiff(a.first, a.last) || b.hours - a.hours)[0];
    const loyal = loyalBase && {
        ...loyalBase,
        spanDays: dayDiff(loyalBase.first, loyalBase.last),
        months: new Set(rows.filter(r => r.issueKey.toUpperCase() === loyalBase.key).map(r => r.date.slice(0, 7))).size,
    };

    // Türler ve bileşenler (uygulamadaki görev bilgisinden)
    const genreMap = new Map<string, number>();
    const compMap = new Map<string, number>();
    for (const r of rows) {
        const task = opts.tasks.get(r.issueKey.toUpperCase());
        const genre = task?.issueType || 'Diğer';
        genreMap.set(genre, (genreMap.get(genre) || 0) + r.hours);
        task?.components?.forEach(c => compMap.set(c, (compMap.get(c) || 0) + r.hours));
    }
    const genres = [...genreMap].map(([name, hours]) => ({ name, hours, share: hours / totalHours })).sort((a, b) => b.hours - a.hours);
    const components = [...compMap].map(([name, hours]) => ({ name, hours })).sort((a, b) => b.hours - a.hours).slice(0, 3);

    // Ekiple karşılaştırma
    let duet: WrappedSummary['duet'], topFan: WrappedSummary['topFan'], topPercent: number | undefined, teamSize = 1;
    if (opts.allRows && opts.personKey) {
        const yearRows = opts.allRows.filter(r => r.date.startsWith(`${opts.year}-`) && r.hours > 0);
        const perPerson = new Map<string, { name: string; hours: number; issues: Map<string, number> }>();
        for (const r of yearRows) {
            const key = wrappedPersonKey(r);
            const p = perPerson.get(key) || { name: r.author, hours: 0, issues: new Map<string, number>() };
            p.hours += r.hours;
            const issue = r.issueKey.toUpperCase();
            p.issues.set(issue, (p.issues.get(issue) || 0) + r.hours);
            perPerson.set(key, p);
        }
        teamSize = perPerson.size;
        const me = perPerson.get(opts.personKey);
        if (me) {
            const others = [...perPerson].filter(([k]) => k !== opts.personKey);
            const duets = others.map(([, p]) => {
                let sharedIssues = 0, sharedHours = 0;
                p.issues.forEach((h, issue) => {
                    const mine = me.issues.get(issue);
                    if (mine) { sharedIssues++; sharedHours += Math.min(mine, h); }
                });
                return { name: p.name, sharedIssues, sharedHours };
            }).filter(d => d.sharedIssues > 0).sort((a, b) => b.sharedHours - a.sharedHours || b.sharedIssues - a.sharedIssues);
            duet = duets[0];
            const fanOf = [...me.issues].filter(([issue, h]) => {
                const rivals = others.map(([, p]) => p.issues.get(issue) || 0).filter(x => x > 0);
                return rivals.length > 0 && rivals.every(x => h > x);
            }).sort((a, b) => b[1] - a[1]);
            if (fanOf.length) topFan = { count: fanOf.length, example: { key: fanOf[0][0], title: titleOf(fanOf[0][0], issues.get(fanOf[0][0])?.title), hours: fanOf[0][1] } };
            if (teamSize >= 3) {
                const rank = [...perPerson.values()].filter(p => p.hours > me.hours).length + 1;
                const percent = Math.max(1, Math.ceil(rank / teamSize * 100));
                if (percent <= 50) topPercent = percent;
            }
        }
    }

    const nightShare = clocked ? night / clocked : 0;
    const earlyShare = clocked ? early / clocked : 0;
    const streak = longestStreak(byDay.keys());
    const bugShare = genres.filter(g => BUG_TYPES.test(g.name)).reduce((n, g) => n + g.share, 0);

    // Persona: eşleşen ilk özellik; diğer eşleşenler rozet
    const traits: WrappedPersona[] = [];
    const add = (id: WrappedPersonaId, reason: string) => traits.push({ ...PERSONAS[id], reason });
    if (clocked >= 5 && nightShare >= 0.2) add('night', `Kayıtlarının ${pct(nightShare)} kadarı akşam 19:00'dan sonra başlıyor.`);
    if (clocked >= 5 && earlyShare >= 0.35) add('early', `Kayıtlarının ${pct(earlyShare)} kadarı sabah 09:00'dan önce başlıyor.`);
    if (bugShare >= 0.35) add('bug', `Zamanının ${pct(bugShare)} kadarı hata kayıtlarında geçti.`);
    if (ranked[0].share >= 0.3 && issues.size >= 2) add('focus', `Yılının ${pct(ranked[0].share)} kadarı tek bir göreve gitti: ${ranked[0].key}.`);
    if (issues.size >= 30) add('explorer', `${issues.size} farklı göreve dokundun.`);
    if (streak.days >= 20) add('marathon', `${streak.days} iş günü hiç ara vermeden kayıt girdin.`);
    if (weekend + holidayDates.length >= 4) add('weekend', `${weekend + holidayDates.length} hafta sonu ya da tatil gününde çalıştın.`);
    if (!traits.length) add('steady', `${byDay.size} gün boyunca düzenli, sessiz ve derinden.`);

    const firstRow = rows[0], lastRow = rows[rows.length - 1];
    return {
        year: opts.year,
        totalHours,
        entries: rows.length,
        activeDays: byDay.size,
        distinctIssues: issues.size,
        topIssues: ranked.slice(0, 5),
        byMonth,
        peakMonth: argmax(byMonth),
        byWeekday,
        favoriteWeekday: argmax(byWeekday),
        peakDay: { date: peakDate, hours: peak.hours, issues: peak.issues.size },
        byHour: clocked ? byHour : [],
        peakHour: clocked ? argmax(byHour) : undefined,
        earliest,
        latest,
        nightShare,
        earlyShare,
        offDays: { weekend, holiday: holidayDates.length, holidayDates: holidayDates.sort() },
        longestStreak: streak,
        longestEntry: { hours: longest.hours, issueKey: longest.issueKey.toUpperCase(), date: longest.date },
        loyal,
        oneHitWonders: [...issues.values()].filter(i => i.entries === 1).length,
        first: { date: firstRow.date, issueKey: firstRow.issueKey.toUpperCase(), title: titleOf(firstRow.issueKey, firstRow.summary) },
        last: { date: lastRow.date, issueKey: lastRow.issueKey.toUpperCase(), title: titleOf(lastRow.issueKey, lastRow.summary) },
        genres,
        components,
        words: topWords(rows.flatMap(r => r.comment ? [r.comment] : [])),
        duet,
        topFan,
        topPercent,
        teamSize,
        persona: traits[0],
        badges: traits.slice(1, 4),
    };
};
