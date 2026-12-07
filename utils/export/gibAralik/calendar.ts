/**
 * Haftalık takvim (kişi × hafta): Excel'in "Haftalık takvim" sayfası, uygulamadaki RC planı
 * ekranı ve haftalık anlık görüntüler aynı hücre içeriğini buradan alır.
 * Hücre: ■ grup başlığı, • açık iş, ✓ biten (Jira'da Testing ise "· testte"), → devam eden, ▶ test, ◆ aktivite; renk yük/kapasite.
 */
import type { RcCellStyle, RcPlanSnapshot, RcSnapshotRow } from '../../planning/rcPlanStore';
import { currentPocScore, GibModel, GTask, TEAMS } from './model';

export const TEAM_LABEL: Record<string, string> = { EMS: 'EMS takımı', İstemci: 'İstemci takımı', Destek: 'Destek (test) takımı', Genel: 'Genel / takımı belirsiz', DSS: 'DSS takımı' };
export const TEAM_COLOR: Record<string, [string, string]> = { EMS: ['2E75B6', '9DC3E6'], İstemci: ['548235', 'A9D18E'], Destek: ['C55A11', 'F4B183'], Genel: ['7030A0', 'C9B3E3'], DSS: ['1F8E8E', '9FD6D6'] };
export const teamLabel = (t: string) => TEAM_LABEL[t] || t;
export const teamColor = (t: string): [string, string] => TEAM_COLOR[t] || ['7F7F7F', 'D9D9D9'];
/** Takım sırası: bilinen takımlar, sonra görev ve kişilerde geçen diğerleri */
export const teamsOf = (m: GibModel): string[] => [...new Set([...TEAMS, ...m.resources.map(r => r[1]), ...m.tasks.map(t => t.team)])];

/** Yük / kapasite rengi (Excel ile aynı) */
export const loadFill = (load: number, cap: number, past: boolean, leave: boolean): string | null =>
    past ? 'F2F2F2' : leave ? 'FFC7CE' : load && cap ? (load / cap > 1.5 ? 'FFC7CE' : load / cap > 1.0001 ? 'FCE4D6' : load / cap >= 0.95 ? 'FFF2CC' : 'E2EFDA') : null;

export interface WeeklyCalendar { weeks: string[]; teams: { team: string; rows: RcSnapshotRow[] }[] }

type Sym = '✓' | '•' | '→' | '↪';

export const weeklyCalendar = (m: GibModel): WeeklyCalendar => {
    const { W, tasks, tests } = m;
    const WI = new Map(W.map((w, i) => [w, i] as const));
    const curI = WI.get(m.cur)!;
    const L = new Map<string, number>();
    m.load.forEach(x => L.set(`${x.p}|${x.w}`, (L.get(`${x.p}|${x.w}`) || 0) + x.d));
    const BASE = new Map(m.resources.map(r => [r[0], r[3]] as const));
    const factor = new Map(m.weeks.map(w => [w.code, w.factor] as const));
    const AV = (p: string, w: string) => m.avail.get(`${p}|${w}`) ?? 1;
    const capOf = (p: string, w: string) => (BASE.get(p) ?? 5) * (factor.get(w) ?? 1) * AV(p, w);
    const T_ = new Map(tasks.map(t => [t.key, t] as const));
    const SP = m.spamAlloc, SHA = m.sharedAlloc, SHT = m.sharedTotal;
    const spamTitle = 'Spam ve zararlı yazılım', shTitle = 'Shared mailbox / klasör paylaşımı';
    const spamKeys = new Set(Object.keys(SP).length ? tasks.filter(t => t.group === spamTitle && t.assignee === 'İlker BALTACI' && ['RC2', 'RC3', 'RC4', 'RC5'].includes(t.rc) && !t.done).map(t => t.key) : []);
    const shKeys = new Set(Object.keys(SHA).length ? tasks.filter(t => t.group === shTitle && t.assignee === 'Berat DALSUNA' && !t.done).map(t => t.key) : []);
    const SHI = new Map(m.sharedItems.map(x => [x.key, x] as const));
    const byPerson = new Map<string, Map<string, [Sym, GTask][]>>();
    const push = (p: string, w: string, x: [Sym, GTask]) => { if (!byPerson.has(p)) byPerson.set(p, new Map()); const mm = byPerson.get(p)!; mm.set(w, [...(mm.get(w) || []), x]); };
    tasks.forEach(t => {
        if (!WI.has(t.rc) || !t.assignee || spamKeys.has(t.key) || shKeys.has(t.key)) return;
        // Jira'da Testing: geliştirme bitti, test sürüyor → RC'sinde ✓ (bu haftaya geliştirme olarak devretmez)
        if (t.done || t.status === 'Testte') { push(t.assignee, t.rc, ['✓', t]); return; }
        let wsx = W.slice(WI.get(t.startRc || t.rc)!, WI.get(t.rc)! + 1);
        if (WI.get(t.rc)! < curI) wsx = [t.rc, m.cur];
        wsx.forEach(w => push(t.assignee, w, [WI.get(w)! < WI.get(t.rc)! ? '→' : WI.get(w)! > WI.get(t.rc)! ? '↪' : '•', t]));
    });
    const testsBy = new Map<string, typeof tests>();
    tests.forEach(x => testsBy.set(`${x.tester}|${x.week}`, [...(testsBy.get(`${x.tester}|${x.week}`) || []), x]));
    const actsBy = new Map<string, typeof m.activities>();
    m.activities.forEach(a => actsBy.set(`${a.p}|${a.w}`, [...(actsBy.get(`${a.p}|${a.w}`) || []), a]));
    const gweeks = new Map<string, Set<string>>(), gcount = new Map<string, Set<string>>();
    byPerson.forEach((wd, p) => wd.forEach((lst, w) => lst.forEach(([sym, t]) => {
        if (!t.group || sym === '✓') return;
        const k = `${p}|${t.group}`;
        if (!gweeks.has(k)) { gweeks.set(k, new Set()); gcount.set(k, new Set()); }
        gweeks.get(k)!.add(w); gcount.get(k)!.add(t.key);
    })));
    const tLine = (sym: Sym, t: GTask) => `${sym} ${t.key} ${t.summary.slice(0, 34)}${t.remaining && sym !== '✓' ? ` · ${t.remaining.toFixed(1)} g` : ''}${sym === '→' ? ` (→${t.rc})` : sym === '↪' ? ` (${t.rc}'den)` : sym === '✓' && !t.done ? ' · testte' : ''}`;
    const cellLines = (p: string, w: string): [string, RcCellStyle][] => {
        const out: [string, RcCellStyle][] = [];
        const capx = capOf(p, w), ld = L.get(`${p}|${w}`) || 0;
        if (AV(p, w) === 0) out.push(['İZİN', 'red']);
        else if (WI.get(w)! >= curI && ld) out.push([capx ? `Yük ${ld.toFixed(1)} / ${capx.toFixed(1)} g (%${Math.round(100 * ld / capx)})` : `Yük ${ld.toFixed(1)} g`, 'b']);
        if (p === 'İlker BALTACI' && spamKeys.size) {
            const sp = [...spamKeys].map(k => T_.get(k)!).sort((a, b) => a.key.localeCompare(b.key));
            const first = W[Math.min(...sp.map(t => WI.get(t.startRc || t.rc)!))];
            const last = sp.map(t => t.rc).sort((a, b) => WI.get(b)! - WI.get(a)!)[0];
            if (w === first) { out.push([`■ ${spamTitle} — geliştirme başladı (${sp.length} iş, ${last}'e kadar)`, 'b']); sp.forEach(t => out.push([`• ${t.key} ${t.summary.slice(0, 36)}`, null])); }
            else if (SP[w] !== undefined && WI.get(w)! === curI) out.push([`■ Spam geliştirmeleri ve PR incelemelerinin devamı (${sp.length} iş · ${SP[w].toFixed(1)} g)`, 'red']);
            else if (SP[w] !== undefined) out.push([`■ Spam geliştirmelerinin test bulgularıyla tamamlanması (${sp.length} iş · ${SP[w].toFixed(1)} g)`, 'b']);
        }
        if (p === 'Berat DALSUNA' && shKeys.size) {
            const shl = [...shKeys].map(k => T_.get(k)!).sort((a, b) => a.key.localeCompare(b.key));
            const allW = Object.keys(SHA).sort((a, b) => (WI.get(a) ?? 99) - (WI.get(b) ?? 99));
            const testW = allW[allW.length - 1];
            const devws = allW.length > 1 ? allW.slice(0, -1) : allW;
            if (w === devws[0]) {
                out.push([`■ ${shTitle} — geliştirme (${devws[0]}–${devws[devws.length - 1]}) · ${(SHA[w] || 0).toFixed(1)} g`, 'b']);
                if (SHT) out.push([`İş gücü: mevcut ${SHT.rem.toFixed(1)} g → Aralık planı ${SHT.plan.toFixed(1)} g · düşen ${SHT.drop.toFixed(1)} g`, 'red']);
                shl.forEach(t => out.push([`• ${t.key} ${t.summary.slice(0, 30)} · ${(SHI.get(t.key)?.plan || 0).toFixed(1)} / ${(t.remaining || 0).toFixed(1)} g`, null]));
            } else if (devws.includes(w)) out.push([`■ Shared mailbox — geliştirme devam (${shl.length} iş · ${(SHA[w] || 0).toFixed(1)} g)`, 'b']);
            else if (w === testW && SHA[w] !== undefined) {
                out.push([`■ Shared mailbox — test ve eksiklerin kapatılması (${shl.length} iş · ${SHA[w].toFixed(1)} g)`, 'b']);
                if (SHT) out.push([`Aralık toplamı ${SHT.plan.toFixed(1)} g / mevcut ${SHT.rem.toFixed(1)} g`, 'red']);
            }
        }
        const items = byPerson.get(p)?.get(w) || [];
        const groups = new Map<string, [Sym, GTask][]>();
        items.forEach(x => { const g = x[1].group || ''; groups.set(g, [...(groups.get(g) || []), x]); });
        [...groups.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || a.localeCompare(b, 'tr')).forEach(g => {
            const lst = [...groups.get(g)!].sort((a, b) => '✓•→↪'.indexOf(a[0]) - '✓•→↪'.indexOf(b[0]) || a[1].key.localeCompare(b[1].key));
            const open = lst.filter(x => x[0] !== '✓'), done = lst.filter(x => x[0] === '✓');
            if (g) {
                const gw = [...(gweeks.get(`${p}|${g}`) || [])].sort((a, b) => WI.get(a)! - WI.get(b)!);
                const multi = gw.length > 1 && (gcount.get(`${p}|${g}`)?.size || 0) >= 2;
                if (open.length && multi && w !== gw[0]) out.push([`■ ${g} — ${w === gw[gw.length - 1] ? 'tamamlanma' : 'devam'} (${open.length} iş)`, 'b']);
                else if (open.length) { out.push([`■ ${g}`, 'b']); open.forEach(x => out.push([tLine(...x), null])); }
                if (done.length) { if (!open.length) out.push([`■ ${g}`, 'b']); done.forEach(x => out.push([tLine(...x), 'gray'])); }
            } else lst.forEach(x => out.push([tLine(...x), x[0] === '✓' ? 'gray' : null]));
        });
        const tl = testsBy.get(`${p}|${w}`) || [];
        if (tl.length) {
            out.push([`▶ ${tl[0].rc} sürüm testleri: ${tl.length} iş · ${tl.reduce((s, x) => s + x.eff, 0).toFixed(1)} g`, 'b']);
            out.push([`   ${tl.map(x => x.key.replace('MPS-', '')).join(', ')}`, null]);
        }
        (actsBy.get(`${p}|${w}`) || []).forEach(a => out.push([`◆ ${a.text} · ${a.d.toFixed(1)} g (%${Math.round(100 * a.pct)})`, 'act']));
        // Saklanan planda aktivite dışı, göreve bağlı olmayan yük satırları (ör. "Proje koordinasyonu")
        m.load.filter(x => x.p === p && x.w === w && x.kind !== 'Aktivite' && x.kind !== 'Test' && !T_.has(x.key) && !x.key.startsWith('GRUP:'))
            .forEach(x => out.push([`◆ ${x.key} · ${x.d.toFixed(1)} g`, 'act']));
        return out;
    };
    const teams = teamsOf(m).map(team => {
        const people = m.resources.filter(p => p[1] === team && (byPerson.has(p[0]) || testsBy.size && [...testsBy.keys()].some(k => k.startsWith(`${p[0]}|`)) || [...actsBy.keys()].some(k => k.startsWith(`${p[0]}|`)) || m.load.some(x => x.p === p[0]) || spamKeys.size && p[0] === 'İlker BALTACI' || shKeys.size && p[0] === 'Berat DALSUNA'));
        const rows: RcSnapshotRow[] = people.map(([name, , role]) => ({
            person: name, team, role,
            cells: W.map(w => {
                const load = Math.round((L.get(`${name}|${w}`) || 0) * 100) / 100, cap = Math.round(capOf(name, w) * 100) / 100;
                return { week: w, lines: cellLines(name, w), load, cap, fill: loadFill(load, cap, WI.get(w)! < curI, AV(name, w) === 0) };
            }),
        }));
        return { team, rows };
    }).filter(t => t.rows.length);
    return { weeks: W, teams };
};

/** Bu haftanın haftalık takvim anlık görüntüsü */
export const takeCalendarSnapshot = (m: GibModel, o: { id: string; now: Date; by?: string; note?: string }): RcPlanSnapshot => {
    const cal = weeklyCalendar(m);
    return {
        id: o.id, week: m.cur, takenAt: o.now.toISOString(), ...(o.by ? { takenBy: o.by } : {}), ...(o.note ? { note: o.note } : {}),
        pocScore: currentPocScore(m), weeks: cal.weeks, rows: cal.teams.flatMap(t => t.rows),
    };
};
