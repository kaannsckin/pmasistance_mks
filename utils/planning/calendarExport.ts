import * as XLSX from 'xlsx';
import { CalGroup, CalPerson, ProjectCalendar } from './projectCalendar';
import { isoOf } from './bottleneck';

/**
 * Proje takvimi dışa aktarımı: Excel (dört sayfa), takvim dosyası (.ics:
 * sürüm cumaları, test haftası, iş paketleri, hedef) ve yazdırılabilir sayfa
 * (PDF olarak kaydetmek için A3 yatay).
 */

const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const dm = (d: Date) => `${d.getDate()} ${AY[d.getMonth()]}`;
const num = (v: number) => Math.round(v * 10) / 10;
const pct = (v: number) => `%${Math.round(v * 100)}`;
const ROLE: Record<CalPerson['role'], string> = { dev: 'Geliştirici', test: 'Test', fixer: 'Bulgu sorumlusu' };
const GROUP_TITLE = { pkg: 'İş paketi', epic: 'Epic', ms: 'Milestone', person: 'Kişi' } as const;

export const weekTitle = (cal: ProjectCalendar, i: number): string => `H${i + 1} · Sprint ${cal.sprints[i].version}`;
export const weekKind = (cal: ProjectCalendar, i: number): string => {
    const s = cal.sprints[i];
    if (s.kind === 'test') return 'Test ve bulgu';
    if (s.kind === 'after') return 'Hedef sonrası';
    if (s.name) return `◆ ${s.name} ${s.releaseFrom.getDate()}–${dm(s.releaseTo)}`;
    return i === cal.lastRelease ? `Son sürüm ${dm(s.end)}` : `Sürüm ${dm(s.end)}`;
};
export const priorityText = (p?: number) => p === undefined ? '—' : p >= 11 ? 'Hata' : String(p);
const used = (p: CalPerson, i: number) => p.load.dev[i] + p.load.test[i] + p.load.fix[i];

// ------------------------------------------------------------------ Excel

export const calendarWorkbook = (cal: ProjectCalendar, title: string): XLSX.WorkBook => {
    const wb = XLSX.utils.book_new();
    const weeks = cal.sprints.map((s, i) => `${weekTitle(cal, i)} (${dm(s.start)})`);

    // 1. Takvim: grup × hafta (▮ çalışılan hafta, ◆ sürüm)
    const takvim: (string | number)[][] = [
        [`${title} · Proje takvimi`],
        [GROUP_TITLE[cal.groupBy], 'Öncelik', 'Başlangıç', 'Bitiş', 'Hedefe yetişiyor', 'Bugünkü ilerleme', 'Kalan (gün)', 'Kişiler', ...weeks],
        ...cal.groups.map(g => [
            g.key, priorityText(g.priority), isoOf(cal.sprints[g.start].start), isoOf(cal.sprints[g.end].end),
            g.fits ? 'Evet' : 'Hayır', pct(g.now), num(g.remaining), g.people.join(', '),
            ...cal.sprints.map((_, i) => i < g.start || i > g.end ? '' : i === g.end ? `◆ ${pct(g.planned[i])}` : `▮ ${pct(g.planned[i])}`),
        ]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(takvim), 'Takvim');

    // 2. Haftalık plan: her iş bir satır
    const plan: (string | number)[][] = [];
    cal.groups.forEach(g => g.items.forEach(it => plan.push([
        it.start === it.end ? `H${it.start + 1}` : `H${it.start + 1}–H${it.end + 1}`,
        cal.sprints[it.start].version, isoOf(cal.sprints[it.start].start), isoOf(cal.sprints[it.end].end),
        it.task.jiraId || '', it.task.name, it.task.resourceName || '', g.key, priorityText(g.priority),
        num(it.remaining), pct(it.progress), g.fits ? 'Evet' : 'Hayır', it.overdue ? 'Evet' : '',
    ])));
    plan.sort((a, b) => String(a[2]).localeCompare(String(b[2])) || String(a[7]).localeCompare(String(b[7]), 'tr'));
    plan.unshift(['Hafta', 'Sprint', 'Başlangıç', 'Bitiş', 'Kod', 'İş', 'Sorumlu', GROUP_TITLE[cal.groupBy], 'Öncelik', 'Kalan (gün)', 'İlerleme', 'Hedefe yetişiyor', 'Gecikmiş']);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(plan), 'Haftalık Plan');

    // 3. Ekip yoğunluğu: kişi × hafta (yük / kapasite), ayrıntı sütunları
    const heat: (string | number)[][] = [['Kişi', 'Birim', 'Rol', ...weeks.flatMap(w => [`${w} yük %`, `${w} geliştirme`, `${w} test`, `${w} bulgu`, `${w} kapasite`])]];
    cal.people.forEach(p => heat.push([p.name, p.unit, ROLE[p.role], ...cal.sprints.flatMap((_, i) => [
        p.capacity[i] > 0 ? Math.round(used(p, i) / p.capacity[i] * 100) : '', num(p.load.dev[i]), num(p.load.test[i]), num(p.load.fix[i]), num(p.capacity[i]),
    ])]));
    heat.push(['Ekip toplamı', '', '', ...cal.sprints.flatMap((_, i) => [
        cal.team.capacity[i] > 0 ? Math.round(cal.team.load[i] / cal.team.capacity[i] * 100) : '',
        num(cal.people.reduce((s, p) => s + p.load.dev[i], 0)), num(cal.people.reduce((s, p) => s + p.load.test[i], 0)),
        num(cal.people.reduce((s, p) => s + p.load.fix[i], 0)), num(cal.team.capacity[i]),
    ])]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(heat), 'Ekip Yoğunluğu');

    // 4. Sürümler
    const rel: (string | number)[][] = [['Hafta', 'Sprint', 'Sürüm günü', 'Tür', 'Biten (' + GROUP_TITLE[cal.groupBy] + ')', 'Planlanan tamamlanan iş (toplam)']];
    cal.sprints.forEach((s, i) => rel.push([`H${i + 1}`, s.version, isoOf(s.end), weekKind(cal, i), cal.releases[i].join(', '), cal.curve.planned[i]]));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rel), 'Sürümler');
    return wb;
};

// ------------------------------------------------------------------ ICS

const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsDate = (d: Date) => isoOf(d).replace(/-/g, '');
const nextDay = (d: Date) => { const x = new Date(d); x.setDate(x.getDate() + 1); return x; };
/** RFC 5545: satırlar 75 sekizliyi geçmez; devam satırı boşlukla başlar */
const fold = (line: string): string => {
    const bytes = new TextEncoder().encode(line);
    if (bytes.length <= 75) return line;
    const out: string[] = [];
    let cur = '', size = 0;
    for (const ch of line) {
        const n = new TextEncoder().encode(ch).length;
        if (size + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; size = 0; }
        cur += ch; size += n;
    }
    out.push(cur);
    return out.join('\r\n ');
};

export const calendarIcs = (cal: ProjectCalendar, title: string, opts: { projectId?: string; now?: Date } = {}): string => {
    const stamp = (opts.now || new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const uidBase = (opts.projectId || title).replace(/[^\w-]+/g, '-');
    const events: string[][] = [];
    const ev = (uid: string, start: Date, endIncl: Date, summary: string, desc: string) => events.push([
        'BEGIN:VEVENT', `UID:${uid}@planasistan`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${icsDate(start)}`, `DTEND;VALUE=DATE:${icsDate(nextDay(endIncl))}`,
        `SUMMARY:${icsEscape(summary)}`, `DESCRIPTION:${icsEscape(desc)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT',
    ]);
    cal.sprints.forEach((s, i) => {
        if (s.kind === 'test') {
            ev(`${uidBase}-test-${s.version}`, s.start, s.end, `${title} · Test ve bulgu haftası`, 'Son sürümün testi ve bulgu düzeltme; bu hafta sürüm yok.');
            return;
        }
        if (s.kind === 'after') return;
        const done = cal.releases[i];
        // Adlı sprint (ör. RC3): cuma–pazar yayın kilometre taşı; testi sonraki pazartesi kurulumla başlar
        ev(`${uidBase}-surum-${s.version}`, s.releaseFrom, s.name ? s.releaseTo : s.releaseFrom,
            `${title} · ${s.name ? `${s.name} yayını` : i === cal.lastRelease ? 'Son sürüm' : 'Sürüm'} (Sprint ${s.version})`,
            `${done.length ? `Biten: ${done.join(', ')}` : 'Bu sürümde biten iş paketi yok.'}${s.name ? '\nTest sonraki pazartesi sürüm kurulumuyla başlar.' : ''}`);
    });
    cal.groups.forEach(g => {
        const start = cal.sprints[g.start].start, end = cal.sprints[g.end].end;
        const items = g.items.map(it => `${it.task.jiraId ? `${it.task.jiraId} ` : ''}${it.task.name} (${it.task.resourceName || '—'})`).join('\n');
        ev(`${uidBase}-${cal.groupBy}-${g.key.replace(/[^\wÀ-ſ-]+/g, '-')}`, start, end, `${GROUP_TITLE[cal.groupBy]}: ${g.key}${g.fits ? '' : ' (hedefe yetişmiyor)'}`,
            `Öncelik: ${priorityText(g.priority)} · bugün ${pct(g.now)} · kalan ${num(g.remaining)} gün\nKişiler: ${g.people.join(', ')}\n\n${items}`);
    });
    if (cal.targetDate) {
        const t = new Date(`${cal.targetDate}T00:00:00`);
        ev(`${uidBase}-hedef`, t, t, `${title} · Hedef tarih`, 'Planın bitmesi gereken tarih.');
    }
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PlanAsistan//Proje takvimi//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEscape(`${title} · Proje takvimi`)}`, ...events.flat(), 'END:VCALENDAR'];
    return lines.map(fold).join('\r\n') + '\r\n';
};

// ------------------------------------------------------------------ PDF (yazdır)

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const PRIORITY_COLORS: [number, string][] = [[11, '#dc2626'], [10, '#2563eb'], [9, '#0891b2'], [8, '#0d9488'], [7, '#7c3aed'], [6, '#d97706'], [2, '#64748b'], [-1, '#94a3b8']];
export const priorityColor = (p?: number) => PRIORITY_COLORS.find(([k]) => (p ?? -1) >= k)![1];
const heatTone = (load: number, cap: number, limit: number): [string, string] => {
    if (!limit || load < 0.05) return ['#f1f5f9', '#64748b'];
    const r = load / (cap || limit);
    if (load > limit + 0.05) return ['#b00020', '#ffffff'];
    if (load > cap + 0.05) return ['#efe5ff', '#6d28d9'];
    return r >= 0.95 ? ['#fde4e4', '#b91c1c'] : r >= 0.75 ? ['#fdf0d8', '#92400e'] : ['#dcf5e4', '#166534'];
};

export const calendarPrintHtml = (cal: ProjectCalendar, title: string, subtitle: string): string => {
    const head = `<tr><th class="lab"></th>${cal.sprints.map((s, i) => `<th class="${s.kind}"><b>${esc(weekTitle(cal, i))}</b><br>${dm(s.start)} – ${dm(s.end)}<br><span>${esc(weekKind(cal, i))}</span></th>`).join('')}</tr>`;
    const rel = `<tr><th class="lab">Sürümler</th>${cal.sprints.map((s, i) => `<td class="rel">${s.kind === 'test' ? 'Test haftası' : esc(cal.releases[i].join(', ') || '—')}</td>`).join('')}</tr>`;
    const row = (g: CalGroup) => `<tr><th class="lab"><span class="chip" style="background:${priorityColor(g.priority)}">${esc(priorityText(g.priority))}</span> ${esc(g.key)}<br><small>${g.items.length} iş · ${num(g.remaining)} g kalan · ${esc(g.people.map(n => n.split(' ')[0]).join(', '))}</small></th>${cal.sprints.map((_, i) => i < g.start || i > g.end ? '<td></td>'
        : `<td><div class="bar${g.fits ? '' : ' late'}" style="background:${priorityColor(g.priority)}">${i === g.start ? `${pct(g.now)} → ` : ''}${pct(g.planned[i])}${i === g.end ? ' ◆' : ''}</div></td>`).join('')}</tr>`;
    const heat = cal.people.map(p => `<tr><th class="lab">${esc(p.name)}<br><small>${ROLE[p.role]} · ${esc(p.unit)}</small></th>${cal.sprints.map((_, i) => {
        const u = used(p, i);
        const [bg, fg] = heatTone(u, p.capacity[i], p.limit[i]);
        return `<td style="background:${bg};color:${fg}" class="hm">${u < 0.05 ? '' : `${p.capacity[i] ? pct(u / p.capacity[i]) : '—'}<br><small>${num(u)} g${p.load.test[i] ? ` · test ${num(p.load.test[i])}` : ''}${p.load.fix[i] ? ` · bulgu ${num(p.load.fix[i])}` : ''}</small>`}</td>`;
    }).join('')}</tr>`).join('');
    const k = cal.kpi;
    return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(title)} · Proje takvimi</title><style>
@page { size: A3 landscape; margin: 10mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 11px/1.35 -apple-system, "Segoe UI", Roboto, sans-serif; color: #172033; margin: 0; }
h1 { font-size: 20px; margin: 0; } .sub { color: #5b6478; margin: 2px 0 10px; }
.kpis { display: flex; gap: 10px; margin-bottom: 10px; } .kpis div { border: 1px solid #dde3ee; border-radius: 8px; padding: 6px 10px; } .kpis b { display: block; font-size: 15px; }
table { border-collapse: collapse; width: 100%; table-layout: fixed; margin-bottom: 12px; page-break-inside: auto; } tr { page-break-inside: avoid; }
th, td { border: 1px solid #e3e8f0; padding: 3px 4px; vertical-align: middle; text-align: left; }
th.lab { width: 200px; font-weight: 600; } th small, td small { color: #5b6478; font-weight: 400; }
thead th { font-weight: 400; font-size: 10px; background: #f5f7fb; } thead th span { font-weight: 700; color: #2563eb; } thead th.test span, thead th.after span { color: #b91c1c; }
.bar { color: #fff; border-radius: 4px; padding: 2px 4px; font-weight: 700; font-size: 10px; } .bar.late { outline: 2px dashed #b91c1c; outline-offset: 1px; }
.chip { color: #fff; border-radius: 4px; padding: 0 4px; font-size: 10px; } .rel { font-size: 10px; color: #334155; } .hm { text-align: center; font-weight: 700; }
h2 { font-size: 14px; margin: 8px 0 4px; }
</style></head><body>
<h1>${esc(title)} · Proje takvimi</h1><div class="sub">${esc(subtitle)}</div>
<div class="kpis"><div>Hedefe yetişen<b>${k.groupsFit} / ${k.groupsTotal}</b></div><div>Kalan iş / kapasite<b>${num(k.remaining)} / ${num(k.devCapacity)} g</b></div><div>Ek kapasite ihtiyacı<b>${num(k.extraPeople)} kişi</b></div><div>Planlanmamış<b>${cal.unplanned.length} iş</b></div></div>
<h2>Plan takvimi (${GROUP_TITLE[cal.groupBy]})</h2>
<table><thead>${head}</thead><tbody>${rel}${cal.groups.map(row).join('')}</tbody></table>
<h2>Ekip yoğunluğu (geliştirme + test + bulgu)</h2>
<table><thead>${head}</thead><tbody>${heat}</tbody></table>
</body></html>`;
};
