import { IssueType, PlanningSettings, SqueezeScore } from '../../types';
import { can } from '../permissions';
import { Identity } from '../rbac';

/**
 * Ekip ve kapasite › Planlama ayarları: birleşik yoğunluk ağırlıkları, kapanan
 * iş sinyali, iş türü ağırlıkları, sıkışma payı ve sapma eşiği. Çalışma alanında
 * tek kayıt olarak durur; PY, bölüm sorumlusu ve plan onaylayan değiştirir.
 */

export const SQUEEZE_SCORES: SqueezeScore[] = [1, 2, 3, 4, 5];

export const SQUEEZE_LABEL: Record<SqueezeScore, string> = {
    1: 'Rahat',
    2: 'Sakin',
    3: 'Olağan',
    4: 'Sıkışık',
    5: 'Çok sıkıştık',
};

export const ISSUE_TYPE_ORDER: IssueType[] = ['bug', 'task', 'improvement', 'feature', 'other'];

export const DEFAULT_PLANNING_SETTINGS: PlanningSettings = {
    weights: { squeeze: 0.5, worklog: 0.35, closed: 0.15 },
    shiftLowRecord: true,
    lowRecordThreshold: 0.7,
    useClosed: true,
    closedSources: { estimate: true, spent: true, type: true },
    typeWeights: { feature: 8, improvement: 6, task: 4, bug: 3, other: 4 },
    squeezeMargin: { 1: -0.1, 2: -0.05, 3: 0, 4: 0.1, 5: 0.2 },
    deviationThreshold: 0.15,
};

const num = (v: unknown, fallback: number, min: number, max: number): number => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    return Math.min(max, Math.max(min, n));
};

/** Kayıtlı (eksik ya da bozuk olabilecek) ayarı varsayılanlarla tamamlar, sınırlar içine alır */
export const planningSettingsOf = (stored?: Partial<PlanningSettings> | null): PlanningSettings => {
    const d = DEFAULT_PLANNING_SETTINGS;
    const s = stored || {};
    const w = s.weights || d.weights;
    let weights = { squeeze: num(w.squeeze, d.weights.squeeze, 0, 1), worklog: num(w.worklog, d.weights.worklog, 0, 1), closed: num(w.closed, d.weights.closed, 0, 1) };
    if (weights.squeeze + weights.worklog + weights.closed <= 0) weights = { ...d.weights };
    const tw = (s.typeWeights || {}) as Partial<Record<IssueType, number>>;
    const sm = (s.squeezeMargin || {}) as Partial<Record<SqueezeScore, number>>;
    const cs = s.closedSources || d.closedSources;
    return {
        weights,
        shiftLowRecord: typeof s.shiftLowRecord === 'boolean' ? s.shiftLowRecord : d.shiftLowRecord,
        lowRecordThreshold: num(s.lowRecordThreshold, d.lowRecordThreshold, 0, 1),
        useClosed: typeof s.useClosed === 'boolean' ? s.useClosed : d.useClosed,
        closedSources: {
            estimate: typeof cs.estimate === 'boolean' ? cs.estimate : true,
            spent: typeof cs.spent === 'boolean' ? cs.spent : true,
            type: typeof cs.type === 'boolean' ? cs.type : true,
        },
        typeWeights: Object.fromEntries(ISSUE_TYPE_ORDER.map(t => [t, num(tw[t], d.typeWeights[t], 0, 400)])) as Record<IssueType, number>,
        squeezeMargin: Object.fromEntries(SQUEEZE_SCORES.map(k => [k, num(sm[k], d.squeezeMargin[k], -0.9, 2)])) as Record<SqueezeScore, number>,
        deviationThreshold: num(s.deviationThreshold, d.deviationThreshold, 0.01, 1),
        ...(s.updatedAt ? { updatedAt: s.updatedAt } : {}),
        ...(s.updatedBy ? { updatedBy: s.updatedBy } : {}),
    };
};

export type SignalKey = 'squeeze' | 'worklog' | 'closed';

/** Ağırlıkları toplamı 1 olacak biçimde ölçekler; verilen sinyaller dışarıda kalır */
export const normalizedWeights = (settings: PlanningSettings, without: SignalKey[] = []): Record<SignalKey, number> => {
    const w = { ...settings.weights };
    if (!settings.useClosed) w.closed = 0;
    for (const k of without) w[k] = 0;
    const total = w.squeeze + w.worklog + w.closed;
    if (total <= 0) return { squeeze: 1, worklog: 0, closed: 0 };
    return { squeeze: w.squeeze / total, worklog: w.worklog / total, closed: w.closed / total };
};

/** Planlama ayarlarını değiştirebilir mi (sunucudaki kuralla aynı) */
export const canEditPlanningSettings = (id: Identity): boolean =>
    id.role === 'admin' || id.role === 'py' || id.role === 'bolum_sorumlu' || can(id, 'plan.approve');
