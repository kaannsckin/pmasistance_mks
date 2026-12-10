import { Leave, Person, PlanRules, Project, Task, TaskStatus } from '../../types';
import { buildSprintWindows, SprintWindow } from '../taskToAllocation';
import { isProgressPercent, taskProgressPercent } from '../progress';
import { pertOf, remainingEffort, UNASSIGNED } from './capacity';
import { isWorkday } from './workdays';
import { DEFAULT_TEST_UNIT, testHoursFor } from './bottleneck';
import { isUnassigned } from './jiraPeople';
import { MAX_SPRINT_SPAN, sprintSpanOf } from '../sprintSpan';
import { applyPlanChanges, PlanChange } from './planOptimizer';
import { epicJiraKey } from '../workPackages';
import { LEGACY_PROJECT_LABEL } from '../legacyIds';

/**
 * Proje takvimi: projedeki sprint planını (görevin sprinti ve sprint sayısı)
 * takvime döker. Yeniden planlamaz; planda ne varsa onu haftalık (sprint)
 * sütunlarda gösterir:
 *  - Gruplar (iş paketi etiketi, epic, milestone): başlangıç-bitiş, bugünkü ve
 *    sprint sonu itibarıyla planlanan ilerleme, Aralık'a (hedefe) yetişip yetişmediği.
 *  - Kişi × sprint yükü: geliştirme (görevin kalan eforu sprintlerine eşit bölünür),
 *    test (sürümden sonraki sprint, test ekibi) ve bulgu düzeltme (birimin bulgu
 *    sorumlusu); kapasite proje kurallarındaki odak ve en yüksek yükle.
 *  - Sürümler, ekip toplamı, plan / gerçekleşen eğrisi.
 */

export type CalendarGroupBy = 'pkg' | 'epic' | 'ms' | 'person';
export type CalLoadKind = 'dev' | 'test' | 'fix';

export interface CalSprint {
    index: number;
    version: number;
    start: Date;
    end: Date;
    /** Sprint adı (ör. RC3); sürüm yayını kilometre taşı olarak gösterilir */
    name?: string;
    /** Sürüm yayını kilometre taşı: sprint sonu (cuma) – hafta sonu (pazar) */
    releaseFrom: Date;
    releaseTo: Date;
    /** dev: geliştirme; test: hedef sprinti (son sürümün testi); after: hedeften sonra (taşan) */
    kind: 'dev' | 'test' | 'after';
}

export interface CalItem {
    task: Task;
    /** Takvim sütunu (0 tabanlı) */
    start: number;
    end: number;
    /** Kalan efor (gün) */
    remaining: number;
    /** Bugünkü ilerleme 0–1 */
    progress: number;
    group: string;
    /** Planı geçmiş sprintte kalmış (bitmemiş) */
    overdue: boolean;
    /** Geliştirmesi bitmiş, testte (Jira durumu Testing / Resolved): bu hafta yalnız test yükü */
    testing?: boolean;
}

/** Üst kayıt (ör. "Test Bulguları"): Jira'da giden bağlantılarıyla bağlı kayıtları toplar */
export interface CalParent {
    taskId: string;
    key: string;
    name: string;
    /** Bağlı kayıt → bağlantı türü (Aktiviteler, Child-Issue …) */
    children: Record<string, string>;
}

/** Bir haftada en yüksek yükün üstüne çıkan kişiler (iş gücü eksik planlanmış) */
export interface CalOverload {
    col: number;
    people: { name: string; load: number; limit: number }[];
}

export interface CalGroup {
    key: string;
    /** Öncelik seviyesi ("Öncelik: N" etiketi; hata kaydı 11); yoksa undefined */
    priority?: number;
    /** Hata kaydı sayısı */
    bugs: number;
    start: number;
    end: number;
    fits: boolean;
    /** 0–1 */
    now: number;
    /** Sütun sonu itibarıyla planlanan ilerleme 0–1 */
    planned: number[];
    remaining: number;
    people: string[];
    items: CalItem[];
}

export interface CalPerson {
    name: string;
    unit: string;
    role: 'dev' | 'test' | 'fixer';
    /** Odakla kapasite (gün); bunun üstü fazla mesai */
    capacity: number[];
    /** En yüksek yükle sınır (gün) */
    limit: number[];
    load: Record<CalLoadKind, number[]>;
    cells: { taskId: string; kind: CalLoadKind; days: number }[][];
}

/** Bağlantı türleri arasında üst-alt ilişkisi sayılmayanlar */
const NOT_PARENT_LINK = /block|engel|duplicate|tekrar|clone|kopya|relat|ilişk|ilgili/i;
/** Geliştirmesi bitmiş, test bekleyen Jira durumu */
export const isAwaitingTest = (t: Pick<Task, 'jiraStatus'>): boolean => /test|resolved|çözüldü|cozuldu/i.test(t.jiraStatus || '');

/**
 * Üst kayıtlar: Jira'da en az iki projedeki kayda giden (üst-alt) bağlantısı olan
 * kayıt ya da uygulamadaki özet görev (alt görevlerinin outlineParentId'si).
 * Dönen harita bağlı kayıt kimliği → üst kayıt.
 */
export const parentLinks = (tasks: Task[]): { parents: CalParent[]; parentOf: Map<string, CalParent> } => {
    const byKey = new Map(tasks.filter(t => t.jiraId).map(t => [t.jiraId.trim().toUpperCase(), t]));
    const parents: CalParent[] = [];
    const parentOf = new Map<string, CalParent>();
    const outline = new Map<string, string[]>();
    tasks.forEach(t => { if (t.outlineParentId && t.outlineParentId !== t.id) outline.set(t.outlineParentId, [...(outline.get(t.outlineParentId) || []), t.id]); });
    // Özet görevler önce: alt görevleri Jira bağlantısıyla başka üste düşmez (bir alt görev tek üste bağlanır)
    for (const t of [...tasks.filter(x => outline.has(x.id)), ...tasks.filter(x => !outline.has(x.id))]) {
        const children: Record<string, string> = {};
        for (const id of outline.get(t.id) || []) if (!parentOf.has(id)) children[id] = 'Özet görev';
        for (const l of t.jiraLinks || []) {
            if (l.dir !== 'out' || NOT_PARENT_LINK.test(l.type)) continue;
            const c = byKey.get(l.key.toUpperCase());
            if (c && c.id !== t.id && !parentOf.has(c.id)) children[c.id] = l.type;
        }
        if (Object.keys(children).length < (outline.has(t.id) ? 1 : 2)) continue;
        const p: CalParent = { taskId: t.id, key: t.jiraId || 'Özet', name: t.name, children };
        parents.push(p);
        Object.keys(children).forEach(id => parentOf.set(id, p));
    }
    return { parents, parentOf };
};

export interface ProjectCalendar {
    sprints: CalSprint[];
    /** Hedefin düştüğü sütun (yoksa -1) */
    targetIndex: number;
    /**
     * Bugünün yeri. index: bugünü kapsayan sütun (yoksa -1). Takvim geliştirmesi
     * bitmiş sprinti göstermez; bugün o sprintin test haftasındaysa testOf onu
     * adlandırır (ör. Sprint 13), böylece bugün gelecek sprintin sütununa yazılmaz.
     */
    todayAt: { index: number; testOf?: { version: number; name?: string } };
    /** Son sürüm sütunu (hedef - 1, test ekibi varsa) */
    lastRelease: number;
    targetDate?: string;
    groupBy: CalendarGroupBy;
    groups: CalGroup[];
    /** Sütun → o sprintte biten gruplar */
    releases: string[][];
    people: CalPerson[];
    team: { capacity: number[]; limit: number[]; load: number[] };
    packageLabels: string[];
    packageLabelsAuto: boolean;
    /** Üst kayıtlar ve bağlı kayıt → üst kayıt */
    parents: CalParent[];
    parentOf: Map<string, CalParent>;
    /** En yüksek yükün üstüne çıkılan haftalar (bugünden itibaren) */
    overloads: CalOverload[];
    /** Havuzdaki (sprint verilmemiş) ve eforu olmayan açık görevler */
    unplanned: Task[];
    unestimated: Task[];
    curve: { planned: number[]; done: number; total: number };
    kpi: { groupsFit: number; groupsTotal: number; itemsFit: number; itemsTotal: number; remaining: number; devCapacity: number; extraPeople: number };
}

export interface CalendarInput {
    project: Pick<Project, 'tasks' | 'resources' | 'settings' | 'workPackages' | 'progressModel'> & Partial<Pick<Project, 'id' | 'name'>>;
    people?: Person[];
    leaves?: Leave[];
    groupBy?: CalendarGroupBy;
    /** Ekip (birim) süzgeci; boş: tümü */
    unit?: string;
    today?: Date;
    /** En çok sütun */
    horizon?: number;
}

const DONE = TaskStatus.Done;
const fold = (s: string) => s.toLocaleLowerCase('tr-TR').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').trim();
const round2 = (n: number) => Math.round(n * 100) / 100;
const PRIORITY_RE = /^öncelik\s*:\s*(\d+)/i;
/** Paket sayılmayan genel etiketler (katlanmış) */
const STOP_LABELS = new Set([LEGACY_PROJECT_LABEL, 'aksiyon', 'test', 'arastirma', 'destek', 'bug', 'karsilandi', 'karsilanmadi', 'kismen karsilandi']);

/** "Öncelik: N" etiketinden öncelik seviyesi; hata kaydı 11 */
export const priorityLevel = (t: Pick<Task, 'labels' | 'issueType'>): number | undefined => {
    if (t.issueType === 'bug' || (t.labels || []).some(l => fold(l) === 'bug')) return 11;
    let best: number | undefined;
    for (const l of t.labels || []) {
        const m = PRIORITY_RE.exec(l.trim());
        if (m) best = Math.max(best ?? 0, Number(m[1]));
    }
    return best;
};

/** "Öncelik: N" etiketinden öncelik (hata kaydı ayrı sayılır) */
export const labelPriority = (t: Pick<Task, 'labels'>): number | undefined => {
    let best: number | undefined;
    for (const l of t.labels || []) {
        const m = PRIORITY_RE.exec(l.trim());
        if (m) best = Math.max(best ?? 0, Number(m[1]));
    }
    return best;
};

/**
 * İş paketi etiketleri: proje kuralında verilmişse o; yoksa tahmin. Tahmin:
 * aile etiketi (":" içeren), milestone, alt çizgili müşteri kategorileri, sprint adları
 * (RC3 gibi: sprint, paket değil), çok yaygın (açık işlerin %25'inden fazlası) ve
 * bilinen genel etiketler dışındakiler.
 */
export const packageLabelsOf = (project: Pick<Project, 'tasks' | 'settings'>): { labels: string[]; auto: boolean } => {
    const set = project.settings.planRules?.packageLabels;
    if (set?.length) return { labels: set, auto: false };
    const open = project.tasks.filter(t => t.status !== DONE);
    const sprintNames = new Set(Object.values(project.settings.sprintNames || {}).map(n => fold(n || '')).filter(Boolean));
    const count = new Map<string, number>();
    open.forEach(t => new Set(t.labels || []).forEach(l => count.set(l, (count.get(l) || 0) + 1)));
    const labels = [...count.entries()]
        .filter(([l, n]) => packageCandidate(l) && !sprintNames.has(fold(l)) && n <= Math.max(2, open.length * 0.25))
        .map(([l]) => l).sort((a, b) => a.localeCompare(b, 'tr'));
    return { labels, auto: true };
};

/** Etiket iş paketi olabilir mi (öncelik, milestone, müşteri kategorisi ve genel etiketler değil) */
const packageCandidate = (l: string) => !l.includes(':') && !/milestone/i.test(l) && !l.includes('_') && !STOP_LABELS.has(fold(l));

/**
 * Panodan aktarımdan sonra: görevlere yeni eklenen paket etiketleri proje
 * kuralındaki listeye eklenir (liste yoksa tahminle başlar). Değişiklik yoksa undefined.
 */
export const mergePackageLabels = (before: Pick<Project, 'tasks' | 'settings'>, after: Task[]): string[] | undefined => {
    const old = new Map(before.tasks.map(t => [t.id, new Set(t.labels || [])]));
    const added = new Set<string>();
    after.forEach(t => (t.labels || []).forEach(l => { if (!old.get(t.id)?.has(l) && packageCandidate(l)) added.add(l); }));
    if (!added.size) return undefined;
    const current = packageLabelsOf(before).labels;
    const have = new Set(current.map(fold));
    const fresh = [...added].filter(l => !have.has(fold(l)));
    return fresh.length ? [...current, ...fresh].sort((a, b) => a.localeCompare(b, 'tr')) : undefined;
};

/**
 * İş paketi = Jira bileşeni. Birden çok bileşen varsa test ekibininki dışındaki
 * ilki (Destek + İstemci → İstemci); bileşen yoksa birim (Genel değilse).
 */
export const componentOf = (t: Pick<Task, 'components' | 'unit'>, testUnit?: string): string | undefined => {
    const list = (t.components || []).map(c => c.trim()).filter(Boolean);
    const pick = list.find(c => !testUnit || fold(c) !== fold(testUnit)) || list[0];
    if (pick) return pick;
    const u = (t.unit || '').trim();
    return u && fold(u) !== 'genel' && fold(u) !== 'atanmamis' ? u : undefined;
};

export const buildProjectCalendar = (input: CalendarInput): ProjectCalendar => {
    const { project, people = [], leaves = [], unit } = input;
    const groupBy = input.groupBy || 'pkg';
    const today = input.today || new Date();
    const rules: PlanRules = project.settings.planRules || {};
    const testUnit = rules.testUnit ?? DEFAULT_TEST_UNIT;
    const hasTesters = !!testUnit && project.resources.some(r => (r.unit || 'Genel') === testUnit);
    const focus = Math.max(0.3, Math.min(1, rules.focus ?? 0.85));
    const loadLimit = (name: string) => Math.max(0.5, Math.min(2, (rules.personMaxLoad?.[name] ?? rules.maxLoad ?? 100) / 100));

    // Sprint pencereleri: bugünün sprintinden (bitmişse sonrakinden) başlar
    const all = buildSprintWindows(project as Project, 200);
    const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const first = Math.max(0, all.findIndex(w => dayStart(w.end) >= dayStart(today)));
    const unitOf = new Map(project.resources.map(r => [r.name, r.unit || 'Genel']));
    const units = new Set(unitOf.values());
    /** Görevin birimi: kayıtlı birim projede varsa o, yoksa sorumlunun birimi */
    const taskUnit = (t: Task) => (t.unit && units.has(t.unit) ? t.unit : unitOf.get(t.resourceName)) || t.unit || 'Genel';
    const inUnit = (t: Task) => !unit || taskUnit(t) === unit;
    const curVersion = all[first]?.sprint ?? 1;
    // Testte: geliştirmesi bitmiş, test bekliyor. Çözülmüş (Resolved) kayıt yalnız test haftası gelmemişse
    const testing = (t: Task) => isAwaitingTest(t) && (t.version || 0) > 0 && (t.status !== DONE || (t.version || 0) + sprintSpanOf(t) >= curVersion);
    const inScope = (t: Task) => (t.status !== DONE || testing(t)) && t.includeInSprints !== false && inUnit(t);
    const scoped = project.tasks.filter(t => inUnit(t) && t.includeInSprints !== false);
    const open = project.tasks.filter(inScope);
    const planned = open.filter(t => (t.version || 0) > 0);
    const target = rules.targetDate ? new Date(`${rules.targetDate}T00:00:00`) : undefined;
    const targetWin = target ? all.findIndex(w => dayStart(w.end) >= target.getTime()) : -1;
    const lastNeeded = Math.max(
        targetWin >= 0 ? targetWin + 1 : first + 5,
        ...planned.map(t => (t.version || 0) + sprintSpanOf(t) - 2),
    );
    const horizon = Math.max(1, Math.min(input.horizon ?? 26, lastNeeded - first + 1));
    const wins: SprintWindow[] = all.slice(first, first + horizon);
    const N = wins.length;
    const targetIndex = targetWin >= 0 ? targetWin - first : -1;
    const lastRelease = targetIndex >= 0 ? (hasTesters ? targetIndex - 1 : targetIndex) : N - 1;
    const plus = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const sprints: CalSprint[] = wins.map((w, i) => ({
        index: i, version: w.sprint, start: w.start, end: w.end,
        ...(project.settings.sprintNames?.[w.sprint]?.trim() ? { name: project.settings.sprintNames[w.sprint].trim() } : {}),
        releaseFrom: w.end, releaseTo: plus(w.end, (7 - w.end.getDay()) % 7),
        kind: targetIndex < 0 || i < targetIndex ? 'dev' : i === targetIndex && hasTesters ? 'test' : i > targetIndex ? 'after' : 'dev',
    }));
    const col = (version: number) => Math.max(0, Math.min(N - 1, version - 1 - first));
    const todayDay = dayStart(today);
    const todayIndex = sprints.findIndex(s => dayStart(s.start) <= todayDay && todayDay <= dayStart(s.end));
    const prevWin = first > 0 ? all[first - 1] : undefined;
    const inPrevTest = todayIndex < 0 && !!prevWin && dayStart(prevWin.testStart) <= todayDay && todayDay <= dayStart(prevWin.testEnd);
    const prevName = prevWin ? project.settings.sprintNames?.[prevWin.sprint]?.trim() : '';
    const todayAt: ProjectCalendar['todayAt'] = {
        index: todayIndex,
        ...(inPrevTest && prevWin ? { testOf: { version: prevWin.sprint, ...(prevName ? { name: prevName } : {}) } } : {}),
    };

    // Gruplama anahtarı
    // İş paketi = Jira bileşeni; epic = Jira epic (workPackages); milestone = RC (adlı sprint)
    const pk = packageLabelsOf(project);
    const wpName = new Map((project.workPackages || []).map(w => [w.id, w.name]));
    const epicByKey = new Map((project.workPackages || []).map(w => [epicJiraKey(w), w.name] as [string, string]).filter(([k]) => !!k));
    const packageOf = (t: Task): string | undefined => componentOf(t, testUnit);
    const epicOf = (t: Task): string | undefined => (t.workPackageId && wpName.get(t.workPackageId))
        || (t.jiraEpicKey ? epicByKey.get(t.jiraEpicKey.toUpperCase()) || `Epic ${t.jiraEpicKey.toUpperCase()}` : undefined);
    const sprintNameOf = (t: Task) => (t.version ? project.settings.sprintNames?.[t.version]?.trim() : '') || '';
    // Üst kayıt (Jira bağlantısıyla bağlı kayıtları toplayan): bağlı kayıtları üst kaydın bileşeninde
    // birlikte durur; takvimde o iş paketinin içinde alt özet olarak gösterilir
    const { parents, parentOf } = parentLinks(project.tasks);
    const parentById = new Map(parents.map(p => [p.taskId, p]));
    const taskOfId = new Map(project.tasks.map(t => [t.id, t]));
    const keyOf = (t: Task): string => {
        const p = parentOf.get(t.id) || parentById.get(t.id);
        const pt = p ? taskOfId.get(p.taskId) : undefined;
        if (pt && groupBy === 'pkg') return packageOf(pt) || 'Bileşensiz';
        if (groupBy === 'epic') return epicOf(t) || 'Epic yok';
        if (groupBy === 'ms') return sprintNameOf(t) || 'RC dışı';
        if (groupBy === 'person') return isUnassigned(t.resourceName) ? UNASSIGNED : t.resourceName;
        return packageOf(t) || 'Bileşensiz';
    };
    // Paket indirimi: en az iki açık işi olan paketin işleri birlikte yapılır, kalan efor azalır
    const discount = Math.max(0, Math.min(0.5, rules.packageDiscount ?? 0));
    const pkgSize = new Map<string, number>();
    if (discount > 0) open.forEach(t => { const k = packageOf(t); if (k) pkgSize.set(k, (pkgSize.get(k) || 0) + 1); });
    const discountOf = (t: Task) => { const k = packageOf(t); return k && (pkgSize.get(k) || 0) >= 2 ? 1 - discount : 1; };

    const weights = project.progressModel?.weights;
    const useRemaining = !!project.settings.useJiraRemainingEstimate;
    const remainingOf = (t: Task) => {
        const jira = useRemaining && typeof t.remainingEstimateHours === 'number';
        const p = !jira && isProgressPercent(t.progressPct) ? t.progressPct / 100 : 0;
        return remainingEffort(t, { useRemaining }) * (1 - p) * discountOf(t);
    };
    const items: CalItem[] = planned.map(t => {
        const v = t.version || 0;
        if (testing(t)) {
            // Test haftası: geliştirme sprintinden sonraki sprint (geçtiyse bu hafta)
            const tc = Math.max(0, Math.min(N - 1, v + sprintSpanOf(t) - 1 - first));
            return { task: t, start: tc, end: tc, remaining: 0, progress: taskProgressPercent(t, weights) / 100, group: keyOf(t), overdue: false, testing: true };
        }
        const s = col(v), e = col(v + sprintSpanOf(t) - 1);
        return { task: t, start: s, end: e, remaining: remainingOf(t), progress: taskProgressPercent(t, weights) / 100, group: keyOf(t), overdue: v - 1 < first };
    });

    // Gruplar
    const byKey = new Map<string, CalItem[]>();
    items.forEach(it => byKey.set(it.group, [...(byKey.get(it.group) || []), it]));
    const groups: CalGroup[] = [...byKey.entries()].map(([key, xs]) => {
        const base = xs.reduce((s, x) => s + Math.max(pertOf(x.task), 0.01), 0);
        const now = xs.reduce((s, x) => s + Math.max(pertOf(x.task), 0.01) * x.progress, 0) / base;
        const plannedP = sprints.map((_, c) => xs.reduce((s, x) => {
            const w = Math.max(pertOf(x.task), 0.01);
            const frac = c < x.start ? 0 : c >= x.end ? 1 : (c - x.start + 1) / (x.end - x.start + 1);
            return s + w * (x.progress + (1 - x.progress) * frac);
        }, 0) / base);
        const start = Math.min(...xs.map(x => x.start)), end = Math.max(...xs.map(x => x.end));
        // Satır önceliği "Öncelik: N" etiketlerinden; hata kaydı satırı "Hata" yapmaz, ayrıca sayılır
        const prios = xs.map(x => labelPriority(x.task)).filter((p): p is number => p !== undefined);
        return {
            key, start, end, fits: targetIndex < 0 || end <= lastRelease, now, planned: plannedP,
            remaining: round2(xs.reduce((s, x) => s + x.remaining, 0)),
            priority: prios.length ? Math.max(...prios) : undefined,
            bugs: xs.filter(x => priorityLevel(x.task) === 11).length,
            people: [...new Set(xs.map(x => (isUnassigned(x.task.resourceName) ? UNASSIGNED : x.task.resourceName)))],
            items: xs.sort((a, b) => a.start - b.start || (priorityLevel(b.task) ?? 0) - (priorityLevel(a.task) ?? 0)),
        };
    }).sort((a, b) => (b.priority ?? -1) - (a.priority ?? -1) || a.start - b.start || a.end - b.end || a.key.localeCompare(b.key, 'tr'));
    const releases = sprints.map((_, c) => groups.filter(g => g.end === c).map(g => g.key));

    // Kişi yükleri
    // Kapasite darboğaz planıyla aynı: iş günü (bugünden) × katılım × odak, izin düşülür.
    // Sprint içi test günü düşülmez: test, test ekibinin sonraki sprintteki yükü olarak sayılır.
    const share = new Map<string, number>();
    project.resources.forEach(r => share.set(r.name, (share.get(r.name) || 0) + (r.participation || 0) / 100));
    const personOf = new Map(people.map(p => [fold(`${p.firstName} ${p.lastName}`), p]));
    const todayStart = dayStart(today);
    const capOf = (w: SprintWindow, name: string): number => {
        const pid = name === UNASSIGNED ? undefined : personOf.get(fold(name))?.id;
        const leaveRatio = (d: Date) => pid
            ? Math.max(0, Math.min(1, leaves.filter(l => l.personId === pid && l.year === d.getFullYear() && l.month === d.getMonth() + 1).reduce((a, l) => a + (l.aa || 0), 0)))
            : 0;
        let days = 0;
        for (const d = new Date(w.start); dayStart(d) <= dayStart(w.end); d.setDate(d.getDate() + 1)) {
            if (dayStart(d) < todayStart || !isWorkday(d)) continue;
            days += 1 - leaveRatio(d);
        }
        return days * (share.get(name) ?? 1) * focus;
    };
    const teamNames = [...new Set(project.resources.filter(r => !isUnassigned(r.name)).map(r => r.name))];
    const testers = teamNames.filter(n => unitOf.get(n) === testUnit);
    const fixerFor = (u: string): string | undefined => {
        const chosen = rules.fixers?.[u];
        return chosen && teamNames.includes(chosen) ? chosen : undefined;
    };
    const fixers = new Set(Object.keys(rules.fixers || {}).map(fixerFor).filter((n): n is string => !!n));
    const rowNames = [...new Set([
        ...teamNames.filter(n => !unit || unitOf.get(n) === unit || (hasTesters && unitOf.get(n) === testUnit)),
        ...items.map(it => (isUnassigned(it.task.resourceName) ? UNASSIGNED : it.task.resourceName)),
    ])];
    const rows = new Map<string, CalPerson>(rowNames.map(n => {
        const caps = wins.map(w => round2(capOf(w, n)));
        return [n, {
            name: n, unit: unitOf.get(n) || 'Genel', role: unitOf.get(n) === testUnit ? 'test' : fixers.has(n) ? 'fixer' : 'dev',
            capacity: caps, limit: caps.map(c => round2(c * loadLimit(n))),
            load: { dev: Array(N).fill(0), test: Array(N).fill(0), fix: Array(N).fill(0) },
            cells: wins.map(() => []),
        } as CalPerson];
    }));
    const used3 = (r: CalPerson, c: number) => r.load.dev[c] + r.load.test[c] + r.load.fix[c];
    const add = (name: string, c: number, kind: CalLoadKind, taskId: string, days: number) => {
        const r = rows.get(name);
        if (!r || c < 0 || c >= N || days <= 0) return;
        r.load[kind][c] += days;
        const cell = r.cells[c].find(x => x.taskId === taskId && x.kind === kind);
        if (cell) cell.days += days; else r.cells[c].push({ taskId, kind, days });
    };
    const steps = rules.testProportional ? [] : [2, 4, 6];
    const ratio = rules.testRatio ?? 0.2;
    for (const it of items) {
        const who = isUnassigned(it.task.resourceName) ? UNASSIGNED : it.task.resourceName;
        const n = it.end - it.start + 1;
        const u = taskUnit(it.task);
        if (it.testing) {
            // Testteki iş: geliştirme yok; test ekibi (atanan test ekibindeyse o) ve bulgu, test haftasında
            const hours = hasTesters ? testHoursFor(Math.max(pertOf(it.task), 0.125), ratio, steps) : 0;
            if (!hours) continue;
            const tester = testers.includes(who) ? who : [...testers].sort((a, b) => {
                const ra = rows.get(a)!, rb = rows.get(b)!;
                return (rb.limit[it.start] - used3(rb, it.start)) - (ra.limit[it.start] - used3(ra, it.start));
            })[0];
            if (tester) add(tester, it.start, 'test', it.task.id, hours / 8);
            if (u !== testUnit) add(fixerFor(u) || who, it.start, 'fix', it.task.id, hours / 8);
            continue;
        }
        for (let c = it.start; c <= it.end; c++) add(who, c, 'dev', it.task.id, it.remaining / n);
        // Test ve bulgu (darboğaz planıyla aynı): kalan eforun oranı, sürümden sonraki sprintte
        if (!hasTesters || u === testUnit || it.remaining <= 0) continue;
        const hours = testHoursFor(it.remaining, ratio, steps);
        const tc = it.end + 1;
        if (tc >= N || !hours) continue;
        // Test ekibinde o sprint en boş kişiye
        const tester = [...testers].sort((a, b) => {
            const ra = rows.get(a)!, rb = rows.get(b)!;
            const fa = ra.limit[tc] - (ra.load.dev[tc] + ra.load.test[tc] + ra.load.fix[tc]);
            const fb = rb.limit[tc] - (rb.load.dev[tc] + rb.load.test[tc] + rb.load.fix[tc]);
            return fb - fa;
        })[0];
        if (tester) add(tester, tc, 'test', it.task.id, hours / 8);
        add(fixerFor(u) || who, tc, 'fix', it.task.id, hours / 8);
    }
    const peopleRows = [...rows.values()].map(r => ({
        ...r,
        load: { dev: r.load.dev.map(round2), test: r.load.test.map(round2), fix: r.load.fix.map(round2) },
        cells: r.cells.map(cs => cs.map(c => ({ ...c, days: round2(c.days) }))),
    })).sort((a, b) => ({ dev: 0, fixer: 1, test: 2 }[a.role] - { dev: 0, fixer: 1, test: 2 }[b.role]) || a.name.localeCompare(b.name, 'tr'));
    const sumAt = (f: (p: CalPerson, c: number) => number) => sprints.map((_, c) => round2(peopleRows.reduce((s, p) => s + f(p, c), 0)));
    const team = {
        capacity: sumAt((p, c) => p.capacity[c]),
        limit: sumAt((p, c) => p.limit[c]),
        load: sumAt((p, c) => p.load.dev[c] + p.load.test[c] + p.load.fix[c]),
    };

    // Plan / gerçekleşen (kayıt sayısı): sprint sonunda biten iş + bugüne dek tamamlanan
    const done = scoped.filter(t => t.status === DONE).length;
    const curve = { planned: sprints.map((_, c) => done + items.filter(it => it.end <= c).length), done, total: scoped.length };

    const devCap = round2(peopleRows.filter(p => p.role === 'dev' && p.name !== UNASSIGNED).reduce((s, p) => s + p.limit.slice(0, lastRelease + 1).reduce((a, b) => a + b, 0), 0));
    const remaining = round2(items.reduce((s, it) => s + it.remaining, 0));
    const perFte = wins.slice(0, lastRelease + 1).reduce((s, w) => s + w.totalWorkdays, 0) * focus * Math.max(1, (rules.maxLoad ?? 100) / 100);
    const realGroups = groups.filter(g => !['Bileşensiz', 'Epic yok', 'RC dışı'].includes(g.key));
    // İş gücü eksik planlanan haftalar: kişinin yükü en yüksek yükün üstünde
    const overloads: CalOverload[] = sprints.map((_, c) => ({
        col: c,
        people: peopleRows.filter(p => p.name !== UNASSIGNED && used3(p, c) > p.limit[c] + 0.05).map(p => ({ name: p.name, load: round2(used3(p, c)), limit: p.limit[c] })),
    })).filter(o => o.people.length);
    return {
        sprints, targetIndex, todayAt, lastRelease, targetDate: rules.targetDate, groupBy, groups, releases, people: peopleRows, team,
        packageLabels: pk.labels, packageLabelsAuto: pk.auto, parents, parentOf, overloads,
        unplanned: open.filter(t => !(t.version || 0) && pertOf(t) > 0),
        unestimated: open.filter(t => !(pertOf(t) > 0)),
        curve,
        kpi: {
            groupsFit: realGroups.filter(g => g.fits).length, groupsTotal: realGroups.length,
            itemsFit: items.filter(it => groups.find(g => g.key === it.group)?.fits).length, itemsTotal: items.length,
            remaining, devCapacity: devCap, extraPeople: perFte > 0 ? round2(Math.max(0, (remaining - devCap) / perFte)) : 0,
        },
    };
};

/** Takvimde yapılan düzenlemeler: görev → yeni sprint ve/veya sorumlu */
export interface CalendarEdit { version?: number; sprintSpan?: number; resourceName?: string }

/** Düzenlemeleri plan değişikliğine çevirir (Plan ekranının sprint/sorumlu kaydıyla aynı yol) */
export const calendarChanges = (tasks: Task[], edits: Record<string, CalendarEdit>): PlanChange[] => tasks.flatMap(t => {
    const e = edits[t.id];
    if (!e) return [];
    const to = e.version !== undefined ? Math.max(0, Math.round(e.version)) : t.version || 0;
    const toResource = e.resourceName !== undefined && e.resourceName !== t.resourceName ? e.resourceName : undefined;
    const fromSpan = sprintSpanOf(t);
    const toSpan = e.sprintSpan !== undefined ? Math.max(1, Math.min(MAX_SPRINT_SPAN, Math.round(e.sprintSpan))) : undefined;
    const spanChanged = toSpan !== undefined && toSpan !== fromSpan;
    if (to === (t.version || 0) && toResource === undefined && !spanChanged) return [];
    return [{
        taskId: t.id, from: t.version || 0, to,
        ...(spanChanged ? { fromSpan, toSpan } : {}),
        ...(toResource !== undefined ? { fromResource: t.resourceName, toResource } : {}),
        reason: 'takvim',
    }];
});

/**
 * Gruptaki işlerin sprintini `delta` kadar kaydırır (Havuz'a düşürmez).
 * `min` / `max`: sprint sınırı (ör. bugünün sprinti ile takvimin son sprinti).
 */
export const shiftGroup = (group: CalGroup, delta: number, edits: Record<string, CalendarEdit>, bounds: { min?: number; max?: number } = {}): Record<string, CalendarEdit> => {
    const next = { ...edits };
    const min = Math.max(1, bounds.min ?? 1), max = bounds.max ?? Infinity;
    for (const it of group.items) {
        const cur = next[it.task.id]?.version ?? it.task.version ?? 0;
        if (cur <= 0) continue;
        next[it.task.id] = { ...next[it.task.id], version: Math.min(Math.max(max, min), Math.max(min, cur + delta)) };
    }
    return next;
};

/** Düzenlemeler uygulanmış proje (önizleme) */
export const withEdits = (project: Project, edits: Record<string, CalendarEdit>): Project => {
    const changes = calendarChanges(project.tasks, edits);
    return changes.length ? applyPlanChanges(project, changes) : project;
};

// ------------------------------------------------------------------ Gantt düzenleme (MS Project tarzı)

/** Görevin düzenlemeler uygulanmış başlangıç ve bitiş sprinti */
export const taskWindow = (t: Pick<Task, 'id' | 'version' | 'sprintSpan'>, edits: Record<string, CalendarEdit>): { start: number; end: number } => {
    const e = edits[t.id] || {};
    const start = e.version ?? t.version ?? 0;
    const span = e.sprintSpan ?? sprintSpanOf(t);
    return { start, end: start + Math.max(1, span) - 1 };
};

export type GanttHandle = 'move' | 'start' | 'end';

/**
 * Görev çubuğunu `delta` sprint kadar değiştirir: taşı (başlangıç ve bitiş
 * birlikte), başlangıç (bitiş sabit) ya da bitiş (başlangıç sabit). Süre
 * 1–MAX_SPRINT_SPAN sprint, sprint `min`–`max` arasında kalır. Sınıra takılan
 * değişiklik kısmen uygulanır; hiç değişmediyse aynı nesne döner.
 */
export const resizeTask = (
    t: Pick<Task, 'id' | 'version' | 'sprintSpan'>,
    handle: GanttHandle,
    delta: number,
    edits: Record<string, CalendarEdit>,
    bounds: { min?: number; max?: number } = {},
): Record<string, CalendarEdit> => {
    const { start, end } = taskWindow(t, edits);
    if (start <= 0 || !delta) return edits;
    const min = Math.max(1, bounds.min ?? 1), max = Math.max(min, bounds.max ?? Infinity);
    let s = start, e = end;
    if (handle === 'move') {
        const d = Math.max(min - start, Math.min(max - end, delta));
        s += d; e += d;
    } else if (handle === 'start') {
        s = Math.max(min, e - MAX_SPRINT_SPAN + 1, Math.min(e, start + delta));
    } else {
        e = Math.min(max, s + MAX_SPRINT_SPAN - 1, Math.max(s, end + delta));
    }
    if (s === start && e === end) return edits;
    return { ...edits, [t.id]: { ...edits[t.id], version: s, sprintSpan: e - s + 1 } };
};

/**
 * Otomatik planlama: öncülü (Task.predecessor) bitmeden başlayan ardıllar,
 * öncülün bitişinden sonraki sprinte kaydırılır (süreleri korunur); zincir
 * boyunca sürer. Bitmiş ya da sprinte alınmamış ardıllar kaymaz.
 */
export const cascadeSuccessors = (
    tasks: Pick<Task, 'id' | 'version' | 'sprintSpan' | 'predecessor' | 'status'>[],
    edits: Record<string, CalendarEdit>,
    fromId: string,
    bounds: { max?: number } = {},
): Record<string, CalendarEdit> => {
    let next = edits;
    const byPred = new Map<string, typeof tasks>();
    tasks.forEach(t => { if (t.predecessor) byPred.set(t.predecessor, [...(byPred.get(t.predecessor) || []), t]); });
    const byId = new Map(tasks.map(t => [t.id, t]));
    const queue = [fromId];
    const seen = new Set<string>();
    while (queue.length) {
        const id = queue.shift()!;
        if (seen.has(id)) continue;
        seen.add(id);
        const p = byId.get(id);
        if (!p) continue;
        const pEnd = taskWindow(p, next).end;
        for (const s of byPred.get(id) || []) {
            if (s.status === TaskStatus.Done) continue;
            const w = taskWindow(s, next);
            if (w.start <= 0 || w.start > pEnd) continue;
            const moved = resizeTask(s, 'move', pEnd + 1 - w.start, next, { max: bounds.max });
            if (moved !== next) { next = moved; queue.push(s.id); }
        }
    }
    return next;
};

/** Öncülü bitmeden (aynı ya da önceki sprintte) başlayan açık görevler: görev → öncül */
export const dependencyConflicts = (
    tasks: Pick<Task, 'id' | 'version' | 'sprintSpan' | 'predecessor' | 'status'>[],
    edits: Record<string, CalendarEdit> = {},
): Map<string, string> => {
    const byId = new Map(tasks.map(t => [t.id, t]));
    const out = new Map<string, string>();
    tasks.forEach(t => {
        if (!t.predecessor || t.status === TaskStatus.Done) return;
        const p = byId.get(t.predecessor);
        if (!p || p.status === TaskStatus.Done) return;
        const a = taskWindow(t, edits), b = taskWindow(p, edits);
        if (a.start > 0 && b.start > 0 && a.start <= b.end) out.set(t.id, p.id);
    });
    return out;
};
