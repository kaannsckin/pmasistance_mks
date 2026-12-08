import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readNdjson } from '../../utils/ai/client';
import { createMemoryStore } from '../../utils/ai/memory';
import { AI_LIMITS } from '../../utils/ai/protocol';
import { buildToolContext } from '../../utils/ai/scope';
import { toolSpecsFor } from '../../utils/ai/tools';
import { createEmptyWorkspace } from '../../utils/workspace';
import { resetAuthCache, safeEqual } from './auth';
import { handleAiRequest, validateChatBody } from './handler';
import { createRateLimiter } from './rateLimit';
import { collect, streamOf } from './testUtils';

const BASE_ENV = { AI_PROVIDER: 'openai', AI_API_KEY: 'gizli-anahtar', AI_MODEL: 'm1' };
const URL_BASE = 'https://app.kurum.local/api/ai';

const chatReq = (body: unknown, headers: Record<string, string> = {}) =>
    new Request(`${URL_BASE}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', host: 'app.kurum.local', ...headers },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });

const okBody = { system: 's', messages: [{ role: 'user', content: 'merhaba' }] };

const sseUpstream = () =>
    new Response(streamOf('data: {"choices":[{"delta":{"content":"Selam"}}]}\n\n', 'data: {"choices":[{"delta":{"content":"!"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'), {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
    });

const freshLimiter = () => createRateLimiter(100);

beforeEach(() => resetAuthCache());

describe('health', () => {
    it('yapılandırma durumunu anahtarsız döndürür', async () => {
        const res = await handleAiRequest(new Request(`${URL_BASE}/health`), BASE_ENV, { isDev: true });
        const json = await res.json();
        expect(json).toEqual({ configured: true, authMode: 'none', configSource: 'env', browserKeyAllowed: true, provider: 'openai', model: 'm1' });
        expect(JSON.stringify(json)).not.toContain('gizli');
    });

    it('eksik yapılandırmada sorunu açıklar', async () => {
        const res = await handleAiRequest(new Request(`${URL_BASE}/health`), {}, { isDev: true });
        const json = await res.json();
        expect(json.configured).toBe(false);
        expect(json.problem).toMatch(/AI_API_KEY/);
    });
});

describe('chat', () => {
    it('başarılı akışı NDJSON olarak iletir ve anahtarı yalnızca sağlayıcıya gönderir', async () => {
        const fetchImpl = vi.fn(async () => sseUpstream());
        const res = await handleAiRequest(chatReq(okBody), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: freshLimiter() });
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('ndjson');
        const evs = await collect(readNdjson(res.body!));
        expect(evs).toEqual([{ type: 'delta', text: 'Selam' }, { type: 'delta', text: '!' }, { type: 'done', stopReason: 'stop' }]);
        const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe('https://api.openai.com/v1/chat/completions');
        expect((init.headers as Record<string, string>).authorization).toBe('Bearer gizli-anahtar');
    });

    it.each(['py', 'bolum_sorumlu'] as const)('Jira bağlı %s tarayıcı sohbetinin tüm araçlarını sağlayıcıya iletir', async (role) => {
        const ctx = buildToolContext({ ...createEmptyWorkspace(), currentRole: role, currentPersonId: 'test-person' });
        ctx.rag = { search: vi.fn(), mode: () => 'anahtar kelime' };
        ctx.ui = { run: vi.fn() };
        ctx.files = [];
        ctx.memory = { store: createMemoryStore('handler-test'), userPrompt: 'merhaba' };
        ctx.jira = { meta: vi.fn(), byKeys: vi.fn(), search: vi.fn(), worklogs: vi.fn(), issueWorklogs: vi.fn() };
        const tools = toolSpecsFor(ctx);
        const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) => sseUpstream());
        const res = await handleAiRequest(chatReq({ ...okBody, tools }), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: freshLimiter() });

        expect(res.status).toBe(200);
        expect((await collect(readNdjson(res.body!))).at(-1)).toEqual({ type: 'done', stopReason: 'stop' });
        const sent = JSON.parse(fetchImpl.mock.calls[0][1].body as string);
        expect(sent.tools.map((tool: { function: { name: string } }) => tool.function.name)).toEqual(tools.map(tool => tool.name));
    });

    it('yayında koruma yoksa 503 döner, sağlayıcıyı çağırmaz', async () => {
        const fetchImpl = vi.fn();
        const res = await handleAiRequest(chatReq(okBody), BASE_ENV, { fetchImpl, rateLimiter: freshLimiter() });
        expect(res.status).toBe(503);
        expect((await res.json()).code).toBe('config');
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('token modu: kod yok/yanlış → 401, doğru → 200', async () => {
        const env = { ...BASE_ENV, AI_ACCESS_TOKEN: 'kurum-kodu' };
        const fetchImpl = vi.fn(async () => sseUpstream());
        const limiter = freshLimiter();
        expect((await handleAiRequest(chatReq(okBody), env, { fetchImpl, rateLimiter: limiter })).status).toBe(401);
        expect((await handleAiRequest(chatReq(okBody, { authorization: 'Bearer yanlis' }), env, { fetchImpl, rateLimiter: limiter })).status).toBe(401);
        const ok = await handleAiRequest(chatReq(okBody, { authorization: 'Bearer kurum-kodu' }), env, { fetchImpl, rateLimiter: limiter });
        expect(ok.status).toBe(200);
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it('Supabase korumalı AI için çalışma alanı gerekli', async () => {
        const env = { ...BASE_ENV, SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' };
        const fetchImpl = vi.fn();
        const response = await handleAiRequest(chatReq(okBody, { authorization: 'Bearer sample-session' }), env, { fetchImpl });
        expect(response.status).toBe(503);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    describe('kurumsal çalışma alanı politikası', () => {
        const workspace = '11111111-1111-4111-8111-111111111111';
        const env = {
            ...BASE_ENV, SUPABASE_URL: 'https://auth.example.org', SUPABASE_ANON_KEY: 'anon',
            PLANASISTAN_INTEGRATION_WORKSPACE_ID: workspace, AI_ALLOWED_UPSTREAM_ORIGINS: 'https://api.openai.com',
        };
        const headers = { authorization: 'Bearer workspace-session' };
        const policyFetch = (policy: Record<string, unknown> | null, status = 200) => vi.fn(async (url: string, init?: RequestInit) => {
            switch (new URL(url).pathname) {
                case '/auth/v1/user': return Response.json({ id: 'demo-user' });
                case '/rest/v1/workspace_members':
                    if (new URL(url).searchParams.get('select') !== 'role') expect(new URL(url).searchParams.get('workspace_id')).toBe(`eq.${workspace}`);
                    return Response.json([{ role: 'py', project_ids: [], person_id: null, access_admin: false }]);
                case '/rest/v1/rpc/read_planasistan_ai_policy':
                    expect(new Headers(init?.headers).get('authorization')).toBe(headers.authorization);
                    expect(init?.redirect).toBe('error');
                    expect(JSON.parse(String(init?.body))).toEqual({ p_workspace: workspace });
                    return Response.json(policy ? { role: 'py', ...policy } : null, { status });
                case '/v1/chat/completions': return sseUpstream();
                default: throw new Error('Beklenmeyen sunucu isteği.');
            }
        });
        const requestedProvider = (send: ReturnType<typeof policyFetch>) => send.mock.calls.some(([url]) => new URL(url).hostname !== 'auth.example.org');

        it.each([
            [{ aiPolicy: { enabled: false } }, 200, 403],
            [{ aiPolicy: { embedded: false } }, 200, 403],
            [{ rolePermissions: { py: [] }, rolePermissionsRev: 999 }, 200, 403],
            [null, 404, 503],
        ])('politika izin vermezse veya okunamazsa sağlayıcıyı çağırmaz (%j)', async (policy, status, expected) => {
            const fetchImpl = policyFetch(policy, status);
            const res = await handleAiRequest(chatReq(okBody, headers), env, { fetchImpl, rateLimiter: freshLimiter() });
            expect(res.status).toBe(expected);
            expect(requestedProvider(fetchImpl)).toBe(false);
        });

        it('başka çalışma alanı üyesini sağlayıcı ve politika sorgusuna ulaşmadan engeller', async () => {
            const fetchImpl = vi.fn(async (address: string) => {
                const url = new URL(address);
                if (url.pathname === '/auth/v1/user') return Response.json({ id: 'other-user' });
                expect(url.pathname).toBe('/rest/v1/workspace_members');
                return Response.json(url.searchParams.has('workspace_id') ? [] : [{ role: 'py' }]);
            });
            const res = await handleAiRequest(chatReq(okBody, { authorization: 'Bearer other-workspace' }), env, { fetchImpl });
            expect(res.status).toBe(403);
            expect(fetchImpl.mock.calls).toHaveLength(3);
        });

        it('onaylı sağlayıcıda metne izin verir ve görselleri varsayılan olarak engeller', async () => {
            const fetchImpl = policyFetch({});
            const opts = { fetchImpl, rateLimiter: freshLimiter() };
            const image = { mime: 'image/png', data: 'AAAA' };
            const rejected = await handleAiRequest(chatReq({ ...okBody, messages: [{ ...okBody.messages[0], images: [image] }] }, headers), env, opts);
            expect(rejected.status).toBe(403);
            expect(requestedProvider(fetchImpl)).toBe(false);
            const allowed = await handleAiRequest(chatReq(okBody, headers), env, opts);
            expect(allowed.status).toBe(200);
            expect(requestedProvider(fetchImpl)).toBe(true);
        });

        it('izinli HTTPS kökeni dışına istek göndermez', async () => {
            const fetchImpl = policyFetch({});
            const res = await handleAiRequest(chatReq(okBody, headers), { ...env, AI_ALLOWED_UPSTREAM_ORIGINS: 'https://approved.example.org' }, {
                fetchImpl, rateLimiter: freshLimiter(),
            });
            expect(res.status).toBe(503);
            expect(requestedProvider(fetchImpl)).toBe(false);
        });
    });

    it('geçersiz gövde → 400', async () => {
        const opts = { isDev: true, fetchImpl: vi.fn(), rateLimiter: freshLimiter() };
        expect((await handleAiRequest(chatReq('{bozuk'), BASE_ENV, opts)).status).toBe(400);
        expect((await handleAiRequest(chatReq({ messages: [] }), BASE_ENV, opts)).status).toBe(400);
        expect((await handleAiRequest(chatReq({ messages: [{ role: 'system', content: 'x' }] }), BASE_ENV, opts)).status).toBe(400);
        expect(opts.fetchImpl).not.toHaveBeenCalled();
    });

    it('hız sınırı → 429 + Retry-After', async () => {
        const limiter = createRateLimiter(1);
        const fetchImpl = vi.fn(async () => sseUpstream());
        expect((await handleAiRequest(chatReq(okBody), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: limiter })).status).toBe(200);
        const res = await handleAiRequest(chatReq(okBody), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: limiter });
        expect(res.status).toBe(429);
        expect(res.headers.get('retry-after')).toBeTruthy();
    });

    it('sağlayıcı anahtarı reddederse 502 + açıklama (kullanıcı oturumu 401 ile karışmaz)', async () => {
        const fetchImpl = vi.fn(async () => new Response('{"error":{"message":"Incorrect API key"}}', { status: 401 }));
        const res = await handleAiRequest(chatReq(okBody), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: freshLimiter() });
        expect(res.status).toBe(502);
        const json = await res.json();
        expect(json.code).toBe('upstream');
        expect(json.error).toMatch(/AI_API_KEY/);
        expect(json.error).toContain('Incorrect API key');
        expect(json.error).not.toContain('gizli-anahtar');
    });

    it('sağlayıcıya ulaşılamazsa 502', async () => {
        const fetchImpl = vi.fn(async () => {
            throw new TypeError('fetch failed');
        });
        const res = await handleAiRequest(chatReq(okBody), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: freshLimiter() });
        expect(res.status).toBe(502);
    });

    it('bağlantı hatasının nedenini (sertifika) açıklar', async () => {
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const fetchImpl = vi.fn(async () => {
            throw new TypeError('fetch failed', { cause: Object.assign(new Error('unable to get local issuer certificate'), { code: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' }) });
        });
        const res = await handleAiRequest(chatReq(okBody), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: freshLimiter() });
        expect(res.status).toBe(502);
        const json = await res.json();
        expect(json.error).toMatch(/sertifika/);
        expect(json.error).toContain('UNABLE_TO_GET_ISSUER_CERT_LOCALLY');
        expect(String(errSpy.mock.calls[0]?.[0])).toContain('api.openai.com');
        expect(JSON.stringify(errSpy.mock.calls)).not.toContain('gizli-anahtar');
        errSpy.mockRestore();
    });

    it('akış ortasında hata → error olayı', async () => {
        const fetchImpl = vi.fn(async () => new Response(streamOf('data: {"choices":[{"delta":{"content":"a"}}]}\n\n', 'data: {"error":{"message":"kesildi"}}\n\n'), { status: 200 }));
        const res = await handleAiRequest(chatReq(okBody), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: freshLimiter() });
        const evs = await collect(readNdjson(res.body!));
        expect(evs).toEqual([{ type: 'delta', text: 'a' }, { type: 'error', message: 'kesildi' }]);
    });

    it('köken denetimi: yabancı köken reddedilir, izinli köken CORS alır', async () => {
        const opts = { isDev: true, fetchImpl: vi.fn(async () => sseUpstream()), rateLimiter: freshLimiter() };
        const bad = await handleAiRequest(chatReq(okBody, { origin: 'https://kotu.example' }), BASE_ENV, opts);
        expect(bad.status).toBe(403);

        const same = await handleAiRequest(chatReq(okBody, { origin: 'https://app.kurum.local' }), BASE_ENV, opts);
        expect(same.status).toBe(200);

        const env = { ...BASE_ENV, AI_ALLOWED_ORIGINS: 'https://planasistan.vercel.app' };
        const pre = await handleAiRequest(
            new Request(`${URL_BASE}/chat`, { method: 'OPTIONS', headers: { origin: 'https://planasistan.vercel.app', host: 'app.kurum.local' } }),
            env,
            opts
        );
        expect(pre.status).toBe(204);
        expect(pre.headers.get('access-control-allow-origin')).toBe('https://planasistan.vercel.app');
    });

    it('bilinmeyen uç nokta → 404', async () => {
        const res = await handleAiRequest(new Request(`${URL_BASE}/baska`), BASE_ENV, { isDev: true });
        expect(res.status).toBe(404);
    });
});

describe('validateChatBody', () => {
    it('son mesaj kullanıcıdan olmalı ve sınırlar uygulanır', () => {
        expect(validateChatBody({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }).error).toMatch(/Son mesaj/);
        expect(validateChatBody({ messages: [{ role: 'user', content: 'x'.repeat(AI_LIMITS.maxCharsPerMessage + 1) }] }).error).toMatch(/uzun/);
        expect(validateChatBody({ system: 5, messages: [{ role: 'user', content: 'a' }] }).error).toMatch(/system/);
        expect(validateChatBody(okBody).body).toEqual(okBody);
    });
});

describe('safeEqual', () => {
    it('eşitlik doğru çalışır', () => {
        expect(safeEqual('abc', 'abc')).toBe(true);
        expect(safeEqual('abc', 'abd')).toBe(false);
        expect(safeEqual('abc', 'abcd')).toBe(false);
        expect(safeEqual('', '')).toBe(true);
    });
});

describe('validateChatBody — araç mesajları', () => {
    const tools = [{ name: 'proje_listesi', description: 'Projeleri listeler', parameters: { type: 'object', properties: {} } }];
    const call = { id: 'c1', name: 'proje_listesi', arguments: {} };

    it('araç sayısı üst sınırında kabul eder ve sınır aşılırsa reddeder', () => {
        const atLimit = Array.from({ length: AI_LIMITS.maxTools }, (_, i) => ({ ...tools[0], name: `arac_${i}` }));
        expect(validateChatBody({ ...okBody, tools: atLimit }).body?.tools).toHaveLength(AI_LIMITS.maxTools);
        expect(validateChatBody({ ...okBody, tools: [...atLimit, tools[0]] }).error).toBe(`En fazla ${AI_LIMITS.maxTools} araç tanımlanabilir.`);
    });

    it('geçerli araç turu kabul edilir', () => {
        const r = validateChatBody({
            tools,
            messages: [
                { role: 'user', content: 'soru' },
                { role: 'assistant', content: '', toolCalls: [call] },
                { role: 'tool', toolCallId: 'c1', name: 'proje_listesi', content: '{}' },
            ],
        });
        expect(r.error).toBeUndefined();
        expect(r.body?.tools).toHaveLength(1);
        expect(r.body?.messages).toHaveLength(3);
    });

    it('bilinmeyen çağrıya ait sonuç, geçersiz araç adı ve nesne olmayan şema reddedilir', () => {
        expect(validateChatBody({ messages: [{ role: 'user', content: 'a' }, { role: 'tool', toolCallId: 'yok', name: 'x', content: '{}' }] }).error).toMatch(/bilinen bir çağrı/);
        expect(validateChatBody({ tools: [{ ...tools[0], name: 'kötü ad' }], messages: [{ role: 'user', content: 'a' }] }).error).toMatch(/araç adı/);
        expect(validateChatBody({ tools: [{ ...tools[0], parameters: { type: 'string' } }], messages: [{ role: 'user', content: 'a' }] }).error).toMatch(/nesne/);
        expect(validateChatBody({ tools: [tools[0], tools[0]], messages: [{ role: 'user', content: 'a' }] }).error).toMatch(/yinelenen/);
    });

    it('ilk mesaj kullanıcıdan olmalı; son mesaj asistan olamaz', () => {
        expect(validateChatBody({ messages: [{ role: 'assistant', content: 'a' }, { role: 'user', content: 'b' }] }).error).toMatch(/İlk mesaj/);
        expect(validateChatBody({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: '', toolCalls: [call] }] }).error).toMatch(/Son mesaj/);
    });

    it('argümanı nesne olmayan çağrı reddedilir', () => {
        expect(validateChatBody({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: '', toolCalls: [{ ...call, arguments: '{}' }] }, { role: 'tool', toolCallId: 'c1', name: 'proje_listesi', content: '{}' }] }).error).toMatch(/araç çağrısı/);
    });

    it('chat ucu tool_call olaylarını NDJSON ile iletir', async () => {
        const fetchImpl = vi.fn(async () => new Response(streamOf(
            'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_a","function":{"name":"proje_listesi","arguments":"{}"}}]}}]}\n\n',
            'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}\n\ndata: [DONE]\n\n'
        ), { status: 200 }));
        const res = await handleAiRequest(chatReq({ tools, messages: [{ role: 'user', content: 'x' }] }), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: freshLimiter() });
        const evs = await collect(readNdjson(res.body!));
        expect(evs[0]).toEqual({ type: 'tool_call', call: { id: 'call_a', name: 'proje_listesi', arguments: {} } });
        const sent = JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
        expect(sent.tools[0].function.name).toBe('proje_listesi');
    });
});

describe('araç çağrısını desteklemeyen sunucu', () => {
    it('400 + tool hatası anlaşılır ipucuyla döner', async () => {
        const fetchImpl = vi.fn(async () => new Response('{"error":{"message":"\\"auto\\" tool choice requires --enable-auto-tool-choice and --tool-call-parser to be set"}}', { status: 400 }));
        const res = await handleAiRequest(chatReq(okBody), BASE_ENV, { isDev: true, fetchImpl, rateLimiter: freshLimiter() });
        expect(res.status).toBe(502);
        expect((await res.json()).error).toMatch(/araç çağrısını \(tool calling\) reddetti/);
    });
});

describe('validateChatBody: görsel', () => {
    const img = { mime: 'image/jpeg', data: 'QUJD' };
    it('geçerli görseli kabul eder', () => {
        expect(validateChatBody({ messages: [{ role: 'user', content: 'a', images: [img] }] }).body?.messages[0]).toEqual({ role: 'user', content: 'a', images: [img] });
    });
    it('tür, biçim ve sayı sınırı', () => {
        expect(validateChatBody({ messages: [{ role: 'user', content: 'a', images: [{ mime: 'image/gif', data: 'QUJD' }] }] }).error).toMatch(/PNG/);
        expect(validateChatBody({ messages: [{ role: 'user', content: 'a', images: [{ mime: 'image/png', data: 'not base64!' }] }] }).error).toMatch(/geçersiz/);
        expect(validateChatBody({ messages: [{ role: 'user', content: 'a', images: [img, img, img] }] }).error).toMatch(/En fazla/);
        expect(validateChatBody({ messages: [{ role: 'user', content: 'a', images: 'x' }] }).error).toMatch(/Görsel listesi/);
    });
});
