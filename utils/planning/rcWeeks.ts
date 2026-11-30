import { Project } from '../../types';
import { buildSprintWindows } from '../taskToAllocation';

/**
 * Adlı sprintler (ör. RC1 … RC6) ve takvimdeki haftaları: geliştirme haftası,
 * yayın kilometre taşı (sprint sonu cuma – pazar) ve test haftası (sprint
 * takviminin test dönemi; paralel testte sonraki pazartesi kurulumla başlar).
 * Testler sekmesi ve Proje takvimi aynı haftaları gösterir.
 */
export interface RcWeek {
    name: string;
    version: number;
    start: Date;
    end: Date;
    releaseFrom: Date;
    releaseTo: Date;
    testStart: Date;
    testEnd: Date;
}

const fold = (s: string) => s.trim().toLocaleUpperCase('tr-TR');

export const rcWeeksOf = (project: Pick<Project, 'settings' | 'tasks'>): Map<string, RcWeek> => {
    const names = Object.entries(project.settings.sprintNames || {}).filter(([, n]) => n?.trim());
    const out = new Map<string, RcWeek>();
    if (!names.length) return out;
    const max = Math.max(...names.map(([k]) => Number(k)).filter(Number.isSafeInteger));
    const wins = buildSprintWindows(project as Project, Math.max(1, max));
    for (const [k, n] of names) {
        const w = wins.find(x => x.sprint === Number(k));
        if (!w) continue;
        const releaseTo = new Date(w.end);
        releaseTo.setDate(releaseTo.getDate() + ((7 - w.end.getDay()) % 7));
        out.set(fold(n), { name: n.trim(), version: w.sprint, start: w.start, end: w.end, releaseFrom: w.end, releaseTo, testStart: w.testStart, testEnd: w.testEnd });
    }
    return out;
};

/** Kaydın etiketlerinden sprint adıyla eşleşen ilki (ör. RC3) */
export const rcOfLabels = (labels: string[] | undefined, weeks: Map<string, RcWeek>): RcWeek | undefined => {
    for (const l of labels || []) { const w = weeks.get(fold(l)); if (w) return w; }
    return undefined;
};
