import { Allocation, Person, PlanningSettings, Project, SqueezeEntry, SqueezeScore, WorkspaceData } from '../types';
import { ActualsRow, ActualsSummary, ClosedWork } from './actualsSummary';
import { monthLeaveAA } from './availability';
import { effectiveWorkdays } from './planning/workdays';
import { normalizedWeights, SignalKey, SQUEEZE_LABEL } from './planning/planningSettings';
import { PersonWorkItem } from './personWorklog';
import { HOURS_PER_DAY } from './workforce';

/**
 * Sıkışma puanı ve birleşik yoğunluk.
 *
 * Sıkışma puanı iş paketi × ay girilir (1–5; boş ay 3 "olağan" sayılır).
 * İş paketine bağlanmamış tahsisler projenin "Genel" satırını kullanır.
 *
 * Kişinin o ayki sıkışma puanı, tahsisli olduğu iş paketlerinin puanlarının o
 * ayki plan AA'sına göre ağırlıklı ortalamasıdır. Birleşik yoğunluk bu puanı,
 * worklog doluluğunu (girilen saat ÷ çalışılabilir saat) ve kapanan işi
 * (kişinin kendi aylık ortalamasına oranı) Planlama ayarlarındaki ağırlıklarla
 * birleştirir. Verisi olmayan sinyalin payı diğerlerine dağılır.
 */

export const DEFAULT_SQUEEZE: SqueezeScore = 3;
export const GENERAL_ROW = 'Genel';
/** Sıkışma "yüksek" sayılan puan (dörtlü tabloda) */
export const HIGH_SQUEEZE = 3.5;

const r2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, lo = 1, hi = 5) => Math.min(hi, Math.max(lo, v));

const sameRow = (e: SqueezeEntry, wp?: string) => (e.workPackageId || '') === (wp || '');

export const squeezeOf = (project: Pick<Project, 'squeezeScores'>, year: number, month: number, workPackageId?: string): SqueezeScore | undefined =>
    (project.squeezeScores || []).find(e => e.year === year && e.month === month && sameRow(e, workPackageId))?.score;

/** Bir hücreyi yazar (score boşsa siler); sıralı yeni dizi döner */
export const setSqueeze = (entries: SqueezeEntry[] | undefined, year: number, month: number, workPackageId: string | undefined, score: SqueezeScore | null): SqueezeEntry[] => {
    const rest = (entries || []).filter(e => !(e.year === year && e.month === month && sameRow(e, workPackageId)));
    if (score !== null) rest.push({ year, month, ...(workPackageId ? { workPackageId } : {}), score });
    return rest.sort((a, b) => a.year - b.year || a.month - b.month || (a.workPackageId || '').localeCompare(b.workPackageId || ''));
};

/** Bir sonraki puan: boş → 3 → 4 → 5 → 1 → 2 → 3 */
export const nextSqueeze = (v: SqueezeScore | undefined): SqueezeScore => (v === undefined ? DEFAULT_SQUEEZE : v >= 5 ? 1 : ((v + 1) as SqueezeScore));

export const squeezeLabel = (score: number): string => SQUEEZE_LABEL[Math.round(clamp(score)) as SqueezeScore].toLocaleLowerCase('tr');

export interface SqueezeRow {
    key: string;
    projectId: string;
    projectName: string;
    workPackageId?: string;
    label: string;
    /** Süzgeçteki kişilerden bu satırda yıl içinde planı olan */
    people: number;
    scores: (SqueezeScore | undefined)[]; // 12 ay
    average: number | null; // girilmiş ayların ortalaması
}

/** Projenin sıkışma satırları: "Genel" ve iş paketleri. Kişi sayısı süzgeçteki kişilerden */
export const squeezeRows = (project: Project, allocations: Allocation[], year: number, personIds?: Set<string>): SqueezeRow[] => {
    const allocs = allocations.filter(a => a.projectId === project.id && a.year === year && (!personIds || personIds.has(a.personId)) && Object.values(a.plan || {}).some(v => (v || 0) > 0));
    const wpIds = new Set((project.workPackages || []).map(w => w.id));
    const peopleOf = (wp?: string) => new Set(allocs.filter(a => (wp ? a.workPackageId === wp : !a.workPackageId || !wpIds.has(a.workPackageId))).map(a => a.personId)).size;
    const row = (wp: string | undefined, label: string): SqueezeRow => {
        const scores = Array.from({ length: 12 }, (_, i) => squeezeOf(project, year, i + 1, wp));
        const given = scores.filter((v): v is SqueezeScore => v !== undefined);
        return {
            key: `${project.id}:${wp || ''}`, projectId: project.id, projectName: project.name, workPackageId: wp, label,
            people: peopleOf(wp), scores, average: given.length ? r2(given.reduce((a, b) => a + b, 0) / given.length) : null,
        };
    };
    return [row(undefined, GENERAL_ROW), ...(project.workPackages || []).map(w => row(w.id, w.name))];
};

/** Satırın boş aylarını (1..upto) verilen puanla doldurur */
export const fillEmpty = (entries: SqueezeEntry[] | undefined, year: number, workPackageId: string | undefined, upto: number, score: SqueezeScore = DEFAULT_SQUEEZE): SqueezeEntry[] => {
    let out = entries || [];
    for (let m = 1; m <= upto; m++) {
        if (!out.some(e => e.year === year && e.month === m && sameRow(e, workPackageId))) out = setSqueeze(out, year, m, workPackageId, score);
    }
    return out;
};

/** Projenin bütün satırlarında bir ayı önceki aydan kopyalar (önceki ay boşsa hücre değişmez) */
export const copyFromPrevious = (project: Project, year: number, month: number): SqueezeEntry[] => {
    let out = project.squeezeScores || [];
    if (month < 2) return out;
    for (const wp of [undefined, ...(project.workPackages || []).map(w => w.id)]) {
        const prev = squeezeOf(project, year, month - 1, wp);
        if (prev !== undefined) out = setSqueeze(out, year, month, wp, prev);
    }
    return out;
};

export interface SqueezePart {
    projectId: string;
    projectName: string;
    label: string;
    score: number;
    aa: number;
    /** Puan girilmiş mi (girilmemişse 3 sayıldı) */
    scored: boolean;
    /** Kırılımı yetkine kapalı (birkaç proje tek satırda) */
    hidden?: boolean;
}

export interface MonthSqueeze {
    score: number;
    parts: SqueezePart[];
    /** Ağırlığın puanı girilmiş satırlardan gelen payı */
    scoredShare: number;
}

const wpRowOf = (project: Project, wp?: string): string | undefined => (wp && (project.workPackages || []).some(w => w.id === wp) ? wp : undefined);

/**
 * Kişinin ayki sıkışma puanı: tahsisli olduğu iş paketlerinin puanları, o ayki
 * plan AA'sıyla ağırlıklı. Görünmeyen projeler tek satırda toplanır.
 */
export const personMonthSqueeze = (ws: Pick<WorkspaceData, 'projects' | 'allocations'>, personId: string, year: number, month: number, visible?: Set<string>): MonthSqueeze | null => {
    const projects = new Map(ws.projects.map(p => [p.id, p]));
    const parts = new Map<string, SqueezePart>();
    for (const a of ws.allocations) {
        if (a.personId !== personId || a.year !== year) continue;
        const aa = a.plan?.[month] || 0;
        if (aa <= 0) continue;
        const project = projects.get(a.projectId);
        const wp = project ? wpRowOf(project, a.workPackageId) : undefined;
        const given = project ? squeezeOf(project, year, month, wp) : undefined;
        const score = given ?? DEFAULT_SQUEEZE;
        const hidden = !!visible && !visible.has(a.projectId);
        const key = hidden ? 'hidden' : `${a.projectId}:${wp || ''}`;
        const cur = parts.get(key);
        if (cur) {
            const total = cur.aa + aa;
            cur.score = (cur.score * cur.aa + score * aa) / total;
            cur.aa = total;
            cur.scored = cur.scored || given !== undefined;
        } else {
            parts.set(key, hidden
                ? { projectId: '', projectName: 'Diğer projeler', label: 'kırılım yetkine kapalı', score, aa, scored: given !== undefined, hidden: true }
                : { projectId: a.projectId, projectName: project?.name || 'Silinmiş proje', label: wp ? project!.workPackages.find(w => w.id === wp)!.name : GENERAL_ROW, score, aa, scored: given !== undefined });
        }
    }
    const list = [...parts.values()].sort((a, b) => b.aa - a.aa);
    const total = list.reduce((s, p) => s + p.aa, 0);
    if (total <= 0) return null;
    return {
        score: r2(list.reduce((s, p) => s + p.score * p.aa, 0) / total),
        parts: list.map(p => ({ ...p, score: r2(p.score), aa: r2(p.aa) })),
        scoredShare: r2(list.filter(p => p.scored).reduce((s, p) => s + p.aa, 0) / total),
    };
};

/** Projenin ayki sıkışma puanı: iş paketi puanları, süzgeçteki kişilerin plan AA'sıyla ağırlıklı */
export const projectMonthSqueeze = (project: Project, allocations: Allocation[], year: number, month: number, personIds?: Set<string>): { score: number; scored: boolean } | null => {
    let total = 0, acc = 0, scoredAA = 0;
    for (const a of allocations) {
        if (a.projectId !== project.id || a.year !== year || (personIds && !personIds.has(a.personId))) continue;
        const aa = a.plan?.[month] || 0;
        if (aa <= 0) continue;
        const given = squeezeOf(project, year, month, wpRowOf(project, a.workPackageId));
        total += aa;
        acc += (given ?? DEFAULT_SQUEEZE) * aa;
        if (given !== undefined) scoredAA += aa;
    }
    if (total <= 0) {
        // Plan yoksa girilmiş satırların düz ortalaması
        const given = (project.squeezeScores || []).filter(e => e.year === year && e.month === month);
        return given.length ? { score: r2(given.reduce((s, e) => s + e.score, 0) / given.length), scored: true } : null;
    }
    return { score: r2(acc / total), scored: scoredAA > 0 };
};

// ── Birleşik yoğunluk ────────────────────────────────────────────────────────

/** Worklog doluluğu → 1–5: %75 olağan (3), %100 → 4, %125 ve üstü → 5 */
export const worklogScore = (utilization: number): number => r2(clamp(utilization * 4));
/** Kapanan iş, kişinin aylık ortalamasına oranı → 1–5: ortalama 3, iki katı 5, hiç yok 1 */
export const closedScore = (ratio: number): number => r2(clamp(3 + 2 * (ratio - 1)));

export interface IntensityMonth {
    month: number;
    squeeze: MonthSqueeze | null;
    worklog: { hours: number; capacityHours: number; utilization: number; recordShare: number; score: number } | null;
    closed: { units: number; average: number; ratio: number; score: number } | null;
    /** Kullanılan ağırlıklar (toplamı 1) */
    weights: Record<SignalKey, number>;
    /** Worklog payı düşük kayıt yüzünden sıkışmaya kaydırıldı */
    shifted: boolean;
    combined: number | null;
}

interface IntensityOptions {
    year: number;
    person: Person;
    items: PersonWorkItem[];
    closed?: Pick<ClosedWork, 'personUnits'>;
    settings: PlanningSettings;
    leaves: WorkspaceData['leaves'];
    /** Hesaba giren tamamlanmış ay sayısı */
    through: number;
    visible?: Set<string>;
}

/** Kişinin aylık birleşik yoğunluğu (1..through) */
export const personIntensity = (ws: Pick<WorkspaceData, 'projects' | 'allocations'>, o: IntensityOptions): IntensityMonth[] => {
    const { year, person, settings, through } = o;
    const leaves = o.leaves || [];
    const mine = o.items.filter(it => it.personId === person.id && it.date.startsWith(`${year}-`));
    const hasWorklog = mine.length > 0;
    const units = o.closed?.personUnits[person.id];
    const closedAvg = units ? units.slice(0, through).reduce((a, b) => a + b, 0) / Math.max(1, through) : 0;
    const out: IntensityMonth[] = [];
    for (let m = 1; m <= through; m++) {
        const squeeze = personMonthSqueeze(ws, person.id, year, m, o.visible);
        const days = effectiveWorkdays(year, m);
        const avail = person.availableAA ?? 1;
        const leaveAA = monthLeaveAA(leaves, person.id, year, m);
        const capAA = Math.max(0, avail - leaveAA);
        const capacityHours = capAA * days * HOURS_PER_DAY;
        const prefix = `${year}-${String(m).padStart(2, '0')}-`;
        const monthItems = mine.filter(it => it.date.startsWith(prefix));
        const hours = monthItems.reduce((s, it) => s + it.hours, 0);
        const availDays = days * (avail > 0 ? capAA / avail : 0);
        const recordShare = availDays > 0 ? Math.min(1, new Set(monthItems.map(it => it.date)).size / availDays) : 0;
        const worklog = hasWorklog && capacityHours > 0
            ? { hours: r2(hours), capacityHours: r2(capacityHours), utilization: r2(hours / capacityHours), recordShare: r2(recordShare), score: worklogScore(hours / capacityHours) }
            : null;
        const closed = settings.useClosed && units && closedAvg > 0
            ? { units: r2(units[m - 1]), average: r2(closedAvg), ratio: r2(units[m - 1] / closedAvg), score: closedScore(units[m - 1] / closedAvg) }
            : null;
        const shifted = !!worklog && settings.shiftLowRecord && worklog.recordShare < settings.lowRecordThreshold;
        const without: SignalKey[] = [];
        if (!squeeze) without.push('squeeze');
        if (!worklog) without.push('worklog');
        if (!closed) without.push('closed');
        let weights = normalizedWeights(settings, without);
        if (!squeeze && !worklog && !closed) weights = { squeeze: 0, worklog: 0, closed: 0 };
        if (shifted && squeeze) weights = { squeeze: weights.squeeze + weights.worklog, worklog: 0, closed: weights.closed };
        const combined = squeeze || worklog || closed
            ? r2((squeeze?.score || 0) * weights.squeeze + (worklog?.score || 0) * weights.worklog + (closed?.score || 0) * weights.closed)
            : null;
        out.push({ month: m, squeeze, worklog, closed, weights: { squeeze: r2(weights.squeeze), worklog: r2(weights.worklog), closed: r2(weights.closed) }, shifted, combined });
    }
    return out;
};

// ── Plan sapması × sıkışma ───────────────────────────────────────────────────

export type Quadrant = 'overHigh' | 'overLow' | 'underHigh' | 'underLow';

export const QUADRANT_META: Record<Quadrant, { title: string; advice: string }> = {
    overHigh: { title: 'Gerçek ihtiyaç az planlanmış', advice: "Planın üstünde ve sıkışık: 2027'de artırılmalı." },
    overLow: { title: 'Plan eksik ama ekip yetişmiş', advice: 'Planın üstünde, sıkışma düşük.' },
    underHigh: { title: 'Kayıt eksik ya da dış iş yükü', advice: 'Planın altında ama sıkışık: incelemek gerekir.' },
    underLow: { title: 'Fazla planlanmış', advice: "Planın altında ve rahat: 2027'de azaltılabilir." },
};

export interface MatrixItem {
    row: ActualsRow;
    month: number;
    plan: number;
    actual: number;
    deviation: number;
    squeeze: number;
}

export interface DeviationMatrix {
    cells: Record<Quadrant, MatrixItem[]>;
    /** Eşik içinde kalan (plana uygun) puanlı proje × ay */
    onPlan: number;
    /** Sapan ama sıkışma puanı girilmemiş proje × ay */
    unscored: number;
}

/** Görünür projelerin tamamlanmış aylarını sapma (eşik) ve sıkışmaya (≥ 3,5 yüksek) göre ayırır */
export const deviationMatrix = (s: ActualsSummary, ws: Pick<WorkspaceData, 'projects' | 'allocations'>, people: Person[], threshold: number): DeviationMatrix => {
    const ids = new Set(people.map(p => p.id));
    const projects = new Map(ws.projects.map(p => [p.id, p]));
    const cells: Record<Quadrant, MatrixItem[]> = { overHigh: [], overLow: [], underHigh: [], underLow: [] };
    let onPlan = 0, unscored = 0;
    for (const row of s.groups.flatMap(g => g.rows)) {
        const project = row.kind === 'project' && row.projectId ? projects.get(row.projectId) : undefined;
        if (!project) continue;
        for (let m = 1; m <= s.through; m++) {
            const plan = row.plan[m - 1], actual = row.actual[m - 1];
            if (plan <= 0.004) continue;
            const deviation = (actual - plan) / plan;
            const sq = projectMonthSqueeze(project, ws.allocations, s.year, m, ids);
            if (Math.abs(deviation) <= threshold) { if (sq?.scored) onPlan++; continue; }
            if (!sq?.scored) { unscored++; continue; }
            const high = sq.score >= HIGH_SQUEEZE;
            const q: Quadrant = deviation > 0 ? (high ? 'overHigh' : 'overLow') : (high ? 'underHigh' : 'underLow');
            cells[q].push({ row, month: m, plan, actual, deviation: r2(deviation), squeeze: sq.score });
        }
    }
    for (const q of Object.keys(cells) as Quadrant[]) cells[q].sort((a, b) => Math.abs(b.deviation) - Math.abs(a.deviation));
    return { cells, onPlan, unscored };
};
