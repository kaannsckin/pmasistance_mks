import { getClient } from '../cloudSync';
import { MASK_NOTE, Masker, mapStrings } from './masking';
import { AI_LIMITS, AiAuthMode, AiStatus, BROWSER_BASE_URL_HEADER, BROWSER_KEY_HEADER, BROWSER_MODEL_HEADER, BROWSER_PROVIDER_HEADER, BROWSER_SETTINGS_TTL_MS, ChatMessage, ChatRequestBody, ChatStreamEvent, ToolCall } from './protocol';

/**
 * Tarayıcı tarafı AI istemcisi — yalnızca kendi proxy'mizle (/api/ai) konuşur;
 * kurumun API anahtarı tarayıcıya hiç gelmez (yönetici isterse yalnız kendi
 * tarayıcısında kendi AI bağlantısını 24 saatliğine kullanabilir; aşağıda). Proxy başka
 * bir adresteyse VITE_AI_PROXY_URL ile verilir (gizli değildir).
 */

const PROXY_BASE = (import.meta.env.VITE_AI_PROXY_URL || '/api/ai').replace(/\/+$/, '');

/** "token" modunda kullanıcının girdiği erişim kodu (cihaza özel, 24 saat) */
export const AI_ACCESS_TOKEN_KEY = 'PLANASISTAN_AI_ACCESS_TOKEN';

export type AiErrorCode = 'config' | 'auth' | 'forbidden' | 'origin' | 'rate_limited' | 'bad_request' | 'upstream' | 'timeout' | 'network' | 'aborted' | 'not_found';

export class AiError extends Error {
    constructor(message: string, public code: AiErrorCode, public status?: number) {
        super(message);
        this.name = 'AiError';
    }
}

/**
 * Tarayıcıda saklanan AI ayarları (erişim kodu, AI bağlantısı) 24 saat geçerlidir;
 * süresi dolunca silinir ve yönetici konsolu ya da asistan yeniden sorar.
 * Biçim: {"value": …, "expiresAt": ms}. Eski sürümün düz metin kaydı okunduğunda
 * yeni biçime çevrilir (süre o andan başlar).
 */
const EXPIRED_KEY = 'PLANASISTAN_AI_EXPIRED_AT';

const readExpiring = <T>(key: string, parseLegacy: (raw: string) => T | null, now = Date.now()): { value: T; expiresAt: number } | null => {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        let entry: { value: T; expiresAt: number } | null = null;
        try {
            const j = JSON.parse(raw) as { value?: T; expiresAt?: number };
            if (j && typeof j === 'object' && 'value' in j && typeof j.expiresAt === 'number') entry = { value: j.value as T, expiresAt: j.expiresAt };
        } catch { /* eski düz metin kayıt */ }
        if (!entry) {
            const legacy = parseLegacy(raw);
            if (legacy === null) { localStorage.removeItem(key); return null; }
            entry = { value: legacy, expiresAt: now + BROWSER_SETTINGS_TTL_MS };
            localStorage.setItem(key, JSON.stringify(entry));
        }
        if (entry.expiresAt <= now) {
            localStorage.removeItem(key);
            localStorage.setItem(EXPIRED_KEY, String(now));
            return null;
        }
        return entry;
    } catch {
        return null;
    }
};

const writeExpiring = (key: string, value: unknown, now = Date.now()): void => {
    try {
        if (value === null || value === undefined) localStorage.removeItem(key);
        else {
            localStorage.setItem(key, JSON.stringify({ value, expiresAt: now + BROWSER_SETTINGS_TTL_MS }));
            localStorage.removeItem(EXPIRED_KEY);
        }
    } catch {
        /* depolama kapalıysa ayar yalnızca bu oturumda kullanılamaz */
    }
};

/** Tarayıcıdaki AI ayarlarından biri süresi dolduğu için silindi mi (yeniden girilince temizlenir) */
export const browserSettingsExpired = (): boolean => {
    try {
        return !!localStorage.getItem(EXPIRED_KEY);
    } catch {
        return false;
    }
};

export const loadAccessToken = (): string | null =>
    readExpiring<string>(AI_ACCESS_TOKEN_KEY, raw => raw.trim() || null)?.value || null;

export const saveAccessToken = (token: string | null): void => writeExpiring(AI_ACCESS_TOKEN_KEY, token || null);

/**
 * Yönetici konsolunda "Bu tarayıcıda kullan" ile girilen AI bağlantısı
 * (sağlayıcı, model, API anahtarı; Azure'da adres). Yalnız bu tarayıcıda 24 saat
 * saklanır ve AI isteklerinde x-ai-* başlıklarıyla proxy'ye gider; proxy bu
 * tarayıcının isteklerini sunucu ayarı yerine bu bağlantıyla yapar. Diğer
 * kullanıcılar sunucu ayarıyla çalışmaya devam eder.
 */
export const AI_BROWSER_CONNECTION_KEY = 'PLANASISTAN_AI_BROWSER_CONNECTION';
/** Eski sürümün yalnız Gemini anahtarı (okunduğunda bağlantıya taşınır) */
const LEGACY_GEMINI_KEY = 'PLANASISTAN_AI_GEMINI_TEST_KEY';

export type BrowserAiProvider = 'kurum' | 'gemini' | 'openai' | 'anthropic' | 'azure';
export const BROWSER_AI_PROVIDERS: BrowserAiProvider[] = ['kurum', 'gemini', 'openai', 'anthropic', 'azure'];

export interface BrowserConnection {
    provider: BrowserAiProvider;
    apiKey: string;
    /** Gemini'de boşsa otomatik seçilir, kurumsal bağlantıda general; diğerlerinde zorunlu */
    model?: string;
    /** Yalnız Azure: https://KAYNAK.openai.azure.com/openai/v1 */
    baseUrl?: string;
}

export const loadBrowserConnection = (): (BrowserConnection & { expiresAt: number }) | null => {
    try {
        const legacy = localStorage.getItem(LEGACY_GEMINI_KEY);
        if (legacy) {
            localStorage.removeItem(LEGACY_GEMINI_KEY);
            if (!localStorage.getItem(AI_BROWSER_CONNECTION_KEY)) writeExpiring(AI_BROWSER_CONNECTION_KEY, { provider: 'gemini', apiKey: legacy });
        }
    } catch { /* depolama kapalı */ }
    const e = readExpiring<BrowserConnection>(AI_BROWSER_CONNECTION_KEY, () => null);
    if (!e || !e.value?.apiKey) return null;
    // Eski sürümler kurumsal bağlantıyı başka bir sağlayıcı adıyla saklamıştı
    const provider = BROWSER_AI_PROVIDERS.includes(e.value.provider) ? e.value.provider : 'kurum';
    return { ...e.value, provider, expiresAt: e.expiresAt };
};

export const saveBrowserConnection = (conn: BrowserConnection | null): void => writeExpiring(AI_BROWSER_CONNECTION_KEY, conn);

/** API anahtarı biçimi (sunucudaki denetimle aynı) */
export const isBrowserKeyFormat = (key: string): boolean => /^[A-Za-z0-9_.-]{20,200}$/.test(key);

/** undefined: kayıtlı bağlantı · null: bağlantısız (sunucu ayarı) · nesne: bu bağlantı (kaydetmeden deneme) */
export type BrowserKeyChoice = BrowserConnection | null | undefined;

const browserKeyHeaders = (choice: BrowserKeyChoice): Record<string, string> => {
    const c = choice === undefined ? loadBrowserConnection() : choice;
    if (!c) return {};
    return {
        [BROWSER_KEY_HEADER]: c.apiKey,
        [BROWSER_PROVIDER_HEADER]: c.provider,
        ...(c.model ? { [BROWSER_MODEL_HEADER]: c.model } : {}),
        ...(c.provider === 'azure' && c.baseUrl ? { [BROWSER_BASE_URL_HEADER]: c.baseUrl } : {}),
    };
};

export const authHeaders = async (mode: AiAuthMode): Promise<Record<string, string>> => {
    if (mode === 'token') {
        const t = loadAccessToken();
        return t ? { authorization: `Bearer ${t}` } : {};
    }
    if (mode === 'supabase') {
        const c = getClient();
        if (!c) return {};
        const { data } = await c.auth.getSession();
        const jwt = data.session?.access_token;
        return jwt ? { authorization: `Bearer ${jwt}` } : {};
    }
    return {};
};

// ---------------------------------------------------------------- ad maskeleme

let maskerSource: (() => Masker | null) | null = null;

/**
 * Ad maskeleme (utils/ai/masking.ts): ayarlanınca tüm AI istekleri (sohbet,
 * ekran içi AI, puanlama, embedding) gönderilmeden önce maskelenir, yanıtlar
 * geri çevrilir. Kaynak her istekte çağrılır (güncel çalışma alanı ve politika).
 */
export const configureMasking = (source: (() => Masker | null) | null): void => {
    maskerSource = source;
};

const currentMasker = (): Masker | null => {
    try {
        const m = maskerSource?.() || null;
        return m && m.size ? m : null;
    } catch {
        return null;
    }
};

/** Sağlayıcıya gidecek gövde: metinler ve araç argümanları maskelenir, modele takma ad notu eklenir */
export const maskChatBody = (body: ChatRequestBody, m: Masker): ChatRequestBody => {
    // Takma ad kısa bir addan uzun olabilir: sunucu sınırları aşılmasın
    const fit = (t: string, max: number) => { const s = m.mask(t); return s.length > max ? s.slice(0, max) : s; };
    const system = body.system ? `${fit(body.system, AI_LIMITS.maxSystemChars - MASK_NOTE.length - 2)}\n\n${MASK_NOTE}` : MASK_NOTE;
    return {
        ...body,
        system,
        messages: body.messages.map(msg => {
            const content = fit(msg.content, AI_LIMITS.maxCharsPerMessage);
            if (msg.role === 'assistant' && msg.toolCalls) {
                return { ...msg, content, toolCalls: msg.toolCalls.map(c => ({ ...c, arguments: mapStrings(c.arguments, m.mask) })) };
            }
            return { ...msg, content };
        }),
    };
};

/** "token" modunda kod girilmiş mi / "supabase" modunda oturum var mı */
export const hasCredentials = async (mode: AiAuthMode): Promise<boolean> =>
    mode === 'none' || !!(await authHeaders(mode)).authorization;

export const fetchAiStatus = async (signal?: AbortSignal, browserKey?: BrowserKeyChoice): Promise<AiStatus & { unreachable?: boolean }> => {
    try {
        const res = await fetch(`${PROXY_BASE}/health`, { signal, cache: 'no-store', headers: { ...(await authHeaders('supabase')), ...browserKeyHeaders(browserKey) } });
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as AiStatus;
    } catch (e) {
        if ((e as Error)?.name === 'AbortError') throw e;
        return {
            configured: false,
            authMode: 'none',
            unreachable: true,
            problem: 'AI sunucusuna ulaşılamadı. Uygulama AI proxy\'si olmadan yayınlanmış olabilir (bkz. docs/AI_KURULUM.md).',
        };
    }
};

/** NDJSON akışını olaylara böler (parçalar satır ortasında kesilebilir) */
export async function* readNdjson(stream: ReadableStream<Uint8Array>): AsyncGenerator<ChatStreamEvent> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const parse = (line: string): ChatStreamEvent | null => {
        const t = line.trim();
        if (!t) return null;
        try {
            return JSON.parse(t) as ChatStreamEvent;
        } catch {
            return null;
        }
    };
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let idx: number;
            while ((idx = buffer.indexOf('\n')) !== -1) {
                const ev = parse(buffer.slice(0, idx));
                buffer = buffer.slice(idx + 1);
                if (ev) yield ev;
            }
        }
        const ev = parse(buffer + decoder.decode());
        if (ev) yield ev;
    } finally {
        reader.releaseLock();
    }
}

const messageSize = (m: ChatMessage): number =>
    m.content.length + (m.role === 'assistant' && m.toolCalls ? JSON.stringify(m.toolCalls).length : 0);

const clip = (m: ChatMessage): ChatMessage =>
    m.content.length > AI_LIMITS.maxCharsPerMessage ? { ...m, content: m.content.slice(0, AI_LIMITS.maxCharsPerMessage) } : m;

/**
 * Sohbet geçmişini sunucu sınırlarına sığdırır. Mesajlar "tur"lara bölünür
 * (her tur bir kullanıcı mesajıyla başlar ve araç çağrı/sonuçlarını içerir);
 * turlar bölünmez — araç çağrısı sonucu olmadan gönderilmez. Son tur her
 * zaman korunur, eskiler sığdığı kadar eklenir.
 */
export const trimHistory = (
    messages: ChatMessage[],
    systemChars = 0,
    maxMessages = AI_LIMITS.maxMessages,
    // %5 pay: ad maskelemede takma adlar ve modele eklenen not metni biraz uzatabilir
    maxChars = Math.floor(AI_LIMITS.maxTotalChars * 0.95)
): ChatMessage[] => {
    const usable = messages
        .filter(m => m.role !== 'user' || m.content.trim())
        .filter(m => m.role !== 'assistant' || m.content.trim() || (m.toolCalls && m.toolCalls.length))
        .map(clip);
    const turns: ChatMessage[][] = [];
    usable.forEach(m => {
        if (m.role === 'user' || turns.length === 0) turns.push([m]);
        else turns[turns.length - 1].push(m);
    });
    while (turns.length && turns[0][0].role !== 'user') turns.shift();

    const out: ChatMessage[][] = [];
    let total = systemChars;
    let count = 0;
    for (let i = turns.length - 1; i >= 0; i--) {
        const size = turns[i].reduce((sum, m) => sum + messageSize(m), 0);
        const isLast = out.length === 0;
        if (!isLast && (total + size > maxChars || count + turns[i].length > maxMessages)) break;
        total += size;
        count += turns[i].length;
        out.unshift(turns[i]);
    }
    return out.flat();
};

/**
 * Akıl yürüten modellerin (Qwen3, DeepSeek-R1 vb.) <think> düşünme çıktısını
 * gizler. Ağ geçidi düşünmeyi ayrı alanda (reasoning_content) veriyorsa zaten
 * görünmez; vermiyorsa metin içindeki bloklar burada ayıklanır:
 *  - tam <think>…</think> blokları silinir
 *  - eşsiz </think> (açılışı şablonun eklediği düşünme) → öncesi silinir
 *  - kapanmamış <think> (hâlâ düşünüyor) → sonrası henüz gösterilmez
 */
export const stripReasoning = (text: string): string => {
    if (!text.includes('think>')) return text;
    let t = text.replace(/<think>[\s\S]*?<\/think>/g, '');
    const close = t.indexOf('</think>');
    if (close !== -1) t = t.slice(close + '</think>'.length);
    const open = t.indexOf('<think>');
    if (open !== -1) t = t.slice(0, open);
    return t.replace(/^\s+/, '');
};

export interface StreamChatOptions {
    authMode: AiAuthMode;
    signal?: AbortSignal;
    /** Kayıtlı tarayıcı anahtarı yerine (bağlantı testi) */
    browserKey?: BrowserKeyChoice;
    /** text: sağlayıcıdan gelen parça (maskeli olabilir) · full: gösterilecek metin (adlar geri çevrilmiş) */
    onDelta?: (text: string, full: string) => void;
}

export interface StreamChatResult {
    text: string;
    toolCalls: ToolCall[];
    stopReason?: string;
}

export const streamChat = async (body: ChatRequestBody, opts: StreamChatOptions): Promise<StreamChatResult> => {
    const masker = currentMasker();
    const show = (t: string) => (masker ? masker.unmask(t) : t);
    let res: Response;
    try {
        res = await fetch(`${PROXY_BASE}/chat`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(await authHeaders(opts.authMode)), ...browserKeyHeaders(opts.browserKey) },
            body: JSON.stringify(masker ? maskChatBody(body, masker) : body),
            signal: opts.signal,
        });
    } catch (e) {
        if ((e as Error)?.name === 'AbortError') throw new AiError('İptal edildi.', 'aborted');
        throw new AiError('AI sunucusuna ulaşılamadı; bağlantınızı kontrol edin.', 'network');
    }

    if (!res.ok || !res.body) {
        const err = await res.json().catch(() => null) as { error?: string; code?: AiErrorCode } | null;
        throw new AiError(show(err?.error || `AI isteği başarısız (HTTP ${res.status}).`), err?.code || 'upstream', res.status);
    }

    let full = '';
    let stopReason: string | undefined;
    const toolCalls: ToolCall[] = [];
    try {
        for await (const ev of readNdjson(res.body)) {
            if (ev.type === 'delta') {
                full += ev.text;
                const shown = stripReasoning(full);
                opts.onDelta?.(ev.text, masker ? masker.unmaskPartial(shown) : shown);
            } else if (ev.type === 'tool_call') {
                // Model takma adla çağırır; araç gerçek adla çalışır
                toolCalls.push(masker ? { ...ev.call, arguments: mapStrings(ev.call.arguments, masker.unmask) } : ev.call);
            } else if (ev.type === 'done') {
                stopReason = ev.stopReason;
            } else if (ev.type === 'error') {
                throw new AiError(show(ev.message), 'upstream');
            }
        }
    } catch (e) {
        if (e instanceof AiError) throw e;
        if ((e as Error)?.name === 'AbortError' || opts.signal?.aborted) throw new AiError('İptal edildi.', 'aborted');
        throw new AiError('AI yanıt akışı kesildi.', 'network');
    }
    return { text: show(stripReasoning(full)), toolCalls, stopReason };
};

const sleep = (ms: number, signal?: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, ms);
        signal?.addEventListener('abort', () => {
            clearTimeout(t);
            reject(new AiError('İptal edildi.', 'aborted'));
        }, { once: true });
    });

/**
 * Metinler için embedding vektörleri (RAG). Hız sınırına takılırsa sunucunun
 * bildirdiği süre kadar bekleyip en çok 3 kez yeniden dener.
 */
export const embedTexts = async (
    texts: string[],
    kind: 'document' | 'query',
    authMode: AiAuthMode,
    signal?: AbortSignal
): Promise<number[][]> => {
    // Belge ve sorgu aynı takma adlarla gömülür (eşleşme korunur)
    const masker = currentMasker();
    for (let attempt = 0; ; attempt++) {
        let res: Response;
        try {
            res = await fetch(`${PROXY_BASE}/embed`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(await authHeaders(authMode)), ...browserKeyHeaders(undefined) },
                body: JSON.stringify({ texts: masker ? texts.map(masker.mask) : texts, kind }),
                signal,
            });
        } catch (e) {
            if ((e as Error)?.name === 'AbortError') throw new AiError('İptal edildi.', 'aborted');
            throw new AiError('AI sunucusuna ulaşılamadı.', 'network');
        }
        if (res.status === 429 && attempt < 3) {
            const wait = Math.min(60, Number(res.headers.get('retry-after')) || 5);
            await sleep(wait * 1000, signal);
            continue;
        }
        const json = await res.json().catch(() => null) as { vectors?: number[][]; error?: string; code?: AiErrorCode } | null;
        if (!res.ok || !json?.vectors) {
            throw new AiError(json?.error || `Embedding isteği başarısız (HTTP ${res.status}).`, json?.code || 'upstream', res.status);
        }
        return json.vectors;
    }
};
