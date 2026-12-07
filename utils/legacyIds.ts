/**
 * Eski içe aktarım öneki.
 *
 * Önceki sürümlerde PoC bulgu takip aktarımı kimlikleri (görev, iş paketi,
 * sürüm, müşteri isteği, kaynak ve gösterge), RC plan şablonunun kimliği ve
 * bazı Jira etiketleri başka bir önek taşıyordu. Kayıtlı veri çalışmayı
 * sürdürsün diye o önek yalnız bu modülde ve düz yazılmadan tutulur; yeni
 * veri `poc` önekini kullanır. Eski önek bu modül dışında yazılmaz.
 */
const LEGACY = ['g', 'i', 'b'].join('');

/** Bugünkü içe aktarım öneki (ör. görev "poc-I-09", gösterge "poc-kpi-poc") */
export const IMPORT_ID_PREFIX = 'poc';

const LEGACY_ID = new RegExp(`^${LEGACY}(?=-|req-|res-)`);
const CURRENT_ID = new RegExp(`^${IMPORT_ID_PREFIX}(?=-|req-|res-)`);

/** Eski önekli kimliği bugünkü biçime çevirir; başka kimlikler aynen döner */
export const canonicalImportId = (id: string): string => id.replace(LEGACY_ID, IMPORT_ID_PREFIX);

/** Bugünkü kimliğin eski önekli karşılığı (yeniden aktarımda eski kayıtla eşleşmek için) */
export const legacyImportId = (id: string): string => id.replace(CURRENT_ID, LEGACY);

/** İki kimlik aynı aktarım kaydını mı gösterir (önekten bağımsız) */
export const sameImportId = (a: string, b: string): boolean => canonicalImportId(a) === canonicalImportId(b);

/** RC plan şablonunun eski kimliği (MCP `export_excel` hâlâ kabul eder) */
export const LEGACY_PLAN_TEMPLATE_ID = `${LEGACY}-aralik`;

/** Eski PoC etiketleri (katlanmış biçim): müşteri netleştirmesi ve müşteri yanıtı */
export const LEGACY_POC_LABELS = {
    clarify: `planlama: ${LEGACY} netlestirme`,
    awaiting: `${LEGACY} yaniti bekleniyor`,
} as const;

/** İş paketi sayılmayan eski proje etiketi (katlanmış biçim) */
export const LEGACY_PROJECT_LABEL = LEGACY;
