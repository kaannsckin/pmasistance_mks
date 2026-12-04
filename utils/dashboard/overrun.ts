import { Task } from '../../types';

/**
 * Tahmini aşan kayıtlar: Jira'daki ilk tahmin (Original Estimate) ile
 * worklog'larla girilen harcanan süre (Time Spent) karşılaştırılır. Harcanan,
 * tahmini eşikten (varsayılan %25) FAZLA aşan kayıtlar, aşım oranına göre
 * büyükten küçüğe sıralanır. Tahmini olmayan ya da harcanan süresi girilmemiş
 * kayıt listeye girmez. Durum (açık / çözüldü / kapandı) süzülmez; süzgeç
 * bileşenin ayarındadır.
 */

export const DEFAULT_OVERRUN_PCT = 25;

export interface EstimateOverrun {
    task: Task;
    /** İlk tahmin (saat) */
    estimate: number;
    /** Harcanan (saat) */
    spent: number;
    /** Tahminin üstündeki saat */
    overHours: number;
    /** Tahmine göre aşım yüzdesi (ör. 50 = tahminin 1,5 katı harcandı) */
    overPct: number;
}

/** Eşik yüzdesi: geçersizse varsayılan */
export const overrunThreshold = (pct: number | undefined): number =>
    typeof pct === 'number' && Number.isFinite(pct) && pct >= 0 ? pct : DEFAULT_OVERRUN_PCT;

export const estimateOverruns = (tasks: Task[], thresholdPct?: number): EstimateOverrun[] => {
    const limit = overrunThreshold(thresholdPct);
    const rows: EstimateOverrun[] = [];
    for (const task of tasks) {
        const estimate = task.originalEstimateHours;
        const spent = task.actualHours;
        if (!estimate || estimate <= 0 || spent === undefined || !Number.isFinite(spent)) continue;
        const overHours = spent - estimate;
        const overPct = overHours / estimate * 100;
        // Kayan nokta payı: 8 sa tahminde tam 10 sa (%25) eşiği aşmış sayılmaz
        if (overPct - limit > 1e-9) rows.push({ task, estimate, spent, overHours, overPct });
    }
    return rows.sort((a, b) => b.overPct - a.overPct || b.overHours - a.overHours || (a.task.jiraId || a.task.name).localeCompare(b.task.jiraId || b.task.name, 'tr'));
};
