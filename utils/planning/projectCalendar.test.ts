import { describe, expect, it } from 'vitest';
import { PlanRules, Project, Resource, Task, TaskStatus } from '../../types';
import { buildProjectCalendar, calendarChanges, mergePackageLabels, packageLabelsOf, priorityLevel, shiftGroup, withEdits } from './projectCalendar';

const res = (name: string, unit: string, participation = 100): Resource => ({ id: name, name, unit, participation, title: '' });
let n = 0;
const task = (p: Partial<Task> & { days: number }): Task => ({
    id: p.id || `t${++n}`, name: p.name || `Görev ${n}`, availability: true, priority: 'Medium', version: p.version ?? 0, predecessor: null,
    unit: p.unit || 'EMS', resourceName: p.resourceName ?? 'Ali', time: { best: p.days, avg: p.days, worst: p.days }, jiraId: p.jiraId || '',
    notes: '', status: p.status || TaskStatus.ToDo, labels: p.labels, components: p.components, sprintSpan: p.sprintSpan, progressPct: p.progressPct,
});
const team = [res('Ali', 'EMS'), res('Ayşe', 'EMS'), res('Osman', 'EMS'), res('Test1', 'Destek'), res('Test2', 'Destek')];
// Sprint 1: 23–27 Kasım 2026; haftalık sprint; hedef 31.12 → Sprint 6 (28 Ara) test haftası
const project = (tasks: Task[], rules: PlanRules = {}) => ({
    tasks, resources: team, workPackages: [], progressModel: undefined,
    settings: {
        projectStartDate: '2026-11-23', sprintDuration: 1, globalTestDays: 5, parallelTest: true,
        planRules: { targetDate: '2026-12-31', testUnit: 'Destek', fixers: { EMS: 'Osman' }, focus: 1, maxLoad: 120, ...rules },
    },
} as unknown as Project);
const today = new Date(2026, 10, 30); // pazartesi, Sprint 2

describe('proje takvimi', () => {
    it('sütunlar bugünün sprintinden başlar; hedef haftası test, sonrası taşma', () => {
        const cal = buildProjectCalendar({ project: project([]), today });
        expect(cal.sprints.map(s => s.version)).toEqual([2, 3, 4, 5, 6, 7]);
        expect(cal.targetIndex).toBe(4);
        expect(cal.lastRelease).toBe(3);
        expect(cal.sprints.map(s => s.kind)).toEqual(['dev', 'dev', 'dev', 'dev', 'test', 'after']);
    });

    it('bugün: kendi sütununda; önceki sprintin test haftasındaysa sütunlardan önce, o sprintin adıyla (UI-AKS-13)', () => {
        expect(buildProjectCalendar({ project: project([]), today }).todayAt).toEqual({ index: 0 });
        // Ardışık test: Sprint 13 geliştirme 17 Kas – 7 Ara, test 8–11 Ara; Sprint 14 14 Ara'da başlar
        const seq = {
            tasks: [], resources: team, workPackages: [], progressModel: undefined,
            settings: { projectStartDate: '2026-01-01', sprintDuration: 3, globalTestDays: 4, sprintNames: { 13: 'RC2' } },
        } as unknown as Project;
        const inTest = buildProjectCalendar({ project: seq, today: new Date(2026, 11, 9) });
        expect(inTest.sprints[0].version).toBe(14);
        expect(inTest.todayAt).toEqual({ index: -1, testOf: { version: 13, name: 'RC2' } });
        // Sprintin içinde: sütunu gösterilir, test açıklaması yok
        const inSprint = buildProjectCalendar({ project: seq, today: new Date(2026, 11, 15) });
        expect(inSprint.todayAt).toEqual({ index: 0 });
    });

    it('iş paketleri: Jira bileşenine göre (bileşeni yoksa birim), öncelik ve hedefe yetişme', () => {
        const tasks = [
            task({ days: 2, version: 2, components: ['smtp'], labels: ['smtp', 'Öncelik: 9'] }),
            task({ days: 2, version: 3, components: ['smtp'], labels: ['smtp', 'Öncelik: 7'], resourceName: 'Ayşe' }),
            task({ days: 1, version: 6, components: ['arşiv'], labels: ['arşiv', 'Öncelik: 3'] }),
            task({ days: 1, version: 2 }),
        ];
        const cal = buildProjectCalendar({ project: project(tasks, { packageLabels: ['smtp', 'arşiv'] }), today });
        expect(cal.groups.map(g => g.key)).toEqual(['smtp', 'arşiv', 'EMS']);
        const smtp = cal.groups[0];
        expect([smtp.start, smtp.end, smtp.priority, smtp.fits]).toEqual([0, 1, 9, true]);
        expect(smtp.people).toEqual(['Ali', 'Ayşe']);
        expect(smtp.planned[0]).toBeCloseTo(0.5);
        expect(smtp.planned[1]).toBeCloseTo(1);
        expect(cal.groups[1].fits).toBe(false); // son sürüm Sprint 5; Sprint 6 test haftası
        expect(cal.releases[1]).toEqual(['smtp']);
        expect(cal.kpi).toMatchObject({ groupsFit: 2, groupsTotal: 3, itemsTotal: 4 });
    });

    it('kişi yükü: geliştirme sprintinde, test ve bulgu sürümden sonraki sprintte', () => {
        const cal = buildProjectCalendar({ project: project([task({ days: 3, version: 2 })]), today });
        const ali = cal.people.find(p => p.name === 'Ali')!;
        expect(ali.load.dev[0]).toBe(3);
        expect(ali.capacity[0]).toBe(5);
        expect(ali.limit[0]).toBe(6); // %120
        // 3 gün × 8 × %20 = 4,8 saat → 4 saat = 0,5 gün
        const testLoad = cal.people.filter(p => p.role === 'test').reduce((s, p) => s + p.load.test[1], 0);
        expect(testLoad).toBe(0.5);
        const osman = cal.people.find(p => p.name === 'Osman')!;
        expect(osman.role).toBe('fixer');
        expect(osman.load.fix[1]).toBe(0.5);
        expect(cal.team.load[0]).toBe(3);
        expect(cal.team.load[1]).toBe(1);
    });

    it('birden çok sprinte yayılan iş eşit bölünür; elle ilerleme kalan eforu düşürür', () => {
        const tasks = [
            task({ days: 4, version: 3, sprintSpan: 2 }),
            task({ days: 4, version: 2, resourceName: 'Ayşe', status: TaskStatus.InProgress, progressPct: 75 }),
        ];
        const cal = buildProjectCalendar({ project: project(tasks), today });
        const ali = cal.people.find(p => p.name === 'Ali')!;
        expect(ali.load.dev.slice(0, 3)).toEqual([0, 2, 2]);
        const ayse = cal.people.find(p => p.name === 'Ayşe')!;
        expect(ayse.load.dev[0]).toBe(1);
        expect(cal.groups.find(g => g.key === 'EMS')!.items.find(i => i.task.resourceName === 'Ayşe')!.progress).toBe(0.75);
    });

    it('paket indirimi: en az iki işi olan paketin kalan eforu azalır', () => {
        const tasks = [
            task({ days: 5, version: 2, components: ['smtp'], labels: ['smtp'] }), task({ days: 5, version: 3, components: ['smtp'], labels: ['smtp'] }),
            task({ days: 5, version: 2, components: ['arşiv'], labels: ['arşiv'], resourceName: 'Ayşe' }),
        ];
        const cal = buildProjectCalendar({ project: project(tasks, { packageLabels: ['smtp', 'arşiv'], packageDiscount: 0.2 }), today });
        expect(cal.groups.find(g => g.key === 'smtp')!.remaining).toBe(8);
        expect(cal.groups.find(g => g.key === 'arşiv')!.remaining).toBe(5);
        expect(cal.people.find(p => p.name === 'Ali')!.load.dev[0]).toBe(4);
    });

    it('geçmiş sprintte kalan iş ilk sütunda, gecikmiş', () => {
        const cal = buildProjectCalendar({ project: project([task({ days: 1, version: 1 })]), today });
        const it0 = cal.groups[0].items[0];
        expect([it0.start, it0.end, it0.overdue]).toEqual([0, 0, true]);
    });

    it('birim süzgeci: yalnız o birimin işleri, test ekibi yine görünür', () => {
        const extra = res('Kadir', 'İstemci');
        const p = project([task({ days: 1, version: 2 }), task({ days: 1, version: 2, unit: 'İstemci', resourceName: 'Kadir' })]);
        p.resources = [...team, extra];
        const cal = buildProjectCalendar({ project: p, unit: 'EMS', today });
        expect(cal.kpi.itemsTotal).toBe(1);
        expect(cal.people.some(x => x.name === 'Kadir')).toBe(false);
        expect(cal.people.some(x => x.role === 'test')).toBe(true);
    });

    it('havuzdaki ve eforu olmayan işler ayrı listelenir; plan eğrisi', () => {
        const tasks = [
            task({ days: 2, version: 0 }), task({ days: 0, version: 2 }), task({ days: 1, version: 3 }),
            task({ days: 1, version: 2, status: TaskStatus.Done }),
        ];
        const cal = buildProjectCalendar({ project: project(tasks), today });
        expect(cal.unplanned).toHaveLength(1);
        expect(cal.unestimated).toHaveLength(1);
        expect(cal.curve.done).toBe(1);
        expect(cal.curve.total).toBe(4);
        expect(cal.curve.planned.slice(0, 2)).toEqual([2, 3]);
    });

    it('gruplama: kişi ve milestone', () => {
        const tasks = [task({ days: 1, version: 2, labels: ['Milestone-1'] }), task({ days: 1, version: 2, resourceName: '' })];
        expect(buildProjectCalendar({ project: project(tasks), groupBy: 'person', today }).groups.map(g => g.key).sort()).toEqual(['Ali', 'Atanmamış']);
        expect(buildProjectCalendar({ project: project(tasks), groupBy: 'ms', today }).groups.map(g => g.key).sort()).toEqual(['RC dışı']); // kilometre taşı yalnız RC (adlı sprint)
    });
});

describe('takvim yardımcıları', () => {
    it('öncelik etiketi ve hata kaydı', () => {
        expect(priorityLevel({ labels: ['Öncelik: 8', 'smtp'] })).toBe(8);
        expect(priorityLevel({ labels: ['smtp'], issueType: 'bug' })).toBe(11);
        expect(priorityLevel({ labels: [] })).toBeUndefined();
    });

    it('paket etiketleri: kural varsa o, yoksa tahmin', () => {
        const tasks = [
            task({ days: 1, components: ['smtp'], labels: ['smtp', 'Öncelik: 3', 'Milestone-0', 'DEMO', 'hizli_aksiyon'] }),
            task({ days: 1, components: ['arşiv'], labels: ['arşiv', 'DEMO'] }),
            task({ days: 1, labels: ['DEMO', 'Karşılanmadı'] }),
            task({ days: 1, labels: ['DEMO'] }),
        ];
        expect(packageLabelsOf(project(tasks))).toEqual({ labels: ['arşiv', 'smtp'], auto: true });
        expect(packageLabelsOf(project(tasks, { packageLabels: ['smtp'] }))).toEqual({ labels: ['smtp'], auto: false });
    });

    it('panodan aktarım yeni paket etiketlerini listeye ekler', () => {
        const a = task({ days: 1, labels: ['DEMO'] }), b = task({ days: 1, components: ['smtp'], labels: ['smtp'] });
        const p = project([a, b], { packageLabels: ['smtp'] });
        const after = [{ ...a, labels: ['DEMO', 'imap', 'Öncelik: 8'] }, b];
        expect(mergePackageLabels(p, after)).toEqual(['imap', 'smtp']);
        expect(mergePackageLabels(p, [a, b])).toBeUndefined();
        expect(mergePackageLabels(p, [{ ...a, labels: ['smtp'] }, b])).toBeUndefined();
    });

    it('düzenleme: sprint ve sorumlu değişir, grup kaydırılır', () => {
        const a = task({ days: 1, version: 2, components: ['smtp'], labels: ['smtp'] }), b = task({ days: 1, version: 3, components: ['smtp'], labels: ['smtp'] });
        const cal = buildProjectCalendar({ project: project([a, b], { packageLabels: ['smtp'] }), today });
        const edits = shiftGroup(cal.groups[0], 1, { [a.id]: { resourceName: 'Ayşe' } });
        const changes = calendarChanges([a, b], edits);
        expect(changes).toEqual([
            { taskId: a.id, from: 2, to: 3, fromResource: 'Ali', toResource: 'Ayşe', reason: 'takvim' },
            { taskId: b.id, from: 3, to: 4, reason: 'takvim' },
        ]);
        expect(withEdits(project([a, b]), edits).tasks.map(t => [t.version, t.resourceName])).toEqual([[3, 'Ayşe'], [4, 'Ali']]);
        expect(calendarChanges([a], { [a.id]: { version: 2, resourceName: 'Ali' } })).toEqual([]);
        expect(shiftGroup(cal.groups[0], -5, {})[a.id].version).toBe(1);
        // Sınırlar: bugünün sprintinden önceye ve takvimin sonundan sonraya kaymaz
        const bounded = shiftGroup(cal.groups[0], -5, {}, { min: 2, max: 7 });
        expect([bounded[a.id].version, bounded[b.id].version]).toEqual([2, 2]);
        expect(shiftGroup(cal.groups[0], 9, {}, { min: 2, max: 7 })[b.id].version).toBe(7);
    });
});

describe('takvim dışa aktarımı', () => {
    const tasks = [
        task({ days: 2, version: 2, components: ['smtp'], labels: ['smtp', 'Öncelik: 9'], jiraId: 'ORNEK-1', name: 'SMTP, kuyruk; yeniden deneme' }),
        task({ days: 1, version: 6, components: ['arşiv'], labels: ['arşiv'], jiraId: 'ORNEK-2' }),
    ];
    const cal = buildProjectCalendar({ project: project(tasks, { packageLabels: ['smtp', 'arşiv'] }), today });

    it('ICS: sürüm cumaları, test haftası, paketler ve hedef; kaçışlı ve CRLF', async () => {
        const { calendarIcs } = await import('./calendarExport');
        const ics = calendarIcs(cal, 'ORN', { projectId: 'p1', now: new Date(Date.UTC(2026, 10, 30, 9)) });
        expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
        expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
        const summaries = [...ics.matchAll(/SUMMARY:(.*)\r\n/g)].map(m => m[1]);
        expect(summaries).toContain('ORN · Sürüm (Sprint 2)');
        expect(summaries).toContain('ORN · Son sürüm (Sprint 5)');
        expect(summaries).toContain('ORN · Test ve bulgu haftası');
        expect(summaries).toContain('İş paketi: arşiv (hedefe yetişmiyor)');
        expect(summaries).toContain('ORN · Hedef tarih');
        // Sprint 2 sürümü 4 Aralık cuma, tüm gün
        expect(ics).toContain('DTSTART;VALUE=DATE:20261204\r\nDTEND;VALUE=DATE:20261205');
        expect(ics.replace(/\r\n /g, '')).toContain(String.raw`SMTP\, kuyruk\; yeniden deneme`);
        ics.split('\r\n').forEach(l => expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75));
    });

    it('Excel: dört sayfa, iş satırları', async () => {
        const { calendarWorkbook } = await import('./calendarExport');
        const XLSX = await import('xlsx');
        const wb = calendarWorkbook(cal, 'ORN');
        expect(wb.SheetNames).toEqual(['Takvim', 'Haftalık Plan', 'Ekip Yoğunluğu', 'Sürümler']);
        const rows = XLSX.utils.sheet_to_json<Record<string, string>>(wb.Sheets['Haftalık Plan']);
        expect(rows.map(r => r.Kod)).toEqual(['ORNEK-1', 'ORNEK-2']);
        expect(rows[0]['İş paketi']).toBe('smtp');
    });

    it('yazdırma sayfası A3 yatay', async () => {
        const { calendarPrintHtml } = await import('./calendarExport');
        const html = calendarPrintHtml(cal, 'ORN <EMS>', 'alt');
        expect(html).toContain('size: A3 landscape');
        expect(html).toContain('ORN &lt;EMS&gt;');
        expect(html).toContain('smtp');
    });
});
