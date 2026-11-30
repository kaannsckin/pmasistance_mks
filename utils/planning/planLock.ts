import type { Task } from '../../types';

/**
 * Görev düzeyinde alan bazlı plan kilidi.
 *
 * Plan (RC etiketi, sorumlu, efor, çok haftalık yayılım, durum kararı) uygulamada
 * ya da toplu plan yamasıyla (MCP `apply_plan_patch`) belirlendiyse, bir sonraki
 * Jira eşitlemesi bu alanları ezmemelidir. Kilitli alan Jira'dan farklı bir değerle
 * gelirse yereldeki değer korunur, Jira'daki değer `jiraPlanDiff`'e "Jira farkı"
 * olarak yazılır (Jira'ya geri yazma ya da kilidi açma kararı kullanıcınındır).
 *
 * Not: `core.planLocks` yıllık tahsis planının onay kilididir (proje × yıl); görev
 * alanlarıyla ilgisi olmadığı için bu kilit görevin üzerinde tutulur.
 */
export const PLAN_LOCK_FIELDS = ['labels', 'resourceName', 'time', 'sprintSpan', 'version', 'status', 'includeInSprints'] as const;
export type PlanLockField = typeof PLAN_LOCK_FIELDS[number];

export interface TaskPlanLock {
    labels?: boolean;
    resourceName?: boolean;
    time?: boolean;
    sprintSpan?: boolean;
    version?: boolean;
    status?: boolean;
    includeInSprints?: boolean;
    /** Kilidin konduğu an ve kaynağı (ör. "import:gib-plan:20261201") */
    at?: string;
    source?: string;
}

export interface JiraPlanDiffEntry {
    /** Jira'nın getirdiği (uygulanmayan) değer, okunur biçimde */
    jira: string;
    /** Yereldeki (korunan) değer */
    local: string;
    at: string;
}
export type JiraPlanDiff = Partial<Record<PlanLockField, JiraPlanDiffEntry>>;

/** Plan yaması için varsayılan kilit: RC etiketi, sorumlu, efor ve yayılım */
export const DEFAULT_PLAN_LOCK: Omit<TaskPlanLock, 'at' | 'source'> = { labels: true, resourceName: true, time: true, sprintSpan: true };

const show = (f: PlanLockField, v: unknown): string => {
    if (v === undefined || v === null || v === '') return '—';
    if (f === 'labels') return [...(v as string[])].sort().join(', ') || '—';
    if (f === 'time') { const t = v as Task['time']; return `${t.best}/${t.avg}/${t.worst} g`; }
    return String(v);
};

const same = (f: PlanLockField, a: unknown, b: unknown): boolean => show(f, a) === show(f, b);

export const lockedFields = (t: Pick<Task, 'planLock'>): PlanLockField[] =>
    t.planLock ? PLAN_LOCK_FIELDS.filter(f => t.planLock![f]) : [];

/**
 * Eşitleme sonucu `next`'i, `before`'daki kilitli alanlara geri döndürür. Jira farklı bir
 * değer getirdiyse farkı `jiraPlanDiff`'e yazar; Jira yereldeki değere yetiştiyse farkı siler.
 */
export const keepLockedFields = (before: Task, next: Task, now = new Date().toISOString()): { task: Task; diffs: PlanLockField[] } => {
    const fields = lockedFields(before);
    if (!fields.length) return { task: next, diffs: [] };
    const out: Task = { ...next };
    const diff: JiraPlanDiff = { ...(before.jiraPlanDiff || {}) };
    const diffs: PlanLockField[] = [];
    for (const f of fields) {
        const local = before[f as keyof Task];
        const remote = next[f as keyof Task];
        (out as unknown as Record<string, unknown>)[f] = local;
        if (same(f, local, remote)) { delete diff[f]; continue; }
        diffs.push(f);
        diff[f] = { jira: show(f, remote), local: show(f, local), at: diff[f]?.jira === show(f, remote) ? diff[f]!.at : now };
    }
    if (Object.keys(diff).length) out.jiraPlanDiff = diff; else delete out.jiraPlanDiff;
    return { task: out, diffs };
};

/** Eşitleme sonrası görev listesine kilitleri uygular; değişen kayıtların Jira farkı sayısını döndürür */
export const applyPlanLocks = (before: Task[], after: Task[], now = new Date().toISOString()): { tasks: Task[]; diffKeys: string[] } => {
    const byId = new Map(before.map(t => [t.id, t]));
    const diffKeys: string[] = [];
    const tasks = after.map(t => {
        const b = byId.get(t.id);
        if (!b?.planLock) return t;
        const r = keepLockedFields(b, t, now);
        if (r.diffs.length) diffKeys.push(`${t.jiraId || t.id}: ${r.diffs.join(', ')}`);
        return r.task;
    });
    return { tasks, diffKeys };
};

/** Görevlere kilit koyar (yoksa ekler, varsa alanları birleştirir) */
export const lockTasks = (tasks: Task[], ids: Iterable<string>, lock: Omit<TaskPlanLock, 'at' | 'source'> = DEFAULT_PLAN_LOCK, source?: string, now = new Date().toISOString()): Task[] => {
    const set = new Set(ids);
    return tasks.map(t => (set.has(t.id) || (t.jiraId && set.has(t.jiraId)))
        ? { ...t, planLock: { ...(t.planLock || {}), ...lock, at: now, ...(source ? { source } : {}) } }
        : t);
};

export const unlockTask = (t: Task, fields?: PlanLockField[]): Task => {
    if (!t.planLock) return t;
    if (!fields) { const { planLock: _l, jiraPlanDiff: _d, ...rest } = t; return rest as Task; }
    const lock = { ...t.planLock };
    const diff = { ...(t.jiraPlanDiff || {}) };
    fields.forEach(f => { delete lock[f]; delete diff[f]; });
    const out: Task = { ...t, planLock: lock, jiraPlanDiff: Object.keys(diff).length ? diff : undefined };
    if (!lockedFields(out).length) { delete out.planLock; delete out.jiraPlanDiff; }
    return out;
};
