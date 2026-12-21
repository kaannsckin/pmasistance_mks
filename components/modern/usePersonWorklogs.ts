import { useCallback, useSyncExternalStore } from 'react';
import { Person } from '../../types';
import { fetchIntegrationHealth, fetchJiraAuthorWorklogs, JiraAuthorWorklog, JiraHiddenWorklog, MAX_WORKLOG_AUTHORS } from '../../utils/integrations';
import { personJiraId, RemotePersonWorklogs } from '../../utils/personWorklog';
import { getWorklogTimeZone } from '../../utils/workforce';

/**
 * Kişi bazlı Jira worklog'ları (bütün projeler). Yalnız oturumda, bellekte
 * tutulur; çalışma alanına yazılmaz (kayıt anahtarı ve özetler yalnız sorgulayan
 * kullanıcının yetkisine göre gelir). Yıl başına, kişi bazında birleşir: bir
 * kişiyi yeniden çekmek yalnız onun satırlarını yeniler.
 */

type Store = Map<number, RemotePersonWorklogs>;
let store: Store = new Map();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const emit = () => listeners.forEach(l => l());

const merge = (year: number, personIds: string[], ids: Map<string, string>, entries: JiraAuthorWorklog[], hidden: JiraHiddenWorklog[]) => {
    const prev = store.get(year);
    const replaced = new Set(personIds.map(p => ids.get(p)).filter(Boolean) as string[]);
    const keep = <T extends { requested?: string; author?: string }>(rows: T[], key: (r: T) => string) => rows.filter(r => !replaced.has(key(r).toLowerCase()));
    const next: RemotePersonWorklogs = {
        personIds: [...new Set([...(prev?.personIds || []), ...personIds])],
        entries: [...keep(prev?.entries || [], r => r.requested), ...entries],
        hidden: [...keep(prev?.hidden || [], r => r.author), ...hidden],
    };
    store = new Map(store).set(year, next);
    emit();
};

/** Bir yılı parçalara bölerek çeker; Jira "çok kayıt" derse aralığı ikiye böler */
const fetchSpan = async (authors: string[], from: string, to: string, timeZone: string, authMode: Parameters<typeof fetchJiraAuthorWorklogs>[1], depth = 0): Promise<{ entries: JiraAuthorWorklog[]; hidden: JiraHiddenWorklog[] }> => {
    try {
        return await fetchJiraAuthorWorklogs({ authors, from, to, timeZone }, authMode);
    } catch (e) {
        const msg = e instanceof Error ? e.message : '';
        if (depth >= 3 || !/fazla Jira kaydı/.test(msg) || from === to) throw e;
        const a = Date.parse(`${from}T00:00:00Z`), b = Date.parse(`${to}T00:00:00Z`);
        const mid = new Date(a + Math.floor((b - a) / 86400000 / 2) * 86400000).toISOString().slice(0, 10);
        const next = new Date(Date.parse(`${mid}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
        const [x, y] = await Promise.all([fetchSpan(authors, from, mid, timeZone, authMode, depth + 1), fetchSpan(authors, next, to, timeZone, authMode, depth + 1)]);
        return { entries: [...x.entries, ...y.entries], hidden: [...x.hidden, ...y.hidden] };
    }
};

/** Kişilerin yıl içindeki worklog'larını Jira'dan çeker; sonuç özetini döner */
export const loadPersonWorklogs = async (people: Person[], year: number): Promise<string> => {
    const withId = people.filter(p => personJiraId(p));
    if (!withId.length) throw new Error('Seçili kişilerin e-postası yok; Jira kişi sorgusu e-postayla yapılır (Veri havuzu).');
    const health = await fetchIntegrationHealth();
    if (!health.jira) throw new Error('Jira bağlantısı yapılandırılmadı.');
    const timeZone = getWorklogTimeZone();
    const today = new Date().toISOString().slice(0, 10);
    const from = `${year}-01-01`;
    const to = `${year}-12-31` < today ? `${year}-12-31` : today;
    if (from > to) throw new Error(`${year} henüz başlamadı.`);
    const ids = new Map(withId.map(p => [p.id, personJiraId(p)!]));
    let entries = 0, hidden = 0;
    for (let i = 0; i < withId.length; i += MAX_WORKLOG_AUTHORS) {
        const batch = withId.slice(i, i + MAX_WORKLOG_AUTHORS);
        const r = await fetchSpan(batch.map(p => ids.get(p.id)!), from, to, timeZone, health.authMode);
        merge(year, batch.map(p => p.id), ids, r.entries, r.hidden);
        entries += r.entries.length;
        hidden += r.hidden.length;
    }
    const skipped = people.length - withId.length;
    return `${withId.length} kişi, ${entries} kayıt${hidden ? `, ${hidden} gün kırılımı kapalı` : ''}${skipped ? ` · ${skipped} kişinin e-postası yok` : ''}`;
};

/** Yılın oturumda çekilmiş kişi bazlı worklog'ları ve yükleme işlevi */
export const usePersonWorklogs = (year: number) => {
    const remote = useSyncExternalStore(subscribe, () => store.get(year));
    const load = useCallback((people: Person[]) => loadPersonWorklogs(people, year), [year]);
    return { remote, load };
};

/** Testler için: önbelleği boşaltır */
export const resetPersonWorklogs = () => { store = new Map(); emit(); };
