import { Leave, Person } from '../types.js';

/**
 * Uygunluk / efektif kapasite — izin/tatil/yarı-zaman kişinin o aydaki
 * kullanılabilir AA'sını düşürür. Efektif kapasite = availableAA − izin AA.
 * Saf/test edilebilir; aşırı-tahsis, rol-açığı, doluluk ısı haritası ve kişi
 * profili bu kapasiteyi kullanır.
 */

const MONTH_INDEXES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const round2 = (v: number): number => Math.round(v * 100) / 100;

export const LEAVE_REASONS = ['İzin', 'Yıllık İzin', 'Tatil', 'Eğitim', 'Yarı-zaman', 'Diğer'];

/** Bir kişinin belirli ayda toplam izin AA'sı */
export const monthLeaveAA = (leaves: Leave[], personId: string, year: number, month: number): number =>
    leaves
        .filter(l => l.personId === personId && l.year === year && l.month === month)
        .reduce((sum, l) => sum + (l.aa || 0), 0);

/** Efektif aylık kapasite: temel AA − o ayın izinleri (negatif olmaz) */
export const effectiveCapacity = (person: Person, leaves: Leave[], year: number, month: number): number => {
    const base = person.availableAA ?? 1;
    return round2(Math.max(0, base - monthLeaveAA(leaves, person.id, year, month)));
};

/** 12 aylık efektif kapasite dizisi (index 0 = Ocak) */
export const monthlyEffectiveCapacity = (person: Person, leaves: Leave[], year: number): number[] =>
    MONTH_INDEXES.map(m => effectiveCapacity(person, leaves, year, m));

/** Yıllık efektif kapasite toplamı */
export const annualEffectiveCapacity = (person: Person, leaves: Leave[], year: number): number =>
    round2(monthlyEffectiveCapacity(person, leaves, year).reduce((a, b) => a + b, 0));

/** Bir kişinin bir yıldaki izinleri (aya göre) */
export const personYearLeaveMonths = (leaves: Leave[], personId: string, year: number): number[] =>
    MONTH_INDEXES.map(m => round2(monthLeaveAA(leaves, personId, year, m)));

/** Toplam izin AA (kişi/yıl) */
export const annualLeaveAA = (leaves: Leave[], personId: string, year: number): number =>
    round2(personYearLeaveMonths(leaves, personId, year).reduce((a, b) => a + b, 0));

/**
 * Bir (kişi, yıl, ay) için izni ayarlar (upsert): aa<=0 ise kaldırır, aksi
 * halde tek kayıt olarak günceller/ekler. Immutable. `ranges` verilmezse
 * kaydın tarihli izin günleri korunur (yalnız AA elle değişmiştir).
 */
export const upsertLeave = (
    leaves: Leave[],
    personId: string,
    year: number,
    month: number,
    aa: number,
    reason?: string,
    ranges?: LeaveDayRange[],
): Leave[] => {
    const prev = leaves.find(l => l.personId === personId && l.year === year && l.month === month);
    const rest = leaves.filter(l => !(l.personId === personId && l.year === year && l.month === month));
    if (!aa || aa <= 0) return rest;
    const capped = Math.min(1, round2(aa)); // bir ay en fazla 1 AA
    const keep = mergeRanges(ranges ?? prev?.ranges ?? []);
    const why = reason ?? prev?.reason;
    return [...rest, { id: `leave-${personId}-${year}-${month}`, personId, year, month, aa: capped, ...(why ? { reason: why } : {}), ...(keep.length ? { ranges: keep } : {}) }];
};

const weekdaysInMonth = (year: number, month: number): number => {
    let n = 0;
    const d = new Date(year, month - 1, 1);
    while (d.getMonth() === month - 1) {
        if (d.getDay() !== 0 && d.getDay() !== 6) n++;
        d.setDate(d.getDate() + 1);
    }
    return n;
};

export interface RangeLeave {
    year: number;
    month: number; // 1–12
    days: number; // aralıktaki hafta içi gün
    aa: number; // days ÷ ayın hafta içi günü
}

/**
 * Takvimden seçilen izin aralığını aylık AA'ya çevirir: her ay için aralığa
 * düşen hafta içi gün ÷ o ayın hafta içi gün sayısı (resmi tatiller ayrıca
 * düşülmez). Yalnız hafta sonuna düşen aylar listelenmez.
 */
export const leaveFromRange = (start: string, end: string): RangeLeave[] => {
    const parse = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
    let a = parse(start), b = parse(end);
    if (isNaN(a.getTime()) || isNaN(b.getTime())) return [];
    if (a > b) [a, b] = [b, a];
    const byMonth = new Map<string, RangeLeave>();
    for (const d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) {
        if (d.getDay() === 0 || d.getDay() === 6) continue;
        const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
        const cur = byMonth.get(key) || { year: d.getFullYear(), month: d.getMonth() + 1, days: 0, aa: 0 };
        cur.days++;
        byMonth.set(key, cur);
    }
    return [...byMonth.values()].map(r => ({ ...r, aa: round2(r.days / weekdaysInMonth(r.year, r.month)) }));
};

// ---- Tarihli izin günleri ----

/** Ayın içine kırpılmış izin günleri: [start, end] ikisi dahil (YYYY-AA-GG) */
export interface LeaveDayRange {
    start: string;
    end: string;
}

const parseDay = (s: string): Date => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const isoDay = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nextDay = (s: string): string => { const d = parseDay(s); d.setDate(d.getDate() + 1); return isoDay(d); };

/** [start, end] arasındaki hafta içi gün sayısı (ikisi dahil) */
export const weekdaysBetween = (start: string, end: string): number => {
    let n = 0;
    for (const d = parseDay(start), b = parseDay(end); d <= b; d.setDate(d.getDate() + 1)) {
        if (d.getDay() !== 0 && d.getDay() !== 6) n++;
    }
    return n;
};

/** Aralıkları sıralar; çakışan ya da bitişik olanları birleştirir */
export const mergeRanges = (ranges: LeaveDayRange[]): LeaveDayRange[] => {
    const sorted = ranges
        .filter(r => r && r.start && r.end)
        .map(r => (r.start <= r.end ? { start: r.start, end: r.end } : { start: r.end, end: r.start }))
        .sort((a, b) => a.start.localeCompare(b.start));
    const out: LeaveDayRange[] = [];
    sorted.forEach(r => {
        const last = out[out.length - 1];
        if (last && r.start <= nextDay(last.end)) { if (r.end > last.end) last.end = r.end; }
        else out.push({ ...r });
    });
    return out;
};

const rangesWeekdays = (ranges: LeaveDayRange[] | undefined): number =>
    (ranges || []).reduce((n, r) => n + weekdaysBetween(r.start, r.end), 0);

/** Seçilen aralığın her aya düşen parçası (aya kırpılmış) */
const monthPieces = (start: string, end: string): { year: number; month: number; range: LeaveDayRange }[] => {
    const [a, b] = start <= end ? [start, end] : [end, start];
    return leaveFromRange(a, b).map(r => {
        const first = isoDay(new Date(r.year, r.month - 1, 1));
        const last = isoDay(new Date(r.year, r.month, 0));
        return { year: r.year, month: r.month, range: { start: a > first ? a : first, end: b < last ? b : last } };
    });
};

/**
 * İzin aralığını mevcut izinlere ekler (ay başına en fazla 1 AA). Dönen
 * liste her ayın yeni toplamıdır. Aynı günler ikinci kez seçilirse yeniden
 * sayılmaz: yalnız daha önce tarihli olmayan hafta içi günler eklenir.
 */
export const addLeaveRange = (leaves: Leave[], personId: string, start: string, end: string): { year: number; month: number; aa: number; added: number; ranges: LeaveDayRange[] }[] =>
    monthPieces(start, end).map(({ year, month, range }) => {
        const prev = leaves.find(l => l.personId === personId && l.year === year && l.month === month);
        const ranges = mergeRanges([...(prev?.ranges || []), range]);
        const added = round2((rangesWeekdays(ranges) - rangesWeekdays(prev?.ranges)) / weekdaysInMonth(year, month));
        return { year, month, added, ranges, aa: Math.min(1, round2(monthLeaveAA(leaves, personId, year, month) + added)) };
    });

/** İzin aralığını tarihleriyle birlikte yazar (addLeaveRange + upsertLeave) */
export const applyLeaveRange = (leaves: Leave[], personId: string, start: string, end: string, reason?: string): Leave[] =>
    addLeaveRange(leaves, personId, start, end)
        .reduce((acc, r) => upsertLeave(acc, personId, r.year, r.month, r.aa, reason, r.ranges), leaves);

/** Tarihli bir izin aralığını kaldırır; AA'dan o günler düşülür */
export const removeLeaveRange = (leaves: Leave[], personId: string, year: number, month: number, range: LeaveDayRange): Leave[] => {
    const prev = leaves.find(l => l.personId === personId && l.year === year && l.month === month);
    if (!prev) return leaves;
    const ranges = (prev.ranges || []).filter(r => !(r.start === range.start && r.end === range.end));
    if (ranges.length === (prev.ranges || []).length) return leaves;
    const aa = round2(prev.aa - weekdaysBetween(range.start, range.end) / weekdaysInMonth(year, month));
    if (aa <= 0.004) return leaves.filter(l => l !== prev);
    return upsertLeave(leaves, personId, year, month, aa, prev.reason, ranges);
};

/** [from, to] içine düşen tarihli izin günleri (hafta içi) */
export const leaveDaysInRange = (leaves: Leave[], personId: string, from: string, to: string): number =>
    leaves
        .filter(l => l.personId === personId && l.ranges?.length)
        .reduce((n, l) => n + l.ranges!.reduce((m, r) => {
            const s = r.start > from ? r.start : from;
            const e = r.end < to ? r.end : to;
            return s <= e ? m + weekdaysBetween(s, e) : m;
        }, 0), 0);

/** Kaydın tarihi bilinmeyen izin günleri: AA'nın gün karşılığı − tarihli günler */
export const undatedLeaveDays = (leave: Leave): number =>
    Math.max(0, Math.round(leave.aa * weekdaysInMonth(leave.year, leave.month)) - rangesWeekdays(leave.ranges));

/** Kişinin bir yıldaki tarihli izin aralıkları (tarihe göre) */
export const personLeaveRanges = (leaves: Leave[], personId: string, year: number): { month: number; range: LeaveDayRange; days: number }[] =>
    leaves
        .filter(l => l.personId === personId && l.year === year)
        .flatMap(l => (l.ranges || []).map(range => ({ month: l.month, range, days: weekdaysBetween(range.start, range.end) })))
        .sort((a, b) => a.range.start.localeCompare(b.range.start));
