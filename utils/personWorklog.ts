import { Leave, Person, Project, WorkspaceData } from '../types';
import { addDays } from './calendarRange';
import type { JiraAuthorWorklog, JiraHiddenWorklog } from './integrations';
import { effectiveWorkdays, isWorkday } from './planning/workdays';
import { Identity, visibleProjectIds } from './rbac';
import { homeDepartment, ProjectBranch, projectBranch } from './teamScope';
import { HOURS_PER_DAY, matchWorklogPerson } from './workforce';

/**
 * Kişi bazlı iş kaydı (worklog) analizi: bir kişinin hangi hafta, hangi kayıtta
 * ne kadar çalıştığı ve aylık yükünün proje dallarına dağılımı.
 *
 * Kaynaklar:
 *  - Projelerdeki görevlerin Jira worklog'ları (`task.jiraWorklog`, eşitlemeyle gelir).
 *  - Kişi bazlı Jira sorgusu (bkz. fetchJiraAuthorWorklogs): kişinin uygulamada
 *    olmayan projelerdeki işi de gelir. Sunucu, yetki dışı projeleri yalnız
 *    kişi × gün toplamı olarak verir.
 *
 * Yetki kuralı: görünür projelerin saati projesi ve dalıyla sayılır (tahsis
 * gerçekleşeni gibi). Kayıt bilgisi (Jira anahtarı, özet) yalnız worklog
 * ayrıntısı açık projelerde ve kişinin kendi kayıtlarında görünür. Görünmeyen
 * projelerin ve sunucunun gizlediği satırların saati kişinin toplamına sayılır
 * ama proje bilgisi de taşımaz ("Kırılımı kapalı").
 */

/** Dallar: uygulamadaki projeler (benim, bölüm, diğer), uygulamada olmayan Jira projeleri, kırılımı kapalı */
export type WorkBranch = ProjectBranch | 'external' | 'hidden';

export const WORK_BRANCHES: WorkBranch[] = ['mine', 'dept', 'other', 'external', 'hidden'];

export const WORK_BRANCH_LABEL: Record<WorkBranch, string> = {
    mine: 'Benim projelerim',
    dept: 'Bölüm projeleri',
    other: 'Diğer projeler',
    external: 'Dış projeler',
    hidden: 'Kırılımı kapalı',
};

export interface PersonWorkItem {
    personId: string;
    date: string; // YYYY-AA-GG
    hours: number;
    branch: WorkBranch;
    /** Ayrıntılı satırlarda: Jira kaydı ve (uygulamadaysa) proje ve görev */
    issueKey?: string;
    summary?: string;
    projectId?: string;
    taskId?: string;
    /** Jira worklog kimliği (iki kaynakta aynı satırı bir kez saymak için) */
    worklogId?: string;
}

/** Kişi bazlı Jira sorgusunun sonucu */
export interface RemotePersonWorklogs {
    entries: JiraAuthorWorklog[];
    hidden: JiraHiddenWorklog[];
    /** Sorguda yer alan kişiler (bunlar için görünmeyen projeler uzak kaynaktan alınır) */
    personIds: string[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Kişinin Jira sorgusundaki tanımı: kurumsal e-posta (küçük harf) */
export const personJiraId = (person: Pick<Person, 'email'>): string | undefined => {
    const e = (person.email || '').trim().toLowerCase();
    return e || undefined;
};

/** Projenin Jira anahtarı: ayardaki anahtar, yoksa bağlı görevlerin önekinden */
export const projectJiraKeyOf = (project: Pick<Project, 'jiraProjectKey' | 'tasks'>): string | undefined =>
    (project.jiraProjectKey?.trim() || project.tasks.find(t => t.jiraId)?.jiraId?.split('-')[0])?.toUpperCase() || undefined;

type Ws = Pick<WorkspaceData, 'people' | 'projects' | 'allocations'>;

/**
 * Kişilerin tarih aralığındaki iş kayıtları (iki kaynak birleşik, tekrar yok).
 * Uzak sorgusu yapılmış kişilerde görünmeyen projelerin işi uzak kaynaktan,
 * yapılmamış kişilerde uygulamadaki görev worklog'larından ("Kırılımı kapalı") gelir.
 */
export const collectPersonWork = (
    ws: Ws, id: Identity, personIds: string[], from: string, to: string, remote?: RemotePersonWorklogs,
    /** Projenin başkalarına ait worklog ayrıntısını görebilir mi (yoksa saat kırılımsız sayılır; kendi kayıtları hep ayrıntılı) */
    canViewDetail: (projectId: string) => boolean = () => true,
): PersonWorkItem[] => {
    const wanted = new Set(personIds);
    const remoteFor = new Set((remote?.personIds || []).filter(p => wanted.has(p)));
    const visible = visibleProjectIds(ws, id);
    const home = homeDepartment(ws, id);
    const branchOf = new Map<string, ProjectBranch>();
    const byKey = new Map<string, Project>();
    ws.projects.forEach(p => {
        if (visible.has(p.id)) branchOf.set(p.id, projectBranch(p, ws, id, home));
        const key = projectJiraKeyOf(p);
        if (key && !byKey.has(key)) byKey.set(key, p);
    });
    const inRange = (d: string) => d >= from && d <= to;
    const detail = new Map<string, boolean>();
    /** Başkasının kaydında, ayrıntı yetkisi yoksa kayıt bilgisi (anahtar, özet, görev) düşer; proje ve dal kalır */
    const detailFor = (projectId: string, personId: string): boolean => {
        if (personId === id.personId) return true;
        if (!detail.has(projectId)) detail.set(projectId, canViewDetail(projectId));
        return detail.get(projectId)!;
    };
    const strip = (it: PersonWorkItem): PersonWorkItem => {
        if (!it.projectId || detailFor(it.projectId, it.personId)) return it;
        const { issueKey: _k, summary: _s, taskId: _t, ...rest } = it;
        return rest;
    };
    const out: PersonWorkItem[] = [];
    const seen = new Set<string>();
    const sig = (personId: string, issueKey: string, date: string, hours: number, worklogId?: string) => worklogId ? `id:${worklogId}` : `${personId}|${issueKey}|${date}|${r2(hours)}`;

    // 1) Görev worklog'ları
    const match = new Map<string, Person | undefined>();
    for (const p of ws.projects) {
        for (const t of p.tasks) {
            if (!t.jiraId || !t.jiraWorklog) continue;
            for (const e of t.jiraWorklog.entries) {
                if (!inRange(e.date) || !(e.hours > 0)) continue;
                const ck = `${e.email || ''}|${e.author}`;
                if (!match.has(ck)) match.set(ck, matchWorklogPerson(ws.people, e.author, e.email));
                const person = match.get(ck);
                if (!person || !wanted.has(person.id)) continue;
                const shown = branchOf.get(p.id);
                if (!shown && remoteFor.has(person.id)) continue; // uzak kaynak bu kişinin görünmeyen işini verir
                const s = sig(person.id, t.jiraId, e.date, e.hours, e.id);
                if (seen.has(s)) continue;
                seen.add(s);
                out.push(shown
                    ? strip({ personId: person.id, date: e.date, hours: e.hours, branch: shown, issueKey: t.jiraId, summary: t.name, projectId: p.id, taskId: t.id, worklogId: e.id })
                    : { personId: person.id, date: e.date, hours: e.hours, branch: 'hidden' });
            }
        }
    }

    // 2) Kişi bazlı Jira sorgusu
    if (remote) {
        const personOf = new Map<string, string>();
        ws.people.forEach(p => { const j = personJiraId(p); if (j) personOf.set(j, p.id); });
        for (const e of remote.entries) {
            const personId = personOf.get(e.requested.toLowerCase());
            if (!personId || !wanted.has(personId) || !inRange(e.date) || !(e.hours > 0)) continue;
            const s = sig(personId, e.issueKey, e.date, e.hours, e.id);
            if (seen.has(s)) continue;
            seen.add(s);
            const project = byKey.get(e.issueKey.split('-')[0].toUpperCase());
            if (!project) {
                out.push({ personId, date: e.date, hours: e.hours, branch: 'external', issueKey: e.issueKey, summary: e.summary || undefined, worklogId: e.id });
                continue;
            }
            const shown = branchOf.get(project.id);
            if (!shown) { out.push({ personId, date: e.date, hours: e.hours, branch: 'hidden' }); continue; }
            const task = project.tasks.find(t => t.jiraId?.toUpperCase() === e.issueKey.toUpperCase());
            out.push(strip({ personId, date: e.date, hours: e.hours, branch: shown, issueKey: e.issueKey, summary: task?.name || e.summary || undefined, projectId: project.id, taskId: task?.id, worklogId: e.id }));
        }
        for (const h of remote.hidden) {
            const personId = personOf.get(h.author.toLowerCase());
            if (!personId || !wanted.has(personId) || !inRange(h.date) || !(h.hours > 0)) continue;
            out.push({ personId, date: h.date, hours: h.hours, branch: 'hidden' });
        }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || (a.issueKey || '~').localeCompare(b.issueKey || '~'));
};

// ---------------------------------------------------------------- aylık yük

/** Saat → AA: ayın efektif iş günü × 8 saat = 1 AA */
export const hoursToAA = (hours: number, year: number, month: number): number => {
    const days = effectiveWorkdays(year, month);
    return days > 0 ? hours / (days * HOURS_PER_DAY) : 0;
};

export interface PersonMonthLoad {
    month: number; // 1-12
    hours: number;
    aa: number;
    byBranch: Record<WorkBranch, number>;
    /** Görünür projelerin saatleri (proje kimliğine göre) */
    byProject: Record<string, number>;
}

const emptyBranches = (): Record<WorkBranch, number> => ({ mine: 0, dept: 0, other: 0, external: 0, hidden: 0 });

/** Kişinin yıl içindeki aylık yükü (12 ay) */
export const personYearLoad = (items: PersonWorkItem[], personId: string, year: number): PersonMonthLoad[] => {
    const months = Array.from({ length: 12 }, (_, i): PersonMonthLoad => ({ month: i + 1, hours: 0, aa: 0, byBranch: emptyBranches(), byProject: {} }));
    const prefix = `${year}-`;
    for (const it of items) {
        if (it.personId !== personId || !it.date.startsWith(prefix)) continue;
        const m = months[Number(it.date.slice(5, 7)) - 1];
        if (!m) continue;
        m.hours += it.hours;
        m.byBranch[it.branch] += it.hours;
        if (it.projectId) m.byProject[it.projectId] = (m.byProject[it.projectId] || 0) + it.hours;
    }
    return months.map(m => ({
        ...m,
        hours: r2(m.hours),
        aa: r2(hoursToAA(m.hours, year, m.month)),
        byBranch: Object.fromEntries(Object.entries(m.byBranch).map(([k, v]) => [k, r2(v)])) as Record<WorkBranch, number>,
        byProject: Object.fromEntries(Object.entries(m.byProject).map(([k, v]) => [k, r2(v)])),
    }));
};

// ---------------------------------------------------------------- haftalık döküm

export interface WorkGroup {
    /** Kayıt anahtarı; kayıt ayrıntısı kapalıysa "project:<id>"; proje de kapalıysa "hidden" */
    key: string;
    branch: WorkBranch;
    issueKey?: string;
    summary?: string;
    projectId?: string;
    taskId?: string;
    hours: number;
    /** Kaydın girildiği günler */
    days: string[];
}

export interface WorkWeek {
    /** Haftanın ayın içinde kalan ilk ve son günü */
    start: string;
    end: string;
    /** ISO haftası (Pazartesi başlangıç) */
    week: number;
    hours: number;
    /** (Ayın içinde kalan iş günleri − tarihli izin günleri) × 8 saat × kullanılabilir AA */
    capacityHours: number;
    workdays: number;
    leaveDays: number;
    groups: WorkGroup[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const localDate = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));

/** ISO hafta numarası */
export const isoWeek = (s: string): number => {
    const d = new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const jan1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + 1) / 7);
};

/** Ayın haftaları (Pazartesi–Pazar, ay sınırında kırpılır) */
export const monthWeeks = (year: number, month: number): { start: string; end: string; week: number }[] => {
    const last = new Date(year, month, 0).getDate();
    const out: { start: string; end: string; week: number }[] = [];
    let start = iso(year, month, 1);
    const end = iso(year, month, last);
    while (start <= end) {
        const dow = localDate(start).getDay() || 7; // 1 = Pazartesi
        const sunday = addDays(start, 7 - dow);
        const e = sunday < end ? sunday : end;
        out.push({ start, end: e, week: isoWeek(start) });
        start = addDays(e, 1);
    }
    return out;
};

const workdaysIn = (start: string, end: string): number => {
    let n = 0;
    for (let d = start; d <= end; d = addDays(d, 1)) if (isWorkday(localDate(d))) n++;
    return n;
};

/** Tarihli izin günleri (yalnız iş günleri) */
const leaveWorkdaysIn = (leaves: Leave[], personId: string, start: string, end: string): number => {
    let n = 0;
    for (const l of leaves) {
        if (l.personId !== personId) continue;
        for (const r of l.ranges || []) {
            const s = r.start > start ? r.start : start;
            const e = r.end < end ? r.end : end;
            if (s <= e) n += workdaysIn(s, e);
        }
    }
    return n;
};

/** Kişinin bir aydaki haftalık işi: hafta başına kayıtlar, saat ve kapasite */
export const personMonthWeeks = (items: PersonWorkItem[], leaves: Leave[], person: Pick<Person, 'id' | 'availableAA'>, year: number, month: number): WorkWeek[] =>
    monthWeeks(year, month).map(w => {
        const groups = new Map<string, WorkGroup>();
        let hours = 0;
        for (const it of items) {
            if (it.personId !== person.id || it.date < w.start || it.date > w.end) continue;
            hours += it.hours;
            const key = it.branch === 'hidden' ? 'hidden' : it.issueKey || (it.projectId ? `project:${it.projectId}` : 'hidden');
            const g = groups.get(key) || { key, branch: key === 'hidden' ? 'hidden' as const : it.branch, issueKey: key === 'hidden' ? undefined : it.issueKey, summary: it.summary, projectId: it.projectId, taskId: it.taskId, hours: 0, days: [] };
            g.hours += it.hours;
            if (!g.days.includes(it.date)) g.days.push(it.date);
            groups.set(key, g);
        }
        const workdays = workdaysIn(w.start, w.end);
        const leaveDays = leaveWorkdaysIn(leaves, person.id, w.start, w.end);
        const avail = person.availableAA > 0 ? person.availableAA : 1;
        return {
            ...w,
            hours: r2(hours),
            workdays,
            leaveDays,
            capacityHours: r2(Math.max(0, workdays - leaveDays) * avail * HOURS_PER_DAY),
            groups: [...groups.values()]
                .map(g => ({ ...g, hours: r2(g.hours), days: g.days.sort() }))
                .sort((a, b) => (a.key === 'hidden' ? 1 : 0) - (b.key === 'hidden' ? 1 : 0) || b.hours - a.hours || a.key.localeCompare(b.key)),
        };
    });
