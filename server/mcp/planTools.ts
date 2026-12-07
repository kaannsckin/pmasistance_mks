/**
 * MCP plan araçları: proje özeti, toplu plan yaması, kaynak kapasitesi, izin,
 * şablonlu Excel ve yedekten geri yükleme.
 *
 * Yazan araçların hepsi:
 *  - varsayılan olarak `dryRun` (yalnız fark listesi) çalışır; yazmak için `dryRun:false` + `confirm:true` ister,
 *  - yazmadan önce değişecek kaydın yedeğini yedek deposuna (Supabase `app_settings`, yoksa yerel klasör) alır,
 *  - kaynağın iyimser kilidiyle yazar (Supabase: `version` eşleşmezse hiçbir şey yazılmaz); `beklenen_surum`
 *    verilirse okunan sürümle ayrıca karşılaştırılır.
 */
import type { Leave, Project, Task, TaskStatus, WorkspaceData } from '../../types.js';
import { alignRcVersions, isRcLabel, sprintNumberByName } from '../../utils/planning/rcPlan.js';
import { DEFAULT_PLAN_LOCK, lockTasks } from '../../utils/planning/planLock.js';
import { buildPocPlanModel, currentPocScore, loadMatrix } from '../../utils/export/pocPlan/model.js';
import { pocPlanFileName, pocPlanWorkbookBuffer } from '../../utils/export/pocPlan/workbook.js';
import { LEGACY_PLAN_TEMPLATE_ID } from '../../utils/legacyIds.js';
import type { McpTool } from './protocol.js';

/** `export_excel` şablon kimliği; eski kimlik takma ad olarak kabul edilir */
export const PLAN_TEMPLATE_ID = 'rc-plan';
export const PLAN_TEMPLATE_IDS: readonly string[] = [PLAN_TEMPLATE_ID, LEGACY_PLAN_TEMPLATE_ID];

// ---------------------------------------------------------------- yedek deposu

export interface BackupEntry { id: string; at?: string }
export interface BackupStore {
    label: string;
    put: (id: string, data: unknown) => Promise<void>;
    get: (id: string) => Promise<unknown | null>;
    list: (prefix?: string) => Promise<BackupEntry[]>;
}

/** Supabase `app_settings` (RLS: yalnız service_role) — PLANASISTAN_SUPABASE_SERVICE_KEY ile kurulur */
export const appSettingsBackupStore = (client: {
    from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
}): BackupStore => ({
    label: 'Supabase app_settings',
    put: async (id, data) => {
        const { error } = await client.from('app_settings').upsert({ id, data });
        if (error) throw new Error(`Yedek yazılamadı (${id}): ${error.message}`);
    },
    get: async id => {
        const { data, error } = await client.from('app_settings').select('data').eq('id', id).maybeSingle();
        if (error) throw new Error(`Yedek okunamadı (${id}): ${error.message}`);
        return data ? (data as { data: unknown }).data : null;
    },
    list: async (prefix = 'backup:') => {
        const { data, error } = await client.from('app_settings').select('id, updated_at').like('id', `${prefix}%`).order('updated_at', { ascending: false }).limit(50);
        if (error) throw new Error(`Yedekler listelenemedi: ${error.message}`);
        return ((data || []) as { id: string; updated_at: string }[]).map(r => ({ id: r.id, at: r.updated_at }));
    },
});

export interface FsLike {
    mkdir: (p: string, o: { recursive: boolean }) => Promise<unknown>;
    writeFile: (p: string, d: string | Uint8Array) => Promise<void>;
    readFile: (p: string, enc: 'utf8') => Promise<string>;
    readdir: (p: string) => Promise<string[]>;
}
const safeName = (id: string) => id.replace(/[^\w.-]+/g, '_');
/** Yerel klasöre JSON yedek (servis anahtarı yoksa) */
export const dirBackupStore = (dir: string, fs: FsLike, join: (...p: string[]) => string): BackupStore => ({
    label: `yerel klasör (${dir})`,
    put: async (id, data) => { await fs.mkdir(dir, { recursive: true }); await fs.writeFile(join(dir, `${safeName(id)}.json`), JSON.stringify({ id, at: new Date().toISOString(), data })); },
    get: async id => { try { return JSON.parse(await fs.readFile(join(dir, `${safeName(id)}.json`), 'utf8')).data; } catch { return null; } },
    list: async (prefix = 'backup:') => {
        try {
            const out: BackupEntry[] = [];
            for (const f of (await fs.readdir(dir)).filter(f => f.endsWith('.json'))) {
                try { const o = JSON.parse(await fs.readFile(join(dir, f), 'utf8')); if (String(o.id).startsWith(prefix)) out.push({ id: o.id, at: o.at }); } catch { /* bozuk dosya */ }
            }
            return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
        } catch { return []; }
    },
});

// ---------------------------------------------------------------- araç tanımları

const DRY = { dryRun: { type: 'boolean' as const, description: 'true (varsayılan): yalnız fark listesini döndürür, hiçbir şey yazmaz.' } };
const CONFIRM = { confirm: { type: 'boolean' as const, description: 'Yazmak için true olmalı (dryRun:false ile birlikte). Kullanıcı fark listesini görüp açıkça onaylamadan true verme.' } };
const VERSION = { beklenen_surum: { type: 'number' as const, description: 'İsteğe bağlı: get_project ile okunan sürüm. Kayıt o arada değiştiyse yazılmaz (iyimser kilit).' } };

export const PLAN_TOOL_SPECS: McpTool[] = [
    {
        name: 'get_project',
        description: 'Projenin plan özeti: sürüm (iyimser kilit için), RC takvimi, görevler (Jira anahtarı, ad, sorumlu, RC, sprint penceresi, efor, ilerleme, durum, etiketler, plan kilidi, Jira farkı), kaynaklar (katılım, aylık plan) ve plan kuralları. Salt okunur.',
        inputSchema: { type: 'object', properties: { projectId: { type: 'string', description: 'Proje kimliği (prj-…) ya da adı' }, gorevler: { type: 'boolean', description: 'false: görev listesini çıkar, yalnız özet (varsayılan true)' } }, required: ['projectId'] },
        annotations: { readOnlyHint: true },
    },
    {
        name: 'apply_plan_patch',
        description: 'Toplu plan yaması uygular. patch.P: { "<Jira anahtarı>": [sorumlu, efor_gün, ilerleme_yüzde, durum(Backlog|ToDo|InProgress|Done), sprintlere_dahil(true/false), sprint_sayısı(sayı|"keep"), [eklenecek etiketler]] } — null alan değişmez; RC etiketi eklenirse eski RC etiketleri silinir, sprint penceresi RC etiketinden yeniden hesaplanır. patch.N: eklenecek yeni görevler (tam görev nesnesi; aynı id varsa atlanır). Değişen görevlere plan kilidi konur (Jira eşitlemesi RC etiketi, sorumlu, efor ve sprint sayısını ezmez). Varsayılan dryRun: fark listesi döner.',
        inputSchema: {
            type: 'object',
            properties: {
                projectId: { type: 'string', description: 'Proje kimliği ya da adı' },
                patch: { type: 'object', description: '{ P: {...}, N: [...] } — app_settings "import:…" kayıtlarıyla aynı biçim', properties: { P: { type: 'object' }, N: { type: 'array', items: { type: 'object' } } } },
                kilit: { type: 'boolean', description: 'Değişen görevlere plan kilidi koy (varsayılan true)' },
                ...DRY, ...CONFIRM, ...VERSION,
            },
            required: ['projectId', 'patch'],
        },
    },
    {
        name: 'set_resource_capacity',
        description: 'Proje kaynağının katılım oranını (yüzde, 0–100) değiştirir. ay (1–12) verilirse yalnız o ayın aylık planı yazılır (uygulamadaki monthlyPlan 0 tabanlıdır; ay=12 → anahtar "11"). Varsayılan dryRun.',
        inputSchema: {
            type: 'object',
            properties: { projectId: { type: 'string' }, person: { type: 'string', description: 'Kaynağın adı soyadı' }, participation: { type: 'number', description: 'Katılım yüzdesi (0–100)' }, month: { type: 'number', description: '1–12 (isteğe bağlı)' }, ...DRY, ...CONFIRM, ...VERSION },
            required: ['projectId', 'person', 'participation'],
        },
    },
    {
        name: 'add_leave',
        description: 'Çalışma alanına kişi izni ekler (core.leaves): yıl, ay (1–12), düşen kapasite aa (1 = tam ay) ve neden. Neden metninde RC adı geçerse (ör. "RC4 haftası") şablonlu Excel o haftanın müsaitliğini düşürür. Varsayılan dryRun.',
        inputSchema: {
            type: 'object',
            properties: { person: { type: 'string' }, year: { type: 'number' }, month: { type: 'number' }, aa: { type: 'number', description: 'Ay içindeki kayıp (adam-ay), ör. 0.23 ≈ 5 iş günü' }, reason: { type: 'string' }, ...DRY, ...CONFIRM },
            required: ['person', 'year', 'month', 'aa', 'reason'],
        },
    },
    {
        name: 'export_excel',
        description: 'Projenin şablonlu Excel planını üretir (template "rc-plan": Özet, İlerleme, Kapsam, Plan/Gantt, Haftalık takvim, Test, Kişi yükü, Kontrol, PoC kalemleri, düz tablolar). Dosyayı dışa aktarım klasörüne yazar ve yolunu, güncel PoC skorunu ve kapasite aşımlarını döndürür. Salt okunur (veriyi değiştirmez).',
        inputSchema: { type: 'object', properties: { projectId: { type: 'string' }, template: { type: 'string', enum: [...PLAN_TEMPLATE_IDS] }, today: { type: 'string', description: 'YYYY-AA-GG (varsayılan bugün)' } }, required: ['projectId'] },
        annotations: { readOnlyHint: true },
    },
    {
        name: 'restore_backup',
        description: 'Yedek deposundaki bir yedeği geri yükler: "backup:<proje id>:…" proje verisini, "backup:workspace-…" çalışma alanı çekirdeğini (kişiler, izinler, tahsisler) değiştirir. backupId verilmezse yedekleri listeler. Geri yüklemeden önce mevcut hâlin yedeği alınır. Onay gerektirir (dryRun:false + confirm:true).',
        inputSchema: { type: 'object', properties: { backupId: { type: 'string' }, ...DRY, ...CONFIRM }, required: [] },
    },
];
export const PLAN_READ_TOOLS = new Set(['get_project', 'export_excel']);
export const PLAN_TOOL_NAMES = new Set(PLAN_TOOL_SPECS.map(t => t.name));

// ---------------------------------------------------------------- saf yardımcılar (testlenebilir)

export type PatchRow = [string | null, number | null, number | null, string | null, boolean | null, number | 'keep' | null, string[] | null];
export interface PlanPatch { P?: Record<string, PatchRow>; N?: Partial<Task>[] }
export interface FieldDiff { gorev: string; alan: string; once: unknown; sonra: unknown }

const STATUSES = ['Backlog', 'ToDo', 'InProgress', 'Done'];
const show = (v: unknown): unknown => v === undefined || v === null ? '—' : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(Object.keys(v as object).sort().map(k => [k, (v as Record<string, unknown>)[k]])) : v;
/** Karşılaştırma: etiket sırası önemsiz */
const sameVal = (a: unknown, b: unknown) => Array.isArray(a) && Array.isArray(b) ? show([...a].sort()) === show([...b].sort()) : show(a) === show(b);

/** Yamayı projeye uygular; değişmeyen görev aynı nesne kalır */
export const applyPlanPatchToProject = (project: Project, patch: PlanPatch, o: { lock?: boolean; source?: string; now?: string } = {}): { project: Project; diffs: FieldDiff[]; missing: string[]; added: string[]; skipped: string[] } => {
    const diffs: FieldDiff[] = [];
    const missing: string[] = [];
    const byName = sprintNumberByName(project.settings?.sprintNames);
    const P = patch.P || {};
    const byKey = new Map(project.tasks.map(t => [t.jiraId?.trim() || t.id, t] as const));
    Object.keys(P).forEach(k => { if (!byKey.has(k)) missing.push(k); });
    const unitOf = new Map(project.resources.map(r => [r.name, r.unit] as const));
    let tasks = project.tasks.map(t => {
        const row = P[t.jiraId?.trim() || ''] || P[t.id];
        if (!row) return t;
        const [who, effort, pct, status, inc, span, add] = row;
        const next: Task = { ...t };
        const key = t.jiraId || t.id;
        const set = <K extends keyof Task>(f: K, v: Task[K]) => { if (!sameVal(t[f], v)) { diffs.push({ gorev: key, alan: String(f), once: show(t[f]), sonra: show(v) }); (next as Task)[f] = v; } };
        if (who !== null && who !== undefined && who !== t.resourceName) { set('resourceName', who); if (unitOf.get(who)) set('unit', unitOf.get(who)!); }
        if (effort !== null && effort !== undefined) set('time', { best: effort, avg: effort, worst: effort });
        if (pct !== null && pct !== undefined) set('progressPct', pct);
        if (status !== null && status !== undefined) { if (!STATUSES.includes(status)) throw new Error(`${key}: geçersiz durum "${status}" (${STATUSES.join(', ')})`); set('status', status as TaskStatus); }
        if (inc !== null && inc !== undefined) set('includeInSprints', inc);
        if (typeof span === 'number') set('sprintSpan', span > 1 ? span : undefined);
        if (add?.length) {
            const addsRc = add.some(l => isRcLabel(l, byName));
            const base = (t.labels || []).filter(l => !(addsRc && isRcLabel(l, byName)));
            const labels = [...new Set([...base, ...add])];
            set('labels', labels);
        }
        return next;
    });
    const added: string[] = [], skipped: string[] = [];
    const ids = new Set(tasks.map(t => t.id));
    for (const n of patch.N || []) {
        if (!n.id || !n.name) throw new Error('patch.N: her yeni görevde id ve name olmalı');
        if (ids.has(n.id) || (n.jiraId && byKey.has(n.jiraId))) { skipped.push(n.id); continue; }
        tasks.push({ availability: true, priority: 'Medium', version: 0, predecessor: null, unit: '', resourceName: '', time: { best: 0, avg: 0, worst: 0 }, jiraId: '', notes: '', status: 'ToDo' as TaskStatus, ...n } as Task);
        ids.add(n.id); added.push(n.id);
        diffs.push({ gorev: n.jiraId || n.id, alan: 'yeni görev', once: '—', sonra: n.name });
    }
    const touched = new Set([...Object.keys(P), ...added]);
    if (o.lock !== false && touched.size) tasks = lockTasks(tasks, touched, DEFAULT_PLAN_LOCK, o.source, o.now);
    const aligned = alignRcVersions({ ...project, tasks });
    // RC etiketinden türeyen sprint penceresi değişiklikleri de fark listesine
    const before = new Map(project.tasks.map(t => [t.id, t] as const));
    aligned.tasks.forEach(t => {
        const b = before.get(t.id);
        if (b && (b.version || 0) !== (t.version || 0) && Object.prototype.hasOwnProperty.call(P, t.jiraId || t.id)) diffs.push({ gorev: t.jiraId || t.id, alan: 'version (RC etiketinden)', once: b.version || 0, sonra: t.version || 0 });
    });
    return { project: aligned, diffs, missing, added, skipped };
};

export const setResourceCapacity = (project: Project, person: string, participation: number, month?: number): { project: Project; diffs: FieldDiff[] } => {
    if (!(participation >= 0 && participation <= 100)) throw new Error('participation 0–100 arasında olmalı');
    const r = project.resources.find(x => x.name.toLocaleLowerCase('tr-TR') === person.trim().toLocaleLowerCase('tr-TR'));
    if (!r) throw new Error(`Projede "${person}" adlı kaynak yok. Kaynaklar: ${project.resources.map(x => x.name).join(', ')}`);
    const diffs: FieldDiff[] = [];
    let next = { ...r };
    if (month !== undefined) {
        if (!(Number.isInteger(month) && month >= 1 && month <= 12)) throw new Error('month 1–12 olmalı');
        const k = month - 1;
        const mp = { ...(r.monthlyPlan || {}) };
        diffs.push({ gorev: r.name, alan: `monthlyPlan[${k}] (ay ${month})`, once: show(mp[k]), sonra: participation });
        mp[k] = participation;
        next = { ...next, monthlyPlan: mp };
    } else {
        diffs.push({ gorev: r.name, alan: 'participation', once: r.participation, sonra: participation });
        next = { ...next, participation };
    }
    return { project: { ...project, resources: project.resources.map(x => x.id === r.id ? next : x) }, diffs };
};

export const addLeave = (ws: WorkspaceData, person: string, year: number, month: number, aa: number, reason: string, idOf = () => `izin-${Date.now().toString(36)}`): { ws: WorkspaceData; leave: Leave } => {
    const key = person.trim().toLocaleLowerCase('tr-TR');
    const p = ws.people.find(x => `${x.firstName} ${x.lastName}`.trim().toLocaleLowerCase('tr-TR') === key || x.id === person.trim());
    if (!p) throw new Error(`Çalışma alanında "${person}" adlı kişi yok.`);
    if (!(Number.isInteger(month) && month >= 1 && month <= 12)) throw new Error('month 1–12 olmalı');
    if (!(aa > 0 && aa <= 1)) throw new Error('aa 0 ile 1 arasında olmalı');
    const leave: Leave = { id: idOf(), personId: p.id, year, month, aa, reason };
    return { ws: { ...ws, leaves: [...(ws.leaves || []), leave] }, leave };
};

export const stamp = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;

/** Excel modelinin kısa özeti (araç çıktısı) */
export const exportSummary = (project: Project, ws: WorkspaceData, today: Date) => {
    const model = buildPocPlanModel(project, { today, people: ws.people, leaves: ws.leaves || [] });
    const lm = loadMatrix(model);
    const over: string[] = [];
    model.resources.forEach(([p]) => model.W.slice(model.W.indexOf(model.cur)).forEach(w => {
        const l = lm.load(p, w), c = lm.cap(p, w);
        if (c > 0 && l > c * 1.5) over.push(`${p} ${w} %${Math.round(100 * l / c)}`);
    }));
    return { model, poc: currentPocScore(model), over };
};

export const writePocPlanExcel = async (project: Project, ws: WorkspaceData, today: Date) => {
    const s = exportSummary(project, ws, today);
    return { ...s, bytes: await pocPlanWorkbookBuffer(s.model), name: pocPlanFileName(project.name, today) };
};
