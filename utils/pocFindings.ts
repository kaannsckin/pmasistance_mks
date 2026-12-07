import * as XLSX from 'xlsx';
import {
    CustomerRequest,
    JiraSyncFieldId,
    JiraSyncSettings,
    Person,
    PocTestItem,
    Project,
    ProjectAiProfile,
    ProjectKpi,
    ProjectVersion,
    Resource,
    Task,
    TaskStatus,
    WorkPackage,
    WorkspaceData,
} from '../types';
import { withStatus } from './planning/lifecycle';
import { EXCEL_TRACKING_FIELDS, fieldPolicy, hasFieldPolicy } from './planning/jiraFieldSync';
import { foldTr } from './rag/text';
import { createProject } from './workspace';
import { addKpiPoint, upsertKpi } from './dashboard/kpi';
import { AWAITING_LABEL, DEFAULT_CATEGORY_PREFIX, POC_CATEGORIES, pocTaskId } from './pocProject';
import { findPocKpi, POC_KPI_IDS, withPocKpis } from './pocKpi';
import { canonicalImportId, IMPORT_ID_PREFIX, legacyImportId } from './legacyIds';

export { POC_KPI_IDS };

/**
 * "PoC Bulgu Takip" Excel'i (müşteri PoC çalışması) → PlanAsistan projesi.
 *
 * Excel'deki kurgu ile uygulamadaki karşılığı:
 *  - Genel Liste (takipteki her bulgu)      → görev (Test No kimliğiyle; yeniden aktarımda güncellenir)
 *  - Epic Listesi / CR Listesi (Jira kırılımı) → iş paketi (epic) + görev notunda CR / iş kodu
 *  - EMS (kişi havuzu, kaynak %)            → proje kaynakları
 *  - EMS Çalışması (öncül işler)            → görev öncülü
 *  - Müşteri rapor ve toplantı çıktıları    → müşteri istekleri (PY'ye özel alan)
 *  - MS, önem, PoC sonucu, güncel sonuç      → etiketler (filtre ve pano)
 *  - Test Kalemleri                         → proje PoC test listesi (skor her an Jira durumundan hesaplanır)
 *  - İlk Teslim / İlk Teslim Sonrası / Müşteri yanıtı → "Planlama: …" kategori etiketleri
 *
 * Excel'deki formül sütunları (Sorumlu, Epic, İş Kodu, İlerleme …) dosyada
 * hesaplanmış değer olmadan da gelebilir; bu yüzden hepsi burada ham
 * girdilerden yeniden türetilir. Sütunlar başlık adıyla bulunur (yeri
 * değişse de okunur).
 */

export type SheetMatrix = unknown[][];
/** Sayfa adı → satır × sütun ham değerler (sheet_to_json header:1 biçimi) */
export type WorkbookMatrices = Record<string, SheetMatrix>;

export const POC_TEAMS = ['EMS', 'İstemci', 'Test', 'Dizin'] as const;
export type PocTeam = typeof POC_TEAMS[number];

/** Excel'deki "Durum" listesi (Rehber) → pano durumu */
const STATUS_MAP: Record<string, TaskStatus> = {
    'acik': TaskStatus.ToDo,
    'analizde': TaskStatus.InProgress,
    'yanit bekleniyor': TaskStatus.InProgress,
    'gelistirmede': TaskStatus.InProgress,
    'testte': TaskStatus.InProgress,
    'kapandi': TaskStatus.Done,
    'iptal / kapsam disi': TaskStatus.Done,
};

/** Test Prosedürü sonuç sınıfları: PoC skoruna giren puanlar */
const RESULT_SCORE: Record<string, number> = {
    'karsilandi': 1,
    'kismen karsilandi': 0.5,
    'karsilanmadi': 0,
};
const RESULT_CLASSES = new Set(['karsilandi', 'kismen karsilandi', 'karsilanmadi', 'test edilemedi', 'ureticiye sorulacak', 'degerlendirme disi']);

export interface PocImportSummary {
    findings: number;
    epics: number;
    crs: number;
    rapor51: number;
    mandatory: number;
    byMs: Record<string, number>;
    byStatus: Record<TaskStatus, number>;
    effortByTeam: Record<PocTeam, number>;
    totalEffortDays: number;
    withoutEffort: number;
    assigned: number;
    predecessors: number;
    resources: number;
    requests: number;
    /** Test Kalemleri'nden: ağırlıklı PoC skoru (0-1) ve zorunlu açık sayısı */
    pocScore?: number;
    /** Müşterinin ilk değerlendirmesine göre skor (güncel sonuçlar katılmadan) */
    pocInitialScore?: number;
    mandatoryOpen?: number;
    testItems?: number;
    /** Planlama kategorileri ve Müşteri yanıtı: etiket → madde sayısı */
    plans: Record<string, number>;
}

export interface PocImportPackage {
    tasks: Task[];
    /** Excel'de "Durum" yazılı görevler (yeniden aktarımda yalnız bunların durumu güncellenir) */
    explicitStatusIds: string[];
    workPackages: WorkPackage[];
    resources: Resource[];
    customerRequests: CustomerRequest[];
    aiProfile: ProjectAiProfile;
    jiraProjectKey?: string;
    /** Jira eşitleme için önerilen ayar (Excel'in alanlarını ezmeyen) */
    jiraSync?: JiraSyncSettings;
    projectStartDate?: string;
    /** Milestone sayfasındaki MS tarihleri (proje sürümü olarak) */
    milestones?: ProjectVersion[];
    tagColors: Record<string, string>;
    /** Test Kalemleri (göreve dönüşmeyenler dahil); skorun paydası ve dağılımlar */
    pocTests?: PocTestItem[];
    summary: PocImportSummary;
    warnings: string[];
}

// ---------------------------------------------------------------------------
// Hücre yardımcıları
// ---------------------------------------------------------------------------

const text = (v: unknown): string => {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return toIsoDate(v) || '';
    return String(v).replace(/ /g, ' ').trim();
};

const fold = (v: unknown): string => foldTr(text(v)).replace(/\s+/g, ' ');

/** "0,5" / "1.5" / 2 → sayı; boş ya da sayı değilse 0 */
export const num = (v: unknown): number => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    const s = text(v).replace(',', '.');
    if (!s) return 0;
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
};

const pad = (n: number): string => String(n).padStart(2, '0');

/** Excel tarihi (seri sayı, Date ya da "gg.aa.yyyy" / "yyyy-aa-gg") → "yyyy-aa-gg" */
export const toIsoDate = (v: unknown): string | undefined => {
    if (v === null || v === undefined || v === '') return undefined;
    if (v instanceof Date) {
        if (Number.isNaN(v.getTime())) return undefined;
        return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
    }
    if (typeof v === 'number') {
        if (!Number.isFinite(v) || v < 61) return undefined;
        const d = new Date(Math.round((v - 25569) * 86400000));
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    }
    const s = text(v);
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
    m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
    if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
    return undefined;
};

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** İlk harfi büyük (Türkçe): "müşteri ile …" → "Müşteri ile …" */
const capitalize = (s: string): string => (s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : s);

const slug = (s: string): string => foldTr(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);

const findSheet = (wb: WorkbookMatrices, ...names: string[]): SheetMatrix | undefined => {
    const keys = Object.keys(wb);
    for (const name of names) {
        const target = foldTr(name);
        const hit = keys.find(k => foldTr(k.trim()) === target) || keys.find(k => foldTr(k.trim()).startsWith(target));
        if (hit) return wb[hit];
    }
    return undefined;
};

/** Katlanmış adı kalıba uyan ilk sayfa (adı müşteriye göre değişen sayfalar için) */
const findSheetLike = (wb: WorkbookMatrices, pattern: RegExp): SheetMatrix | undefined => {
    const hit = Object.keys(wb).find(k => pattern.test(foldTr(k.trim()).replace(/\s+/g, ' ')));
    return hit ? wb[hit] : undefined;
};

/** Başlık satırını bulur: verilen başlıkların hepsini içeren ilk satır (ilk 15 satırda) */
const findHeaderRow = (rows: SheetMatrix, required: string[]): number => {
    const req = required.map(foldTr);
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
        const cells = (rows[i] || []).map(fold);
        if (req.every(r => cells.some(c => c.startsWith(r)))) return i;
    }
    return -1;
};

type ColumnIndex = (...candidates: string[]) => number;

/** Başlık adıyla sütun: önce tam eşleşme, sonra "ile başlayan" */
const columnIndex = (header: unknown[]): ColumnIndex => {
    const cells = header.map(fold);
    return (...candidates) => {
        for (const c of candidates.map(foldTr)) {
            const exact = cells.indexOf(c);
            if (exact >= 0) return exact;
        }
        for (const c of candidates.map(foldTr)) {
            const prefix = cells.findIndex(h => h.startsWith(c));
            if (prefix >= 0) return prefix;
        }
        return -1;
    };
};

const at = (row: unknown[] | undefined, i: number): unknown => (row && i >= 0 ? row[i] : undefined);

// ---------------------------------------------------------------------------
// Sayfa okuyucular
// ---------------------------------------------------------------------------

interface CrRow {
    code: string;
    type: string; // Epic | Customer Requirement | Task | Sub-task
    epic: string; // EP-01
    cr: string; // CR-05
    requirement: string;
    jira: string;
    effort: Record<PocTeam, number>;
}

const readCrList = (rows: SheetMatrix | undefined): { byCode: Map<string, CrRow>; byTest: Map<string, CrRow>; crCount: number } => {
    const byCode = new Map<string, CrRow>();
    const byTest = new Map<string, CrRow>();
    let crCount = 0;
    if (!rows) return { byCode, byTest, crCount };
    const h = findHeaderRow(rows, ['Test No', 'Jira Tipi']);
    if (h < 0) return { byCode, byTest, crCount };
    const col = columnIndex(rows[h]);
    const cCode = col('Epic / CR / Task / Sub-task Kodu', 'Kod');
    const cTest = col('Test No');
    const cReq = col('Gereksinim / Başlık', 'Gereksinim');
    const cJira = col('Jira Anahtarı');
    const cType = col('Jira Tipi');
    const cLinkedCr = col('Bağlı CR');
    const cTeam = POC_TEAMS.map(t => col(`${t} (gün)`));
    let epicNo = 0;
    for (let i = h + 1; i < rows.length; i++) {
        const r = rows[i];
        const code = text(at(r, cCode));
        const type = text(at(r, cType));
        if (!code && !type) continue;
        if (foldTr(type) === 'epic') epicNo++;
        if (!code) continue;
        const isCr = foldTr(type) === 'customer requirement' || /^CR-\d+$/i.test(code);
        if (isCr) crCount++;
        const crMatch = code.match(/^CR-\d+/i);
        const row: CrRow = {
            code,
            type,
            epic: epicNo > 0 ? `EP-${pad(epicNo)}` : '',
            cr: text(at(r, cLinkedCr)) || (crMatch ? crMatch[0].toUpperCase() : ''),
            requirement: text(at(r, cReq)),
            jira: text(at(r, cJira)),
            effort: Object.fromEntries(POC_TEAMS.map((t, k) => [t, num(at(r, cTeam[k]))])) as Record<PocTeam, number>,
        };
        byCode.set(code, row);
        const test = text(at(r, cTest));
        if (test && !byTest.has(test)) byTest.set(test, row);
    }
    return { byCode, byTest, crCount };
};

interface EpicRow { no: string; name: string; shortName: string; goal: string; jira: string }

const readEpics = (rows: SheetMatrix | undefined): EpicRow[] => {
    if (!rows) return [];
    const h = findHeaderRow(rows, ['Epic No']);
    if (h < 0) return [];
    const col = columnIndex(rows[h]);
    const cNo = col('Epic No');
    const cName = col('Epic Adı');
    const cShort = col('Epic Name');
    const cGoal = col('Hedef');
    const cJira = col('Jira Anahtarı');
    const out: EpicRow[] = [];
    for (let i = h + 1; i < rows.length; i++) {
        const no = text(at(rows[i], cNo));
        if (!/^EP-\d+$/i.test(no)) continue;
        out.push({
            no: no.toUpperCase(),
            name: text(at(rows[i], cName)),
            shortName: text(at(rows[i], cShort)),
            goal: text(at(rows[i], cGoal)),
            jira: text(at(rows[i], cJira)),
        });
    }
    return out;
};

/** EMS sayfasındaki "Kişi havuzu" bloğu: ad + kaynak % (1 = tam zamanlı) */
const readTeamPool = (rows: SheetMatrix | undefined): { name: string; share: number }[] => {
    if (!rows) return [];
    for (let i = 0; i < rows.length; i++) {
        const cells = (rows[i] || []).map(fold);
        const nameCol = cells.indexOf('kisi havuzu');
        if (nameCol < 0) continue;
        const shareCol = cells.findIndex(c => c.startsWith('kaynak %'));
        const out: { name: string; share: number }[] = [];
        for (let j = i + 1; j < Math.min(rows.length, i + 40); j++) {
            const name = text(at(rows[j], nameCol));
            if (foldTr(name) === 'toplam') break;
            if (!name) continue;
            const raw = shareCol >= 0 ? num(at(rows[j], shareCol)) : 1;
            out.push({ name, share: raw > 1 ? raw / 100 : raw || 1 });
        }
        return out;
    }
    return [];
};

/** EMS Çalışması: "A, B'nin öncülüdür" çiftleri (Test No → Test No) */
const readPredecessors = (rows: SheetMatrix | undefined): [string, string][] => {
    if (!rows) return [];
    const h = findHeaderRow(rows, ['Test No', 'Neyin öncülü']);
    if (h < 0) return [];
    const col = columnIndex(rows[h]);
    const cTest = col('Test No');
    const cOf = col('Neyin öncülü');
    const out: [string, string][] = [];
    for (let i = h + 1; i < rows.length; i++) {
        const from = text(at(rows[i], cTest));
        const targets = text(at(rows[i], cOf)).split(/[,;]/).map(s => s.trim()).filter(Boolean);
        targets.forEach(to => { if (from && to) out.push([from, to]); });
    }
    return out;
};

const readStartDate = (rows: SheetMatrix | undefined): string | undefined => {
    if (!rows) return undefined;
    for (const r of rows) {
        const cells = (r || []);
        const i = cells.findIndex(c => fold(c) === 'baslangic tarihi');
        if (i < 0) continue;
        for (let k = i + 1; k < cells.length; k++) {
            const iso = toIsoDate(cells[k]);
            if (iso) return iso;
        }
    }
    return undefined;
};

/**
 * Milestone sayfasındaki plan tablosu (MS | … | Başlangıç | Bitiş) → proje
 * sürümleri (MS0…). Dashboard'daki kilometre taşı planı ve plan eğrisi bu
 * tarihleri kullanır; görevlerin kendi terminine dokunulmaz.
 */
export const readMilestones = (rows: SheetMatrix | undefined): ProjectVersion[] => {
    if (!rows) return [];
    const h = findHeaderRow(rows, ['MS', 'Başlangıç', 'Bitiş']);
    if (h < 0) return [];
    const col = columnIndex(rows[h]);
    const cMs = col('MS'), cStart = col('Başlangıç'), cEnd = col('Bitiş');
    const out: ProjectVersion[] = [];
    for (let i = h + 1; i < rows.length; i++) {
        const raw = at(rows[i], cMs);
        const t = text(raw);
        if (t === '' || !Number.isFinite(num(raw)) || !/^\s*(ms)?\s*\d+\s*$/i.test(t)) {
            if (out.length && /toplam|atanmam/i.test(fold(raw))) break;
            continue;
        }
        const n = num(raw);
        const start = toIsoDate(at(rows[i], cStart)), end = toIsoDate(at(rows[i], cEnd));
        if (!start && !end) continue;
        out.push({ id: `${IMPORT_ID_PREFIX}-ms${n}`, name: `MS${n}`, ...(start ? { startDate: start } : {}), ...(end ? { releaseDate: end } : {}), status: 'unreleased', description: 'PoC Bulgu Takip › Milestone planı' });
    }
    return out;
};

/** Aktarılan MS tarihleri proje sürümlerine yazılır (aynı kimlikte tarih güncellenir, durum korunur) */
export const withMilestoneVersions = (project: Project, ms: ProjectVersion[] | undefined): Project => {
    if (!ms?.length) return project;
    const versions = [...(project.versions || [])];
    for (const v of ms) {
        const i = versions.findIndex(x => x.id === v.id || x.name.trim().toLocaleUpperCase('tr-TR') === v.name);
        if (i >= 0) versions[i] = { ...versions[i], startDate: v.startDate ?? versions[i].startDate, releaseDate: v.releaseDate ?? versions[i].releaseDate };
        else versions.push(v);
    }
    return { ...project, versions };
};

/** Giriş sayfasındaki tanımlar (MS0, MS1, öncelik 10 / 9 / 7,5) → proje kartı sözlüğü */
const readGlossary = (rows: SheetMatrix | undefined): { term: string; explanation: string }[] => {
    if (!rows) return [];
    const out: { term: string; explanation: string }[] = [];
    let section = '';
    for (const r of rows) {
        const cells = (r || []).map(text).filter(Boolean);
        if (!cells.length) continue;
        if (/^\d+\.\s/.test(cells[0])) { section = fold(cells[0]); continue; }
        if (cells.length < 2) continue;
        const [term, explanation] = cells;
        if (/^MS\d+$/i.test(term)) out.push({ term: term.toUpperCase(), explanation });
        else if (section.includes('oncelik') && /^\d+([.,]\d+)?$/.test(term)) out.push({ term: `Öncelik ${term}`, explanation });
    }
    return out;
};

/** Toplantı çıktıları sayfasında Excel'in tarihe çevirdiği madde numaraları ("3.4" → 3 Nisan) geri çevrilir */
const itemRef = (v: unknown): string => {
    let d: Date | undefined;
    if (v instanceof Date) d = v;
    else if (typeof v === 'number' && v > 1000) {
        const u = new Date(Math.round((v - 25569) * 86400000));
        d = new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
    }
    if (!d) return text(v);
    // "3.17" gibi girişler ay.yıl olarak (1 Mart 2017) okunur
    if (d.getDate() === 1 && d.getFullYear() < 2020) return `${d.getMonth() + 1}.${String(d.getFullYear()).slice(2)}`;
    return `${d.getDate()}.${d.getMonth() + 1}`;
};

const readMeetingRequests = (rows: SheetMatrix | undefined, customer: string, now: string): CustomerRequest[] => {
    if (!rows) return [];
    const h = findHeaderRow(rows, ['Hata Başlığı']);
    if (h < 0) return [];
    const col = columnIndex(rows[h]);
    const cTitle = col('Hata Başlığı');
    const cState = col('Durum');
    const cCheck = col('Doğrulama');
    const cPrio = col('Öncelik');
    const cEffort = col('İş Gücü');
    const cNote = col('Açıklama', 'Açıklamna', 'Aç');
    const cRef = 0;
    const cCustomer = cTitle > 1 ? cTitle - 1 : -1;
    const out: CustomerRequest[] = [];
    const used = new Set<string>();
    let section = '';
    let last: CustomerRequest | undefined;
    for (let i = h + 1; i < rows.length; i++) {
        const r = rows[i] || [];
        const title = text(at(r, cTitle));
        const note = text(at(r, cNote));
        const others = [cState, cCheck, cPrio, cEffort].map(c => text(at(r, c))).filter(Boolean);
        if (!title) {
            if (note && last) last.description += `\n${note}`;
            continue;
        }
        const ref = cRef !== cTitle ? itemRef(at(r, cRef)) : '';
        const cust = text(at(r, cCustomer));
        if (!ref && !cust && !others.length && !note) { section = title; continue; } // ara başlık
        const lines = [
            ref ? `Madde: ${ref}` : '',
            section ? `Bölüm: ${section}` : '',
            text(at(r, cState)) ? `Durum: ${text(at(r, cState))}` : '',
            text(at(r, cCheck)) ? `Doğrulama: ${text(at(r, cCheck))}` : '',
            text(at(r, cPrio)) ? `Öncelik: ${text(at(r, cPrio))}` : '',
            text(at(r, cEffort)) ? `İş gücü: ${text(at(r, cEffort))}` : '',
            note ? `Açıklama: ${note}` : '',
        ].filter(Boolean);
        let id = `${IMPORT_ID_PREFIX}req-${slug(title) || i}`;
        while (used.has(id)) id = `${id}-${i}`;
        used.add(id);
        last = {
            id,
            title,
            description: lines.join('\n'),
            customerName: cust || customer,
            createdAt: now,
            status: 'New',
        };
        out.push(last);
    }
    return out;
};

/**
 * Teslim planı / müşteri yanıtı sayfaları ("Aralık Teslimi", "Aralık Sonrası Teslim",
 * "Müşteriden Yanıt Beklenenler"): Test No → etiket (sayfa adı) ve not satırları.
 * Bu sayfalardaki diğer sütunlar Genel Liste'den formülle gelir; yalnız elle
 * girilen sütunlar okunur.
 */
interface PlanEntry { label: string; subset: string; lines: string[] }

/** Sayfa adı ya da (katlanmış adda aranan) kalıp; müşteri adıyla başlayan sayfalar ("X'den Yanıt Beklenenler") kalıpla bulunur */
const PLAN_SHEETS: { names: string[]; pattern?: RegExp; label: string }[] = [
    { names: ['İlk Teslim', 'Aralık Teslimi'], label: 'İlk teslim' },
    { names: ['İlk Teslim Sonrası', 'Aralık Sonrası Teslim'], label: 'İlk teslim sonrası' },
    { names: ['Müşteriden Yanıt Beklenenler'], pattern: /den yanit/, label: AWAITING_LABEL },
];
/** Müşteri rapor ve toplantı çıktıları sayfası (adı müşteri adıyla başlar; "roplantı" yazım hatası da tanınır) */
const MEETING_SHEET = /rapor ve [rt]oplanti|^\S+ rapor\b/;

/** Planlama kategorileri (etiket ailesi "Planlama:"); yalnız etiket ve filtre, sıraları yoktur */
export const PLANNING = {
    december: `${DEFAULT_CATEGORY_PREFIX} ${POC_CATEGORIES[0]}`,
    clarify: `${DEFAULT_CATEGORY_PREFIX} ${POC_CATEGORIES[1]}`,
    customer: `${DEFAULT_CATEGORY_PREFIX} ${POC_CATEGORIES[2]}`,
    team: `${DEFAULT_CATEGORY_PREFIX} ${POC_CATEGORIES[3]}`,
} as const;
export const PLAN_TAG_COLORS: Record<string, string> = {
    [PLANNING.december]: '#16a34a',
    [PLANNING.clarify]: '#d97706',
    [PLANNING.customer]: '#7c3aed',
    [PLANNING.team]: '#0891b2',
    [AWAITING_LABEL]: '#b45309',
};

/**
 * Teslim sayfalarından planlama kategorisi:
 *  - İlk teslim: "Aralık Teslimi", alt kümesi "Dahil edilmeye çalışılacak" olanlar hariç
 *  - Proje ekibi: "Aralık Sonrası" 1 · Proje ekibi kısıtı + Aralık "Dahil edilmeye çalışılacak"
 *  - Müşteri sonrası: "Aralık Sonrası" 2 · Müşterinin ilk teslimat sonrası talebi
 *  - Müşteri netleştirmesi: "Aralık Sonrası" 3 · Müşteri ile iletişime geçilecek + müşteriden yanıt beklenenler (Aralık planında olmayanlar)
 */
export const planningCategory = (december: PlanEntry | undefined, after: PlanEntry | undefined, awaiting: PlanEntry | undefined): string | undefined => {
    if (december) return /dahil edilmeye/.test(fold(december.subset)) ? PLANNING.team : PLANNING.december;
    if (after) {
        const f = fold(after.subset);
        if (/^1\b/.test(f) || f.includes('proje ekibi')) return PLANNING.team;
        if (/^2\b/.test(f) || f.includes('teslimat sonrasi')) return PLANNING.customer;
        if (/^3\b/.test(f) || f.includes('iletisim')) return PLANNING.clarify;
        return undefined;
    }
    return awaiting ? PLANNING.clarify : undefined;
};

const readPlanSheet = (rows: SheetMatrix | undefined, label: string): Map<string, PlanEntry> => {
    const out = new Map<string, PlanEntry>();
    if (!rows) return out;
    const h = findHeaderRow(rows, ['Test No', 'Alt küme']);
    if (h < 0) return out;
    const col = columnIndex(rows[h]);
    const cTest = col('Test No');
    const cSubset = col('Alt küme');
    const cSource = col('Karar kaynağı');
    const cSlide = col('Sunumdaki başlık');
    const cNote = col('Toplantı kararı / notu', 'Toplantı kararı');
    const cAnswerState = col('Yanıt durumu');
    const cAnswer = col('Yanıt / açıklama', 'Yanıt');
    for (let i = h + 1; i < rows.length; i++) {
        const r = rows[i];
        const test = text(at(r, cTest));
        if (!test || !/^[A-ZÇĞİÖŞÜ]{1,3}-\d+/i.test(test)) continue;
        const head = [text(at(r, cSubset)), text(at(r, cSource)) ? `karar: ${text(at(r, cSource))}` : '', text(at(r, cSlide))].filter(Boolean).join(' · ');
        const answer = cAnswerState >= 0 || cAnswer >= 0
            ? [text(at(r, cAnswerState)), text(at(r, cAnswer))].filter(Boolean).join(' — ')
            : '';
        const lines = [
            `${label}${head ? `: ${head}` : ''}`,
            text(at(r, cNote)) ? `Toplantı notu: ${text(at(r, cNote))}` : '',
            answer ? `Müşteri yanıtı: ${answer}` : '',
        ].filter(Boolean);
        out.set(test, { label, subset: text(at(r, cSubset)), lines });
    }
    return out;
};

/** Öncelikli Bulgular: Test No → "Olası Etki (Rapor 5.1)" (yalnız bu sayfada olan bilgi) */
const readImpacts = (rows: SheetMatrix | undefined): Map<string, string> => {
    const out = new Map<string, string>();
    if (!rows) return out;
    const h = findHeaderRow(rows, ['Test No', 'Olası Etki']);
    if (h < 0) return out;
    const col = columnIndex(rows[h]);
    const cTest = col('Test No');
    const cImpact = col('Olası Etki');
    for (let i = h + 1; i < rows.length; i++) {
        const test = text(at(rows[i], cTest));
        const impact = text(at(rows[i], cImpact));
        if (test && impact) out.set(test, impact);
    }
    return out;
};

/** Test Kalemleri: ağırlıklı PoC skoru (güncel sonuç varsa o), zorunlu açık ve saklanacak test listesi */
const computePocScore = (
    rows: SheetMatrix | undefined,
    currentResult: Map<string, string>,
): { score: number; initialScore: number; mandatoryOpen: number; items: number; tests: PocTestItem[] } | undefined => {
    if (!rows) return undefined;
    const h = findHeaderRow(rows, ['Test No', 'Ağırlık', 'PoC Sonucu']);
    if (h < 0) return undefined;
    const col = columnIndex(rows[h]);
    const cTest = col('Test No');
    const cArea = col('Alan');
    const cImp = col('Önem');
    const cWeight = col('Ağırlık');
    const cPoc = col('PoC Sonucu');
    const tests: PocTestItem[] = [];
    let weighted = 0;
    let evaluated = 0;
    let weighted0 = 0;
    let evaluated0 = 0;
    let mandatoryOpen = 0;
    let items = 0;
    for (let i = h + 1; i < rows.length; i++) {
        const test = text(at(rows[i], cTest));
        if (!test) continue;
        items++;
        const current = currentResult.get(test);
        const result = current && RESULT_CLASSES.has(foldTr(current)) ? foldTr(current) : fold(at(rows[i], cPoc));
        const score = RESULT_SCORE[result];
        const w = num(at(rows[i], cWeight));
        tests.push({
            testNo: test,
            ...(text(at(rows[i], cArea)) ? { area: text(at(rows[i], cArea)) } : {}),
            importance: text(at(rows[i], cImp)),
            weight: w,
            pocResult: text(at(rows[i], cPoc)),
            ...(current && RESULT_CLASSES.has(foldTr(current)) ? { currentResult: current } : {}),
        });
        if (score !== undefined) { weighted += w * score; evaluated += w; }
        // İlk skor: müşterinin PoC değerlendirmesi (güncel sonuçlar hesaba katılmadan)
        const first = RESULT_SCORE[fold(at(rows[i], cPoc))];
        if (first !== undefined) { weighted0 += w * first; evaluated0 += w; }
        if (fold(at(rows[i], cImp)) === 'zorunlu' && (result === 'karsilanmadi' || result === 'kismen karsilandi')) mandatoryOpen++;
    }
    return { score: evaluated > 0 ? weighted / evaluated : 0, initialScore: evaluated0 > 0 ? weighted0 / evaluated0 : 0, mandatoryOpen, items, tests };
};

// ---------------------------------------------------------------------------
// Bulgu → görev
// ---------------------------------------------------------------------------

const priorityOf = (score: number, tier: number): Task['priority'] => {
    if (score >= 10) return 'Blocker';
    if (score >= 9) return 'High';
    if (score > 0) return score >= 7.5 ? 'Medium' : 'Low';
    // Öncelik verilmemiş: müşterinin önem kademesinden
    if (tier === 1) return 'High';
    if (tier >= 2 && tier <= 4) return 'Medium';
    return 'Low';
};

export const MS_TAG_COLORS: Record<string, string> = {
    MS0: '#dc2626',
    MS1: '#ea580c',
    MS2: '#ca8a04',
    MS3: '#2563eb',
    MS4: '#64748b',
    MS5: '#64748b',
    'Rapor 5.1': '#b91c1c',
    'Zorunlu': '#1e3a8a',
};

export const isPocFindingsWorkbook = (sheetNames: string[]): boolean => sheetNames.some(n => foldTr(n.trim()) === 'genel liste');

/**
 * Çalışma kitabını içe aktarma paketine çevirir (saf: aynı girdi → aynı çıktı;
 * `now` yalnız içe aktarma damgası için).
 */
export const parsePocWorkbook = (wb: WorkbookMatrices, opts: { now?: string; customer?: string } = {}): PocImportPackage => {
    const now = opts.now || new Date().toISOString();
    const customer = opts.customer || 'Müşteri';
    const warnings: string[] = [];

    const main = findSheet(wb, 'Genel Liste');
    if (!main) throw new Error('"Genel Liste" sayfası bulunamadı — bu bir PoC Bulgu Takip dosyası mı?');
    const h = findHeaderRow(main, ['Test No', 'Başlık']);
    if (h < 0) throw new Error('"Genel Liste" sayfasında "Test No" ve "Başlık" başlıkları bulunamadı.');
    const col = columnIndex(main[h]);
    const C = {
        tier: col('Önem Kademesi'),
        test: col('Test No'),
        area: col('Alan'),
        importance: col('Önem'),
        title: col('Başlık'),
        poc: col('PoC Sonucu'),
        reportRef: col('Rapor Referansı'),
        finding: col('Rapordaki Tespit'),
        defect: col('Hata Kaydı'),
        expected: col('Beklenen Sonuç'),
        testNote: col('Test Notu'),
        assignee: col('Atanan'),
        jira: col('Jira / CR No', 'Jira'),
        status: col('Durum'),
        start: col('Başlangıç'),
        due: col('Hedef Tarih'),
        closed: col('Kapanış'),
        current: col('Güncel Sonuç'),
        questions: col('Sorular'),
        ms: col('MS'),
        msNote: col('MS Notları'),
        effortSource: col('Efor Kaynağı'),
        score: col('Öncelik'),
        action: col('Aksiyon / Çözüm Planı', 'Aksiyon'),
        team: POC_TEAMS.map(t => col(`${t} (gün)`)),
    };
    if (C.test < 0 || C.title < 0) throw new Error('"Genel Liste" sütunları tanınmadı.');

    const crList = readCrList(findSheet(wb, 'CR Listesi'));
    const epics = readEpics(findSheet(wb, 'Epic Listesi'));
    const pool = readTeamPool(findSheet(wb, 'EMS'));
    const predecessorPairs = readPredecessors(findSheet(wb, 'EMS Çalışması'));
    const plans = PLAN_SHEETS.map(p => readPlanSheet(findSheet(wb, ...p.names) || (p.pattern && findSheetLike(wb, p.pattern)), p.label));
    const impacts = readImpacts(findSheet(wb, 'Öncelikli Bulgular'));

    const dataRows = main.slice(h + 1).filter(r => text(at(r, C.test)));
    /** Maddenin bağlı olduğu CR (ör. CR-05): CR Listesi kırılımından */
    const crRowFor = (testNo: string): string => {
        const row = crList.byTest.get(testNo);
        const cr = row?.cr || '';
        return /^CR-\d+$/i.test(cr) ? cr.toUpperCase() : '';
    };
    // CR düzeyinde verilen efor, ona bağlanan maddelere eşit bölünür (Excel'deki kural)
    const sourceCount = new Map<string, number>();
    dataRows.forEach(r => {
        const src = text(at(r, C.effortSource));
        if (src) sourceCount.set(src, (sourceCount.get(src) || 0) + 1);
    });

    const tasks: Task[] = [];
    const explicitStatusIds: string[] = [];
    const currentResult = new Map<string, string>();
    const usedIds = new Set<string>();
    const summary: PocImportSummary = {
        findings: 0, epics: epics.length, crs: crList.crCount, rapor51: 0, mandatory: 0,
        byMs: {}, byStatus: { Backlog: 0, ToDo: 0, InProgress: 0, Done: 0 } as Record<TaskStatus, number>,
        effortByTeam: { 'EMS': 0, 'İstemci': 0, 'Test': 0, 'Dizin': 0 }, totalEffortDays: 0, withoutEffort: 0,
        assigned: 0, predecessors: 0, resources: 0, requests: 0, plans: {},
    };

    for (const r of dataRows) {
        const testNo = text(at(r, C.test));
        const title = text(at(r, C.title));
        const tierText = text(at(r, C.tier));
        const tier = Number((tierText.match(/^\d+/) || ['0'])[0]);
        const importance = text(at(r, C.importance));
        const poc = text(at(r, C.poc));
        const statusText = text(at(r, C.status));
        const msRaw = at(r, C.ms);
        const ms = text(msRaw) !== '' && Number.isFinite(num(msRaw)) ? `MS${num(msRaw)}` : '';
        const current = capitalize(text(at(r, C.current)));
        if (current) currentResult.set(testNo, current);

        // Efor: kendi sütunları ya da bağlı CR / Task kaydının payı
        const src = text(at(r, C.effortSource));
        const srcRow = src ? crList.byCode.get(src) : undefined;
        const effort = Object.fromEntries(POC_TEAMS.map((t, k) => {
            const v = srcRow ? srcRow.effort[t] / (sourceCount.get(src) || 1) : num(at(r, C.team[k]));
            return [t, round2(v)];
        })) as Record<PocTeam, number>;
        if (src && !srcRow) warnings.push(`${testNo}: efor kaynağı "${src}" CR Listesi'nde bulunamadı; maddenin kendi eforu alındı.`);
        const teams = POC_TEAMS.filter(t => effort[t] > 0);
        const total = round2(POC_TEAMS.reduce((s, t) => s + effort[t], 0));
        const primary = teams.length ? teams.reduce((a, b) => (effort[b] > effort[a] ? b : a)) : '';

        const assignees = text(at(r, C.assignee)).split(/[,;/]/).map(s => s.trim()).filter(Boolean);
        const crRow = crList.byTest.get(testNo);
        const epicNo = crRow?.epic || '';

        const mapped = STATUS_MAP[foldTr(statusText)];
        const cancelled = foldTr(statusText) === 'iptal / kapsam disi';
        let status = mapped ?? TaskStatus.Backlog;
        if ((!statusText || mapped === TaskStatus.ToDo) && ms) status = ms === 'MS0' ? TaskStatus.ToDo : TaskStatus.Backlog;
        if (statusText && mapped === undefined) warnings.push(`${testNo}: "${statusText}" durumu tanınmadı; Bekleyen sayıldı.`);
        if (statusText) explicitStatusIds.push(pocTaskId(testNo));

        const [decPlan, afterPlan, awaitPlan] = plans.map(p => p.get(testNo));
        const category = planningCategory(decPlan, afterPlan, awaitPlan);
        if (afterPlan && !category) warnings.push(`${testNo}: "Aralık Sonrası Teslim" alt kümesi "${afterPlan.subset}" tanınmadı; planlama kategorisi verilmedi.`);
        const scoreNum = num(at(r, C.score));
        const labels = [
            ms,
            tier === 1 ? 'Rapor 5.1' : '',
            importance,
            poc ? `PoC: ${poc}` : '',
            current,
            cancelled ? 'İptal / Kapsam dışı' : '',
            ...(teams.length > 1 ? teams : []),
            category || '',
            awaitPlan ? AWAITING_LABEL : '',
            // Öncelik boyutları etiket ailesi olarak: filtre, kırılım ve çapraz tablo
            tier > 0 ? `Kademe: ${tier}` : '',
            scoreNum ? `Öncelik puanı: ${String(scoreNum).replace('.', ',')}` : '',
            crRowFor(testNo) ? `CR: ${crRowFor(testNo)}` : '',
        ].filter(Boolean);
        [category, awaitPlan ? AWAITING_LABEL : ''].forEach(l => { if (l) summary.plans[l] = (summary.plans[l] || 0) + 1; });

        const effortLine = teams.length
            ? `${teams.map(t => `${t} ${String(effort[t]).replace('.', ',')}`).join(' · ')}${srcRow ? ` (kaynak: ${src})` : ''}`
            : 'girilmedi';
        const codeLine = crRow ? [crRow.code, crRow.cr && crRow.cr !== crRow.code ? crRow.cr : '', epicNo].filter(Boolean).join(' · ') : '';
        const notes = [
            text(at(r, C.area)) ? `Alan: ${text(at(r, C.area))}` : '',
            tierText ? `Önem kademesi: ${tierText}` : '',
            [poc ? `PoC sonucu: ${poc}` : '', text(at(r, C.reportRef)), text(at(r, C.defect)) ? `Hata kaydı: ${text(at(r, C.defect))}` : ''].filter(Boolean).join(' · '),
            text(at(r, C.finding)) ? `Rapordaki tespit: ${text(at(r, C.finding))}` : '',
            impacts.get(testNo) ? `Olası etki: ${impacts.get(testNo)}` : '',
            text(at(r, C.expected)) ? `Beklenen sonuç: ${text(at(r, C.expected))}` : '',
            text(at(r, C.testNote)) ? `Test notu: ${text(at(r, C.testNote))}` : '',
            current ? `Güncel sonuç: ${current}` : '',
            text(at(r, C.questions)) ? `Müşteriye soru: ${text(at(r, C.questions))}` : '',
            text(at(r, C.action)) ? `Aksiyon / çözüm planı: ${text(at(r, C.action))}` : '',
            text(at(r, C.msNote)) ? `${ms || 'MS'} notu: ${text(at(r, C.msNote))}` : '',
            scoreNum ? `Öncelik puanı: ${String(scoreNum).replace('.', ',')}` : '',
            `Efor (gün): ${effortLine}`,
            assignees.length > 1 ? `Atananlar: ${assignees.join(', ')}` : '',
            statusText ? `Excel durumu: ${statusText}` : '',
            codeLine ? `İş kodu: ${codeLine}` : '',
            ...plans.flatMap(p => p.get(testNo)?.lines || []),
        ].filter(Boolean).join('\n');

        let id = pocTaskId(testNo);
        if (usedIds.has(id)) { id = `${id}-${tasks.length + 1}`; warnings.push(`${testNo} iki kez geçiyor; ikinci satır ayrı görev olarak alındı.`); }
        usedIds.add(id);

        const pocFold = foldTr(poc);
        const task: Task = {
            id,
            name: `${testNo} · ${title}`,
            availability: total > 0,
            priority: priorityOf(scoreNum, tier),
            version: 0,
            predecessor: null,
            unit: primary || 'Genel',
            resourceName: assignees[0] || 'Atanmamış',
            time: { best: total, avg: total, worst: total },
            jiraId: text(at(r, C.jira)) || crRow?.jira || '',
            notes,
            status,
            labels,
            includeInSprints: !cancelled,
            issueType: pocFold === 'karsilanmadi' || pocFold === 'kismen karsilandi' ? 'bug' : 'task',
            importedAt: now,
            estimateSource: 'import',
            ...(epicNo ? { workPackageId: `${IMPORT_ID_PREFIX}-${epicNo}` } : {}),
            ...(toIsoDate(at(r, C.due)) ? { dueDate: toIsoDate(at(r, C.due)) } : {}),
            ...(toIsoDate(at(r, C.start)) && status !== TaskStatus.Backlog ? { startedAt: `${toIsoDate(at(r, C.start))}T09:00:00.000Z` } : {}),
            ...(toIsoDate(at(r, C.closed)) && status === TaskStatus.Done ? { resolvedAt: `${toIsoDate(at(r, C.closed))}T17:00:00.000Z` } : {}),
        };
        tasks.push(task);

        summary.findings++;
        if (tier === 1) summary.rapor51++;
        if (foldTr(importance) === 'zorunlu') summary.mandatory++;
        summary.byMs[ms || 'MS yok'] = (summary.byMs[ms || 'MS yok'] || 0) + 1;
        summary.byStatus[status]++;
        POC_TEAMS.forEach(t => { summary.effortByTeam[t] = round2(summary.effortByTeam[t] + effort[t]); });
        summary.totalEffortDays = round2(summary.totalEffortDays + total);
        if (total <= 0) summary.withoutEffort++;
        if (assignees.length) summary.assigned++;
    }

    // Öncüller (görev başına tek öncül: ilk tanım geçerli)
    const byTestId = new Map(tasks.map(t => [t.id, t]));
    predecessorPairs.forEach(([from, to]) => {
        const target = byTestId.get(pocTaskId(to));
        const source = byTestId.get(pocTaskId(from));
        if (!target || !source || target.id === source.id) return;
        if (target.predecessor) {
            target.notes += `\nEk öncül: ${from}`;
            return;
        }
        target.predecessor = source.id;
        summary.predecessors++;
    });

    // Kaynaklar: EMS kişi havuzu + havuzda olmayan atananlar
    const resources: Resource[] = [];
    const seen = new Set<string>();
    const addResource = (name: string, share: number, unit: string) => {
        const key = foldTr(name);
        if (!key || seen.has(key) || foldTr(name) === 'atanmamis') return;
        seen.add(key);
        resources.push({ id: `${IMPORT_ID_PREFIX}res-${slug(name)}`, name, participation: Math.round(share * 100), unit, title: '' });
    };
    pool.forEach(p => addResource(p.name, p.share, 'EMS'));
    tasks.forEach(t => addResource(t.resourceName, 1, t.unit));
    summary.resources = resources.length;

    const usedEpics = new Set(tasks.map(t => t.workPackageId).filter(Boolean));
    const workPackages: WorkPackage[] = epics.map(e => ({
        id: `${IMPORT_ID_PREFIX}-${e.no}`,
        // Epic adlarının başındaki müşteri kısaltması ("ABC – Kimlik Doğrulama") atılır
        name: `${e.no} · ${(e.name || e.shortName).replace(/^[A-ZÇĞİÖŞÜ]{2,6}\s+[–-]\s+(?=\S)/u, '')}`,
        description: [e.goal, e.jira ? `Jira: ${e.jira}` : ''].filter(Boolean).join(' · '),
    }));
    usedEpics.forEach(id => {
        if (id && !workPackages.some(w => w.id === id)) workPackages.push({ id, name: id.slice(IMPORT_ID_PREFIX.length + 1), description: '' });
    });

    const customerRequests = readMeetingRequests(findSheet(wb, 'Müşteri rapor ve toplantı çıktıları') || findSheetLike(wb, MEETING_SHEET), customer, now);
    summary.requests = customerRequests.length;

    const poc = computePocScore(findSheet(wb, 'Test Kalemleri'), currentResult);
    if (poc) {
        summary.pocScore = poc.score;
        summary.pocInitialScore = poc.initialScore;
        summary.mandatoryOpen = poc.mandatoryOpen;
        summary.testItems = poc.items;
    }
    if (poc && dataRows.length) {
        const known = new Set(poc.tests.map(t => t.testNo));
        const orphan = tasks.filter(t => t.id.startsWith(pocTaskId('')) && !known.has(t.id.slice(pocTaskId('').length))).length;
        if (orphan) warnings.push(`${orphan} madde Test Kalemleri'nde yok; PoC skoruna girmez.`);
    }

    // Jira proje anahtarı: anahtarların en sık öneki (DEMO-6608 → DEMO)
    const prefixCount = new Map<string, number>();
    tasks.forEach(t => { const m = t.jiraId.match(/^([A-Z][A-Z0-9]+)-\d+$/); if (m) prefixCount.set(m[1], (prefixCount.get(m[1]) || 0) + 1); });
    const jiraProjectKey = [...prefixCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    plans.forEach((p, k) => {
        const unknown = [...p.keys()].filter(t => !byTestId.has(pocTaskId(t)));
        if (unknown.length) warnings.push(`"${PLAN_SHEETS[k].names[0]}" sayfasındaki ${unknown.join(', ')} Genel Liste'de yok; atlandı.`);
    });

    const msList = Object.keys(summary.byMs).filter(k => k.startsWith('MS')).sort();
    const aiProfile: ProjectAiProfile = {
        summary: `${customer} PoC'sinde tespit edilen bulguların kapatılması: ${summary.findings} takipteki bulgu (${summary.rapor51} tanesi Rapor 5.1 öncelikli bulgu), ${summary.epics} epic ve ${summary.crs} müşteri gereksinimi (CR); ${msList.join(', ')} milestone planı.`,
        customers: customer,
        product: `PoC'si yapılan e-posta sistemi — ekipler: ${POC_TEAMS.join(', ')}${jiraProjectKey ? ` · Jira: ${jiraProjectKey}` : ''}`,
        glossary: [
            ...readGlossary(findSheet(wb, 'Giriş')),
            { term: 'Önem kademesi', explanation: '1 = Rapor 5.1 öncelikli bulgu; 2–4 = zorunlu maddeler; 5–7 = olması beklenen; 8 = isteğe bağlı; 9 = karşılandı ama notta açık konu var.' },
            { term: 'CR', explanation: 'Customer Requirement: bulguların gruplandığı müşteri gereksinimi (Epic → CR → Task → Sub-task).' },
            { term: 'PoC skoru', explanation: 'Test Kalemleri ağırlıklı puanı (Zorunlu 3, Olması beklenen 2, İsteğe bağlı 1; karşılandı 1, kısmen 0,5, karşılanmadı 0).' },
        ],
        stakeholders: customer,
        reportHints: 'Raporda MS ilerlemesi, Rapor 5.1 (Kademe 1) bulgularının durumu, müşteriye sorulacak açık konular, PoC skoru ve zorunlu açık sayısı öne çıkarılmalı.',
        updatedAt: now,
    };

    return {
        tasks,
        explicitStatusIds,
        workPackages,
        resources,
        customerRequests,
        aiProfile,
        jiraProjectKey,
        // Excel takibi için önerilen eşitleme: Jira yalnız durum, atanan, termin, harcanan süre ve sürümü getirir
        jiraSync: { ...(jiraProjectKey ? { projectKey: jiraProjectKey } : {}), discover: false, autoMinutes: 0, fields: { ...EXCEL_TRACKING_FIELDS }, autoPeople: true },
        projectStartDate: readStartDate(findSheet(wb, 'Milestone')),
        milestones: readMilestones(findSheet(wb, 'Milestone')),
        ...(poc ? { pocTests: poc.tests } : {}),
        tagColors: Object.fromEntries(Object.entries({ ...MS_TAG_COLORS, ...PLAN_TAG_COLORS }).filter(([k]) => tasks.some(t => t.labels?.includes(k)))),
        summary,
        warnings,
    };
};

// ---------------------------------------------------------------------------
// Dosya okuma (tarayıcı)
// ---------------------------------------------------------------------------

export const workbookToMatrices = (wb: XLSX.WorkBook): WorkbookMatrices =>
    Object.fromEntries(wb.SheetNames.map(name => [
        name,
        XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false }) as SheetMatrix,
    ]));

export const readWorkbookFile = (file: File): Promise<WorkbookMatrices> =>
    file.arrayBuffer().then(buf => workbookToMatrices(XLSX.read(buf, { type: 'array' })));

// ---------------------------------------------------------------------------
// Çalışma alanına uygulama
// ---------------------------------------------------------------------------

export interface PocApplyOptions {
    /** Güncellenecek proje; verilmezse yeni proje açılır */
    projectId?: string;
    projectName: string;
    /** Proje yöneticisi: havuzdaki kişi ya da yeni açılacak kişinin adı */
    pmPersonId?: string;
    newPmName?: string;
    now?: Date;
    /** Aktarılan dosyanın adı (PoC test listesinin kaynağı) */
    source?: string;
}

export interface PocApplyResult {
    workspace: WorkspaceData;
    projectId: string;
    pmPersonId?: string;
    createdProject: boolean;
    createdPerson: boolean;
    added: number;
    updated: number;
    kept: number;
}

const personName = (p: Person): string => `${p.firstName} ${p.lastName}`.trim();
const initials = (p: Person): string => [p.firstName, p.lastName].join(' ').split(/\s+/).filter(Boolean).map(w => w.charAt(0)).join('');

/** Ad ya da baş harflerle (ör. "AYK") havuzdaki kişiyi bulur */
export const findPersonByName = (people: Person[], name: string): Person | undefined => {
    const q = foldTr(name.trim());
    if (!q) return undefined;
    return people.find(p => foldTr(personName(p)) === q)
        || people.find(p => foldTr(p.firstName) === q)
        || people.find(p => q.length >= 2 && !q.includes(' ') && foldTr(initials(p)) === q);
};

/** Aynı Excel'den önce aktarılmış projeyi bulur (aktarım kimlikli görev taşıyan, en çok eşleşen; eski önekli kimlikler de sayılır) */
export const findImportedProject = (projects: Project[], pkg: Pick<PocImportPackage, 'tasks'>): Project | undefined => {
    const ids = new Set(pkg.tasks.map(t => canonicalImportId(t.id)));
    let best: Project | undefined;
    let bestHits = 0;
    projects.forEach(p => {
        const hits = p.tasks.filter(t => ids.has(canonicalImportId(t.id))).length;
        if (hits > bestHits) { best = p; bestHits = hits; }
    });
    return best;
};

/**
 * Excel'in sahip olduğu alanlar (yeniden aktarımda güncellenir); yaşam döngüsü ve sprint uygulamada kalır.
 * `jiraOwned`: projenin Jira eşitleme ayarında Jira'dan alınan alanlar; bunlar Excel'le ezilmez.
 */
const mergeTask = (old: Task, next: Task, statusFromSheet: boolean, now: Date, jiraOwned: Set<JiraSyncFieldId> = new Set()): Task => {
    const merged: Task = {
        ...old,
        name: next.name,
        priority: next.priority,
        unit: next.unit,
        resourceName: next.resourceName !== 'Atanmamış' ? next.resourceName : old.resourceName,
        time: next.time,
        availability: next.availability,
        jiraId: next.jiraId || old.jiraId,
        notes: next.notes,
        labels: next.labels,
        issueType: next.issueType,
        workPackageId: next.workPackageId ?? old.workPackageId,
        dueDate: next.dueDate ?? old.dueDate,
        predecessor: next.predecessor ?? old.predecessor,
        includeInSprints: next.includeInSprints,
    };
    if (jiraOwned.has('summary')) merged.name = old.name;
    if (jiraOwned.has('priority')) merged.priority = old.priority;
    if (jiraOwned.has('description')) merged.notes = old.notes;
    if (jiraOwned.has('labels')) merged.labels = old.labels;
    if (jiraOwned.has('components')) merged.unit = old.unit;
    if (jiraOwned.has('issueType')) merged.issueType = old.issueType;
    if (jiraOwned.has('dueDate')) merged.dueDate = old.dueDate;
    if (jiraOwned.has('assignee')) merged.resourceName = old.resourceName;
    if (jiraOwned.has('estimate') && old.estimateSource === 'jira') { merged.time = old.time; merged.availability = old.availability; }
    if (jiraOwned.has('status')) return merged;
    return statusFromSheet && next.status !== old.status ? withStatus(merged, next.status, now) : merged;
};

/**
 * Yeniden aktarımda hedef projede eski önekle kayıtlı kayıtların kimliği
 * korunur: paketteki kimlik projede yoksa ve eski önekli karşılığı varsa o
 * kullanılır (öncül, iş paketi ve durum listesi bağları da çevrilir).
 */
export const keepStoredImportIds = (pkg: PocImportPackage, target: Project): PocImportPackage => {
    const mapper = (stored: { id: string }[]) => {
        const have = new Set(stored.map(x => x.id));
        return (id: string): string => (have.has(id) || !have.has(legacyImportId(id)) ? id : legacyImportId(id));
    };
    const task = mapper(target.tasks);
    const wp = mapper(target.workPackages);
    const req = mapper(target.customerRequests);
    const res = mapper(target.resources);
    const ver = mapper(target.versions || []);
    return {
        ...pkg,
        tasks: pkg.tasks.map(t => ({
            ...t,
            id: task(t.id),
            predecessor: t.predecessor ? task(t.predecessor) : t.predecessor,
            ...(t.workPackageId ? { workPackageId: wp(t.workPackageId) } : {}),
        })),
        explicitStatusIds: pkg.explicitStatusIds.map(task),
        workPackages: pkg.workPackages.map(w => ({ ...w, id: wp(w.id) })),
        customerRequests: pkg.customerRequests.map(r => ({ ...r, id: req(r.id) })),
        resources: pkg.resources.map(r => ({ ...r, id: res(r.id) })),
        ...(pkg.milestones ? { milestones: pkg.milestones.map(v => ({ ...v, id: ver(v.id) })) } : {}),
    };
};

const upsertBy = <T,>(list: T[], incoming: T[], key: (x: T) => string): T[] => {
    const map = new Map(list.map(x => [key(x), x]));
    incoming.forEach(x => map.set(key(x), { ...(map.get(key(x)) || {}), ...x }));
    return [...map.values()];
};

/**
 * Dashboard göstergeleri (test listesi olmayan eski paketler için): aktarım
 * özetindeki PoC skoru ve zorunlu açık. Test listesi varsa `withPocKpis`
 * kullanılır (skor Jira durumundan her an yeniden hesaplanır).
 */
export const withPocSummaryKpis = (project: Project, summary: Pick<PocImportSummary, 'pocScore' | 'pocInitialScore' | 'mandatoryOpen' | 'findings'>, day: string): Project => {
    let p = project;
    const note = `Excel aktarımı · ${summary.findings} madde takipte`;
    if (summary.pocScore !== undefined) {
        const cur = findPocKpi(p, POC_KPI_IDS.score);
        const base: ProjectKpi = cur || {
            id: POC_KPI_IDS.score, name: 'PoC skoru', unit: 'percent', higherIsBetter: true, source: 'import', points: [],
            ...(summary.pocInitialScore !== undefined ? { baseline: round1(summary.pocInitialScore * 100) } : {}),
            note: 'Test Kalemleri ağırlıklı puanı (Zorunlu 3, Olması beklenen 2, İsteğe bağlı 1; karşılandı 1, kısmen 0,5).',
        };
        p = upsertKpi(p, addKpiPoint(base, { date: day, value: round1(summary.pocScore * 100), note }));
    }
    if (summary.mandatoryOpen !== undefined) {
        const cur = findPocKpi(p, POC_KPI_IDS.mandatory);
        const base: ProjectKpi = cur || { id: POC_KPI_IDS.mandatory, name: 'Zorunlu açık madde', unit: 'number', higherIsBetter: false, target: 0, source: 'import', points: [] };
        p = upsertKpi(p, addKpiPoint(base, { date: day, value: summary.mandatoryOpen, note }));
    }
    return p;
};

const round1 = (v: number) => Math.round(v * 10) / 10;

export const applyPocImport = (ws: WorkspaceData, incoming: PocImportPackage, opts: PocApplyOptions): PocApplyResult => {
    const now = opts.now || new Date();
    const nowIso = now.toISOString();

    // Proje yöneticisi
    let people = ws.people;
    let pmPersonId = opts.pmPersonId && ws.people.some(p => p.id === opts.pmPersonId) ? opts.pmPersonId : undefined;
    let createdPerson = false;
    if (!pmPersonId && opts.newPmName?.trim()) {
        const existing = findPersonByName(ws.people, opts.newPmName);
        if (existing) pmPersonId = existing.id;
        else {
            const parts = opts.newPmName.trim().split(/\s+/);
            const person: Person = {
                id: `person-${slug(opts.newPmName) || 'py'}-${now.getTime().toString(36)}`,
                firstName: parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0],
                lastName: parts.length > 1 ? parts[parts.length - 1] : '',
                departmentCode: 'Tanımsız',
                availableAA: 1,
                roles: ['Proje Yöneticisi'],
            };
            people = [...people, person];
            pmPersonId = person.id;
            createdPerson = true;
        }
    }

    const target = opts.projectId ? ws.projects.find(p => p.id === opts.projectId) : undefined;
    const pkg = target ? keepStoredImportIds(incoming, target) : incoming;
    const explicit = new Set(pkg.explicitStatusIds);
    let added = 0;
    let updated = 0;
    let kept = 0;
    let project: Project;

    if (!target) {
        project = createProject(opts.projectName, {
            tasks: pkg.tasks,
            resources: pkg.resources,
            customerRequests: pkg.customerRequests,
            workPackages: pkg.workPackages,
            aiProfile: pkg.aiProfile,
            jiraProjectKey: pkg.jiraProjectKey,
            pmPersonId,
        });
        if (pkg.jiraSync) project.jiraSync = pkg.jiraSync;
        project.settings = {
            ...project.settings,
            ...(pkg.projectStartDate ? { projectStartDate: pkg.projectStartDate } : {}),
            tagColors: { ...(project.settings.tagColors || {}), ...pkg.tagColors },
        };
        added = pkg.tasks.length;
    } else {
        const oldById = new Map(target.tasks.map(t => [t.id, t]));
        const policy = hasFieldPolicy(target.jiraSync) ? fieldPolicy(target.jiraSync) : null;
        const jiraOwned = new Set(policy ? (Object.keys(policy) as JiraSyncFieldId[]).filter(f => policy[f] === 'pull' || policy[f] === 'both') : []);
        const incomingIds = new Set(pkg.tasks.map(t => t.id));
        const tasks = pkg.tasks.map(t => {
            const old = oldById.get(t.id);
            if (!old) { added++; return t; }
            updated++;
            return mergeTask(old, t, explicit.has(t.id), now, jiraOwned);
        });
        const extra = target.tasks.filter(t => !incomingIds.has(t.id));
        kept = extra.length;
        project = {
            ...target,
            name: opts.projectName.trim() || target.name,
            tasks: [...tasks, ...extra],
            resources: upsertBy(target.resources, pkg.resources.filter(r => !target.resources.some(o => foldTr(o.name) === foldTr(r.name))), r => r.id),
            workPackages: upsertBy(target.workPackages, pkg.workPackages, w => w.id),
            customerRequests: [
                ...target.customerRequests,
                ...pkg.customerRequests.filter(r => !target.customerRequests.some(o => o.id === r.id)),
            ],
            aiProfile: target.aiProfile ? { ...pkg.aiProfile, ...target.aiProfile } : pkg.aiProfile,
            jiraProjectKey: target.jiraProjectKey || pkg.jiraProjectKey,
            ...(target.jiraSync || pkg.jiraSync ? { jiraSync: target.jiraSync || pkg.jiraSync } : {}),
            pmPersonId: pmPersonId ?? target.pmPersonId,
            settings: { ...target.settings, tagColors: { ...pkg.tagColors, ...(target.settings.tagColors || {}) } },
            updatedAt: nowIso,
        };
    }

    project = withMilestoneVersions(project, pkg.milestones);
    if (pkg.pocTests?.length) {
        // Test listesi saklanır; PY'nin skor ayarları (katsayı, kapsam) korunur
        project = { ...project, poc: { ...(project.poc?.settings ? { settings: project.poc.settings } : {}), tests: pkg.pocTests, importedAt: nowIso, ...(opts.source ? { source: opts.source } : {}) } };
        project = withPocKpis(project, nowIso.slice(0, 10), 'Excel aktarımı');
    } else {
        project = withPocSummaryKpis(project, pkg.summary, nowIso.slice(0, 10));
    }
    const projects = target ? ws.projects.map(p => (p.id === target.id ? project : p)) : [...ws.projects, project];
    return {
        workspace: { ...ws, people, projects, activeProjectId: project.id },
        projectId: project.id,
        pmPersonId: project.pmPersonId,
        createdProject: !target,
        createdPerson,
        added,
        updated,
        kept,
    };
};

/** Yüzde biçimi: 0.4575 → "%45,8" */
export const formatPercent = (v: number): string => `%${(Math.round(v * 1000) / 10).toString().replace('.', ',')}`;
