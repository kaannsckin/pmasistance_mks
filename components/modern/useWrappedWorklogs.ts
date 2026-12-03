import { useEffect, useRef, useState } from 'react';
import { Person, Project } from '../../types';
import { fetchIntegrationHealth, fetchJiraTimesheet, JiraIssueWorklog } from '../../utils/integrations';
import { addDays } from '../../utils/calendarRange';
import { Identity, ownsProject } from '../../utils/rbac';
import { WrappedRow } from '../../utils/wrapped';
import { projectJiraKey } from './useJiraTimesheet';

export type WrappedDataState =
    | { status: 'loading'; done: number; total: number }
    | { status: 'ready'; rows: WrappedRow[]; source: 'jira' | 'stored'; notice?: string };

interface Options {
    projects: Project[];
    year: number;
    today: string;
    timeZone: string;
    identity: Identity;
    people: Person[];
    refresh: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Yılı aylara böler (bu yılsa bugüne kadar) */
export const yearChunks = (year: number, today: string): { start: string; end: string }[] => {
    const out: { start: string; end: string }[] = [];
    for (let m = 1; m <= 12; m++) {
        const start = `${year}-${pad(m)}-01`;
        if (start > today) break;
        const last = `${year}-${pad(m)}-${pad(new Date(year, m, 0).getDate())}`;
        out.push({ start, end: last < today ? last : today });
    }
    return out;
};

const midpoint = (start: string, end: string) => {
    const days = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
    return addDays(start, Math.floor(days / 2));
};

/** Sunucu 500 kayıt sınırına takılan aralığı ikiye bölüp yeniden dener */
const fetchRange = async (projectKey: string, start: string, end: string, timeZone: string, authMode: Parameters<typeof fetchJiraTimesheet>[1]): Promise<JiraIssueWorklog[]> => {
    try {
        return await fetchJiraTimesheet({ projectKey, from: start, to: end, timeZone }, authMode);
    } catch (e) {
        if (start === end || !/500/.test((e as Error).message)) throw e;
        const mid = midpoint(start, end);
        const [a, b] = await Promise.all([fetchRange(projectKey, start, mid, timeZone, authMode), fetchRange(projectKey, addDays(mid, 1), end, timeZone, authMode)]);
        return [...a, ...b];
    }
};

/** Görevlerde saklanan (eşitlenmiş) worklog'lar; projeler oturum kapsamına göre süzülmüş gelir */
export const storedWrappedRows = (projects: Project[], year: number): WrappedRow[] =>
    projects.flatMap(project => project.tasks.flatMap(task => (task.jiraWorklog?.entries || [])
        .filter(e => e.date.startsWith(`${year}-`))
        .map(e => ({ issueKey: (task.jiraId || task.id).toUpperCase(), summary: task.name, author: e.author, authorEmail: e.email?.trim().toLowerCase(),
            accountId: e.accountId, date: e.date, started: e.started, created: e.created, updated: e.updated, hours: e.hours, comment: e.comment, projectId: project.id }))));

const cache = new Map<string, WrappedDataState & { status: 'ready' }>();

/**
 * Wrapped için yılın Jira worklog'ları: projeler × aylar, en çok 3 istek
 * aynı anda. Görünürlük zaman çizelgesiyle aynıdır (useJiraTimesheet): Supabase
 * oturumunda sunucu uygular; aksi halde proje sahibi PY tüm kayıtları, diğerleri
 * kendi e-postasıyla girilenleri görür. Jira yoksa ya da hiç yanıt alınamazsa
 * görevlerde saklanan worklog'lara düşer.
 */
export const useWrappedWorklogs = ({ projects, year, today, timeZone, identity, people, refresh }: Options): WrappedDataState => {
    const linked = projects.filter(p => projectJiraKey(p));
    const email = people.find(person => person.id === identity.personId)?.email?.trim().toLowerCase();
    const requestKey = JSON.stringify([linked.map(p => p.id), year, today, timeZone, identity.role, identity.personId, email]);
    const [state, setState] = useState<{ key: string; value: WrappedDataState }>();
    const seenRefresh = useRef(refresh);

    useEffect(() => {
        // "Yenile" önbelleği atlar; ekrana geri dönüşte önbellekten açılır
        const forced = refresh !== seenRefresh.current;
        seenRefresh.current = refresh;
        const cached = !forced && cache.get(requestKey);
        if (cached) { setState({ key: requestKey, value: cached }); return; }
        let current = true;
        const chunks = linked.flatMap(project => yearChunks(year, today).map(range => ({ project, ...range })));
        const set = (value: WrappedDataState) => { if (current) setState({ key: requestKey, value }); };
        const stored = (notice?: string) => set({ status: 'ready', rows: storedWrappedRows(projects, year), source: 'stored', notice });
        void (async () => {
            if (!chunks.length) { stored(); return; }
            let health;
            try { health = await fetchIntegrationHealth(); } catch { health = undefined; }
            if (!health?.jira) { stored('Jira bağlantısı yapılandırılmadığı için görevlerde saklanan çalışma kayıtları kullanıldı.'); return; }
            const authMode = health.authMode;
            set({ status: 'loading', done: 0, total: chunks.length });
            const rows: WrappedRow[] = [];
            const errors: string[] = [];
            let done = 0, next = 0;
            const worker = async () => {
                while (current && next < chunks.length) {
                    const { project, start, end } = chunks[next++];
                    try {
                        const entries = await fetchRange(projectJiraKey(project)!, start, end, timeZone, authMode);
                        const visible = authMode === 'supabase' || ownsProject(project, identity) ? entries : entries.filter(row => !!email && row.authorEmail === email);
                        visible.forEach(e => rows.push({ issueKey: e.issueKey.toUpperCase(), summary: e.summary, author: e.author, authorEmail: e.authorEmail,
                            accountId: e.accountId, date: e.date, started: e.started, created: e.created, updated: e.updated, hours: e.hours, comment: e.comment, projectId: project.id }));
                    } catch (e) {
                        errors.push(`${project.name} ${start.slice(0, 7)}: ${(e as Error).message}`);
                    }
                    set({ status: 'loading', done: ++done, total: chunks.length });
                }
            };
            await Promise.all(Array.from({ length: Math.min(3, chunks.length) }, worker));
            if (!current) return;
            if (errors.length === chunks.length) { stored(`Jira'dan kayıt alınamadı (${errors[0]}); görevlerde saklanan çalışma kayıtları kullanıldı.`); return; }
            const value = { status: 'ready' as const, rows, source: 'jira' as const,
                notice: errors.length ? `${errors.length} dönem alınamadı, özet eksik olabilir. İlk hata: ${errors[0]}` : undefined };
            if (!errors.length) cache.set(requestKey, value);
            set(value);
        })();
        return () => { current = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requestKey, refresh]);

    return state?.key === requestKey ? state.value : { status: 'loading', done: 0, total: 0 };
};
