import { Project, ProjectSettings, Task, TaskStatus } from '../types';
import { developerNetDays, sprintCalendar } from './sprintCalendar';
import { calculatePertFuzzyPert } from './timeline';
import { buildSprintWindows } from './taskToAllocation';
import { isInSprint, lastSprintOf, sprintSpanOf } from './sprintSpan';

/**
 * Zaman çizelgesi (sprint planı) hesapları. Klasik sprint panosuyla aynı
 * kurallar: sprint = hafta × 5 iş günü, ardından test dönemi; kapasite birim
 * bazında efor günü (net iş günü × katılım), yük = PERT eforu. Katılım oranı
 * yalnız kapasitede bir kez sayılır: %50 katılımlı kişinin 6 günlük işi 6 gün
 * yüktür, kişinin 11 günlük sprintteki kapasitesi 5,5 gündür.
 */

export interface LaneUnitLoad {
    unit: string;
    load: number; // gün
    capacity: number; // gün
}

export interface SprintLane {
    version: number; // 0 = Havuz
    tasks: Task[];
    done: number;
    start?: Date;
    end?: Date;
    testStart?: Date;
    testEnd?: Date;
    load: number;
    capacity: number;
    units: LaneUnitLoad[];
    /** Kapasitesi aşılan birimler */
    overloaded: string[];
}

const UNASSIGNED = 'Atanmamış';

/** Görevin sprinte yüklediği efor (gün): PERT. Katılım kapasite tarafında sayılır. */
export const taskLoadDays = (task: Task): number => calculatePertFuzzyPert(task.time).pert;

export const lastPlannedSprint = (project: Project): number => Math.max(0,
    ...project.tasks.filter(task => task.includeInSprints !== false).map(lastSprintOf),
    ...Object.keys(project.settings.sprintNames || {}).map(Number).filter(Number.isSafeInteger),
    ...Object.values(project.settings.jiraSprintImports || {}).map(sprint => sprint.localSprint).filter(Number.isSafeInteger));

/**
 * Sprint numaralarının yer değiştirmesi, adları ve Jira kaynak bağlantılarını da taşır.
 * Varsayılan biçimdeki ad ("Sprint 5") yeni numarayla yazılır; özel ad aynen taşınır.
 */
export const shiftSprintSettings = (settings: ProjectSettings, at: number, direction: 1 | -1): ProjectSettings => {
    const move = (sprint: number) => sprint < at ? sprint : sprint === at && direction === -1 ? undefined : sprint + direction;
    const sprintNames = Object.fromEntries(Object.entries(settings.sprintNames || {}).flatMap(([key, name]) => {
        const target = move(Number(key));
        return target === undefined ? [] : [[target, name.trim() === `Sprint ${key}` ? `Sprint ${target}` : name]];
    }));
    const jiraSprintImports = Object.fromEntries(Object.entries(settings.jiraSprintImports || {}).flatMap(([key, source]) => {
        const target = move(source.localSprint);
        return target === undefined ? [] : [[key, { ...source, localSprint: target }]];
    }));
    return { ...settings, sprintNames, ...(settings.jiraSprintImports ? { jiraSprintImports } : {}) };
};

/**
 * `at` numaralı sprintin önüne boş sprint ekler (o ve sonraki sprintler bir
 * kayar). `at` son sprintten büyükse sona eklenir; görevi olmayan sprint
 * adıyla kalıcıdır (ad verilmezse "Sprint N").
 */
export const insertSprint = (project: Project, at: number, name?: string): Project => {
    const last = lastPlannedSprint(project);
    const n = Math.max(1, Math.min(at, last + 1));
    const settings = shiftSprintSettings(project.settings, n, 1);
    const label = name?.trim();
    const atEnd = n > last;
    return {
        ...project,
        settings: label || atEnd ? { ...settings, sprintNames: { ...(settings.sprintNames || {}), [n]: label || `Sprint ${n}` } } : settings,
        tasks: project.tasks.map(t => (t.version >= n ? { ...t, version: t.version + 1 } : t)),
    };
};

/** `n` numaralı sprinti siler: içindeki görevler Havuz'a (Bekleyen) döner, sonraki sprintler bir öne kayar. */
export const deleteSprint = (project: Project, n: number): Project => ({
    ...project,
    settings: shiftSprintSettings(project.settings, n, -1),
    tasks: project.tasks.map(t => (t.version === n ? { ...t, version: 0, status: TaskStatus.Backlog } : t.version > n ? { ...t, version: t.version - 1 } : t)),
});

/** Bir sprintte birim başına kapasite (gün): (hafta×5 − test günü) × katılım */
export const unitCapacities = (project: Project): Map<string, number> => {
    const net = developerNetDays(project.settings);
    const caps = new Map<string, number>();
    project.resources.forEach(r => {
        const unit = r.unit || UNASSIGNED;
        caps.set(unit, (caps.get(unit) || 0) + net * ((r.participation || 0) / 100));
    });
    return caps;
};

/**
 * Havuz + sprint şeritleri. Sprint planına dahil olmayan görevler gösterilmez.
 * `extraLanes`: henüz görevi olmayan, kullanıcının eklediği boş sprintler.
 */
export const buildLanes = (project: Project, extraLanes = 0): SprintLane[] => {
    const planned = project.tasks.filter(t => t.includeInSprints !== false);
    const maxVersion = lastPlannedSprint(project) + extraLanes;
    const windows = buildSprintWindows(project, maxVersion);
    const caps = unitCapacities(project);

    return Array.from({ length: maxVersion + 1 }, (_, v) => {
        // Birden çok sprinte yayılan görev her sprintte görünür, eforu sprintlere eşit bölünür.
        const tasks = planned.filter(t => isInSprint(t, v));
        const loads = new Map<string, number>();
        tasks.forEach(t => {
            const unit = t.unit || UNASSIGNED;
            loads.set(unit, (loads.get(unit) || 0) + taskLoadDays(t) / sprintSpanOf(t));
        });
        const unitNames = v === 0 ? [...loads.keys()] : [...new Set([...caps.keys(), ...loads.keys()])];
        const units = unitNames
            .map(unit => ({ unit, load: round1(loads.get(unit) || 0), capacity: v === 0 ? 0 : round1(caps.get(unit) || 0) }))
            .filter(u => u.load > 0 || u.capacity > 0)
            .sort((a, b) => b.load - a.load || a.unit.localeCompare(b.unit, 'tr'));
        const w = v > 0 ? windows[v - 1] : undefined;
        return {
            version: v,
            tasks,
            done: tasks.filter(t => t.status === TaskStatus.Done).length,
            start: w?.start,
            end: w?.end,
            testStart: w?.testStart,
            testEnd: w?.testEnd,
            load: round1(units.reduce((s, u) => s + u.load, 0)),
            capacity: round1(units.reduce((s, u) => s + u.capacity, 0)),
            units,
            overloaded: v === 0 ? [] : units.filter(u => u.load > u.capacity + 1e-9).map(u => u.unit),
        };
    });
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Plan aralığı: ilk sprint başı → son test bitişi */
export const laneRange = (lanes: SprintLane[]): { start: Date; end: Date } | null => {
    const dated = lanes.filter(l => l.start && l.testEnd);
    if (!dated.length) return null;
    return { start: dated[0].start!, end: dated[dated.length - 1].testEnd! };
};

const DAY = 86_400_000;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Tarihin aralıktaki konumu (0-100); aralık dışındaysa null */
export const positionPct = (date: Date, range: { start: Date; end: Date }): number | null => {
    const total = dayStart(range.end) - dayStart(range.start) + DAY;
    const at = dayStart(date) - dayStart(range.start);
    if (at < 0 || at >= total) return null;
    return (at / total) * 100;
};

/** Aralık içindeki parçanın sol kenarı ve genişliği (yüzde) */
export const segmentPct = (from: Date, to: Date, range: { start: Date; end: Date }): { left: number; width: number } => {
    const total = dayStart(range.end) - dayStart(range.start) + DAY;
    const left = ((dayStart(from) - dayStart(range.start)) / total) * 100;
    const width = ((dayStart(to) - dayStart(from) + DAY) / total) * 100;
    return { left, width };
};

/** Bugünün düştüğü sprint (test dönemi dahil); yoksa null */
export const currentLaneVersion = (lanes: SprintLane[], now: Date = new Date()): number | null => {
    const t = dayStart(now);
    // Paralel testte bir gün hem önceki sprintin testine hem yeni sprintin geliştirmesine düşer; geliştirme önce gelir.
    const developing = lanes.find(l => l.start && l.end && dayStart(l.start) <= t && t <= dayStart(l.end));
    const hit = developing || lanes.find(l => l.start && l.testEnd && dayStart(l.start) <= t && t <= dayStart(l.testEnd));
    return hit ? hit.version : null;
};
