import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { UserRole } from '../../types.js';
import { PlanAsistanMcpOptions } from './planasistan.js';
import { fileSource, supabaseSource, WorkspaceSource } from './source.js';
import { appSettingsBackupStore, BackupStore, dirBackupStore } from './planTools.js';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * MCP sunucusunun ayarları — MCP istemcisinin (Claude Desktop, Claude Code…)
 * yapılandırmasındaki ortam değişkenlerinden okunur. Tüm adlar PLANASISTAN_
 * önekiyle başlar; AI proxy'sinin değişkenleriyle karışmaz.
 * Ayrıntı: docs/MCP_KURULUM.md
 */

export type McpEnv = Record<string, string | undefined>;

export const MCP_ROLES: UserRole[] = ['mudur', 'pyb_sorumlu', 'pyb_destek', 'py', 'bolum_sorumlu', 'admin'];

const truthy = (v: string | undefined): boolean => ['1', 'true', 'evet', 'yes', 'on'].includes((v || '').trim().toLowerCase());

export interface McpConfigDeps {
    createSupabase?: (url: string, anonKey: string) => SupabaseClient;
}

const defaultSupabase = (url: string, anonKey: string): SupabaseClient =>
    createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false } });

export const readMcpConfig = (env: McpEnv, deps: McpConfigDeps = {}): PlanAsistanMcpOptions => {
    const v = (k: string) => env[k]?.trim() || undefined;
    const file = v('PLANASISTAN_WORKSPACE_FILE');
    const url = v('PLANASISTAN_SUPABASE_URL');
    const anonKey = v('PLANASISTAN_SUPABASE_ANON_KEY');
    const email = v('PLANASISTAN_EMAIL');
    const password = env.PLANASISTAN_PASSWORD || undefined; // parola kırpılmaz
    const roleRaw = v('PLANASISTAN_ROLE');

    // Jira: uygulama sunucusuyla aynı değişkenler (JIRA_*); kurum sertifikası AI_CA_CERTS'ten
    const jiraOk = !!v('JIRA_BASE_URL') && (!!v('JIRA_TOKEN') || (!!v('JIRA_EMAIL') && !!v('JIRA_API_TOKEN')));
    const jiraEnv = Object.fromEntries(Object.entries(env).filter(([k]) => k.startsWith('JIRA_') || k === 'AI_CA_CERTS'));
    const base = {
        person: v('PLANASISTAN_PERSON'),
        project: v('PLANASISTAN_PROJECT'),
        allowWrite: truthy(env.PLANASISTAN_MCP_WRITE),
        ...(jiraOk ? { jira: { env: jiraEnv } } : {}),
    };
    const failWith = (setupError: string): PlanAsistanMcpOptions => ({ ...base, source: null, setupError });

    let role: UserRole | undefined;
    if (roleRaw) {
        if (!MCP_ROLES.includes(roleRaw as UserRole)) return failWith(`PLANASISTAN_ROLE geçersiz: "${roleRaw}". Geçerli değerler: ${MCP_ROLES.join(', ')}.`);
        role = roleRaw as UserRole;
    }

    if (file && url) return failWith('Hem PLANASISTAN_WORKSPACE_FILE hem PLANASISTAN_SUPABASE_URL verilmiş; veri kaynağı olarak yalnız birini seçin.');

    let source: WorkspaceSource | null = null;
    if (file) {
        source = fileSource(file, undefined, { writable: truthy(env.PLANASISTAN_FILE_WRITE) });
    } else if (url) {
        const missing = [
            !anonKey && 'PLANASISTAN_SUPABASE_ANON_KEY',
            !email && 'PLANASISTAN_EMAIL',
            !password && 'PLANASISTAN_PASSWORD',
        ].filter(Boolean);
        if (missing.length) return failWith(`Supabase bağlantısı için eksik ayar: ${missing.join(', ')}.`);
        try {
            const client = (deps.createSupabase || defaultSupabase)(url, anonKey!);
            source = supabaseSource({ url, email: email!, password: password!, workspaceId: v('PLANASISTAN_WORKSPACE_ID') }, client);
        } catch (e) {
            return failWith(`Supabase istemcisi kurulamadı (${url}): ${(e as Error).message}`);
        }
    }

    // Plan araçları: yazmadan önce yedek (servis anahtarıyla app_settings, yoksa yerel klasör) ve Excel çıktısı
    let backups: BackupStore | undefined;
    const serviceKey = v('PLANASISTAN_SUPABASE_SERVICE_KEY');
    try {
        if (url && serviceKey) backups = appSettingsBackupStore((deps.createSupabase || defaultSupabase)(url, serviceKey));
        else backups = dirBackupStore(v('PLANASISTAN_BACKUP_DIR') || (file ? join(dirname(file), 'planasistan-yedekler') : join(homedir(), '.planasistan', 'yedekler')), { mkdir, writeFile, readFile, readdir }, join);
    } catch { backups = undefined; }
    const exportDir = v('PLANASISTAN_EXPORT_DIR') || join(tmpdir(), 'planasistan');
    const saveExport = async (name: string, bytes: Uint8Array) => {
        await mkdir(exportDir, { recursive: true });
        const path = join(exportDir, name);
        await writeFile(path, bytes);
        return pathToFileURL(path).href;
    };

    return { ...base, role, source, backups, saveExport };
};
