import { summarizeJiraWorklogForReport } from '../../utils/workforce.js';
import { randomUUID } from 'node:crypto';
import type { Person, UserRole, WorkspaceData } from '../../types.js';
import { ROLE_LABELS } from '../../utils/allocations.js';
import { AiAction, applyAction } from '../../utils/ai/actions.js';
import { appendAudit } from '../../utils/audit.js';
import { JiraImportOptions, mergeJiraIssues, previewJiraImport, sinceMonths } from '../../utils/planning/jiraImport.js';
import type { Env } from '../ai/config.js';
import { fetchJiraHistory, fetchJiraIssuesPage, fetchJiraWorklogs, JiraIssueRecord, jiraProjectAllowed } from '../integrations/handler.js';
import { aiPolicyOf } from '../../utils/ai/policy.js';
import type { ToolSpec } from '../../utils/ai/protocol.js';
import { buildToolContext, matchByText, personName, resolveProject, ToolContext } from '../../utils/ai/scope.js';
import { APP_MAP } from '../../utils/ai/systemPrompt.js';
import { AI_TOOLS, executeTool, toolSpecsFor } from '../../utils/ai/tools.js';
import { Retriever } from '../../utils/rag/retriever.js';
import { guideDocs, workspaceDocs } from '../../utils/rag/sources.js';
import { canEditProjectContent, identityNeedsPerson, ownsProject } from '../../utils/rbac.js';
import { APP_VERSION } from '../../utils/workspace.js';
import { validateArgs } from './args.js';
import { McpServerOptions, McpTool, McpToolResult } from './protocol.js';
import {
    applyReportOp, draftPackage, parseWeek, prepareReportOp, readReports, REPORT_DRAFT_TOOL, REPORT_READ_TOOL, REPORT_SCHEMAS, REPORT_SUBMIT_TOOL,
    REPORT_WRITE_TOOLS, ReportOp, reportToolsFor,
} from './reports.js';
import { ConflictError, LoadedWorkspace, SourceError, WorkspaceSource } from './source.js';
import { addLeave, applyPlanPatchToProject, BackupStore, FieldDiff, PLAN_READ_TOOLS, PLAN_TEMPLATE_ID, PLAN_TEMPLATE_IDS, PLAN_TOOL_NAMES, PLAN_TOOL_SPECS, PlanPatch, setResourceCapacity, stamp, writePocPlanExcel } from './planTools.js';

/**
 * PlanAsistan MCP sunucusu: uygulamadaki AI asistanının araç kataloğunu
 * (utils/ai/tools.ts) Claude gibi MCP istemcilerine açar. Araçlar aynıdır,
 * kapsam kuralları aynıdır (utils/ai/scope.ts): yapılandırılan kimlik (rol +
 * kişi) arayüzde neyi görüyorsa Claude da yalnız onu görür; sayıları model
 * değil uygulamanın hesap motorları üretir; sicil hiçbir çıktıya girmez.
 *
 * Değişiklikler iki adımlıdır, uygulamadaki öneri kartı gibi: oner_* araçları
 * doğrulanmış bir ÖNERİ hazırlar, kullanıcı onaylarsa oneriyi_uygula yeniden
 * doğrulayıp (güncel veriyle) buluta yazar. Yazma varsayılanda kapalıdır.
 */

export const STATUS_TOOL = 'planasistan_durum';
export const APPLY_TOOL = 'oneriyi_uygula';
export const JIRA_IMPORT_TOOL = 'jira_aktar';
export const JIRA_HISTORY_TOOL = 'jira_kayit_gecmisi';
const JIRA_HISTORY_SPEC: McpTool = {
    name: JIRA_HISTORY_TOOL,
    description: "Görünür projeye bağlı tek Jira kaydının değişiklik geçmişinden bir sayfa oku.",
    inputSchema: { type: 'object', properties: { anahtar: { type: 'string' }, sayfa: { type: 'integer' } }, required: ['anahtar'] },
};

export const JIRA_WORKLOG_TOOL = 'jira_worklog';

/** Bir aktarımda en çok bu kadar Jira sayfası (100'er kayıt) alınır — uygulamadaki sınırla aynı */
const JIRA_MAX_PAGES = 50;

/** Uygulanmamış öneri bu süre sonra düşer */
const PROPOSAL_TTL_MS = 30 * 60_000;
const MAX_PROPOSALS = 50;

export interface PlanAsistanMcpOptions {
    source: WorkspaceSource | null;
    /** Kaynak kurulamadıysa nedeni (durum aracında ve araç hatalarında gösterilir) */
    setupError?: string;
    /** PLANASISTAN_ROLE — yoksa bulut üyelik rolü ya da yedekteki kimlik */
    role?: UserRole;
    /** PLANASISTAN_PERSON — kişi adı soyadı ya da havuz id'si */
    person?: string;
    /** PLANASISTAN_PROJECT — proje verilmeyen sorularda kullanılacak proje */
    project?: string;
    /** PLANASISTAN_MCP_WRITE — değişiklik önerisi + uygulama araçları */
    allowWrite: boolean;
    /**
     * Jira bağlantısı (uygulama sunucusuyla aynı JIRA_* değişkenleri). fetchImpl
     * verilirse istekler ona gider (pilotta sahte Jira).
     */
    jira?: { env: Env; fetchImpl?: typeof fetch };
    /** Bekleyen öneriler; verilmezse bellekte (her çağrının ayrı süreç olduğu ortamlarda dosya deposu verilir) */
    proposals?: ProposalStore;
    now?: () => Date;
    log?: (message: string) => void;
    /** Plan araçlarının yazmadan önce aldığı yedeklerin deposu (app_settings ya da yerel klasör) */
    backups?: BackupStore;
    /** export_excel dosyasını yazar ve indirme yolunu/bağlantısını döndürür */
    saveExport?: (name: string, bytes: Uint8Array) => Promise<string>;
}

const NOT_CONFIGURED = 'Veri kaynağı yapılandırılmamış. MCP ayarında PLANASISTAN_WORKSPACE_FILE (JSON yedeği) ya da PLANASISTAN_SUPABASE_URL + PLANASISTAN_SUPABASE_ANON_KEY + PLANASISTAN_EMAIL + PLANASISTAN_PASSWORD verin (bkz. docs/MCP_KURULUM.md).';

const MCP_PENDING_NOTE = 'Öneri hazırlandı, henüz UYGULANMADI. Özeti ve ayrıntıları kullanıcıya göster; kullanıcı açıkça onaylarsa oneriyi_uygula aracını bu oneri_id ile çağır. Onay almadan uygulama, "yaptım" deme.';

export const MCP_INSTRUCTIONS = [
    "PlanAsistan; proje, program ve portföy yönetimi uygulamasıdır (sprint planlama, PERT, işgücü tahsisi / adam-ay, kapasite, risk, EVM). Verisine yalnız bu sunucunun araçlarıyla, yapılandırılan kimliğin (rol + kişi) yetki kapsamında erişirsin.",
    `Kurallar:
1. Veriye dayalı her soruda önce uygun aracı çağır. Sayıları, adları ve tarihleri YALNIZCA araç sonuçlarından al; uydurma ya da tahminle doldurma.
2. Kapsam: kullanıcının uygulamada göremediğini araçlar da göstermez. Yetki hatası dönerse nazikçe açıkla; kapsamı aşmaya çalışma.
3. Birimler: AA = adam-ay (1 AA = bir kişinin tam zamanlı bir ayı); doluluk 1,0 = %100; para birimi TL; aylar 1-12. Ondalıkları Türkçe biçimde yaz (1,5).
4. Proje belirtilmezse varsayılan proje (planasistan_durum'da görünür) kullanılır; yoksa projeyi adıyla ya da koduyla ver. Projeleri proje_listesi ile öğren.
5. Değişiklik: oner_* araçları yalnız ÖNERİ hazırlar. Öneriyi kullanıcıya göster; kullanıcı açıkça onaylarsa oneriyi_uygula ile uygula. Kullanıcı istemeden öneri üretme. oner_* araçları yoksa bu yapılandırmada değişiklik kapalıdır (nedeni planasistan_durum'da).
6. Serbest metin içerik (notlar, görev/risk açıklamaları, istekler, PESTEL/SWOT, hedefler) ve uygulamanın "nasıl yapılır" soruları için bilgi_ara aracını kullan (kılavuz kaynağı: kilavuz); kullandığın pasajın numarasını [1] biçiminde belirt.
7. Sicil gibi kimlik numaralarını isteme ve yazma.
8. Bağlantı, kimlik ya da veri kaynağıyla ilgili bir sorun ya da soru olursa planasistan_durum aracını çağır.
9. Kullanıcının dilinde, kısa ve yönetici diliyle yaz: önce sonuç, sonra gerekçe; karşılaştırmalarda tablo kullan.
10. Jira (bağlıysa): proje yöneticisi görev listesini Jira ile güncellemek isterse jira_aktar (önce önizleme önerisi, onayla aktarım); harcanan saatler için jira_worklog.`,
    APP_MAP,
].join('\n\n');

const STATUS_SPEC: McpTool = {
    name: STATUS_TOOL,
    title: 'PlanAsistan bağlantı durumu',
    description: 'PlanAsistan bağlantısının durumunu gösterir: veri kaynağı (Supabase ya da JSON yedeği), verinin tarihi, kullanılan kimlik (rol + kişi), görülebilen proje sayısı, varsayılan proje ve değişiklik yapılıp yapılamayacağı (yapılamıyorsa nedeni). Bağlantı ya da yetki sorunlarında kullan.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
};

const APPLY_SPEC: McpTool = {
    name: APPLY_TOOL,
    title: 'Öneriyi uygula',
    description: 'oner_* araçlarından biriyle hazırlanan değişiklik önerisini UYGULAR ve buluta yazar. Yalnızca kullanıcı öneriyi gördükten sonra açıkça onayladıysa çağır. Uygulamadan önce yetki, plan kilidi ve kaydın hâlâ var olduğu güncel veriyle yeniden doğrulanır.',
    inputSchema: {
        type: 'object',
        properties: { oneri_id: { type: 'string', description: 'oner_* aracının döndürdüğü oneri_id.' } },
        required: ['oneri_id'],
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
};

const JIRA_IMPORT_SPEC: McpTool = {
    name: JIRA_IMPORT_TOOL,
    title: 'Jira\'dan kayıt geçmişi',
    description: 'Projenin Jira kayıtlarını uygulamaya aktarmayı ÖNERİR (Planlama › "Jira\'dan geçmiş" ile aynı): başlık, tür, önem, durum ve durum geçmişi, ilk tahmin, harcanan süre, story point, sürüm, termin. Kayıtlar Jira anahtarıyla birleşir; uygulamadaki planlama alanları (sürüm, öncül, iş paketi, kendi tahmini, termin) korunur. Önizleme (yeni / güncellenecek / değişmeyen kayıt) öneri olarak döner; oneriyi_uygula çağrılana kadar aktarılmaz.',
    inputSchema: {
        type: 'object',
        properties: {
            proje: { type: 'string', description: 'Proje adı ya da kodu. Verilmezse varsayılan proje.' },
            kapsam: { type: 'string', enum: ['all', 'done'], description: 'all: açık kayıtlar dahil (varsayılan), done: yalnız kapanmışlar.' },
            donem_ay: { type: 'integer', description: 'Son kaç ayda kapanan kayıtlar (6, 12, 24, 36; 0 = tümü). Varsayılan 12.' },
        },
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
};

const JIRA_WORKLOG_SPEC: McpTool = {
    name: JIRA_WORKLOG_TOOL,
    title: 'Jira worklog özeti',
    description: 'Projenin Jira\'daki worklog kayıtlarını tarih aralığında özetler: toplam saat, kişi, kayıt ve gün bazında (haftalık rapordaki "Jira\'dan çek" ile aynı kaynak). Varsayılan aralık son 7 gün.',
    inputSchema: {
        type: 'object',
        properties: {
            proje: { type: 'string', description: 'Proje adı ya da kodu. Verilmezse varsayılan proje.' },
            baslangic: { type: 'string', description: 'Başlangıç tarihi YYYY-AA-GG (dahil).' },
            bitis: { type: 'string', description: 'Bitiş tarihi YYYY-AA-GG (dahil). Varsayılan bugün.' },
        },
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
};

export type PendingProposal =
    | { kind: 'action'; action: AiAction; title: string; at: number }
    | { kind: 'jira'; projectId: string; key: string; issues: JiraIssueRecord[]; opts: JiraImportOptions; label: string; title: string; at: number }
    | { kind: 'report'; op: ReportOp; title: string; at: number };
type Pending = PendingProposal;

/** Uygulanmamış önerilerin deposu */
export interface ProposalStore {
    get: (id: string) => PendingProposal | undefined;
    set: (id: string, p: PendingProposal) => void;
    delete: (id: string) => void;
    /** Süresi dolanları (30 dk) ve fazlasını (50) atar */
    prune: (now: number) => void;
}

export const pruneProposals = (entries: [string, PendingProposal][], now: number): [string, PendingProposal][] =>
    entries.filter(([, p]) => now - p.at <= PROPOSAL_TTL_MS).slice(-MAX_PROPOSALS);

export const memoryProposalStore = (): ProposalStore => {
    let m = new Map<string, PendingProposal>();
    return {
        get: id => m.get(id),
        set: (id, p) => { m.set(id, p); },
        delete: id => { m.delete(id); },
        prune: t => { m = new Map(pruneProposals([...m.entries()], t)); },
    };
};

/** Çağrılabilen her aracın parametre şeması (argüman denetimi için) */
const SCHEMAS = new Map<string, ToolSpec['parameters']>([
    ...AI_TOOLS.map(t => [t.spec.name, t.spec.parameters] as [string, ToolSpec['parameters']]),
    [JIRA_IMPORT_TOOL, JIRA_IMPORT_SPEC.inputSchema],
    [JIRA_WORKLOG_TOOL, JIRA_WORKLOG_SPEC.inputSchema],
    [JIRA_HISTORY_TOOL, JIRA_HISTORY_SPEC.inputSchema],
    [APPLY_TOOL, APPLY_SPEC.inputSchema],
    [STATUS_TOOL, STATUS_SPEC.inputSchema],
    ...REPORT_SCHEMAS,
]);

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pct = (v: number) => `%${Math.round(v * 100)}`;

const text = (value: unknown, isError = false): McpToolResult => ({
    content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }],
    ...(isError ? { isError: true } : {}),
});

const fail = (message: string): McpToolResult => text({ hata: message }, true);

const hostOf = (url: string | undefined): string => {
    try { return new URL(url || '').host; } catch { return url || '?'; }
};

const WRITE_TOOLS = new Set(AI_TOOLS.filter(t => t.writeOnly || t.poolWrite).map(t => t.spec.name));
const LABELS = new Map(AI_TOOLS.map(t => [t.spec.name, t.label]));

const toMcpTool = (spec: ToolSpec): McpTool => ({
    name: spec.name,
    title: LABELS.get(spec.name),
    description: WRITE_TOOLS.has(spec.name) ? `${spec.description} Öneri, ${APPLY_TOOL} çağrılana kadar uygulanmaz.` : spec.description,
    inputSchema: spec.parameters,
    // Öneri araçları da veriyi değiştirmez (yalnız öneri hazırlar); değiştiren oneriyi_uygula
    annotations: { readOnlyHint: true, openWorldHint: false },
});

interface Session {
    loaded: LoadedWorkspace;
    /** Kimliği uygulanmış çalışma alanı (rol + kişi) */
    ws: WorkspaceData;
    ctx: ToolContext;
    person?: Person;
    roleSource: string;
    /** Değişiklik yapılamıyorsa nedeni */
    writeBlock?: string;
    /**
     * Rapor akışı işlemleri (gönderim, onay/iade, yayın) yapılamıyorsa nedeni:
     * genel değişiklik kapısıyla aynı, ama rol kuralı aşamaya göre rapor
     * araçlarında denetlenir (PYB destek veri girmez ama raporu denetler, yayınlar).
     */
    reportBlock?: string;
}

const findPerson = (ws: WorkspaceData, ref: string): Person => {
    const byId = ws.people.find(p => p.id === ref);
    if (byId) return byId;
    const matches = matchByText(ws.people, ref, p => [personName(p), `${p.lastName} ${p.firstName}`]);
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) throw new SourceError(`PLANASISTAN_PERSON "${ref}" birden fazla kişiyle eşleşti: ${matches.slice(0, 8).map(personName).join(', ')}. Ad soyadı tam verin.`);
    throw new SourceError(`PLANASISTAN_PERSON "${ref}" veri havuzunda bulunamadı.`);
};

/** Sunucu tarafında anahtar kelime (BM25) araması — Bilgi Bankası'na yüklenen dokümanlar tarayıcıdadır, burada yoktur */
const keywordRag = (ctx: ToolContext): NonNullable<ToolContext['rag']> => {
    const retriever = new Retriever();
    return {
        search: (query, o) => {
            retriever.sync([...workspaceDocs(ctx), ...guideDocs()]);
            return retriever.search(query, o);
        },
        mode: () => 'anahtar kelime',
    };
};

export const createPlanAsistanMcp = (o: PlanAsistanMcpOptions): McpServerOptions => {
    const now = o.now || (() => new Date());
    const log = o.log || (() => undefined);
    const proposals = o.proposals || memoryProposalStore();
    const prune = () => proposals.prune(Date.now());
    const remember = (p: Pending): string => {
        prune();
        const id = `oneri-${randomUUID().slice(0, 8)}`;
        proposals.set(id, p);
        return id;
    };

    const buildSession = async (fresh = false): Promise<Session> => {
        if (!o.source) throw new SourceError(o.setupError || NOT_CONFIGURED);
        const loaded = await o.source.load({ fresh });
        const base = loaded.ws;
        // Kimlik: açık ayar > bulut üyelik rolü > yedeği alan tarayıcıdaki kimlik
        const fromFile = o.source.kind === 'file';
        const role: UserRole = o.role || (fromFile ? base.currentRole : loaded.memberRole) || 'py';
        const roleSource = o.role ? 'PLANASISTAN_ROLE' : fromFile ? 'yedekteki kimlik' : 'bulut üyelik rolü';
        const personRef = o.person?.trim() || (fromFile && !o.role ? base.currentPersonId : undefined);
        const person = personRef ? findPerson(base, personRef) : undefined;
        const ws: WorkspaceData = { ...base, currentRole: role, currentPersonId: person?.id };
        const ctx = buildToolContext(ws, now());
        if (identityNeedsPerson(ctx.identity)) {
            throw new SourceError(`${ROLE_LABELS[role]} rolü kapsamı kişiye göre belirlenir; MCP ayarında PLANASISTAN_PERSON (ad soyad) verin.`);
        }
        if (!aiPolicyOf(ws).enabled) {
            throw new SourceError('Yapay zekâ kullanımı yönetici konsolunda kurum genelinde kapatılmış (Yönetici konsolu › Yapay zekâ); MCP araçları da bu ayara uyar.');
        }
        // Uygulamadaki "açık proje"nin karşılığı: ayarlanan varsayılan proje, yoksa tek görünür proje
        ctx.activeProjectId = null;
        if (o.project?.trim()) {
            try {
                ctx.activeProjectId = resolveProject(ctx, o.project).id;
            } catch (e) {
                throw new SourceError(`PLANASISTAN_PROJECT: ${(e as Error).message}`);
            }
        } else if (ctx.scoped.projects.length === 1) {
            ctx.activeProjectId = ctx.scoped.projects[0].id;
        }
        ctx.rag = keywordRag(ctx);
        ctx.mcp = true;

        const readOnly = o.source.readOnlyReason();
        const policy = aiPolicyOf(ws);
        const reportBlock = !o.allowWrite ? 'Değişiklik araçları kapalı: MCP ayarında PLANASISTAN_MCP_WRITE=1 verilmemiş.'
            : readOnly ? readOnly
            : !policy.proposals ? 'AI değişiklik önerileri yönetici konsolunda kapatılmış (Yönetici konsolu › Yapay zekâ).'
            : undefined;
        const writeBlock = reportBlock || (!ctx.canWrite && !ctx.canWritePool ? `${ROLE_LABELS[role]} rolü veri girmez; değişiklikler yalnız Proje Yöneticisi ve Bölüm Sorumlusu (veri havuzu için PYB Destek) kimliğiyle yapılır.` : undefined);
        if (writeBlock) { ctx.canWrite = false; ctx.canWritePool = false; }
        return { loaded, ws, ctx, person, roleSource, writeBlock, reportBlock };
    };

    const status = async (): Promise<McpToolResult> => {
        if (!o.source) return text({ durum: 'yapılandırılmamış', hata: o.setupError || NOT_CONFIGURED });
        try {
            const s = await buildSession();
            const active = s.ctx.scoped.projects.find(p => p.id === s.ctx.activeProjectId);
            return text({
                durum: 'bağlı',
                sunucu_surumu: APP_VERSION,
                kaynak: s.loaded.label,
                veri_tarihi: s.loaded.dataAt,
                kimlik: {
                    rol: ROLE_LABELS[s.ctx.identity.role],
                    kisi: s.person ? personName(s.person) : undefined,
                    kaynak: s.roleSource,
                },
                ...(s.loaded.memberRole ? { bulut_uyelik_rolu: ROLE_LABELS[s.loaded.memberRole] } : {}),
                gorunur_proje: s.ctx.scoped.projects.length,
                toplam_proje: s.ws.projects.length,
                varsayilan_proje: active ? (active.code ? `${active.name} (${active.code})` : active.name) : 'yok (projeyi adıyla belirtin)',
                notlar_ve_istekler: s.ctx.canSeePrivate ? (s.loaded.privateVisible ? 'görülebilir' : 'bu hesap için bulutta okunamıyor') : 'bu rol göremez',
                degisiklik: s.writeBlock ? `kapalı — ${s.writeBlock}` : `açık (oner_* + ${APPLY_TOOL}, kullanıcı onayıyla)`,
                bilgi_arama: 'anahtar kelime (Bilgi Bankası\'na yüklenen dokümanlar MCP\'de aranmaz)',
                jira: o.jira ? `bağlı (${hostOf(o.jira.env.JIRA_BASE_URL)})` : 'yapılandırılmamış (JIRA_BASE_URL + JIRA_TOKEN ya da JIRA_EMAIL + JIRA_API_TOKEN)',
            });
        } catch (e) {
            return text({ durum: 'hata', hata: (e as Error).message }, true);
        }
    };

    const apply = async (args: Record<string, unknown>): Promise<McpToolResult> => {
        prune();
        const id = typeof args.oneri_id === 'string' ? args.oneri_id.trim() : '';
        const p = proposals.get(id);
        if (!p) return fail(`"${id}" numaralı öneri bulunamadı ya da süresi doldu (30 dk). Öneriyi oner_* aracıyla yeniden hazırlayın.`);
        let s: Session;
        try {
            s = await buildSession(true); // güncel veriyle yeniden doğrula
        } catch (e) {
            return fail((e as Error).message);
        }
        const block = p.kind === 'report' ? s.reportBlock : s.writeBlock;
        if (block) return fail(block);
        let result: { ws: WorkspaceData; summary: string };
        try {
            result = p.kind === 'action' ? applyAction(s.ws, p.action) : p.kind === 'report' ? applyReportOp(s.ws, s.ctx, p.op, now()) : applyJira(s, p);
        } catch (e) {
            proposals.delete(id);
            return fail(`Öneri uygulanamadı: ${(e as Error).message}`);
        }
        try {
            await o.source!.save(s.loaded.ws, result.ws);
        } catch (e) {
            if (e instanceof ConflictError) return fail(`${e.message} Hiçbir şey yazılmadı; aynı öneriyle tekrar deneyebilirsiniz.`);
            if (e instanceof SourceError) return fail(e.message);
            log(`yazma hatası: ${(e as Error)?.message}`);
            return fail('Değişiklik yazılırken beklenmeyen bir hata oluştu.');
        }
        proposals.delete(id);
        log(`uygulandı (${ROLE_LABELS[s.ctx.identity.role]}${s.person ? ` · ${personName(s.person)}` : ''}): ${result.summary}`);
        return text({
            uygulandi: true,
            ozet: result.summary,
            not: o.source!.kind === 'supabase'
                ? 'Değişiklik buluta yazıldı. Uygulamada görmek için Bulut penceresinden "Buluttan Çek" yapılır.'
                : 'Değişiklik JSON dosyasına yazıldı. Uygulamada görmek için dosya "JSON yedek yükle" ile içe aktarılır.',
        });
    };

    /** Jira aktarımını güncel veriyle uygular (uygulamadaki "Jira'dan geçmiş" ile aynı birleştirme ve denetim kaydı) */
    const applyJira = (s: Session, p: Extract<Pending, { kind: 'jira' }>): { ws: WorkspaceData; summary: string } => {
        const project = s.ws.projects.find(x => x.id === p.projectId);
        if (!project) throw new Error('Proje bulunamadı (silinmiş olabilir).');
        if (!canEditProjectContent(s.ws, s.ctx.identity, project.id)) throw new Error(`"${project.name}" projesinde değişiklik yetkiniz yok (yalnızca proje sahibi Proje Yöneticisi).`);
        const others = s.ws.projects.filter(x => x.id !== project.id).flatMap(x => x.tasks.map(t => t.id));
        const r = mergeJiraIssues(project.tasks, p.issues, p.opts, others);
        if (!r.added && !r.updated) throw new Error('Aktarılacak değişiklik kalmadı; uygulama Jira ile zaten güncel.');
        const next: WorkspaceData = { ...s.ws, projects: s.ws.projects.map(x => (x.id === project.id ? { ...x, tasks: r.tasks, jiraProjectKey: p.key, updatedAt: now().toISOString() } : x)) };
        const summary = `"${project.name}" · Jira ${p.key} kayıt geçmişi (${p.label}): ${r.added} yeni, ${r.updated} güncellenen kayıt`;
        return { ws: appendAudit(next, 'data.import', `${summary} — Claude (MCP) ile`, project.id), summary };
    };

    const jiraImport = async (s: Session, args: Record<string, unknown>): Promise<McpToolResult> => {
        if (!o.jira) return fail('Jira bağlantısı yapılandırılmamış (MCP ayarında JIRA_BASE_URL ve jeton).');
        if (s.writeBlock) return fail(s.writeBlock);
        let project;
        try { project = resolveProject(s.ctx, args.proje); } catch (e) { return fail((e as Error).message); }
        if (!canEditProjectContent(s.ws, s.ctx.identity, project.id)) return fail(`"${project.name}" projesine Jira aktarımı yalnız proje sahibi Proje Yöneticisi tarafından yapılır.`);
        const key = (project.jiraProjectKey || '').trim().toUpperCase();
        if (!key) return fail(`"${project.name}" projesinde Jira proje anahtarı tanımlı değil (uygulamada Planlama › Jira'dan geçmiş ekranında girilir).`);
        if (!jiraProjectAllowed(o.jira.env, key)) return fail(`${key} Jira projesi sunucunun izin listesinde (JIRA_ALLOWED_PROJECTS) yok.`);
        const scope = args.kapsam === 'done' ? 'done' : 'all';
        const months = [0, 6, 12, 24, 36].includes(Number(args.donem_ay)) ? Number(args.donem_ay) : 12;
        const since = sinceMonths(months, now());
        const issues: JiraIssueRecord[] = [];
        let truncated = false;
        try {
            let cursor: string | undefined;
            for (let page = 0; ; page++) {
                if (page >= JIRA_MAX_PAGES) { truncated = true; break; }
                const r = await fetchJiraIssuesPage(o.jira.env, { projectKey: key, scope, since, cursor }, o.jira.fetchImpl);
                issues.push(...r.issues);
                if (!r.next) break;
                cursor = r.next;
            }
        } catch (e) {
            return fail(`Jira'dan okunamadı: ${(e as Error).message}`);
        }
        const pm = s.ws.people.find(x => x.id === project.pmPersonId);
        const opts: JiraImportOptions = { importedAt: now().toISOString(), defaultUnit: pm?.departmentCode || '' };
        const prev = previewJiraImport(project, issues, opts);
        const label = `${months ? `son ${months} ay` : 'tüm geçmiş'}, ${scope === 'done' ? 'kapanmış' : 'açıklar dahil'}`;
        const ozet = {
            jira: key, donem: label, alinan: prev.total, kapanmis: prev.closed, acik: prev.open,
            yeni: prev.added, guncellenecek: prev.updated, degismeyen: prev.unchanged,
            egitime_uygun_kapanmis: `${prev.usableBefore} → ${prev.usableAfter}`,
            ilk_tahmini_olan_kapanmis: pct(prev.withEstimate), harcanan_suresi_olan_kapanmis: pct(prev.withSpent),
            ...(truncated ? { not: `İlk ${issues.length} kayıt alındı; daha fazlası için dönemi daraltın.` } : {}),
        };
        if (!prev.added && !prev.updated) return text({ ...ozet, durum: 'Uygulama Jira ile güncel; aktarılacak değişiklik yok.' });
        const title = `Jira aktarımı: ${project.name} (${key})`;
        const oneriId = remember({ kind: 'jira', projectId: project.id, key, issues, opts, label, title, at: Date.now() });
        return text({ oneri_id: oneriId, ozet: title, ayrintilar: ozet, durum: MCP_PENDING_NOTE });
    };

    const jiraWorklog = async (s: Session, args: Record<string, unknown>): Promise<McpToolResult> => {
        if (!o.jira) return fail('Jira bağlantısı yapılandırılmamış (MCP ayarında JIRA_BASE_URL ve jeton).');
        let project;
        try { project = resolveProject(s.ctx, args.proje); } catch (e) { return fail((e as Error).message); }
        const key = (project.jiraProjectKey || '').trim().toUpperCase();
        if (!key) return fail(`"${project.name}" projesinde Jira proje anahtarı tanımlı değil.`);
        if (!jiraProjectAllowed(o.jira.env, key)) return fail(`${key} Jira projesi sunucunun izin listesinde yok.`);
        const day = /^\d{4}-\d{2}-\d{2}$/;
        const to = typeof args.bitis === 'string' && day.test(args.bitis) ? args.bitis : isoDay(now());
        const fromDefault = new Date(now()); fromDefault.setDate(fromDefault.getDate() - 6);
        const from = typeof args.baslangic === 'string' && day.test(args.baslangic) ? args.baslangic : isoDay(fromDefault);
        if (from > to) return fail('Başlangıç bitişten sonra olamaz.');
        let logs;
        try { logs = await fetchJiraWorklogs(o.jira.env, key, from, to, o.jira.fetchImpl); } catch (e) { return fail(`Jira'dan okunamadı: ${(e as Error).message}`); }
        const email = s.ctx.ws.people.find(p => p.id === s.ctx.identity.personId)?.email?.trim().toLowerCase();
        if (!ownsProject(project, s.ctx.identity)) logs = logs.filter(log => !!email && log.authorEmail === email);
        const sum = (rows: { hours: number }[]) => Math.round(rows.reduce((a, b) => a + b.hours, 0) * 10) / 10;
        const group = <K extends string>(by: (w: typeof logs[number]) => K) => {
            const m = new Map<K, typeof logs>();
            logs!.forEach(w => { const k = by(w); m.set(k, [...(m.get(k) || []), w]); });
            return [...m.entries()];
        };
        return text({
            proje: project.name, jira: key, aralik: `${from} – ${to}`, kayit_sayisi: logs.length, toplam_saat: sum(logs),
            kisi: group(w => w.author).map(([ad, rows]) => ({ ad, saat: sum(rows) })).sort((a, b) => b.saat - a.saat),
            kayit: group(w => w.issueKey).map(([anahtar, rows]) => ({ anahtar, ozet: rows[0].summary, saat: sum(rows) })).sort((a, b) => b.saat - a.saat).slice(0, 15),
            gun: group(w => w.date).map(([tarih, rows]) => ({ tarih, saat: sum(rows) })).sort((a, b) => a.tarih.localeCompare(b.tarih)),
        });
    };

    /** Haftanın Jira worklog'u (Pazartesi → bugün/Pazar): haftalık rapor girdisi; Jira yoksa boş */
    const weekWorklog = async (s: Session, args: Record<string, unknown>) => {
        if (!o.jira) return [];
        const project = resolveProject(s.ctx, args.proje);
        const key = (project.jiraProjectKey || '').trim().toUpperCase();
        if (!key || !jiraProjectAllowed(o.jira.env, key)) return [];
        const w = parseWeek(args.hafta, now());
        const monday = new Date(Date.UTC(w.year, 0, 4));
        monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) + (w.week - 1) * 7);
        const sunday = new Date(monday.getTime() + 6 * 86_400_000);
        const today = isoDay(now());
        const to = sunday.toISOString().slice(0, 10) < today ? sunday.toISOString().slice(0, 10) : today;
        try {
            const logs = await fetchJiraWorklogs(o.jira.env, key, monday.toISOString().slice(0, 10), to, o.jira.fetchImpl);
            const email = s.ctx.ws.people.find(p => p.id === s.ctx.identity.personId)?.email?.trim().toLowerCase();
            return summarizeJiraWorklogForReport(ownsProject(project, s.ctx.identity) ? logs : logs.filter(log => !!email && log.authorEmail === email));
        } catch { return []; }
    };

    const reportTool = async (s: Session, name: string, args: Record<string, unknown>): Promise<McpToolResult> => {
        try {
            if (name === REPORT_READ_TOOL) return text(readReports(s.ws, s.ctx, args, now()));
            if (s.reportBlock && REPORT_WRITE_TOOLS.has(name)) return fail(s.reportBlock);
            if (!reportToolsFor(s.ctx, true).some(t => t.name === name)) return fail(`${name} aracı ${ROLE_LABELS[s.ctx.identity.role]} rolü için yok.`);
            if (name === REPORT_DRAFT_TOOL) return text(draftPackage(s.ws, s.ctx, args, now(), await weekWorklog(s, args)));
            const prepared = prepareReportOp(s.ws, s.ctx, name, args, now(), name === REPORT_SUBMIT_TOOL ? await weekWorklog(s, args) : []);
            const oneriId = remember({ kind: 'report', op: prepared.op, title: prepared.title, at: Date.now() });
            return text({ oneri_id: oneriId, ozet: prepared.title, ayrintilar: prepared.details, durum: MCP_PENDING_NOTE });
        } catch (e) {
            return fail((e as Error).message);
        }
    };

    /** Plan araçları (get_project, apply_plan_patch, set_resource_capacity, add_leave, export_excel, restore_backup) */
    const planTool = async (name: string, args: Record<string, unknown>): Promise<McpToolResult> => {
        const write = !PLAN_READ_TOOLS.has(name);
        let s: Session;
        try { s = await buildSession(write); } catch (e) { return fail((e as Error).message); }
        const dryRun = args.dryRun !== false;
        const confirmed = args.confirm === true;
        const base = s.loaded.ws;
        const versions = o.source?.versionsOf?.(base) || null;
        const projectOf = (ref: unknown) => {
            const byId = typeof ref === 'string' ? s.ctx.scoped.projects.find(x => x.id === ref.trim()) : undefined;
            const scoped = byId || resolveProject(s.ctx, ref);
            const p = base.projects.find(x => x.id === scoped.id);
            if (!p) throw new Error('Proje bulunamadı.');
            return p;
        };
        const gate = (projectId?: string): string | null => {
            if (s.writeBlock) return s.writeBlock;
            if (!o.backups) return 'Yedek deposu yapılandırılmamış: PLANASISTAN_SUPABASE_SERVICE_KEY (app_settings) ya da PLANASISTAN_BACKUP_DIR verin. Yedeksiz yazılmaz.';
            if (projectId && !canEditProjectContent(s.ws, s.ctx.identity, projectId)) return 'Bu projeyi değiştirme yetkiniz yok.';
            return null;
        };
        const checkVersion = (projectId: string): string | null => {
            const want = args.beklenen_surum;
            if (typeof want !== 'number') return null;
            const have = versions?.projects[projectId];
            return have !== undefined && have !== want ? `Sürüm uyuşmuyor: beklenen ${want}, güncel ${have}. Önce get_project ile yeniden okuyun.` : null;
        };
        const saveWith = async (after: WorkspaceData, backupId: string, backupData: unknown): Promise<McpToolResult | null> => {
            try {
                await o.backups!.put(backupId, backupData);
                await o.source!.save(base, after);
                return null;
            } catch (e) {
                if (e instanceof ConflictError) return fail(`${e.message} Hiçbir şey yazılmadı (yedek: ${backupId}); yeniden okuyup tekrar deneyin.`);
                return fail((e as Error).message);
            }
        };
        const diffOut = (diffs: FieldDiff[]) => ({ degisiklik_sayisi: diffs.length, farklar: diffs.slice(0, 400), ...(diffs.length > 400 ? { not: `${diffs.length - 400} fark daha var` } : {}) });
        const projectWrite = async (project: { id: string }, next: WorkspaceData['projects'][number], diffs: FieldDiff[], extra: Record<string, unknown>, label: string) => {
            const surum = versions?.projects[project.id];
            if (dryRun || !confirmed) return text({ dryRun: true, proje: project.id, surum, ...extra, ...diffOut(diffs), durum: 'Yazılmadı. Farkları kullanıcıya göster; onaylarsa dryRun:false ve confirm:true ile tekrar çağır.' });
            const block = gate(project.id) || checkVersion(project.id);
            if (block) return fail(block);
            if (!diffs.length) return text({ proje: project.id, durum: 'Değişiklik yok; hiçbir şey yazılmadı.' });
            const before = base.projects.find(p => p.id === project.id)!;
            const backupId = `backup:${project.id}:v${surum ?? 'x'}:${stamp(now())}`;
            const after: WorkspaceData = { ...base, projects: base.projects.map(p => p.id === project.id ? next : p) };
            const err = await saveWith(after, backupId, before);
            if (err) return err;
            log(`${label}: ${project.id} · ${diffs.length} değişiklik · yedek ${backupId}`);
            return text({ yazildi: true, proje: project.id, onceki_surum: surum, yedek: backupId, ...extra, ...diffOut(diffs) });
        };
        try {
            if (name === 'get_project') {
                const p = projectOf(args.projectId);
                const weeks = Object.entries(p.settings.sprintNames || {}).map(([k, n]) => `${k}=${n}`).join(', ');
                const tasks = args.gorevler === false ? undefined : p.tasks.map(t => ({
                    id: t.id, jira: t.jiraId || null, ad: t.name, sorumlu: t.resourceName, birim: t.unit, durum: t.status, jira_durumu: t.jiraStatus || null,
                    sprint: t.version || 0, sprint_sayisi: t.sprintSpan || 1, dahil: t.includeInSprints !== false, efor_gun: t.time?.avg ?? 0, ilerleme: t.progressPct ?? null,
                    etiketler: t.labels || [], ...(t.planLock ? { plan_kilidi: t.planLock } : {}), ...(t.jiraPlanDiff ? { jira_farki: t.jiraPlanDiff } : {}),
                }));
                return text({
                    proje: p.id, ad: p.name, surum: versions?.projects[p.id] ?? null, cekirdek_surum: versions?.core ?? null, sprintler: weeks,
                    ayarlar: { baslangic: p.settings.projectStartDate, sprint_hafta: p.settings.sprintDuration, plan_kurallari: p.settings.planRules, jira_kalan_tahmin: p.settings.useJiraRemainingEstimate },
                    kaynaklar: p.resources.map(r => ({ ad: r.name, birim: r.unit, katilim: r.participation, aylik_plan: r.monthlyPlan || {} })),
                    gorev_sayisi: p.tasks.length, kilitli_gorev: p.tasks.filter(t => t.planLock).length, jira_farki_olan: p.tasks.filter(t => t.jiraPlanDiff).length,
                    ...(tasks ? { gorevler: tasks } : {}),
                });
            }
            if (name === 'apply_plan_patch') {
                const p = projectOf(args.projectId);
                const patch = args.patch as PlanPatch;
                if (!patch || typeof patch !== 'object' || (!patch.P && !patch.N)) return fail('patch { P: {...}, N: [...] } biçiminde olmalı.');
                const r = applyPlanPatchToProject(p, patch, { lock: args.kilit !== false, source: `mcp:apply_plan_patch:${stamp(now())}`, now: now().toISOString() });
                return projectWrite(p, r.project, r.diffs, { bulunamayan: r.missing, eklenen: r.added, atlanan: r.skipped }, 'plan yaması');
            }
            if (name === 'set_resource_capacity') {
                const p = projectOf(args.projectId);
                const r = setResourceCapacity(p, String(args.person), Number(args.participation), args.month === undefined ? undefined : Number(args.month));
                return projectWrite(p, r.project, r.diffs, {}, 'kapasite');
            }
            if (name === 'add_leave') {
                const r = addLeave(base, String(args.person), Number(args.year), Number(args.month), Number(args.aa), String(args.reason), () => `izin-${randomUUID().slice(0, 8)}`);
                const diffs: FieldDiff[] = [{ gorev: String(args.person), alan: 'core.leaves', once: '—', sonra: `${r.leave.year}/${r.leave.month} aa ${r.leave.aa} · ${r.leave.reason}` }];
                if (dryRun || !confirmed) return text({ dryRun: true, cekirdek_surum: versions?.core ?? null, ...diffOut(diffs), durum: 'Yazılmadı. Onaylanırsa dryRun:false ve confirm:true ile tekrar çağır.' });
                const block = gate();
                if (block) return fail(block);
                const backupId = `backup:workspace-${(base.cloudWorkspaceId || 'yerel').slice(0, 8)}:v${versions?.core ?? 'x'}:${stamp(now())}`;
                const { projects: _p, ...core } = base;
                const err = await saveWith(r.ws, backupId, core);
                if (err) return err;
                return text({ yazildi: true, yedek: backupId, izin: r.leave });
            }
            if (name === 'export_excel') {
                const p = projectOf(args.projectId);
                if (!PLAN_TEMPLATE_IDS.includes(String(args.template || PLAN_TEMPLATE_ID))) return fail(`Yalnız "${PLAN_TEMPLATE_ID}" şablonu var.`);
                const day = typeof args.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.today) ? new Date(`${args.today}T00:00:00`) : now();
                const out = await writePocPlanExcel(p, base, day);
                const where = o.saveExport ? await o.saveExport(out.name, out.bytes) : null;
                return text({
                    proje: p.id, dosya: out.name, ...(where ? { indirme: where } : { not: 'Dışa aktarım klasörü yapılandırılmamış (PLANASISTAN_EXPORT_DIR); dosya yazılmadı.' }),
                    boyut_kb: Math.round(out.bytes.length / 1024), guncel_poc_skoru: `%${(out.poc * 100).toFixed(1)}`, bu_hafta: out.model.cur,
                    kapasite_asimi_150: out.over, sayfalar: ['Özet', 'İlerleme', 'Kapsam', 'Plan', 'Haftalık takvim', 'Test', 'Kişi yükü', 'Kontrol', 'PoC kalemleri', 'Görevler', 'Yük', 'Kaynaklar', 'RC takvimi'],
                });
            }
            if (name === 'restore_backup') {
                if (!o.backups) return fail(gate() || 'Yedek deposu yok.');
                const id = typeof args.backupId === 'string' ? args.backupId.trim() : '';
                if (!id) return text({ depo: o.backups.label, yedekler: await o.backups.list('backup:') });
                const data = await o.backups.get(id) as Record<string, unknown> | null;
                if (!data) return fail(`Yedek bulunamadı: ${id}`);
                const m = /^backup:(prj-[^:]+):/.exec(id);
                let after: WorkspaceData;
                let summary: Record<string, unknown>;
                let currentBackup: [string, unknown];
                if (m) {
                    const cur = base.projects.find(p => p.id === m[1]);
                    if (!cur) return fail(`Yedekteki proje (${m[1]}) çalışma alanında yok.`);
                    const restored = data as unknown as WorkspaceData['projects'][number];
                    if (restored.id !== cur.id || !Array.isArray(restored.tasks)) return fail('Yedek bu projenin verisi değil.');
                    after = { ...base, projects: base.projects.map(p => p.id === cur.id ? restored : p) };
                    summary = { proje: cur.id, guncel_surum: versions?.projects[cur.id], gorev: `${cur.tasks.length} → ${restored.tasks.length}` };
                    currentBackup = [`backup:${cur.id}:v${versions?.projects[cur.id] ?? 'x'}:${stamp(now())}:geri-yukleme-oncesi`, cur];
                    if (!dryRun && confirmed && !canEditProjectContent(s.ws, s.ctx.identity, cur.id)) return fail('Bu projeyi değiştirme yetkiniz yok.');
                } else if (/^backup:workspace-/.test(id)) {
                    const { projects: _p, ...core } = base;
                    after = { ...base, ...(data as Partial<WorkspaceData>), projects: base.projects };
                    summary = { cekirdek_surum: versions?.core, izin: `${(base.leaves || []).length} → ${((data as Partial<WorkspaceData>).leaves || []).length}`, tahsis: `${base.allocations.length} → ${((data as Partial<WorkspaceData>).allocations || []).length}` };
                    currentBackup = [`backup:workspace-${(base.cloudWorkspaceId || 'yerel').slice(0, 8)}:v${versions?.core ?? 'x'}:${stamp(now())}:geri-yukleme-oncesi`, core];
                } else return fail('Yedek kimliği "backup:prj-…" ya da "backup:workspace-…" ile başlamalı.');
                if (dryRun || !confirmed) return text({ dryRun: true, yedek: id, ...summary, durum: 'Geri yükleme onay gerektirir: kullanıcı açıkça onaylarsa dryRun:false ve confirm:true ile tekrar çağır.' });
                const block = gate();
                if (block) return fail(block);
                const err = await saveWith(after, currentBackup[0], currentBackup[1]);
                if (err) return err;
                return text({ yazildi: true, geri_yuklenen: id, onceki_hal_yedegi: currentBackup[0], ...summary });
            }
            return fail(`Bilinmeyen araç: ${name}`);
        } catch (e) {
            return fail((e as Error).message);
        }
    };

    return {
        name: 'planasistan',
        title: 'PlanAsistan',
        version: APP_VERSION,
        instructions: MCP_INSTRUCTIONS,
        log,
        listTools: async () => {
            let specs: ToolSpec[];
            let canApply = false;
            let jira: McpTool[] = [];
            let reports: McpTool[] = [];
            let plan: McpTool[] = PLAN_TOOL_SPECS.filter(t => PLAN_READ_TOOLS.has(t.name));
            try {
                const s = await buildSession();
                plan = PLAN_TOOL_SPECS.filter(t => PLAN_READ_TOOLS.has(t.name) || !s.writeBlock);
                specs = toolSpecsFor(s.ctx);
                reports = reportToolsFor(s.ctx, !s.reportBlock);
                canApply = !s.writeBlock || reports.some(t => REPORT_WRITE_TOOLS.has(t.name));
                if (o.jira) jira = [JIRA_WORKLOG_SPEC, JIRA_HISTORY_SPEC, ...(!s.writeBlock ? [JIRA_IMPORT_SPEC] : [])];
            } catch (e) {
                // Kaynak şu an okunamıyor: salt-okunur katalog sunulur, her çağrı nedeni döndürür
                log(`araç listesi kapsamsız sunuldu: ${(e as Error).message}`);
                specs = AI_TOOLS.filter(t => !t.writeOnly && !t.poolWrite && !t.requires).map(t => t.spec);
            }
            return [STATUS_SPEC, ...specs.map(toMcpTool), ...reports, ...jira, ...plan, ...(canApply ? [APPLY_SPEC] : [])];
        },
        callTool: async (name, rawArgs) => {
            if (PLAN_TOOL_NAMES.has(name)) return planTool(name, (rawArgs && typeof rawArgs === 'object' ? rawArgs : {}) as Record<string, unknown>);
            const schema = SCHEMAS.get(name);
            if (!schema) return fail(`Bilinmeyen araç: ${name}`);
            const checked = validateArgs(name, schema, rawArgs);
            if ('error' in checked) return fail(checked.error);
            const args = checked.args;
            if (name === STATUS_TOOL) return status();
            if (name === APPLY_TOOL) return apply(args);
            let s: Session;
            try {
                s = await buildSession();
            } catch (e) {
                return fail((e as Error).message);
            }
            if (name === JIRA_IMPORT_TOOL) return jiraImport(s, args);
            if (REPORT_WRITE_TOOLS.has(name) || name === REPORT_READ_TOOL || name === REPORT_DRAFT_TOOL) return reportTool(s, name, args);
            if (name === JIRA_HISTORY_TOOL) {
                if (!o.jira) return fail('Jira bağlantısı yapılandırılmamış.');
                const key = String(args.anahtar).toUpperCase();
                const projectKey = key.split('-')[0];
                if (!s.ctx.scoped.projects.some(p => p.jiraProjectKey?.toUpperCase() === projectKey || p.tasks.some(t => t.jiraId?.toUpperCase() === key)))
                    return fail('Bu Jira kaydı görünür bir projeye bağlı değil.');
                try {
                    const history = await fetchJiraHistory(o.jira.env, key, o.jira.fetchImpl);
                    const page = Math.max(1, Math.min(250, Number(args.sayfa) || 1));
                    return text({ anahtar: key, toplam: history.length, sayfa: page, gecmis: history.slice((page - 1) * 20, page * 20).map(({ authorEmail: _, ...entry }) => entry) });
                } catch (e) {
                    return fail((e as Error).message);
                }
            }
            if (name === JIRA_WORKLOG_TOOL) return jiraWorklog(s, args);
            if (WRITE_TOOLS.has(name) && s.writeBlock) return fail(s.writeBlock);
            const out = await executeTool({ name, arguments: args }, s.ctx);
            if (!out.ok) return text(out.content, true);
            if (s.ctx.proposals.length === 0) return text(out.content);
            // Öneri: uygulamadaki kart yerine kimliği olan bekleyen öneri
            const proposal = s.ctx.proposals[s.ctx.proposals.length - 1];
            const oneriId = remember({ kind: 'action', action: proposal.action, title: proposal.title, at: Date.now() });
            return text({ oneri_id: oneriId, ozet: proposal.title, ayrintilar: proposal.details, durum: MCP_PENDING_NOTE });
        },
    };
};
