import type { AiPolicy, RolePermissions, UserRole } from '../../types.js';
import { aiPolicyOf } from '../../utils/ai/policy.js';
import { migrateRolePermissions, permissionsFor, ROLE_ORDER } from '../../utils/permissions.js';
import { integrationWorkspaceId, supabaseAuthConfig } from '../integrations/access.js';
import { bearer } from './auth.js';
import type { Env } from './config.js';

type AiWorkspacePolicy =
    | { ok: true; chat: boolean; embedding: boolean }
    | { ok: false; status: 403 | 503; message: string };

export const readWorkspaceAiPolicy = async (request: Request, env: Env, send: typeof fetch): Promise<AiWorkspacePolicy> => {
    const workspace = integrationWorkspaceId(env);
    const { supabaseUrl, supabaseAnonKey } = supabaseAuthConfig(env);
    const token = bearer(request);
    const unavailable = { ok: false, status: 503, message: 'Çalışma alanının AI politikası doğrulanamadı.' } as const;
    if (!workspace || !supabaseUrl || !supabaseAnonKey || !token) return unavailable;
    try {
        const res = await send(`${supabaseUrl}/rest/v1/rpc/read_planasistan_ai_policy`, {
            method: 'POST', redirect: 'error', cache: 'no-store',
            headers: { apikey: supabaseAnonKey, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            body: JSON.stringify({ p_workspace: workspace }),
        });
        if (!res.ok) return unavailable;
        const data = await res.json() as { role?: UserRole; aiPolicy?: AiPolicy; rolePermissions?: RolePermissions; rolePermissionsRev?: number } | null;
        if (!data?.role || !ROLE_ORDER.includes(data.role)) return unavailable;
        const overrides = migrateRolePermissions(data.rolePermissions, data.rolePermissionsRev);
        const policy = aiPolicyOf(data);
        if (!policy.enabled || !permissionsFor(data.role, overrides).has('ai.use')) {
            return { ok: false, status: 403, message: 'Çalışma alanı politikası AI kullanımına izin vermiyor.' };
        }
        // Serbest metin alan ortak üretim ucu, istemcinin kullanım amacını güvenilir biçimde ayıramaz.
        return { ok: true, chat: policy.chat && policy.embedded, embedding: policy.chat };
    } catch {
        return unavailable;
    }
};
