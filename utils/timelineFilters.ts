import type { Task, WorkPackage } from '../types';
import { TaskStatus } from '../types';

/**
 * Zaman çizelgesi (sprint panosu) filtreleri ve kulvarları — Jira panosundaki "Base Swimlanes"
 * ve hızlı filtrelerin karşılığı. Filtre yalnız gösterimi daraltır; kapasite ve yük hesapları
 * bütün görevlerle yapılır.
 */
export type SwimlaneMode = 'none' | 'assignee' | 'unit' | 'epic' | 'parent' | 'type' | 'status' | 'label';

export const SWIMLANES: [SwimlaneMode, string][] = [
    ['none', 'Kulvar yok'],
    ['assignee', 'Kişi (assignee)'],
    ['unit', 'Ekip'],
    ['epic', 'Epic'],
    ['parent', 'Üst kayıt (story)'],
    ['type', 'Kayıt türü'],
    ['status', 'Durum'],
    ['label', 'Etiket'],
];

export interface TimelineFilter {
    units: string[];
    people: string[];
    types: string[];
    statuses: string[];
    labels: string[];
    text: string;
    openOnly: boolean;
}
export const EMPTY_FILTER: TimelineFilter = { units: [], people: [], types: [], statuses: [], labels: [], text: '', openOnly: false };

export const filterCount = (f: TimelineFilter): number =>
    f.units.length + f.people.length + f.types.length + f.statuses.length + f.labels.length + (f.text.trim() ? 1 : 0) + (f.openOnly ? 1 : 0);

const NONE = '—';
const APP_STATUS: Record<string, string> = { [TaskStatus.Backlog]: 'Bekleyen', [TaskStatus.ToDo]: 'Yapılacak', [TaskStatus.InProgress]: 'Süreçte', [TaskStatus.Done]: 'Tamamlandı' };
const TYPE_TR: Record<string, string> = { bug: 'Hata', task: 'İş', story: 'Hikâye', epic: 'Epic', subtask: 'Alt görev', improvement: 'İyileştirme', feature: 'Özellik' };
const title = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/(^|\s)\S/g, m => m.toLocaleUpperCase('tr-TR'));

export const statusOf = (t: Task): string => (t.jiraStatus?.trim() ? title(t.jiraStatus.trim()) : APP_STATUS[t.status] || t.status);
export const typeOf = (t: Task): string => t.jiraIssueType?.trim() || (t.issueType ? TYPE_TR[t.issueType] || t.issueType : NONE);
export const unitOf = (t: Task): string => t.unit?.trim() || NONE;
export const personOf = (t: Task): string => t.resourceName?.trim() || 'Atanmamış';

/** Filtre seçenekleri: görevlerde geçen değerler, sıklığa göre */
export const filterOptions = (tasks: Task[]) => {
    const count = (vals: string[]) => {
        const m = new Map<string, number>();
        vals.forEach(v => m.set(v, (m.get(v) || 0) + 1));
        return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).map(([value, n]) => ({ value, n }));
    };
    return {
        units: count(tasks.map(unitOf)),
        people: count(tasks.map(personOf)),
        types: count(tasks.map(typeOf)),
        statuses: count(tasks.map(statusOf)),
        labels: count(tasks.flatMap(t => t.labels || [])),
    };
};

const fold = (s: string) => s.toLocaleLowerCase('tr-TR');

export const matchesFilter = (t: Task, f: TimelineFilter): boolean => {
    if (f.openOnly && t.status === TaskStatus.Done) return false;
    if (f.units.length && !f.units.includes(unitOf(t))) return false;
    if (f.people.length && !f.people.includes(personOf(t))) return false;
    if (f.types.length && !f.types.includes(typeOf(t))) return false;
    if (f.statuses.length && !f.statuses.includes(statusOf(t))) return false;
    if (f.labels.length && !(t.labels || []).some(l => f.labels.includes(l))) return false;
    const q = fold(f.text.trim());
    if (q && !fold(`${t.jiraId || ''} ${t.name} ${t.resourceName || ''} ${(t.labels || []).join(' ')}`).includes(q)) return false;
    return true;
};

export interface LaneKey { key: string; label: string }

/** Görevin kulvarı; etiket kulvarında görev birden çok kulvarda görünebilir */
export const laneKeysOf = (t: Task, mode: SwimlaneMode, ctx: { epics?: WorkPackage[]; parents?: Map<string, string> } = {}): LaneKey[] => {
    switch (mode) {
        case 'assignee': { const v = personOf(t); return [{ key: v, label: v }]; }
        case 'unit': { const v = unitOf(t); return [{ key: v, label: v === NONE ? 'Ekip yok' : v }]; }
        case 'type': { const v = typeOf(t); return [{ key: v, label: v === NONE ? 'Tür yok' : v }]; }
        case 'status': { const v = statusOf(t); return [{ key: v, label: v }]; }
        case 'epic': {
            const wp = (ctx.epics || []).find(w => (t.workPackageId && w.id === t.workPackageId) || (t.jiraEpicKey && w.jiraKey === t.jiraEpicKey));
            if (wp) return [{ key: wp.id, label: wp.name }];
            return t.jiraEpicKey ? [{ key: t.jiraEpicKey, label: t.jiraEpicKey }] : [{ key: NONE, label: 'Epic yok' }];
        }
        case 'parent': {
            const k = t.jiraParentKey?.trim();
            return k ? [{ key: k, label: `${k}${ctx.parents?.get(k) ? ` · ${ctx.parents.get(k)}` : ''}` }] : [{ key: NONE, label: 'Üst kayıt yok' }];
        }
        case 'label': {
            const ls = t.labels || [];
            return ls.length ? ls.map(l => ({ key: l, label: l })) : [{ key: NONE, label: 'Etiketsiz' }];
        }
        default: return [{ key: '*', label: 'Tümü' }];
    }
};

/** Kulvar listesi (görev sayısına göre; "yok" kulvarı sonda) */
export const buildSwimlanes = (tasks: Task[], mode: SwimlaneMode, ctx: Parameters<typeof laneKeysOf>[2] = {}): (LaneKey & { tasks: Task[] })[] => {
    const m = new Map<string, LaneKey & { tasks: Task[] }>();
    for (const t of tasks) for (const k of laneKeysOf(t, mode, ctx)) {
        if (!m.has(k.key)) m.set(k.key, { ...k, tasks: [] });
        m.get(k.key)!.tasks.push(t);
    }
    const empty = (k: string) => k === NONE || k === 'Atanmamış';
    return [...m.values()].sort((a, b) => Number(empty(a.key)) - Number(empty(b.key)) || b.tasks.length - a.tasks.length || a.label.localeCompare(b.label, 'tr'));
};
