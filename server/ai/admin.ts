import { clientIp, safeEqual } from './auth.js';
import { Env, readAiConfig } from './config.js';
import { buildEmbedRequest, parseEmbedResponse, readEmbeddingConfig } from './embeddings.js';
import { upstreamErrorMessage } from './errors.js';
import { buildUpstreamRequest, extractUpstreamError, parseUpstreamEvents } from './providers.js';
import { createRateLimiter } from './rateLimit.js';
import { GEMINI_BASE_URL, geminiKeyAlias, listGeminiModels, pickGeminiChatModel } from './gemini.js';
import { EDITABLE_KEYS, EditableKey, effectiveEnv, loadSettings, prepareEnv, resolveSettingsStore, saveSettings, SECRET_KEYS, secretHint } from './settingsStore.js';
import { parseSSE } from './sse.js';
import { applyIntegrationDraft, envIntegrationValues, IntegrationValues, loadIntegrationSettings, maskIntegration, resolveIntegrationStore, saveIntegrationSettings, validateIntegration } from '../integrations/settings.js';
import { fetchJiraMeta, integrationStatus, managedJiraEndpointProblem } from '../integrations/handler.js';
import { integrationAdminAccess } from '../integrations/access.js';
import { AI_UPSTREAM_DENIED, aiUpstreamAllowed } from './upstreamPolicy.js';
import { corporatePreset, normalizeProviderName } from './corporatePreset.js';
import { describeNetworkError, upstreamFetch } from './tls.js';

/**
 * POST …/admin — yönetici panelinden AI bağlantısı (yalnız sunucu):
 *   get   → panel ve ortam değişkeni değerleri (anahtarlar yalnız son 4 haneyle), etkin durum
 *   save  → panel ayarlarını doğrulayıp şifreli kaydeder
 *   clear → panel ayarlarını siler (ortam değişkenlerine dönülür)
 *   test  → kaydetmeden (taslak) ya da mevcut ayarla kısa bir istek ve embedding denemesi
 * Yetki: AI_ADMIN_TOKEN (x-admin-token başlığı); tanımlı değilse yalnız yerel geliştirmede açık.
 */

export interface AdminOptions {
    isDev?: boolean;
    fetchImpl?: typeof fetch;
    now?: () => number;
}

const limiter = createRateLimiter(30);
const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

type Draft = Partial<Record<EditableKey, string>>;

/** İstekteki taslak: gizli alan verilmediyse panelde kayıtlı olan kalır; boş metin silmek demektir */
const applyDraft = (stored: Draft, raw: unknown): Draft => {
    const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const out: Draft = {};
    for (const k of EDITABLE_KEYS) {
        if (SECRET_KEYS.includes(k)) {
            if (typeof v[k] === 'string') { if (clean(v[k])) out[k] = clean(v[k]); }
            else if (stored[k]) out[k] = stored[k];
        } else if (clean(v[k])) out[k] = clean(v[k]);
    }
    return out;
};

/** Sağlayıcı ayarlarının denetimi (erişim koruması ayrı denetlenir) */
const check = (env: Env) => {
    const probe = { ...env, AI_AUTH_MODE: 'none' };
    const chat = readAiConfig(probe, { isDev: true });
    const emb = readEmbeddingConfig(probe);
    return { chat, emb };
};

const originOf = (value: string | undefined): string | undefined => {
    try {
        const url = new URL(value || '');
        return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.origin : undefined;
    } catch { return undefined; }
};

const endpoints = (env: Env) => {
    const { chat, emb } = check(geminiKeyAlias({
        ...env, AI_MODEL: 'probe', PLANASISTAN_INTEGRATION_WORKSPACE_ID: undefined, AI_ALLOWED_UPSTREAM_ORIGINS: undefined,
        ...(env.AI_EMBEDDING_MODEL === 'auto' ? { AI_EMBEDDING_MODEL: 'probe' } : {}),
    }));
    return [chat.config, emb.config].flatMap(config => config ? [{ key: config.apiKey, origin: originOf(config.baseUrl) }] : []);
};

/**
 * Sunucuda kayıtlı bir anahtar ilk tanımlandığı uç dışında yeniden kullanılmaz.
 * Önceki durumlar ayrı ayrı verilir (ortam değişkenleri, panel ayarı): panelde
 * kayıtlı bir anahtar ortamdaki anahtarı gizlese de ortamdaki anahtar kendi
 * adresine bağlı kalır.
 */
const reusesKeyAtNewOrigin = (previous: Env[], next: Env) => {
    const active = previous.flatMap(endpoints);
    return endpoints(next).some(candidate => active.some(current => current.key === candidate.key)
        && !active.some(current => current.key === candidate.key && current.origin && current.origin === candidate.origin));
};

const reuseProblem = 'Sağlayıcı adresi değişince yeni adrese ait farklı bir API anahtarı girin.';

const currentProvider = <T extends Record<string, string | undefined>>(values: T, env: Env): T =>
    values.AI_PROVIDER ? { ...values, AI_PROVIDER: normalizeProviderName(values.AI_PROVIDER, env) } : values;

const masked = (values: Draft) => Object.fromEntries(EDITABLE_KEYS.flatMap(k => {
    const v = values[k];
    if (!v) return [];
    return [[k, SECRET_KEYS.includes(k) ? secretHint(v)! : v]];
})) as Draft;

const envValues = (env: Env): Draft => Object.fromEntries(EDITABLE_KEYS.flatMap(k => (clean(env[k]) ? [[k, clean(env[k])]] : []))) as Draft;

const TEST_TIMEOUT_MS = 30_000;

/** Sağlayıcı hata metnini panel diline çevirir (ortam değişkeni adları yerine alan adları) */
const forPanel = (msg: string) => msg
    .replace(/sunucudaki AI_EMBEDDING_API_KEY'i/g, 'embedding API anahtarını').replace(/sunucudaki AI_API_KEY'i/g, 'API anahtarını')
    .replace(/AI_EMBEDDING_MODEL \/ AI_BASE_URL/g, 'embedding model adını ve adresini').replace(/AI_MODEL \/ AI_BASE_URL/g, 'model adını ve adresi (base URL)');

/** Kısa bir sohbet isteği: yanıt süresi ve ilk sözcükler */
const testChat = async (env: Env, fetchImpl?: typeof fetch) => {
    const { chat } = check(env);
    if (!chat.config) return { ok: false, error: chat.problem || 'Yapılandırma eksik.' };
    // Düşünen modeller (ör. Gemini Flash) kısa yanıttan önce akıl yürütme token'ı harcar
    const config = { ...chat.config, maxOutputTokens: Math.min(chat.config.maxOutputTokens, 1024) };
    const up = buildUpstreamRequest(config, { system: 'Kısa yanıt ver.', messages: [{ role: 'user', content: 'Bağlantı testi: yalnızca "tamam" yaz.' }] });
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), Math.min(config.timeoutMs, TEST_TIMEOUT_MS));
    const t0 = Date.now();
    try {
        let res: Response;
        try {
            res = await (fetchImpl || upstreamFetch(up.url, env))(up.url, { method: 'POST', headers: up.headers, body: up.body, signal: abort.signal, redirect: 'error' });
        } catch (e) {
            return { ok: false, error: abort.signal.aborted ? 'Sağlayıcı zamanında yanıt vermedi.' : `Sağlayıcıya ulaşılamadı: ${describeNetworkError(e)}. Adresi (AI_BASE_URL) ve ağ erişimini kontrol edin.` };
        }
        if (!res.ok || !res.body) return { ok: false, status: res.status, error: forPanel(upstreamErrorMessage(res.status, extractUpstreamError(await res.text().catch(() => '')))) };
        let reply = '';
        for await (const ev of parseUpstreamEvents(config, parseSSE(res.body))) {
            if (ev.type === 'delta') reply += ev.text;
            else if (ev.type === 'error') return { ok: false, error: ev.message };
            else if (ev.type === 'done') break;
            if (reply.length > 400) break;
        }
        return { ok: true, latencyMs: Date.now() - t0, reply: reply.trim().slice(0, 160), provider: config.provider, model: config.model };
    } catch (e) {
        return { ok: false, error: abort.signal.aborted ? 'Yanıt zaman aşımına uğradı.' : (e as Error).message || 'Yanıt okunamadı.' };
    } finally {
        clearTimeout(timer);
    }
};

/** Embedding modeli tanımlıysa tek metinle deneme */
const testEmbed = async (env: Env, fetchImpl?: typeof fetch) => {
    const { emb } = check(env);
    if (!emb.config) return emb.problem ? { ok: false, error: emb.problem } : null;
    const up = buildEmbedRequest(emb.config, { texts: ['bağlantı testi'], kind: 'query' });
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TEST_TIMEOUT_MS);
    const t0 = Date.now();
    try {
        const res = await (fetchImpl || upstreamFetch(up.url, env))(up.url, { method: 'POST', headers: up.headers, body: up.body, signal: abort.signal, redirect: 'error' });
        const text = await res.text().catch(() => '');
        if (!res.ok) return { ok: false, status: res.status, error: forPanel(upstreamErrorMessage(res.status, extractUpstreamError(text)).replace('AI_API_KEY', 'AI_EMBEDDING_API_KEY').replace('AI_MODEL', 'AI_EMBEDDING_MODEL')) };
        const [vec] = parseEmbedResponse(emb.config, JSON.parse(text), 1);
        return { ok: true, latencyMs: Date.now() - t0, dimensions: vec?.length || 0, model: emb.config.model };
    } catch (e) {
        return { ok: false, error: abort.signal.aborted ? 'Embedding sağlayıcısı zamanında yanıt vermedi.' : `Embedding denemesi başarısız: ${describeNetworkError(e)}.` };
    } finally {
        clearTimeout(timer);
    }
};

export const handleAiAdmin = async (request: Request, env: Env, opts: AdminOptions, cors: Record<string, string>): Promise<Response> => {
    if (request.method !== 'POST') return json(405, { error: 'Yalnızca POST.', code: 'bad_request' }, cors);
    const adminToken = clean(env.AI_ADMIN_TOKEN);
    const workspaceBound = !!clean(env.PLANASISTAN_INTEGRATION_WORKSPACE_ID);
    if (!workspaceBound && !adminToken && !opts.isDev) {
        return json(503, { error: 'Panelden AI yapılandırması kapalı: sunucuda AI_ADMIN_TOKEN tanımlanmalı.', code: 'config' }, cors);
    }
    const wait = limiter.hit(`admin:${clientIp(request)}`);
    if (wait > 0) return json(429, { error: `Çok fazla deneme; ${wait} sn sonra tekrar deneyin.`, code: 'rate_limited' }, { ...cors, 'retry-after': String(wait) });
    if (workspaceBound) {
        const access = await integrationAdminAccess(request, env, opts.fetchImpl || fetch);
        if (access.ok === false) return json(access.status, { error: access.error, code: 'auth' }, cors);
    } else if (adminToken && !safeEqual(request.headers.get('x-admin-token') || '', adminToken)) {
        return json(401, { error: 'Yönetici anahtarı hatalı.', code: 'auth' }, cors);
    }

    let body: Record<string, unknown>;
    try { body = await request.json() as Record<string, unknown>; } catch { return json(400, { error: 'İstek gövdesi JSON değil.', code: 'bad_request' }, cors); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return json(400, { error: 'İstek gövdesi bir JSON nesnesi olmalı.', code: 'bad_request' }, cors);
    }
    const action = body.action;
    if (typeof action === 'string' && action.startsWith('integrations-')) return handleIntegrationAdmin(action, body, env, opts, cors);
    const { store, problem: storeProblem } = resolveSettingsStore(env, opts);
    let stored: Draft = {};
    let updatedAt: string | undefined;
    if (store) {
        try { ({ values: stored, updatedAt } = await loadSettings(store)); } catch (e) {
            return json(502, { error: (e as Error).message, code: 'upstream' }, cors);
        }
    }

    if (action === 'get') {
        const eff = await effectiveEnv(env, opts);
        const { chat, emb } = check(eff.env);
        return json(200, {
            store: { available: !!store, kind: store?.backend.kind, problem: storeProblem },
            source: eff.source,
            updatedAt,
            // Eski sürümlerin kaydettiği sağlayıcı adı formda güncel adıyla görünür
            panel: masked(currentProvider(stored, env)),
            env: masked(currentProvider(envValues(env), env)),
            corporateDefault: !!corporatePreset(env)?.aiBaseUrl,
            effective: {
                configured: !!chat.config, provider: chat.provider, model: chat.model, baseUrl: chat.config?.baseUrl,
                problem: eff.problem && !chat.config ? eff.problem : chat.problem,
                embeddingModel: emb.config?.model, embeddingProblem: emb.problem,
                // Gemini'de anahtardan otomatik seçilenler
                auto: eff.auto,
            },
        }, cors);
    }

    if (action === 'test') {
        // Taslak verildiyse kaydetmeden onunla; yoksa etkin ayarla. Gemini'de model verilmediyse otomatik seçilir.
        const draft = body.values ? applyDraft(stored, body.values) : stored;
        const nextEnv = { ...env, ...draft };
        if (reusesKeyAtNewOrigin([env, { ...env, ...stored }], nextEnv)) return json(200, { chat: { ok: false, error: reuseProblem }, embed: null }, cors);
        const prepared = await prepareEnv(nextEnv, opts.fetchImpl);
        if (prepared.problem && !clean(prepared.env.AI_MODEL)) return json(200, { chat: { ok: false, error: prepared.problem }, embed: null, auto: prepared.auto }, cors);
        const [chat, embed] = await Promise.all([testChat(prepared.env, opts.fetchImpl), testEmbed(prepared.env, opts.fetchImpl)]);
        return json(200, { chat, embed, auto: prepared.auto }, cors);
    }

    if (action === 'models') {
        // Model önerileri (formdaki sağlayıcı ve anahtarla): Gemini model listesi ya da OpenAI uyumlu /models
        const e = geminiKeyAlias({ ...env, ...(body.values ? applyDraft(stored, body.values) : stored) });
        if (reusesKeyAtNewOrigin([env, { ...env, ...stored }], e)) return json(200, { models: [], error: reuseProblem }, cors);
        const provider = normalizeProviderName(clean(e.AI_PROVIDER) || 'openai', e);
        const key = clean(e.AI_API_KEY);
        if (!key) return json(200, { models: [], error: 'API anahtarı gerekli.' }, cors);
        try {
            if (provider === 'gemini') {
                const list = await listGeminiModels(key, clean(e.AI_BASE_URL) || GEMINI_BASE_URL, e, opts.fetchImpl);
                const chat = list.filter(m => m.methods.includes('generateContent')).map(m => m.id);
                return json(200, { models: chat, recommended: pickGeminiChatModel(list) }, cors);
            }
            if (provider === 'openai' || provider === 'kurum') {
                const base = (clean(e.AI_BASE_URL) || (provider === 'openai' ? 'https://api.openai.com/v1' : corporatePreset(e)?.aiBaseUrl || '')).replace(/\/+$/, '');
                if (!originOf(base)) return json(200, { models: [], error: 'Geçerli bir API adresi gerekli.' }, cors);
                if (!aiUpstreamAllowed(e, base)) return json(200, { models: [], error: AI_UPSTREAM_DENIED }, cors);
                const res = await (opts.fetchImpl || upstreamFetch(base, e))(`${base}/models`, { headers: { authorization: `Bearer ${key}` }, redirect: 'error' });
                if (!res.ok) return json(200, { models: [], error: forPanel(upstreamErrorMessage(res.status, extractUpstreamError(await res.text().catch(() => '')))) }, cors);
                const j = await res.json().catch(() => ({})) as { data?: { id?: string }[] };
                return json(200, { models: (j.data || []).map(m => m.id || '').filter(Boolean).sort() }, cors);
            }
            return json(200, { models: [] }, cors);
        } catch (err) {
            return json(200, { models: [], error: (err as Error).message }, cors);
        }
    }

    if (action === 'save' || action === 'clear') {
        if (!store) return json(503, { error: storeProblem, code: 'config' }, cors);
        const next = action === 'clear' ? {} : applyDraft(stored, body.values);
        if (action === 'save') {
            const nextEnv = { ...env, ...next };
            if (reusesKeyAtNewOrigin([env, { ...env, ...stored }], nextEnv)) return json(400, { error: reuseProblem, code: 'bad_request' }, cors);
            const prepared = await prepareEnv(nextEnv, opts.fetchImpl);
            if (prepared.problem && !clean(prepared.env.AI_MODEL)) return json(400, { error: `Kaydedilmedi: ${prepared.problem}`, code: 'bad_request' }, cors);
            const { chat, emb } = check(prepared.env);
            if (!chat.config) return json(400, { error: `Kaydedilmedi: ${chat.problem}`, code: 'bad_request' }, cors);
            if (emb.problem) return json(400, { error: `Kaydedilmedi: ${emb.problem}`, code: 'bad_request' }, cors);
        }
        try {
            await saveSettings(store, next);
        } catch (e) {
            return json(502, { error: (e as Error).message, code: 'upstream' }, cors);
        }
        console.info(`[ai] panel ayarları ${action === 'clear' ? 'silindi' : 'güncellendi'}`);
        return json(200, { ok: true }, cors);
    }

    return json(400, { error: 'Bilinmeyen işlem.', code: 'bad_request' }, cors);
};

// ---------------------------------------------------------------- entegrasyon ayarları (Jira, Teams, e-posta)

const handleIntegrationAdmin = async (action: string, body: Record<string, unknown>, env: Env, opts: AdminOptions, cors: Record<string, string>): Promise<Response> => {
    const { backend, secret, problem } = resolveIntegrationStore(env, opts);
    let stored: IntegrationValues = {};
    let updatedAt: string | undefined;
    if (backend && secret) {
        try { ({ values: stored, updatedAt } = await loadIntegrationSettings(backend, secret)); } catch (e) {
            return json(502, { error: (e as Error).message, code: 'upstream' }, cors);
        }
    }
    const statusOf = (v: IntegrationValues) => integrationStatus({ ...env, ...v });
    /**
     * Kayıtlı bir sır yalnız tanımlandığı adrese gider. Ortam değişkenindeki ve paneldeki
     * değerler ayrı ayrı denetlenir: panelde kaydedilen bir değer ortamdaki sırrı gizlese de
     * boş bırakılan alan ortamdaki sırra düşer ve o sır kendi adresine bağlı kalır.
     */
    const reboundSecret = (draft: IntegrationValues, secrets: (keyof IntegrationValues)[], where: (e: Env) => string | undefined) => {
        const next: Env = { ...env, ...draft };
        const target = where(next);
        return secrets.some(k => {
            const value = clean(next[k]);
            if (!value) return false;
            const known = [env as Env, { ...env, ...stored } as Env].filter(e => clean(e[k]) === value).map(where);
            return known.length > 0 && !known.includes(target);
        });
    };
    const jiraOriginProblem = (draft: IntegrationValues) =>
        reboundSecret(draft, ['JIRA_TOKEN', 'JIRA_API_TOKEN'], e => originOf(e.JIRA_BASE_URL))
            ? 'Jira adresi değişince yeni adrese ait farklı bir jeton girin.' : null;
    const smtpHostProblem = (draft: IntegrationValues) =>
        reboundSecret(draft, ['SMTP_PASS'], e => `${clean(e.SMTP_HOST)?.toLowerCase() || ''}:${clean(e.SMTP_PORT) || ''}`)
            ? 'SMTP sunucusu değişince o sunucuya ait parolayı yeniden girin.' : null;

    if (action === 'integrations-get') {
        return json(200, {
            store: { available: !!backend, kind: backend?.kind, problem },
            updatedAt,
            panel: maskIntegration(stored),
            env: maskIntegration(envIntegrationValues(env)),
            status: statusOf(stored),
        }, cors);
    }

    if (action === 'integrations-test') {
        // Taslakla (kaydetmeden) Jira bağlantısı: jeton sahibi ve izinli projeler
        const draft = body.values ? applyIntegrationDraft(stored, body.values) : stored;
        const bad = validateIntegration(draft) || managedJiraEndpointProblem({ ...env, ...draft }) || jiraOriginProblem(draft) || smtpHostProblem(draft);
        if (bad) return json(200, { jira: { ok: false, error: bad } }, cors);
        const e = { ...env, ...draft };
        if (!statusOf(draft).jira) return json(200, { jira: { ok: false, error: 'Jira adresi ve jeton (ya da e-posta + API jetonu) gerekli.' } }, cors);
        try {
            const meta = await fetchJiraMeta(e, opts.fetchImpl);
            return json(200, { jira: { ok: true, user: meta.user, projects: meta.projects.map(p => p.key).slice(0, 50) } }, cors);
        } catch (err) {
            return json(200, { jira: { ok: false, error: (err as Error).message } }, cors);
        }
    }

    if (action === 'integrations-save' || action === 'integrations-clear') {
        if (!backend || !secret) return json(503, { error: problem, code: 'config' }, cors);
        const next = action === 'integrations-clear' ? {} : applyIntegrationDraft(stored, body.values);
        const bad = validateIntegration(next) || (action === 'integrations-save' ? managedJiraEndpointProblem({ ...env, ...next }) || jiraOriginProblem(next) || smtpHostProblem(next) : null);
        if (bad) return json(400, { error: `Kaydedilmedi: ${bad}`, code: 'bad_request' }, cors);
        try { await saveIntegrationSettings(backend, secret, next); } catch (e) {
            return json(502, { error: (e as Error).message, code: 'upstream' }, cors);
        }
        console.info(`[entegrasyon] panel ayarları ${action === 'integrations-clear' ? 'silindi' : 'güncellendi'}`);
        return json(200, { ok: true, status: statusOf(next) }, cors);
    }

    return json(400, { error: 'Bilinmeyen işlem.', code: 'bad_request' }, cors);
};
