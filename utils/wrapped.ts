import { Person } from '../types';
import { isHalfDay, isWorkday, trHolidays } from './planning/workdays';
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
    /** Kaydın Jira'ya girildiği an (ISO); yoksa son düzenleme (updated) kullanılır */
    created?: string;
    updated?: string;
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
    /** Jira etiketleri */
    labels?: string[];
    /** Öncelik (Jira'dan eşitlenen) */
    priority?: WrappedPriority;
}

export type WrappedPriority = 'Blocker' | 'High' | 'Medium' | 'Low';
export const PRIORITY_ORDER: WrappedPriority[] = ['Blocker', 'High', 'Medium', 'Low'];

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

export type WrappedPersonaId =
    | 'firefighter' | 'collector' | 'crisis' | 'unsung'
    | 'live' | 'archaeologist' | 'fridayBatch' | 'monthEnd' | 'oracle'
    | 'meticulous' | 'oneStroke' | 'clockwork' | 'extraMile' | 'precise' | 'novelist' | 'silent' | 'ghost' | 'multitask'
    | 'night' | 'early' | 'bug' | 'focus' | 'explorer' | 'weekend' | 'steady';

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
    /** Etiket → saat (kayıt birden çok etiket taşıyabilir; pay toplamı %100'ü aşabilir); azalan */
    labels: { name: string; hours: number; share: number }[];
    /** Farklı etiket sayısı */
    distinctLabels: number;
    /** Önceliğe göre saat (görevi projede olan kayıtlar; sabit sıra: Blocker, High, Medium, Low) */
    priorities: { name: WrappedPriority; hours: number; share: number; issues: number }[];
    /** Blocker + High payı (önceliği bilinen saat içinde) */
    highShare: number;
    /** Ekipte en çok emeği bu kişinin verdiği etiketler (en az iki kişinin çalıştığı) */
    labelChampion: { name: string; hours: number; runnerUp: number }[];
    components: { name: string; hours: number }[];
    words: { word: string; count: number }[];
    duet?: { name: string; sharedIssues: number; sharedHours: number };
    topFan?: { count: number; example: { key: string; title: string; hours: number } };
    /** Ekipteki sıra (yalnız ilk yarıdaysa): "ilk %N" */
    topPercent?: number;
    teamSize: number;
    persona: WrappedPersona;
    badges: WrappedPersona[];
    habits: WrappedHabits;
    /** Kayıtların ne zaman girildiği (created / updated varsa) */
    timing?: WrappedTiming;
    silence: WrappedSilence;
    /** Kapasite kullanımı (Jira saati / kapasite), ocaktan ya da katılımdan bu yana */
    utilization?: WrappedUtilization;
    /** Ekibe yıl içinde sonradan katıldıysa */
    newcomer?: WrappedNewcomer;
    /** Eşiği geçen herkesin alabildiği ödüller (persona ayırt eder, ödül paylaşılır) */
    awards: WrappedAward[];
}

export interface WrappedUtilization {
    from: string;
    /** Ağırlıklı ortalama: toplam saat / toplam kapasite */
    ratio: number;
    months: { month: number; hours: number; capacity: number; ratio: number }[];
    /** %80'i geçen ay sayısı */
    aboveMonths: number;
}

export interface WrappedNewcomer {
    joined: string;
    months: number;
    hours: number;
    issues: number;
    /** Katılımdan bu yana iş günü başına saat */
    perWorkday: number;
    /** Bu orana göre ekipteki sıra (yalnız ilk yarıdaysa) */
    topPercent?: number;
}

export type WrappedAwardId = 'dinamo' | 'rookie' | 'attendance' | 'marathon';
export interface WrappedAward { id: WrappedAwardId; title: string; emoji: string; reason: string }

/** Dinamo eşiği (kapasite kullanımı) */
export const DINAMO_RATIO = 0.8;
/** Ekibin ilk kaydından bu kadar gün sonra başlayan "sonradan katılan" sayılır */
const NEWCOMER_DAYS = 45;

/** Kayıt girme stili */
export interface WrappedHabits {
    /** Kayıt girilen gün başına ortalama kayıt (parça) */
    piecesPerDay: number;
    /** Tek kayıtla kapatılan günlerin payı */
    singleEntryDayShare: number;
    avgEntryHours: number;
    /** İş günlerinde toplamı tam 8 saat olan günlerin payı */
    exactDayShare: number;
    /** 9 saati aşan günlerin payı */
    longDayShare: number;
    /** Yarım saate yuvarlanmamış kayıtların payı */
    minuteShare: number;
    tasksPerDay: number;
    commentRate: number;
    avgCommentLength: number;
    /** Notsuz ya da üç kelimeden kısa notlu kayıtların payı */
    terseShare: number;
    /** Notlu kayıtlarda ortalama kelime */
    avgCommentWords: number;
    longestComment?: { text: string; issueKey: string; date: string };
}

export interface WrappedTiming {
    /** created yoksa updated (düzenleme gecikmeyi büyütebilir) */
    source: 'created' | 'updated';
    sameDayShare: number;
    /** İşten önce girilen kayıtların payı */
    advanceShare: number;
    medianLagDays: number;
    /** Hafta içindeki işi Cuma (ya da hafta sonu) toplu girme payı */
    fridayShare: number;
    /** Ay kapanışında (26'sından ayın 3'üne) en az bir hafta geriden girilen kayıtların payı */
    monthEndShare: number;
    favoriteEntryWeekday: number;
    favoriteEntryWeekdayShare: number;
    bulkRecord: { day: string; count: number };
    maxLag?: { days: number; issueKey: string; date: string; enteredOn: string };
}

export interface WrappedSilence {
    /** İlk kayıttan bugüne (ya da yıl sonuna) kayıt girilmeyen iş günü */
    missingWorkdays: number;
    workdays: number;
    longestGap?: { days: number; start: string; end: string };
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
    live: { id: 'live', title: 'Canlı Yayın', emoji: '📡' },
    archaeologist: { id: 'archaeologist', title: 'Arkeolog', emoji: '🏺' },
    fridayBatch: { id: 'fridayBatch', title: 'Cuma Toplayıcısı', emoji: '🧺' },
    monthEnd: { id: 'monthEnd', title: 'Ay Sonu Koşucusu', emoji: '🏁' },
    oracle: { id: 'oracle', title: 'Kâhin', emoji: '🔮' },
    meticulous: { id: 'meticulous', title: 'Titiz Kâtip', emoji: '✍️' },
    oneStroke: { id: 'oneStroke', title: 'Tek Kalem Ustası', emoji: '🖊️' },
    clockwork: { id: 'clockwork', title: 'İsviçre Saati', emoji: '⏱️' },
    extraMile: { id: 'extraMile', title: 'Fazla Mesai Kahramanı', emoji: '🚀' },
    precise: { id: 'precise', title: 'Dakika Avcısı', emoji: '🔬' },
    novelist: { id: 'novelist', title: 'Romancı', emoji: '📚' },
    silent: { id: 'silent', title: 'Sessiz Sinema', emoji: '🤐' },
    ghost: { id: 'ghost', title: 'Gizemli Kayıp', emoji: '👻' },
    multitask: { id: 'multitask', title: 'Çok Kulvarlı', emoji: '🛣️' },
    night: { id: 'night', title: 'Gece Yarısı Mimarı', emoji: '🦉' },
    early: { id: 'early', title: 'Şafak Sökücü', emoji: '🌅' },
    bug: { id: 'bug', title: 'Bug Avcısı', emoji: '🐞' },
    focus: { id: 'focus', title: 'Odak Ustası', emoji: '🎯' },
    explorer: { id: 'explorer', title: 'Çok Yönlü Gezgin', emoji: '🧭' },
    weekend: { id: 'weekend', title: 'Hafta Sonu Kahramanı', emoji: '🦸' },
    steady: { id: 'steady', title: 'İstikrar Abidesi', emoji: '🧱' },
    firefighter: { id: 'firefighter', title: 'İtfaiyeci', emoji: '🧯' },
    collector: { id: 'collector', title: 'Etiket Koleksiyoncusu', emoji: '🏷️' },
    crisis: { id: 'crisis', title: 'Kriz Masası', emoji: '🚨' },
    unsung: { id: 'unsung', title: 'Görünmez Kahraman', emoji: '🦺' },
};
/** Acil iş etiketleri (İtfaiyeci) */
export const URGENT_LABELS = /acil|urgent|hot-?fix|kritik|critical|blocker|prod|incident|olay|yangın|yangin/i;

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
    /** Karşılaştırmalar (düet, sıra, en büyük hayran, ekibe göre persona) için ekibin tüm kayıtları */
    allRows?: WrappedRow[];
    personKey?: string;
    /** Sessiz günler için dönem sonu (YYYY-AA-GG); yoksa son kayıt günü */
    today?: string;
    /** Kişinin o günkü kapasitesi (saat; AA, izin, yarım gün); yoksa iş günü 8 saat */
    capacity?: (day: string) => number;
}

/** Varsayılan günlük kapasite: iş günü 8, arife 4 saat */
export const defaultCapacity = (day: string): number => {
    const d = parseDay(day);
    return isWorkday(d) ? (isHalfDay(d) ? 4 : 8) : 0;
};

const workdaysBetween = (from: string, to: string) => {
    let n = 0;
    for (const d = parseDay(from); toDay(d) <= to; d.setDate(d.getDate() + 1)) if (isWorkday(d)) n++;
    return n;
};

/** Dönemdeki aylık kapasite kullanımı */
export const analyzeUtilization = (rows: WrappedRow[], from: string, to: string, capacity: (day: string) => number = defaultCapacity): WrappedUtilization | undefined => {
    if (!from || to < from) return undefined;
    const months = new Map<number, { hours: number; capacity: number }>();
    for (const d = parseDay(from); toDay(d) <= to; d.setDate(d.getDate() + 1)) {
        const m = months.get(d.getMonth()) || { hours: 0, capacity: 0 };
        m.capacity += capacity(toDay(d));
        months.set(d.getMonth(), m);
    }
    rows.forEach(r => { const m = months.get(parseDay(r.date).getMonth()); if (m && r.date >= from && r.date <= to) m.hours += r.hours; });
    const list = [...months].filter(([, m]) => m.capacity > 0).map(([month, m]) => ({ month, ...m, ratio: m.hours / m.capacity }));
    const capacityTotal = list.reduce((n, m) => n + m.capacity, 0);
    if (capacityTotal < 8 * 20) return undefined; // bir aydan kısa dönem anlamlı değil
    return { from, ratio: list.reduce((n, m) => n + m.hours, 0) / capacityTotal, months: list, aboveMonths: list.filter(m => m.ratio >= DINAMO_RATIO).length };
};

const dayFormats = new Map<string, Intl.DateTimeFormat>();
const localDay = (iso: string, timeZone: string): string | undefined => {
    const date = new Date(iso);
    if (!Number.isFinite(date.getTime())) return undefined;
    let format = dayFormats.get(timeZone);
    if (!format) {
        format = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
        dayFormats.set(timeZone, format);
    }
    return format.format(date);
};
const median = (values: number[]) => {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
/** Pazartesi = 0 … Pazar = 6 */
const weekdayOf = (day: string) => (parseDay(day).getDay() + 6) % 7;
const fmt1 = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 });

/** Bundan az kelimeli not "kısa" sayılır */
export const TERSE_WORDS = 3;

/** Kayıt girme stili: parça sayısı, gün toplamları, yuvarlama, notlar */
export const analyzeHabits = (rows: WrappedRow[]): WrappedHabits => {
    const days = new Map<string, { hours: number; entries: number; issues: Set<string> }>();
    for (const r of rows) {
        const d = days.get(r.date) || { hours: 0, entries: 0, issues: new Set<string>() };
        d.hours += r.hours;
        d.entries++;
        d.issues.add(r.issueKey.toUpperCase());
        days.set(r.date, d);
    }
    const all = [...days.values()];
    const workdayTotals = [...days].filter(([day]) => isWorkday(parseDay(day))).map(([, d]) => d.hours);
    const commented = rows.filter(r => r.comment?.trim());
    const words = (text: string) => text.trim().split(/\s+/).filter(w => /\p{L}/u.test(w) && !/^[a-z]+-\d+$/i.test(w)).length; // Jira anahtarı kelime değil
    const longest = commented.reduce<WrappedRow | undefined>((best, r) => (!best || r.comment!.trim().length > best.comment!.trim().length ? r : best), undefined);
    const text = longest?.comment?.trim().replace(/\s+/g, ' ');
    return {
        piecesPerDay: rows.length / (all.length || 1),
        singleEntryDayShare: all.filter(d => d.entries === 1).length / (all.length || 1),
        avgEntryHours: rows.reduce((n, r) => n + r.hours, 0) / (rows.length || 1),
        exactDayShare: workdayTotals.filter(h => Math.abs(h - 8) < 0.01).length / (workdayTotals.length || 1),
        longDayShare: all.filter(d => d.hours > 9).length / (all.length || 1),
        minuteShare: rows.filter(r => Math.round(r.hours * 60) % 30 !== 0).length / (rows.length || 1),
        tasksPerDay: all.reduce((n, d) => n + d.issues.size, 0) / (all.length || 1),
        commentRate: commented.length / (rows.length || 1),
        avgCommentLength: commented.reduce((n, r) => n + r.comment!.trim().length, 0) / (commented.length || 1),
        terseShare: rows.filter(r => words(r.comment || '') < TERSE_WORDS).length / (rows.length || 1),
        avgCommentWords: commented.reduce((n, r) => n + words(r.comment!), 0) / (commented.length || 1),
        longestComment: longest && text ? { text: text.length > 160 ? `${text.slice(0, 157)}…` : text, issueKey: longest.issueKey.toUpperCase(), date: longest.date } : undefined,
    };
};

/** Kayıtların girildiği an: aynı gün mü, toplu mu, gecikmeli mi (girildiği an bilinen kayıtların en az yarısıyla) */
export const analyzeTiming = (rows: WrappedRow[], timeZone: string): WrappedTiming | undefined => {
    const source: WrappedTiming['source'] = rows.some(r => r.created) ? 'created' : 'updated';
    const known = rows.flatMap(r => {
        const at = source === 'created' ? r.created : r.updated;
        const day = at && localDay(at, timeZone);
        return day ? [{ row: r, day, lag: dayDiff(r.date, day) }] : [];
    });
    if (known.length < Math.max(3, rows.length / 2)) return undefined;
    const n = known.length;
    const isoWeekStart = (day: string) => { const d = parseDay(day); d.setDate(d.getDate() - weekdayOf(day)); return toDay(d); };
    const friday = known.filter(k => k.lag >= 1 && weekdayOf(k.day) >= 4 && isoWeekStart(k.day) === isoWeekStart(k.row.date)).length;
    const monthEnd = known.filter(k => { const dom = Number(k.day.slice(8)); return k.lag >= 7 && (dom >= 26 || dom <= 3); }).length;
    const byWeekday = Array(7).fill(0);
    const byDay = new Map<string, number>();
    known.forEach(k => { byWeekday[weekdayOf(k.day)]++; byDay.set(k.day, (byDay.get(k.day) || 0) + 1); });
    const [bulkDay, bulkCount] = [...byDay].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    const worst = known.reduce((best, k) => (k.lag > best.lag ? k : best), known[0]);
    const fav = argmax(byWeekday);
    return {
        source,
        sameDayShare: known.filter(k => k.lag === 0).length / n,
        advanceShare: known.filter(k => k.lag < 0).length / n,
        medianLagDays: median(known.map(k => Math.max(0, k.lag))),
        fridayShare: friday / n,
        monthEndShare: monthEnd / n,
        favoriteEntryWeekday: fav,
        favoriteEntryWeekdayShare: byWeekday[fav] / n,
        bulkRecord: { day: bulkDay, count: bulkCount },
        maxLag: worst.lag >= 2 ? { days: worst.lag, issueKey: worst.row.issueKey.toUpperCase(), date: worst.row.date, enteredOn: worst.day } : undefined,
    };
};

/** İlk kayıttan dönem sonuna kadar kayıt girilmeyen iş günleri */
export const analyzeSilence = (days: Iterable<string>, end?: string): WrappedSilence => {
    const set = new Set(days);
    const sorted = [...set].sort();
    if (!sorted.length) return { missingWorkdays: 0, workdays: 0 };
    const last = end && end > sorted[sorted.length - 1] ? end : sorted[sorted.length - 1];
    let missing = 0, workdays = 0, run = 0, runStart = '';
    let gap: WrappedSilence['longestGap'];
    for (const d = parseDay(sorted[0]); toDay(d) <= last; d.setDate(d.getDate() + 1)) {
        const day = toDay(d);
        if (!isWorkday(d)) continue;
        workdays++;
        if (set.has(day)) { run = 0; continue; }
        missing++;
        if (!run) runStart = day;
        run++;
        if (!gap || run > gap.days) gap = { days: run, start: runStart, end: day };
    }
    return { missingWorkdays: missing, workdays, longestGap: gap };
};

/** Persona adayı: değer (büyük = belirgin), alt eşik ve gerekçe */
interface TraitCandidate { id: WrappedPersonaId; value: number; floor: number; reason: string }

interface TraitInput {
    habits: WrappedHabits;
    timing?: WrappedTiming;
    silence: WrappedSilence;
    nightShare: number;
    earlyShare: number;
    clocked: number;
    bugShare: number;
    topShare: number;
    topKey: string;
    distinctIssues: number;
    offDays: number;
    urgentShare: number;
    /** Önceliği bilinen saat içinde Blocker + High ve Low payı */
    highShare: number;
    lowShare: number;
    blockers: number;
    distinctLabels: number;
    topUrgentLabel?: string;
}

const traitCandidates = (t: TraitInput): TraitCandidate[] => {
    const h = t.habits, out: TraitCandidate[] = [];
    const add = (id: WrappedPersonaId, value: number, floor: number, reason: string) => { if (Number.isFinite(value)) out.push({ id, value, floor, reason }); };
    if (t.timing) {
        const g = t.timing;
        add('live', g.sameDayShare, 0.6, `Kayıtlarının ${pct(g.sameDayShare)} kadarını işi yaptığın gün girdin. Jira seni hiç beklemedi.`);
        add('archaeologist', g.medianLagDays, 3, `Kayıtlarını genelde ${fmt1(g.medianLagDays)} gün sonra giriyorsun${g.maxLag ? `; en eskisini ${g.maxLag.days} gün sonra kazıp çıkardın` : ''}.`);
        add('fridayBatch', g.fridayShare, 0.3, `Kayıtlarının ${pct(g.fridayShare)} kadarını haftanın sonunda, toplu halde girdin.`);
        add('monthEnd', g.monthEndShare, 0.25, `Kayıtlarının ${pct(g.monthEndShare)} kadarı ay kapanışında, geriye dönük girildi.`);
        add('oracle', g.advanceShare, 0.08, `Kayıtlarının ${pct(g.advanceShare)} kadarını iş yapılmadan önce girdin. Geleceği görüyorsun.`);
    }
    add('meticulous', h.piecesPerDay, 2.5, `Günde ortalama ${fmt1(h.piecesPerDay)} parça kayıt. Her yarım saatin hesabı var.`);
    add('oneStroke', h.singleEntryDayShare, 0.6, `Günlerinin ${pct(h.singleEntryDayShare)} kadarını tek kayıtla kapattın. Az laf, çok iş.`);
    add('clockwork', h.exactDayShare, 0.6, `İş günlerinin ${pct(h.exactDayShare)} kadarı tam 8,0 saat. Ne bir dakika fazla ne eksik.`);
    add('extraMile', h.longDayShare, 0.1, `Günlerinin ${pct(h.longDayShare)} kadarında 9 saati aştın.`);
    add('precise', h.minuteShare, 0.25, `Kayıtlarının ${pct(h.minuteShare)} kadarı yarım saate yuvarlanmamış; dakikası dakikasına.`);
    if (h.commentRate >= 0.5) add('novelist', h.avgCommentLength, 60, `Notların ortalama ${Math.round(h.avgCommentLength)} karakter. Jira'nın gizli yazarı.`);
    add('silent', h.terseShare, 0.7, `Kayıtlarının ${pct(h.terseShare)} kadarı notsuz ya da ${TERSE_WORDS} kelimeden kısa. Az söz, çok iş.`);
    if (t.silence.workdays >= 20) add('ghost', t.silence.missingWorkdays / t.silence.workdays, 0.1, `${t.silence.missingWorkdays} iş günü Jira'ya hiç uğramadın. İzin mi, gizli görev mi?`);
    add('multitask', h.tasksPerDay, 2.5, `Günde ortalama ${fmt1(h.tasksPerDay)} farklı görev arasında mekik dokudun.`);
    if (t.clocked >= 5) {
        add('night', t.nightShare, 0.2, `Kayıtlarının ${pct(t.nightShare)} kadarı akşam 19:00'dan sonra başlıyor.`);
        add('early', t.earlyShare, 0.35, `Kayıtlarının ${pct(t.earlyShare)} kadarı sabah 08:00'den önce başlıyor.`);
    }
    add('bug', t.bugShare, 0.35, `Zamanının ${pct(t.bugShare)} kadarı hata kayıtlarında geçti.`);
    if (t.distinctIssues >= 2) add('focus', t.topShare, 0.3, `Yılının ${pct(t.topShare)} kadarı tek bir göreve gitti: ${t.topKey}.`);
    add('explorer', t.distinctIssues, 30, `${t.distinctIssues} farklı göreve dokundun.`);
    add('firefighter', t.urgentShare, 0.15, `Zamanının ${pct(t.urgentShare)} kadarı acil etiketli işlerde geçti${t.topUrgentLabel ? ` (en çok «${t.topUrgentLabel}»)` : ''}. Yangın nerede, sen orada.`);
    add('crisis', t.highShare, 0.4, `Zamanının ${pct(t.highShare)} kadarı Blocker ve High öncelikli işlerde geçti${t.blockers ? `; ${t.blockers} blocker kaydına el attın` : ''}.`);
    add('unsung', t.lowShare, 0.3, `Zamanının ${pct(t.lowShare)} kadarı düşük öncelikli işlerde: kimsenin görmediği ama herkesin ihtiyaç duyduğu işler.`);
    add('collector', t.distinctLabels, 8, `${t.distinctLabels} farklı etikete dokundun. Koleksiyon tamam mı?`);
    add('weekend', t.offDays, 4, `${t.offDays} hafta sonu ya da tatil gününde çalıştın.`);
    return out;
};

const persona = (c: TraitCandidate, note = ''): WrappedPersona => ({ ...PERSONAS[c.id], reason: c.reason + note });
const steady = (days: number): WrappedPersona => ({ ...PERSONAS.steady, reason: `${days} gün boyunca düzenli, sessiz ve derinden.` });

/** Tek kişi: eşiği en çok aşan özellik persona, sonraki üçü rozet */
const soloPersona = (candidates: TraitCandidate[], activeDays: number): { persona: WrappedPersona; badges: WrappedPersona[] } => {
    const eligible = candidates.filter(c => c.value >= c.floor).sort((a, b) => b.value / b.floor - a.value / a.floor);
    return { persona: eligible[0] ? persona(eligible[0]) : steady(activeDays), badges: eligible.slice(1, 4).map(c => persona(c)) };
};

/** Kişinin persona girdileri (computeWrapped ile aynı hesap) */
const traitInput = (rows: WrappedRow[], opts: Options): { input: TraitInput; activeDays: number } => {
    const total = rows.reduce((n, r) => n + r.hours, 0) || 1;
    const issues = new Map<string, number>();
    const days = new Set<string>();
    let clocked = 0, night = 0, early = 0, bug = 0, urgent = 0, high = 0, low = 0, prioritized = 0;
    const blockers = new Set<string>();
    const labels = new Set<string>();
    const urgentLabels = new Map<string, number>();
    for (const r of rows) {
        const key = r.issueKey.toUpperCase();
        issues.set(key, (issues.get(key) || 0) + r.hours);
        days.add(r.date);
        const task = opts.tasks.get(key);
        if (BUG_TYPES.test(task?.issueType || '')) bug += r.hours;
        if (task?.priority) {
            prioritized += r.hours;
            if (task.priority === 'Blocker' || task.priority === 'High') high += r.hours;
            if (task.priority === 'Low') low += r.hours;
            if (task.priority === 'Blocker') blockers.add(key);
        }
        task?.labels?.forEach(l => labels.add(l));
        const hot = task?.labels?.filter(l => URGENT_LABELS.test(l)) || [];
        if (hot.length) urgent += r.hours;
        hot.forEach(l => urgentLabels.set(l, (urgentLabels.get(l) || 0) + r.hours));
        const c = localClock(r.started, opts.timeZone);
        if (!c) continue;
        clocked++;
        if (c.hour >= 19 || c.hour < 5) night++;
        if (c.hour >= 5 && c.hour < 8) early++;
    }
    const holidays = trHolidays(opts.year);
    const offDays = [...days].filter(d => { const w = parseDay(d).getDay(); return w === 0 || w === 6 || holidays.has(d); }).length;
    const [topKey, topHours] = [...issues].sort((a, b) => b[1] - a[1])[0] || ['', 0];
    return {
        activeDays: days.size,
        input: {
            habits: analyzeHabits(rows), timing: analyzeTiming(rows, opts.timeZone), silence: analyzeSilence(days, opts.today),
            nightShare: clocked ? night / clocked : 0, earlyShare: clocked ? early / clocked : 0, clocked,
            bugShare: bug / total, topShare: topHours / total, topKey, distinctIssues: issues.size, offDays,
            urgentShare: urgent / total, distinctLabels: labels.size,
            highShare: prioritized ? high / prioritized : 0, lowShare: prioritized ? low / prioritized : 0, blockers: blockers.size, topUrgentLabel: [...urgentLabels].sort((a, b) => b[1] - a[1])[0]?.[0],
        },
    };
};

const teamCache = new WeakMap<WrappedRow[], Map<string, Map<string, { persona: WrappedPersona; badges: WrappedPersona[] }>>>();

/**
 * Ekibe göre persona: her özellikte kişinin ekipteki yüzdelik sırası puandır
 * (herkesin ortak özelliği kimseyi ayırt etmez). Eşiği geçen (kişi, özellik)
 * çiftleri puana göre sıralanır; her kişiye önce henüz kimsenin almadığı en
 * belirgin özelliği verilir. Üç kişiden küçük ekipte tek kişilik kural geçerlidir.
 */
export const assignPersonas = (allRows: WrappedRow[], opts: Omit<Options, 'allRows' | 'personKey'>): Map<string, { persona: WrappedPersona; badges: WrappedPersona[] }> => {
    const cacheKey = JSON.stringify([opts.year, opts.timeZone, opts.today, opts.tasks.size]);
    const cached = teamCache.get(allRows)?.get(cacheKey);
    if (cached) return cached;
    const byPerson = new Map<string, WrappedRow[]>();
    allRows.forEach(r => {
        if (!r.date.startsWith(`${opts.year}-`) || !(r.hours > 0)) return;
        const key = wrappedPersonKey(r);
        byPerson.set(key, [...(byPerson.get(key) || []), r]);
    });
    const people = [...byPerson].map(([key, rows]) => {
        const { input, activeDays } = traitInput(rows, opts);
        return { key, activeDays, candidates: traitCandidates(input) };
    });
    const out = new Map<string, { persona: WrappedPersona; badges: WrappedPersona[] }>();
    if (people.length < 3) {
        people.forEach(p => out.set(p.key, soloPersona(p.candidates, p.activeDays)));
    } else {
        const valuesOf = new Map<WrappedPersonaId, number[]>();
        people.forEach(p => p.candidates.forEach(c => valuesOf.set(c.id, [...(valuesOf.get(c.id) || []), c.value])));
        const scored = people.flatMap(p => p.candidates.filter(c => c.value >= c.floor).map(c => {
            // Yüzdelik sıra: özelliği hiç taşımayan da alttadır; eşitlikte eşiği ne kadar aştığı
            const others = people.length - 1;
            const notBelow = valuesOf.get(c.id)!.filter(v => v >= c.value).length - 1;
            return { key: p.key, c, top: notBelow === 0, score: (others - notBelow) / others + Math.min(c.value / c.floor, 10) / 1000 };
        })).sort((a, b) => b.score - a.score);
        const taken = new Set<WrappedPersonaId>();
        const chosen = new Map<string, (typeof scored)[number]>();
        for (const s of scored) {
            if (chosen.has(s.key) || taken.has(s.c.id)) continue;
            chosen.set(s.key, s);
            taken.add(s.c.id);
        }
        for (const p of people) {
            const mine = scored.filter(s => s.key === p.key);
            const pick = chosen.get(p.key) || mine[0];
            const note = (s: (typeof scored)[number]) => (s.top ? ' Ekipte bu konuda bir numara sensin.' : '');
            out.set(p.key, {
                persona: pick ? persona(pick.c, note(pick)) : steady(p.activeDays),
                badges: mine.filter(s => s !== pick).slice(0, 3).map(s => persona(s.c)),
            });
        }
    }
    const map = teamCache.get(allRows) || new Map();
    map.set(cacheKey, out);
    teamCache.set(allRows, map);
    return out;
};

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
        if (c.hour >= 5 && c.hour < 8) early++;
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
    const labelMap = new Map<string, number>();
    for (const r of rows) {
        const task = opts.tasks.get(r.issueKey.toUpperCase());
        const genre = task?.issueType || 'Diğer';
        genreMap.set(genre, (genreMap.get(genre) || 0) + r.hours);
        task?.components?.forEach(c => compMap.set(c, (compMap.get(c) || 0) + r.hours));
        new Set(task?.labels || []).forEach(l => labelMap.set(l, (labelMap.get(l) || 0) + r.hours));
    }
    const prioMap = new Map<WrappedPriority, { hours: number; issues: Set<string> }>();
    for (const r of rows) {
        const key = r.issueKey.toUpperCase(), pr = opts.tasks.get(key)?.priority;
        if (!pr) continue;
        const e = prioMap.get(pr) || { hours: 0, issues: new Set<string>() };
        e.hours += r.hours;
        e.issues.add(key);
        prioMap.set(pr, e);
    }
    const prioTotal = [...prioMap.values()].reduce((n, e) => n + e.hours, 0);
    const priorities = prioTotal ? PRIORITY_ORDER.map(name => ({ name, hours: prioMap.get(name)?.hours || 0, share: (prioMap.get(name)?.hours || 0) / prioTotal, issues: prioMap.get(name)?.issues.size || 0 })) : [];
    const labels = [...labelMap].map(([name, hours]) => ({ name, hours, share: hours / totalHours })).sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name, 'tr'));
    let labelChampion: WrappedSummary['labelChampion'] = [];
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
            // Etiket şampiyonu: etiketteki en çok saat bende, en az bir rakip var
            const labelHours = (issueHours: Map<string, number>) => {
                const out = new Map<string, number>();
                issueHours.forEach((h, issue) => new Set(opts.tasks.get(issue)?.labels || []).forEach(l => out.set(l, (out.get(l) || 0) + h)));
                return out;
            };
            const rivals = others.map(([, p]) => labelHours(p.issues));
            labelChampion = [...labelHours(me.issues)].flatMap(([name, hours]) => {
                const best = Math.max(0, ...rivals.map(m => m.get(name) || 0));
                return best > 0 && hours > best ? [{ name, hours, runnerUp: best }] : [];
            }).sort((a, b) => b.hours - a.hours).slice(0, 3);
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

    // Persona: ekip verildiyse ekibe göre en belirgin özellik, yoksa eşiği en çok aşan
    const { input: traits } = traitInput(rows, opts);

    // Sonradan katılan: ekibin ilk kaydından NEWCOMER_DAYS gün sonra başladıysa
    const yearStart = `${opts.year}-01-01`;
    const periodEnd = opts.today && opts.today > rows[rows.length - 1].date ? opts.today : rows[rows.length - 1].date;
    const yearRows = (opts.allRows || rows).filter(r => r.date.startsWith(`${opts.year}-`) && r.hours > 0);
    const teamStart = yearRows.reduce((min, r) => (r.date < min ? r.date : min), rows[0].date);
    const joined = rows[0].date;
    let newcomer: WrappedNewcomer | undefined;
    if (dayDiff(teamStart < yearStart ? yearStart : teamStart, joined) >= NEWCOMER_DAYS) {
        const perWorkday = totalHours / Math.max(1, workdaysBetween(joined, periodEnd));
        let rate: number | undefined;
        if (opts.allRows && opts.personKey) {
            const firsts = new Map<string, { first: string; hours: number }>();
            yearRows.forEach(r => {
                const k = wrappedPersonKey(r), p = firsts.get(k) || { first: r.date, hours: 0 };
                p.hours += r.hours;
                if (r.date < p.first) p.first = r.date;
                firsts.set(k, p);
            });
            if (firsts.size >= 3) {
                const rates = [...firsts.values()].map(p => p.hours / Math.max(1, workdaysBetween(p.first, periodEnd)));
                const percent = Math.max(1, Math.ceil((rates.filter(x => x > perWorkday).length + 1) / rates.length * 100));
                if (percent <= 50) rate = percent;
            }
        }
        newcomer = { joined, months: Math.max(1, Math.round(dayDiff(joined, periodEnd) / 30.4)), hours: totalHours, issues: issues.size, perWorkday, topPercent: rate };
    }
    const utilization = analyzeUtilization(rows, newcomer ? joined : yearStart, periodEnd, opts.capacity);

    const awards: WrappedAward[] = [];
    const since = newcomer ? 'Katıldığından bu yana' : 'Ocaktan bu yana';
    if (utilization && utilization.ratio >= DINAMO_RATIO && utilization.months.length >= 2)
        awards.push({ id: 'dinamo', title: 'Dinamo', emoji: '⚡', reason: `${since} kapasitenin ortalama ${pct(utilization.ratio)} kadarını işe döktün; ${utilization.aboveMonths} ay %${Math.round(DINAMO_RATIO * 100)}'in üstünde.` });
    if (newcomer)
        awards.push({ id: 'rookie', title: 'Hızlı Başlangıç', emoji: '🌱', reason: `${MONTHS_TR[parseDay(joined).getMonth()]} ayında katıldın; ${newcomer.months} ayda ${Math.round(totalHours).toLocaleString('tr-TR')} saat ve ${issues.size} görev.` });
    if (traits.silence.workdays >= 40 && traits.silence.missingWorkdays === 0)
        awards.push({ id: 'attendance', title: 'Kusursuz Yoklama', emoji: '✅', reason: `${traits.silence.workdays} iş gününün hepsinde Jira'da izin var.` });
    if (streak.days >= 60)
        awards.push({ id: 'marathon', title: 'Maratoncu', emoji: '🏃', reason: `${streak.days} iş günü üst üste kayıt girdin.` });
    const team = opts.allRows && opts.personKey ? assignPersonas(opts.allRows, opts).get(opts.personKey) : undefined;
    const { persona: chosen, badges } = team || soloPersona(traitCandidates(traits), byDay.size);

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
        labels: labels.slice(0, 5),
        distinctLabels: labelMap.size,
        labelChampion,
        priorities,
        highShare: priorities.length ? priorities[0].share + priorities[1].share : 0,
        words: topWords(rows.flatMap(r => r.comment ? [r.comment] : [])),
        duet,
        topFan,
        topPercent,
        teamSize,
        persona: chosen,
        badges,
        habits: traits.habits,
        timing: traits.timing,
        silence: traits.silence,
        utilization,
        newcomer,
        awards,
    };
};
