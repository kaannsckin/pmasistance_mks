import type { Project } from '../../types.js';
import { authorize, bearer, type AuthConfig } from '../ai/auth.js';
import type { Env } from '../ai/config.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JIRA_PROJECT = /^[A-Z][A-Z0-9_]{1,19}$/;

export const integrationWorkspaceId = (env: Env): string | undefined => {
    const id = env.PLANASISTAN_INTEGRATION_WORKSPACE_ID?.trim();
    return id && UUID.test(id) ? id.toLowerCase() : undefined;
};

export const supabaseAuthConfig = (env: Env): AuthConfig => ({
    authMode: 'supabase',
    supabaseUrl: env.SUPABASE_URL?.trim().replace(/\/+$/, ''),
    supabaseAnonKey: env.SUPABASE_ANON_KEY?.trim(),
});

type WorkspaceMember = { role: string; person_id: string | null; project_ids: string[] | null; access_admin: boolean };
type AccountJiraAccess = { read?: unknown; write?: unknown };
const jiraKeys = (value: unknown): string[] => Array.isArray(value)
    ? value.flatMap(key => typeof key === 'string' && JIRA_PROJECT.test(key.trim().toUpperCase()) ? [key.trim().toUpperCase()] : [])
    : [];

export const parseJiraAccountAccess = (value: string): Record<string, AccountJiraAccess> | undefined => {
    try {
        const input = JSON.parse(value);
        if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
        for (const [id, grant] of Object.entries(input as Record<string, AccountJiraAccess>)) {
            if (!UUID.test(id) || !grant || typeof grant !== 'object' || Array.isArray(grant)) return undefined;
            for (const keys of [grant.read, grant.write]) {
                if (keys !== undefined && (!Array.isArray(keys) || jiraKeys(keys).length !== keys.length)) return undefined;
            }
        }
        return input;
    } catch { return undefined; }
};
type IntegrationAccess =
    | { ok: true; member: WorkspaceMember; readKeys: Set<string> | null; writeKeys: Set<string> }
    | { ok: false; status: number; error: string };

/** Bağlantı ayarları sunucuya aittir ve tek çalışma alanına bağlıdır. Üyelik ve proje kapsamı oturumla okunur. */
export const integrationAccess = async (
    request: Request, env: Env, userId: string, send: typeof fetch, jira: boolean,
): Promise<IntegrationAccess> => {
    const workspace = integrationWorkspaceId(env);
    const { supabaseUrl, supabaseAnonKey } = supabaseAuthConfig(env);
    if (!workspace || !supabaseUrl || !supabaseAnonKey) {
        return { ok: false, status: 503, error: 'Entegrasyon çalışma alanı sunucuda yapılandırılmalı.' };
    }
    const token = bearer(request);
    if (!token) return { ok: false, status: 401, error: 'Oturum açmanız gerekiyor.' };
    const headers = { apikey: supabaseAnonKey, authorization: `Bearer ${token}` };
    const read = async (table: string, fields: Record<string, string>): Promise<unknown> => {
        const query = new URLSearchParams({ workspace_id: `eq.${workspace}`, ...fields });
        const response = await send(`${supabaseUrl}/rest/v1/${table}?${query}`, { headers });
        if (!response.ok) throw new Error('Yetki sorgusu başarısız.');
        return response.json();
    };
    try {
        const members = await read('workspace_members', {
            select: 'role,person_id,project_ids,access_admin', user_id: `eq.${userId}`, limit: '1',
        }) as WorkspaceMember[];
        const member = Array.isArray(members) ? members[0] : undefined;
        if (!member || (member.project_ids !== null && !Array.isArray(member.project_ids))) {
            return { ok: false, status: 403, error: 'Bu entegrasyonun çalışma alanına erişiminiz yok.' };
        }
        const readKeys = member.project_ids === null ? null : new Set<string>();
        const writeKeys = new Set<string>();
        const grants = parseJiraAccountAccess(env.JIRA_ACCOUNT_ACCESS || '{}');
        const grant = grants && Object.hasOwn(grants, userId) ? grants[userId] : undefined;
        const allowedRead = new Set(jiraKeys(grant?.read));
        const allowedWrite = new Set(jiraKeys(grant?.write));
        const canWrite = member.role === 'py' && !!member.person_id && allowedWrite.size > 0;
        if (jira && ((readKeys !== null && (allowedRead.size || allowedWrite.size)) || canWrite)) {
            const rows = await read('workspace_projects', { select: 'project_id,data' }) as { project_id: string; data: Project }[];
            for (const { project_id, data } of rows) {
                if (member.project_ids !== null && !member.project_ids.includes(project_id)) continue;
                const keys = [data.jiraProjectKey, data.jiraSync?.projectKey];
                // Eski projelerde anahtar yalnızca içe aktarılmış Jira kayıtlarında bulunabilir.
                if (!keys.some(Boolean)) keys.push(...new Set((data.tasks || []).map(t => t.jiraId?.split('-')[0])));
                for (const raw of keys) {
                    const key = raw?.trim().toUpperCase() || '';
                    if (!JIRA_PROJECT.test(key)) continue;
                    if (allowedRead.has(key) || allowedWrite.has(key)) readKeys?.add(key);
                    if (canWrite && data.pmPersonId === member.person_id && allowedWrite.has(key)) writeKeys.add(key);
                }
            }
        }
        return { ok: true, member, readKeys, writeKeys };
    } catch {
        return { ok: false, status: 503, error: 'Çalışma alanı yetkisi doğrulanamadı.' };
    }
};

export const integrationAdminAccess = async (request: Request, env: Env, send: typeof fetch): Promise<IntegrationAccess> => {
    const identity = await authorize(request, supabaseAuthConfig(env), send);
    if (identity.ok === false) return { ok: false, status: identity.status, error: identity.message };
    if (!identity.userId) return { ok: false, status: 401, error: 'Oturum açmanız gerekiyor.' };
    const access = await integrationAccess(request, env, identity.userId, send, false);
    if (access.ok && (access.member.access_admin !== true || access.member.project_ids !== null)) {
        return { ok: false, status: 403, error: 'Bu işlem çalışma alanı erişim yöneticisine açıktır.' };
    }
    return access;
};
