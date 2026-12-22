import type { SupabaseClient } from '@supabase/supabase-js';
import { GECMIS_GUN } from '../../agent-panel/supabase/functions/_shared/core/esitleme.ts';
import { EN_COK_DENEME } from '../../agent-panel/supabase/functions/_shared/core/inboxIsle.ts';
import type { ProjectProfile, Runtime } from '../../agent-panel/supabase/functions/_shared/core/profil.ts';
import { authErrorMessage } from './auth';

/**
 * Kaynaklar ve ayarlar ekranının verisi: projeler, GitHub kaynakları, ajanlar ve kaynak sağlığı. İstekler yalnız
 * doğrulanmış (aal2) oturumla, ekran kabuğu açıldıktan sonra yapılır; yetkiyi satır kuralları uygular (yazma sahibin).
 */

export type SettingsClient = Pick<SupabaseClient, 'from' | 'auth'>;

export interface ProjectRow {
    id: string;
    slug: string;
    name: string;
    profile: unknown;
    notes: string;
    updated_at: string;
}

export interface SourceRow {
    id: string;
    project_id: string;
    kind: string;
    config: Record<string, unknown>;
    enabled: boolean;
    last_event_at: string | null;
    last_error: string | null;
    last_synced_at: string | null;
    sync_finished_at: string | null;
    sync_state: { bekle?: string | null } | null;
    sync_seq: number;
    sync_error: string | null;
    updated_at: string;
}

export interface AgentRow {
    id: string;
    /** Boşsa ajan bütün projelerindir */
    project_id: string | null;
    name: string;
    runtime: Runtime;
    model: string | null;
    role: string | null;
    active: boolean;
    updated_at: string;
}

export interface InboxCounts {
    waiting: number;
    failed: number;
}

export interface PanelSettings {
    canEdit: boolean;
    projects: ProjectRow[];
    sources: SourceRow[];
    agents: AgentRow[];
    /** Kaynak → işlenmeyi bekleyen ve denemesi tükenen olaylar (yalnız sahip görür) */
    inbox: Record<string, InboxCounts>;
}

export const RUNTIME_LABELS: Record<Runtime, string> = {
    claude_code: 'Claude Code', codex: 'Codex', codex_cloud: 'Codex (bulut)', copilot: 'GitHub Copilot', cursor: 'Cursor',
    gemini: 'Gemini CLI', jules: 'Jules', antigravity: 'Antigravity', managed_agents: 'Managed Agents', unknown: 'Bilinmiyor',
};

/** İletisi olduğu gibi gösterilir. */
export class SettingsError extends Error {}

const CODES: Record<string, string> = {
    '23505': 'Bu ad zaten kullanılıyor.',
    '23514': 'Bir alan izin verilen sınırın dışında.',
    '42501': 'Bu işlem için yetkiniz yok.',
};
export const settingsErrorMessage = (error: unknown): string => {
    if (error instanceof SettingsError) return error.message;
    const code = (error as { code?: unknown } | null)?.code;
    return (typeof code === 'string' && CODES[code]) || authErrorMessage(error);
};

const rows = <T>({ data, error }: { data: unknown; error: unknown }): T[] => {
    if (error) throw error;
    return (data ?? []) as T[];
};

export const loadSettings = async (client: SettingsClient, workspaceId: string): Promise<PanelSettings> => {
    const { data: { session } } = await client.auth.getSession();
    const [members, projects, sources, agents] = await Promise.all([
        client.from('members').select('role').eq('workspace_id', workspaceId).eq('user_id', session?.user.id ?? ''),
        client.from('projects').select('*').eq('workspace_id', workspaceId).order('name'),
        client.from('sources').select('*').eq('workspace_id', workspaceId).order('created_at'),
        client.from('agents').select('*').eq('workspace_id', workspaceId).order('name'),
    ]);
    const canEdit = rows<{ role: string }>(members)[0]?.role === 'owner';
    const sourceRows = rows<SourceRow>(sources);
    const count = async (sourceId: string, failed: boolean): Promise<number> => {
        const query = client.from('inbox').select('id', { count: 'exact', head: true }).eq('source_id', sourceId).is('processed_at', null);
        const { count: n, error } = await (failed ? query.gte('attempts', EN_COK_DENEME) : query.lt('attempts', EN_COK_DENEME));
        if (error) throw error;
        return n ?? 0;
    };
    const inbox = canEdit ? await Promise.all(sourceRows.map(async s => {
        const [waiting, failed] = await Promise.all([count(s.id, false), count(s.id, true)]);
        return [s.id, { waiting, failed }] as const;
    })) : [];
    return { canEdit, projects: rows(projects), sources: sourceRows, agents: rows(agents), inbox: Object.fromEntries(inbox) };
};

// ── Yazma ───────────────────────────────────────────────────────────────────

const TR: Record<string, string> = { ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c' };

/** Proje adından kısa ad (`projects.slug`). */
export const slugOf = (name: string): string =>
    name.toLocaleLowerCase('tr').replace(/[ığüşöç]/g, c => TR[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').slice(0, 64).replace(/^-+|-+$/g, '') || 'proje';

/** Kaydı yazar. `base` açıldığı andaki kayıttır: arada başka yerde değiştiyse üzerine yazılmaz. */
const write = async (
    client: SettingsClient, table: 'projects' | 'agents', workspaceId: string, base: { id: string; updated_at: string } | null,
    values: Record<string, unknown>,
): Promise<void> => {
    if (!base) {
        const { error } = await client.from(table).insert({ ...values, workspace_id: workspaceId });
        if (error) throw error;
        return;
    }
    const saved = rows(await client.from(table).update(values).eq('id', base.id).eq('updated_at', base.updated_at).select('id'));
    if (!saved.length) throw new SettingsError('Kayıt bu arada başka bir yerde değişti ya da silindi. Kapatıp yeniden açın; yazdıklarınızı önce kopyalayın.');
};

export const saveProject = (
    client: SettingsClient, workspaceId: string, base: ProjectRow | null, values: { name: string; notes: string; profile: ProjectProfile },
): Promise<void> => write(client, 'projects', workspaceId, base, {
    name: values.name.trim(), notes: values.notes, profile: values.profile, ...(base ? {} : { slug: slugOf(values.name) }),
});

export const saveAgent = (
    client: SettingsClient, workspaceId: string, base: AgentRow | null, values: Omit<AgentRow, 'id' | 'updated_at'>,
): Promise<void> => write(client, 'agents', workspaceId, base, {
    ...values, name: values.name.trim(), model: values.model?.trim() || null, role: values.role?.trim() || null,
});

export const connectGithub = async (client: SettingsClient, workspaceId: string, projectId: string): Promise<void> => {
    const { error } = await client.from('sources').insert({ workspace_id: workspaceId, project_id: projectId, kind: 'github' });
    if (error) throw error;
};

const updateSource = async (client: SettingsClient, source: SourceRow, values: Partial<SourceRow>): Promise<void> => {
    if (!rows(await client.from('sources').update(values).eq('id', source.id).select('id')).length) throw new SettingsError('Kaynak bulunamadı ya da yetkiniz yok.');
};

export const setSourceEnabled = (client: SettingsClient, source: SourceRow, enabled: boolean): Promise<void> => updateSource(client, source, { enabled });

/** Son eşitlemeden bu yana değişenleri şimdi okutur (gece beklenmez). */
export const requestSync = (client: SettingsClient, source: SourceRow): Promise<void> => updateSource(client, source, { sync_finished_at: null });

export const historyDays = (source: SourceRow): number => {
    const days = source.config.historyDays;
    return typeof days === 'number' ? days : GECMIS_GUN;
};

/** 1–3650 arası tam gün; değilse `null`. */
export const parseHistoryDays = (raw: string): number | null => {
    const days = /^\d{1,4}$/.test(raw.trim()) ? Number(raw) : 0;
    return days >= 1 && days <= 3650 ? days : null;
};

/** Geçmiş süresini değiştirir; geçmiş baştan okunur (değişmeyen kayıt ikinci kez yazılmaz). */
export const setHistoryDays = (client: SettingsClient, source: SourceRow, days: number): Promise<void> => updateSource(client, source, {
    config: { ...source.config, historyDays: days }, last_synced_at: null, sync_finished_at: null, sync_state: null, sync_seq: source.sync_seq + 1,
});

// ── Kaynak sağlığı ──────────────────────────────────────────────────────────

export type HealthTone = 'ok' | 'warn' | 'bad' | 'hold';
export interface SourceHealth {
    tone: HealthTone;
    label: string;
    /** Ne yapılacağı ya da sorunun kendisi */
    details: string[];
    /** Eşitleme sürüyor ya da başlaması bekleniyor: ekran kendini yeniler */
    pending: boolean;
}

const MINUTE = 60_000;
/** Zamanlayıcı dakikada bir bakar; bu kadar süre hiç ilerleme yoksa kurulum eksiktir. */
const STALLED = 15 * MINUTE;
/** Gece eşitlemesi günde birdir; iki saat pay. */
const LATE = 26 * 60 * MINUTE;

export const sourceHealth = (source: SourceRow, inbox: InboxCounts | undefined, now: number = Date.now()): SourceHealth => {
    if (!source.enabled) return { tone: 'hold', label: 'Kapalı', details: ['Olay alınmaz ve eşitlenmez.'], pending: false };
    const errors = [source.last_error, source.sync_error].flatMap(e => e?.split('\n') ?? []).filter(Boolean);
    const pending = source.sync_finished_at === null;
    const resume = Date.parse(source.sync_state?.bekle ?? '');
    const waiting = pending && resume > now;
    // sync_state her adımda yazılır, updated_at ilerlemeyi gösterir
    const stalled = pending && !waiting && now - Date.parse(source.updated_at) > STALLED;
    const late = !pending && now - Date.parse(source.sync_finished_at!) > LATE;
    if (inbox?.failed) errors.push(`${inbox.failed} olay beş denemede işlenemedi.`);
    if (stalled || late) {
        errors.push(stalled ? 'Eşitleme ilerlemiyor: github-sync dağıtımını ve zamanlayıcının adresini denetleyin (kurulum belgesi, 5. adım).'
            : 'Son gece eşitlemesi çalışmadı: zamanlayıcıyı denetleyin (kurulum belgesi, 5. adım).');
    }
    const progress = waiting ? 'Eşitleme GitHub sınırını bekliyor' : source.sync_state ? 'Eşitleniyor' : 'Eşitleme bekleniyor';
    if (source.last_error || source.sync_error) return { tone: 'bad', label: 'Sorun var', details: errors, pending };
    if (errors.length) return { tone: 'warn', label: stalled ? 'Eşitleme ilerlemiyor' : late ? 'Eşitleme gecikti' : 'İşlenemeyen olay var', details: errors, pending };
    if (pending) return { tone: 'hold', label: progress, details: [], pending };
    return { tone: 'ok', label: 'Sağlıklı', details: [], pending };
};
