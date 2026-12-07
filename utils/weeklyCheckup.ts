import { Project } from '../types';
import { addDays, DayRange, IsoDay, toIsoDay } from './calendarRange';
import type { JiraIssueRecord } from './integrations';
import { RcWeek, rcWeeksOf } from './planning/rcWeeks';

/**
 * Pazartesi check-up'ı: geçen haftanın RC planı (o RC etiketini taşıyan Jira
 * kayıtları) ne oldu, neredeyiz. Pazartesi 09.00–12.00 arasında projeye
 * girildiğinde bir kez kendiliğinden açılır; proje menüsünden her zaman açılır.
 *
 *  - Plan: RC etiketli kayıtlar. RC başlamadan önce açılanlar planlı, RC
 *    başladıktan sonra açılıp etikete girenler "plan dışı yeni kayıt".
 *  - Kapanan: Jira'da çözüldüğü (resolved; yoksa Done'a son geçiş) gün geçen hafta içinde.
 */

/** Pazartesi 09.00–12.00 (yerel saat) */
export const isCheckupTime = (now: Date): boolean => now.getDay() === 1 && now.getHours() >= 9 && now.getHours() < 12;

/** Bugünden önceki tam hafta (Pazartesi–Pazar) */
export const previousWeek = (today: Date): DayRange => {
    const back = (today.getDay() + 6) % 7; // bu haftanın pazartesisine kaç gün
    const thisMonday = addDays(toIsoDay(today), -back);
    return { start: addDays(thisMonday, -7), end: addDays(thisMonday, -1) };
};

const inRange = (day: IsoDay, r: { start: IsoDay; end: IsoDay }) => day >= r.start && day <= r.end;
const span = (w: RcWeek) => ({ start: toIsoDay(w.start), end: toIsoDay(w.end) });

/**
 * Raporun RC'si: geçen haftanın iş günlerini en çok kapsayan RC; hiçbiri
 * kapsamıyorsa (ör. test haftası) geçen haftadan önce başlamış en son RC.
 * Bu haftanın RC'si ayrıca (farklıysa) "bu hafta" satırında gösterilir.
 */
export const checkupWeeks = (project: Pick<Project, 'settings' | 'tasks'>, today: Date): { week: DayRange; rc?: RcWeek; current?: RcWeek } => {
    const week = previousWeek(today);
    const weeks = [...rcWeeksOf(project).values()].sort((a, b) => a.start.getTime() - b.start.getTime());
    const workdays = [0, 1, 2, 3, 4].map(i => addDays(week.start, i));
    const best = weeks
        .map(w => ({ w, n: workdays.filter(d => inRange(d, span(w))).length }))
        .filter(x => x.n > 0)
        .sort((a, b) => b.n - a.n || b.w.start.getTime() - a.w.start.getTime())[0]?.w;
    const rc = best ?? weeks.filter(w => toIsoDay(w.start) <= week.end).pop();
    const todayIso = toIsoDay(today);
    const current = weeks.find(w => inRange(todayIso, span(w)));
    return { week, rc, current: current && current !== rc ? current : undefined };
};

const day = (iso: string | null | undefined): IsoDay | undefined => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : undefined);

/** Kaydın kapandığı gün: resolved, yoksa Done kategorisine son geçiş */
export const doneDay = (r: Pick<JiraIssueRecord, 'statusCategory' | 'resolved' | 'transitions'>): IsoDay | undefined => {
    if (r.statusCategory !== 'done') return undefined;
    return day(r.resolved) ?? day([...(r.transitions || [])].reverse().find(t => t.toCategory === 'done')?.at);
};

export interface CheckupIssue {
    key: string;
    summary: string;
    status: string;
    category: JiraIssueRecord['statusCategory'];
    assignee: string;
    created?: IsoDay;
    done?: IsoDay;
}

export interface CheckupResult {
    rc: string;
    /** RC'nin geliştirme aralığı */
    rcRange: DayRange;
    week: DayRange;
    /** RC geçen haftayla bitti mi (açık kalanlar devreder) */
    rcEnded: boolean;
    total: number;
    planned: number;
    done: number;
    inProgress: number;
    notStarted: number;
    /** Geçen hafta kapananlar */
    closedLastWeek: CheckupIssue[];
    /** RC başladıktan sonra açılıp RC etiketine girenler */
    unplanned: CheckupIssue[];
    /** Henüz kapanmamışlar: önce sürenler, sonra başlamayanlar */
    open: CheckupIssue[];
}

const toIssue = (r: JiraIssueRecord): CheckupIssue => ({
    key: r.key.toUpperCase(), summary: r.summary, status: r.status, category: r.statusCategory, assignee: r.assignee,
    created: day(r.created), done: doneDay(r),
});

const byKey = (a: CheckupIssue, b: CheckupIssue) => a.key.localeCompare(b.key, 'tr', { numeric: true });

export const buildCheckup = (records: JiraIssueRecord[], rc: RcWeek, week: DayRange): CheckupResult => {
    const rcRange = span(rc);
    const all = [...new Map(records.map(r => [r.key.toUpperCase(), toIssue(r)])).values()];
    const done = all.filter(i => i.category === 'done');
    const open = all.filter(i => i.category !== 'done')
        .sort((a, b) => Number(b.category === 'indeterminate') - Number(a.category === 'indeterminate') || byKey(a, b));
    const unplanned = all.filter(i => i.created && i.created >= rcRange.start).sort(byKey);
    return {
        rc: rc.name,
        rcRange,
        week,
        rcEnded: rcRange.end <= week.end,
        total: all.length,
        planned: all.length - unplanned.length,
        done: done.length,
        inProgress: open.filter(i => i.category === 'indeterminate').length,
        notStarted: open.filter(i => i.category !== 'indeterminate').length,
        closedLastWeek: done.filter(i => i.done && inRange(i.done, week)).sort(byKey),
        unplanned,
        open,
    };
};

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

/** Raporun başındaki "neredeyiz" cümlesi (sayıdan sonra ek gelmeyecek biçimde); sayılar altındaki kutularda */
export const checkupStatus = (c: CheckupResult): string => {
    if (!c.total) return `${c.rc} etiketli kayıt yok.`;
    const open = c.total - c.done;
    if (!open) return `${c.rc} tamamlandı: bütün kayıtlar kapandı.`;
    const parts = [c.inProgress && `${c.inProgress} kayıt sürüyor`, c.notStarted && `${c.notStarted} kayıt başlamadı`].filter(Boolean).join(', ');
    return c.rcEnded ? `${c.rc} bitti: ${open} açık kayıt devrediyor (${parts}).` : `${c.rc} sürüyor: ${open} kayıt açık (${parts}).`;
};

/** Pazartesi otomatik açılış: proje × hafta başına bir kez */
const SEEN_KEY = 'planasistan:weekly-checkup';
export const checkupSeenKey = (projectId: string, today: Date) => `${projectId}:${previousWeek(today).end}`;
export const wasCheckupSeen = (projectId: string, today: Date): boolean => {
    try { return (JSON.parse(localStorage.getItem(SEEN_KEY) || '[]') as string[]).includes(checkupSeenKey(projectId, today)); } catch { return false; }
};
export const markCheckupSeen = (projectId: string, today: Date): void => {
    try {
        const seen = (JSON.parse(localStorage.getItem(SEEN_KEY) || '[]') as string[]).filter(k => !k.startsWith(`${projectId}:`));
        localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, checkupSeenKey(projectId, today)].slice(-200)));
    } catch { /* depolama kapalı */ }
};
