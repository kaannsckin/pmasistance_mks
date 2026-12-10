import type { Project } from '../../types';
import { buildSprintWindows } from '../taskToAllocation';

export interface RcNameSuggestion {
    version: number;
    name: string;
    start: Date;
    end: Date;
    /** Sprintin şimdiki adı (varsa; RC adı bunun yerine geçer) */
    previous?: string;
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * RC planı için sprint adı önerisi (UI-AKS-03): geliştirmesi sürmekte ya da başlamamış
 * ilk sprintten (proje takvimiyle aynı başlangıç) itibaren ardışık sprintlere RC1, RC2 …
 */
export const suggestRcNames = (project: Pick<Project, 'settings'>, today: Date = new Date(), count = 3): RcNameSuggestion[] => {
    const n = Math.max(1, Math.min(12, Math.round(count)));
    const all = buildSprintWindows(project as Project, 200);
    const first = all.findIndex(w => dayStart(w.end) >= dayStart(today));
    if (first < 0) return [];
    return all.slice(first, first + n).map((w, i) => {
        const previous = project.settings.sprintNames?.[w.sprint]?.trim();
        return { version: w.sprint, name: `RC${i + 1}`, start: w.start, end: w.end, ...(previous ? { previous } : {}) };
    });
};
