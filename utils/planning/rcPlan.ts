import type { Project, Task } from '../../types';

/**
 * RC (adlı sprint) ataması: etiket esas.
 *
 * GİB gibi RC ile yürüyen projelerde görevin bitiş RC'si Jira/pano etiketiyle
 * (`RC1` … `RC6`) belirlenir; `sprintSpan` bitiş RC'sinden geriye kaç hafta
 * sürdüğünü söyler. Uygulamanın takvim/sprint/kaynak hesapları ise başlangıç
 * sprintini `version`, süreyi `sprintSpan` (ileriye) olarak okur. Bu dosya iki
 * gösterimi eşler:
 *
 *   etiket RCn + sprintSpan k  ⇔  version = n − k + 1, sprintSpan = k
 *
 * Etiketi sprint adıyla eşleşen görevde `version` etiketten türetilir (yükleme
 * sırasında); takvimde sprint/süre değişince RC etiketi yeni bitiş sprintine
 * taşınır. Sprint adı tanımlı değilse (RC'siz projeler) hiçbir şey değişmez.
 */

const fold = (s: string) => s.trim().toLocaleUpperCase('tr-TR');

/** Sprint adı (büyük harf) → sprint numarası */
export const sprintNumberByName = (sprintNames: Record<string, string> | undefined): Map<string, number> => {
    const out = new Map<string, number>();
    for (const [k, n] of Object.entries(sprintNames || {})) {
        const v = Number(k);
        if (n?.trim() && Number.isSafeInteger(v) && v > 0) out.set(fold(n), v);
    }
    return out;
};

/** Görevin etiketlerindeki RC (bitiş sprinti); birden çoksa en geç olanı */
export const rcEndOfLabels = (labels: string[] | undefined, byName: Map<string, number>): number | undefined => {
    let end: number | undefined;
    for (const l of labels || []) {
        const v = byName.get(fold(l));
        if (v !== undefined && (end === undefined || v > end)) end = v;
    }
    return end;
};

export const isRcLabel = (label: string, byName: Map<string, number>) => byName.has(fold(label));

/** Etiketten görevin sprint penceresi: [başlangıç, bitiş] */
export const rcWindowOf = (t: Pick<Task, 'labels' | 'sprintSpan' | 'version'>, byName: Map<string, number>): { start: number; end: number } | null => {
    const end = rcEndOfLabels(t.labels, byName);
    if (end === undefined) return null;
    const span = Math.max(1, Math.round(t.sprintSpan || 1));
    return { start: Math.max(1, end - span + 1), end };
};

/** Etiketi olan görevin `version` / `sprintSpan` değerini etiketten türetir (değişmeyen aynı nesne kalır) */
export const alignTaskToRcLabel = (t: Task, byName: Map<string, number>): Task => {
    const w = rcWindowOf(t, byName);
    if (!w) return t;
    const span = w.end - w.start + 1;
    if ((t.version || 0) === w.start && (t.sprintSpan || 1) === span) return t;
    const next: Task = { ...t, version: w.start, sprintSpan: span > 1 ? span : undefined };
    if (next.sprintSpan === undefined) delete next.sprintSpan;
    return next;
};

export const alignRcVersions = <P extends Pick<Project, 'tasks' | 'settings'>>(project: P): P => {
    const byName = sprintNumberByName(project.settings?.sprintNames);
    if (!byName.size || !project.tasks?.length) return project;
    let changed = false;
    const tasks = project.tasks.map(t => { const n = alignTaskToRcLabel(t, byName); if (n !== t) changed = true; return n; });
    return changed ? { ...project, tasks } : project;
};

/**
 * Takvimde sprint/süre değişince RC etiketini yeni bitiş sprintine taşır.
 * Yalnız zaten RC etiketi olan ya da sprinti adlı olan görevde etiket yazılır; Havuz'a
 * (version 0) düşen görevden RC etiketi kaldırılır.
 */
export const withRcLabelForVersion = (t: Task, sprintNames: Record<string, string> | undefined): Task => {
    const byName = sprintNumberByName(sprintNames);
    if (!byName.size) return t;
    const labels = t.labels || [];
    const others = labels.filter(l => !isRcLabel(l, byName));
    const v = t.version || 0;
    const end = v > 0 ? v + Math.max(1, t.sprintSpan || 1) - 1 : 0;
    const name = end > 0 ? sprintNames?.[String(end)]?.trim() : '';
    const hadRc = others.length !== labels.length;
    if (!name && !hadRc) return t;
    const next = name ? [...others, name] : others;
    if (next.length === labels.length && next.every((l, i) => l === labels[i])) return t;
    return { ...t, labels: next };
};
