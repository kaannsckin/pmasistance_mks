import type { JiraHistoryEntry, JiraHistorySummary } from './jiraHistory';
import { AiAuthMode } from './ai/protocol';
import { authHeaders } from './ai/client';
import { JiraAgileBoard, JiraAgileList, JiraSprint, JiraWorklogDetail, WorklogEntry } from '../types';
import type { DayRange } from './calendarRange';

/**
 * Sunucu entegrasyonları (Jira worklog ve kayıt geçmişi, Teams/e-posta bildirimi) için istemci.
 * Gizli bilgiler (Jira jetonu, SMTP parolası, Teams webhook) yalnız sunucu
 * ortam değişkenlerindedir; tarayıcı yalnızca neyin yapılandırıldığını bilir.
 */

const BASE = '/api/integrations';

export interface IntegrationHealth {
    jira: boolean;
    /** Jira'da kayıt açma sunucuda açık mı (JIRA_ALLOW_CREATE) */
    jiraCreate: boolean;
    /** Uygulamadan Jira kaydı güncelleme sunucuda açık mı (JIRA_ALLOW_UPDATE) */
    jiraUpdate: boolean;
    teams: boolean;
    email: boolean;
    reminder: boolean;
    /** Rapor otomasyonu kanalları ve sunucu zamanlayıcısı (eski sunucularda yok) */
    slack?: boolean;
    notion?: boolean;
    reportCron?: boolean;
    authMode: AiAuthMode;
    unreachable?: boolean;
}

const OFFLINE: IntegrationHealth = { jira: false, jiraCreate: false, jiraUpdate: false, teams: false, email: false, reminder: false, authMode: 'none', unreachable: true };

export const fetchJiraBrowseBase = async (signal: AbortSignal): Promise<string | undefined> => {
    const health = await fetchIntegrationHealth(signal);
    if (!health.jira || signal.aborted) return undefined;
    const headers = await authHeaders(health.authMode);
    if (health.authMode !== 'none' && !headers.authorization) return undefined;
    const res = await fetch(`${BASE}/health?view=jira-link`, { headers, cache: 'no-store', signal });
    if (!res.ok) return undefined;
    const { base } = await res.json() as { base?: string };
    return typeof base === 'string' ? base : undefined;
};

export const fetchIntegrationHealth = async (signal?: AbortSignal): Promise<IntegrationHealth> => {
    try {
        const res = await fetch(`${BASE}/health`, { signal, cache: 'no-store' });
        if (!res.ok) return OFFLINE;
        const j = await res.json() as Partial<IntegrationHealth>;
        return { jira: !!j.jira, jiraCreate: !!j.jiraCreate, jiraUpdate: !!j.jiraUpdate, teams: !!j.teams, email: !!j.email, reminder: !!j.reminder, authMode: j.authMode || 'none' };
    } catch (e) {
        if ((e as Error)?.name === 'AbortError') throw e;
        return OFFLINE;
    }
};

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Durduruldu', 'AbortError')); }, { once: true });
});

/** Hız sınırında (429) en çok kaç kez bekleyip yeniden denenir; worklog okumaları yan etkisizdir */
const RATE_LIMIT_RETRIES = 3;

const post = async <T>(route: string, body: unknown, authMode: AiAuthMode, retryRateLimit = false): Promise<T> => {
    let res: Response;
    for (let attempt = 0; ; attempt++) {
        try {
            res = await fetch(`${BASE}/${route}`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(await authHeaders(authMode)) },
                body: JSON.stringify(body),
            });
        } catch {
            throw new Error('Sunucuya ulaşılamadı.');
        }
        // 429 sunucuda hiçbir işlem yapılmadan döner: beklemek güvenli
        if (!retryRateLimit || res.status !== 429 || attempt >= RATE_LIMIT_RETRIES) break;
        await sleep(Math.min(60, Number(res.headers.get('retry-after')) || 5) * 1000);
    }
    const j = await res.json().catch(() => ({})) as { error?: string };
    if (!res.ok) {
        if (res.status === 401) throw new Error(authMode === 'token' ? 'Erişim kodu gerekli: AI asistan panelinden erişim kodunu girin.' : 'Oturum açmanız gerekiyor.');
        throw new Error(j.error || `İstek başarısız (${res.status}).`);
    }
    return j as T;
};

export const fetchJiraWorklogs = (o: { projectKey: string; from: string; to: string; timeZone?: string }, authMode: AiAuthMode): Promise<WorklogEntry[]> =>
    post<{ entries: WorklogEntry[] }>('jira-worklogs', o, authMode, true).then(r => r.entries || []);

/** Jira'dan gelen worklog satırı (kayıt bazında sorgu; e-posta varsa küçük harfle) */
export interface JiraIssueWorklog extends JiraWorklogDetail {
    issueKey: string;
    authorEmail?: string;
    summary?: string;
}

export const fetchJiraTimesheet = (request: { projectKey: string; from: string; to: string; timeZone: string }, authMode: AiAuthMode): Promise<JiraIssueWorklog[]> =>
    post<{ entries: JiraIssueWorklog[] }>('jira-worklogs', { ...request, detail: true }, authMode, true).then(r => r.entries || []);

/** Kişi bazlı sorguda Jira'dan gelen satır: `requested` istekteki kişi tanımıdır (e-posta ya da kullanıcı adı) */
export interface JiraAuthorWorklog extends JiraIssueWorklog {
    requested: string;
}

/** Yetki dışı projelerdeki worklog'un kişi × gün toplamı (proje ve kayıt bilgisi yok) */
export interface JiraHiddenWorklog {
    author: string;
    date: string;
    hours: number;
}

/** Sunucunun kişi bazlı sorguda kabul ettiği en çok kişi (bkz. MAX_WORKLOG_AUTHORS) */
export const MAX_WORKLOG_AUTHORS = 20;

/** Kişilerin bütün projelerdeki worklog'ları: yetkili projeler ayrıntılı, diğerleri gün toplamı */
export const fetchJiraAuthorWorklogs = (request: { authors: string[]; from: string; to: string; timeZone: string }, authMode: AiAuthMode): Promise<{ entries: JiraAuthorWorklog[]; hidden: JiraHiddenWorklog[] }> =>
    post<{ entries: JiraAuthorWorklog[]; hidden: JiraHiddenWorklog[] }>('jira-worklogs', { ...request, authors: request.authors.slice(0, MAX_WORKLOG_AUTHORS) }, authMode, true)
        .then(r => ({ entries: r.entries || [], hidden: r.hidden || [] }));

/** Sunucunun tek istekte kabul ettiği en çok kayıt sayısı */
export const MAX_WORKLOG_KEYS = 50;

/** Belirli kayıtların tüm worklog'ları (kim kaç saat: billing hours); en çok 50 anahtar */
export const fetchJiraIssueWorklogs = (keys: string[], authMode: AiAuthMode, detail?: { timeZone: string }): Promise<{ entries: JiraIssueWorklog[]; missing: string[] }> =>
    post<{ entries: JiraIssueWorklog[]; missing: string[] }>('jira-worklogs', { keys: keys.slice(0, MAX_WORKLOG_KEYS), incremental: true, ...(detail ? { detail: true, timeZone: detail.timeZone } : {}) }, authMode, true)
        .then(r => ({ entries: r.entries || [], missing: r.missing || [] }));

/** Sunucunun döndürdüğü sadeleştirilmiş Jira kaydı (bkz. server/integrations/handler.ts) */
export interface JiraIssueRecord {
    key: string;
    summary: string;
    description: string;
    issueType: string;
    status: string;
    statusCategory: 'new' | 'indeterminate' | 'done' | null;
    priority: string;
    created: string | null;
    resolved: string | null;
    components: string[];
    labels: string[];
    fixVersions: string[];
    originalEstimateSeconds: number | null;
    timeSpentSeconds: number | null;
    historySummary?: JiraHistorySummary;
    remainingEstimateSeconds?: number | null;
    aggregateOriginalEstimateSeconds?: number | null;
    aggregateRemainingEstimateSeconds?: number | null;
    aggregateTimeSpentSeconds?: number | null;
    parentKey?: string;
    subtaskKeys?: string[];
    storyPoints: number | null;
    assignee: string;
    /** Kaydı açan (reporter); eski sunucu sürümleri göndermeyebilir */
    reporter?: string;
    /** Atanan kişinin e-postası (Jira gizlemiyorsa) */
    assigneeEmail?: string;
    blockedBy: string[];
    /** Jira bağlantıları: tür adı, yön (out: bu kayıttan karşıya) ve karşı kayıt */
    links?: { type: string; dir: 'in' | 'out'; key: string }[];
    /** Bağlı olduğu epic'in anahtarı */
    epicKey?: string;
    /** Durum geçişleri; `by` geçişi yapan kişi (eski sunucu sürümleri göndermeyebilir) */
    transitions: { at: string; by?: string; from: string; to: string; fromCategory: JiraIssueRecord['statusCategory']; toCategory: JiraIssueRecord['statusCategory'] }[];
    /** Jira'daki termin (duedate, YYYY-AA-GG); eski sunucu sürümleri göndermeyebilir */
    due?: string | null;
    /** Jira'da son güncellenme anı (ISO) */
    updated?: string | null;
}

export interface JiraIssuePage {
    issues: JiraIssueRecord[];
    total: number | null;
    next: string | null;
}

/** Jira kayıt geçmişinden bir sayfa; hız sınırına takılırsa bekleyip yeniden dener */
export const fetchJiraIssuesPage = async (
    o: { projectKey: string; scope: 'done' | 'all'; since?: string; cursor?: string | null; filterId?: string },
    authMode: AiAuthMode,
    signal?: AbortSignal,
): Promise<JiraIssuePage> => {
    for (let attempt = 0; ; attempt++) {
        let res: Response;
        try {
            res = await fetch(`${BASE}/jira-issues`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(await authHeaders(authMode)) },
                body: JSON.stringify({ projectKey: o.projectKey, scope: o.scope, since: o.since, cursor: o.cursor ?? undefined, ...(o.filterId ? { filterId: o.filterId } : {}) }),
                signal,
            });
        } catch (e) {
            if ((e as Error)?.name === 'AbortError') throw e;
            throw new Error('Sunucuya ulaşılamadı.');
        }
        if (res.status === 429 && attempt < 3) {
            await sleep(Math.min(60, Number(res.headers.get('retry-after')) || 5) * 1000, signal);
            continue;
        }
        const j = await res.json().catch(() => ({})) as Partial<JiraIssuePage> & { error?: string };
        if (!res.ok) {
            if (res.status === 401) throw new Error(authMode === 'token' ? 'Erişim kodu gerekli: AI asistan panelinden erişim kodunu girin.' : 'Oturum açmanız gerekiyor.');
            throw new Error(j.error || `İstek başarısız (${res.status}).`);
        }
        return { issues: j.issues || [], total: typeof j.total === 'number' ? j.total : null, next: j.next || null };
    }
};

/** Jira'da açılacak kayıt (uygulama alanları; Jira adlarıyla sunucuda eşlenir) */
export interface JiraCreateInput {
    ref: string;
    summary: string;
    description?: string;
    issueType?: string;
    priority?: string;
    component?: string;
    estimateHours?: number;
}
export interface JiraCreateResult {
    ref: string;
    key?: string;
    error?: string;
    dropped?: string[];
}

/** Kayıtları Jira'da açar (en çok 50); her kayıt için anahtar ya da hata döner. Hız sınırında bekleyip yeniden dener. */
export const createJiraIssues = async (projectKey: string, issues: JiraCreateInput[], authMode: AiAuthMode, signal?: AbortSignal): Promise<JiraCreateResult[]> => {
    for (let attempt = 0; ; attempt++) {
        let res: Response;
        try {
            res = await fetch(`${BASE}/jira-create`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(await authHeaders(authMode)) },
                body: JSON.stringify({ projectKey, issues }),
                signal,
            });
        } catch (e) {
            if ((e as Error)?.name === 'AbortError') throw e;
            throw new Error('Sunucuya ulaşılamadı.');
        }
        // 429 kayıt açılmadan döner: beklemek güvenli
        if (res.status === 429 && attempt < 3) {
            await sleep(Math.min(60, Number(res.headers.get('retry-after')) || 5) * 1000, signal);
            continue;
        }
        const j = await res.json().catch(() => ({})) as { results?: JiraCreateResult[]; error?: string };
        if (!res.ok) {
            if (res.status === 401) throw new Error(authMode === 'token' ? 'Erişim kodu gerekli: AI asistan panelinden erişim kodunu girin.' : 'Oturum açmanız gerekiyor.');
            throw new Error(j.error || `İstek başarısız (${res.status}).`);
        }
        return j.results || [];
    }
};

// ---------------------------------------------------------------- Jira canlı eşitleme

/** Eşitleme kaynağı: proje, etiket(ler) ve/veya kayıtlı filtre (en az biri) */
export interface JiraSyncSource {
    projectKey?: string;
    labels?: string[];
    filterId?: string;
    /** Serbest metin (özet/açıklama/yorum); tek başına kaynak sayılmaz, yukarıdakilerden biriyle birlikte */
    text?: string;
    duePeriod?: DayRange;
}
export interface JiraMeta {
    user: string;
    projects: { key: string; name: string }[];
    filters: { id: string; name: string; jql: string }[];
}
export interface JiraSyncPage extends JiraIssuePage {
    /** İstenen ama Jira'da bulunamayan (silinmiş / taşınmış) anahtarlar */
    missing: string[];
}
/** Jira'ya yazılabilen değişiklikler (bkz. server/integrations/handler.ts) */
export interface JiraUpdateChanges {
    summary?: string;
    priority?: string;
    dueDate?: string | null;
    estimateHours?: number;
    remainingEstimateHours?: number;
    status?: 'new' | 'indeterminate' | 'done';
    comment?: string;
    /** Hedef Jira durum adı (ör. TESTING); verilirse geçiş buna göre seçilir */
    statusName?: string;
    /** Geçişte yazılacak çözüm */
    resolution?: string;
    /** Etiketlerin tamamı (Jira'daki liste bununla değiştirilir) */
    labels?: string[];
    /** Bileşen adları (Jira projesinde tanımlı olmalı) */
    components?: string[];
    /** Düzeltme sürümü adları (Jira projesinde tanımlı olmalı) */
    fixVersions?: string[];
}
export interface JiraUpdateResult {
    applied: string[];
    errors: { field: string; message: string }[];
    issue?: JiraIssueRecord;
}

/** jira-sync ucu; okuma işlemleri hız sınırında bekleyip yeniden dener (güncelleme yeniden denenmez) */
const jiraSync = async <T>(body: Record<string, unknown>, authMode: AiAuthMode, signal?: AbortSignal): Promise<T> => {
    for (let attempt = 0; ; attempt++) {
        let res: Response;
        try {
            res = await fetch(`${BASE}/jira-sync`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(await authHeaders(authMode)) },
                body: JSON.stringify(body),
                signal,
            });
        } catch (e) {
            if ((e as Error)?.name === 'AbortError') throw e;
            throw new Error('Sunucuya ulaşılamadı.');
        }
        // 429 işlem yapılmadan döner: beklemek güvenli
        if (res.status === 429 && attempt < 3) {
            await sleep(Math.min(60, Number(res.headers.get('retry-after')) || 5) * 1000, signal);
            continue;
        }
        const j = await res.json().catch(() => ({})) as T & { error?: string };
        if (!res.ok) {
            if (res.status === 401) throw new Error(authMode === 'token' ? 'Erişim kodu gerekli: AI asistan panelinden erişim kodunu girin.' : 'Oturum açmanız gerekiyor.');
            throw new Error(j.error || `İstek başarısız (${res.status}).`);
        }
        return j;
    }
};

/** Bağlantı sınaması ve kaynak seçenekleri (jeton sahibi, projeler, sık kullanılan filtreler) */
export const fetchJiraMeta = (authMode: AiAuthMode, signal?: AbortSignal): Promise<JiraMeta> =>
    jiraSync<Partial<JiraMeta>>({ op: 'meta' }, authMode, signal).then(m => ({ user: m.user || '', projects: m.projects || [], filters: m.filters || [] }));

export const fetchJiraSprintBoards = (projectKey: string, authMode: AiAuthMode, signal?: AbortSignal): Promise<JiraAgileList<JiraAgileBoard>> =>
    jiraSync({ op: 'sprintBoards', projectKey }, authMode, signal);

export const fetchJiraBoardSprints = (projectKey: string, boardId: number, state: string, authMode: AiAuthMode, signal?: AbortSignal): Promise<JiraAgileList<JiraSprint>> =>
    jiraSync({ op: 'boardSprints', projectKey, boardId, state }, authMode, signal);

export const fetchJiraSprintIssues = (projectKey: string, sprintId: number, cursor: string | null, authMode: AiAuthMode, signal?: AbortSignal): Promise<JiraIssuePage> =>
    jiraSync({ op: 'sprintIssues', projectKey, sprintId, cursor }, authMode, signal);

/** Kapsamlı okuma: `keys` (anahtarı bilinen kayıtların güncel hâli) ya da `source` (kaynaktaki açık kayıtlar, sayfa sayfa) */
export const fetchJiraSyncPage = (
    o: { keys: string[] } | { source: JiraSyncSource; cursor?: string | null; openOnly?: boolean; pageSize?: number },
    authMode: AiAuthMode,
    signal?: AbortSignal,
): Promise<JiraSyncPage> =>
    jiraSync<Partial<JiraSyncPage>>({
        op: 'search',
        ...('keys' in o ? { keys: o.keys } : { source: o.source, cursor: o.cursor ?? undefined, openOnly: o.openOnly ?? true, ...(o.pageSize ? { pageSize: o.pageSize } : {}) }),
    }, authMode, signal)
        .then(j => ({ issues: j.issues || [], total: typeof j.total === 'number' ? j.total : null, next: j.next || null, missing: j.missing || [] }));

/** Jira kaydını günceller (alan, durum geçişi, yorum, worklog); sonuç alan bazında döner */
export const updateJiraIssue = (key: string, changes: JiraUpdateChanges, authMode: AiAuthMode, signal?: AbortSignal): Promise<JiraUpdateResult> =>
    jiraSync<Partial<JiraUpdateResult>>({ op: 'update', key, changes }, authMode, signal).then(r => ({ applied: r.applied || [], errors: r.errors || [], issue: r.issue }));

export interface NotifyResult {
    teams?: string; // 'sent' | 'not_configured' | hata metni
    email?: string;
    slack?: string;
    notion?: string;
    rejected?: string[];
}

export const sendNotification = (
    o: { subject: string; text: string; html?: string; teams?: boolean; email?: { to?: string[]; bcc?: string[] }; slack?: boolean; notion?: boolean; sections?: { title: string; summary?: string; lines: string[] }[] },
    authMode: AiAuthMode,
): Promise<NotifyResult> => post<NotifyResult>('notify', o, authMode);

/** Bildirim sonucunu kullanıcıya tek cümleyle anlatır */
export const describeNotify = (r: NotifyResult): { ok: boolean; text: string } => {
    const parts: string[] = [];
    let ok = true;
    const one = (label: string, v?: string) => {
        if (!v) return;
        if (v === 'sent') parts.push(`${label} gönderildi`);
        else if (v === 'not_configured') { ok = false; parts.push(`${label} sunucuda yapılandırılmadı`); }
        else { ok = false; parts.push(`${label} gönderilemedi: ${v}`); }
    };
    one('Teams', r.teams);
    one('Slack', r.slack);
    one('Notion', r.notion);
    one('E-posta', r.email);
    if (r.rejected?.length) parts.push(`kurum dışı adresler atlandı: ${r.rejected.join(', ')}`);
    return { ok, text: parts.length ? `${parts.join('; ')}.` : 'Gönderilecek kanal seçilmedi.' };
};

const historyCache = new Map<string, { until: number; entries: JiraHistoryEntry[] }>();

export const fetchJiraIssueHistory = async (key: string, authMode: AiAuthMode, signal?: AbortSignal): Promise<JiraHistoryEntry[]> => {
    const headers = await authHeaders(authMode);
    const normalized = key.trim().toUpperCase();
    const cacheKey = JSON.stringify([normalized, headers]);
    const cached = historyCache.get(cacheKey);
    if (cached && cached.until > Date.now()) return cached.entries;
    const res = await fetch(`${BASE}/jira-history?key=${encodeURIComponent(normalized)}`, { headers, signal, cache: 'no-store' });
    const result = await res.json().catch(() => ({})) as { entries?: JiraHistoryEntry[]; error?: string };
    if (!res.ok) throw new Error(result.error || `Jira geçmişi alınamadı (HTTP ${res.status}).`);
    const entries = result.entries || [];
    if (historyCache.size >= 24) historyCache.delete(historyCache.keys().next().value!);
    historyCache.set(cacheKey, { entries, until: Date.now() + 10 * 60_000 });
    return entries;
};
