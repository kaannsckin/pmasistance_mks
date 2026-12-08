import { describe, expect, it } from 'vitest';
import { JiraSyncSettings, Task, TaskStatus } from '../../types';
import { JiraIssueRecord, JiraSyncPage } from '../integrations';
import { applyJiraSync, collectJiraSync, SOURCE_MANUAL_LIMIT, SyncProgress, diffToChanges, hasSyncWork, jiraDiff, linkedOpenKeys, parseLabels, pullIssueIntoTasks, runFullSync, runProjectSync, sourceLabel, sourceOf, syncDue, syncSummary } from './jiraSync';

const task = (id: string, jiraId: string, status = TaskStatus.InProgress, extra: Partial<Task> = {}): Task => ({
    id, name: `Görev ${id}`, jiraId, status, availability: true, priority: 'Medium', version: 2, predecessor: null, unit: 'Yazılım', resourceName: 'Ayşe', time: { best: 1, avg: 2, worst: 3 }, notes: '', ...extra,
});
const issue = (key: string, category: JiraIssueRecord['statusCategory'] = 'indeterminate', extra: Partial<JiraIssueRecord> = {}): JiraIssueRecord => ({
    key, summary: `Jira ${key}`, description: '', issueType: 'Görev', status: category === 'done' ? 'Kapandı' : 'Devam Ediyor', statusCategory: category, priority: 'Medium', created: '2026-10-01T08:00:00.000Z',
    resolved: category === 'done' ? '2026-11-12T10:00:00.000Z' : null, components: [], labels: [], fixVersions: [], originalEstimateSeconds: null, timeSpentSeconds: null, storyPoints: null, assignee: 'Ayşe', blockedBy: [], transitions: [], due: null, ...extra,
});
const OPTS = { importedAt: '2026-11-13T08:00:00.000Z', defaultUnit: 'Genel' };
const page = (issues: JiraIssueRecord[], next: string | null = null, missing: string[] = []): JiraSyncPage => ({ issues, total: issues.length, next, missing });

describe('Jira canlı eşitleme', () => {
    const tasks = [task('a', 'DEMO-1'), task('b', 'demo-2', TaskStatus.ToDo), task('c', 'DEMO-3', TaskStatus.Done), task('d', ''), task('e', 'serbest metin')];

    it('tarih aralığında yalnız kaynaktan gelen Jira kayıtlarını çeker ve günceller', async () => {
        const range = { start: '2026-12-01', end: '2026-12-31' };
        const settings: JiraSyncSettings = { filterId: '7', discover: false, autoMinutes: 15, fields: { summary: 'push', status: 'pull' } };
        const calls: unknown[] = [];
        const writes: string[] = [];
        const fetched = [issue('DEMO-1', 'done', { due: range.start }), issue('DEMO-99', 'new', { due: range.end })];
        const r = await runFullSync({ tasks, resources: [], jiraSync: settings }, async o => {
            calls.push(o);
            return page(fetched);
        }, async key => {
            writes.push(key);
            return { applied: ['summary'], errors: [] };
        }, { period: range });
        expect(calls).toEqual([{ source: { filterId: '7', duePeriod: range }, cursor: null, openOnly: false }]);
        expect(writes).toEqual(['DEMO-1']);
        expect(r.addNew).toBe(false);
        expect(r.preview.closed).toBe(1);
        expect(r.preview.added).toBe(0);
    });

    it('yalnız Jira anahtarlı açık kayıtlar yenilenir; kaynak ancak keşif açıkken sorgulanır', async () => {
        expect(linkedOpenKeys(tasks)).toEqual(['DEMO-1', 'DEMO-2']);
        expect(parseLabels(' demo-takip, acil  acil;x ')).toEqual(['demo-takip', 'acil', 'x']);
        expect(sourceOf({ discover: false, autoMinutes: 0 })).toBeNull();
        expect(sourceLabel({ projectKey: 'demo', labels: ['a'], filterId: '7', filterName: 'Açıklar', discover: true, autoMinutes: 5 })).toBe('proje DEMO · etiket a · filtre Açıklar');

        const calls: unknown[] = [];
        const r = await collectJiraSync(tasks, { labels: ['demo-takip'], discover: false, autoMinutes: 0 }, async o => { calls.push(o); return page([issue('DEMO-1'), issue('DEMO-2', 'done')], null, []); });
        expect(calls).toEqual([{ keys: ['DEMO-1', 'DEMO-2'] }]); // kaynak sorgulanmadı, kapanmış DEMO-3 istenmedi
        expect(r).toMatchObject({ fromSource: 0, truncated: false, missing: [] });
    });

    it('keşif: kaynak sayfa sayfa, kaynakta dönmeyen bağlı kayıtlar anahtarla tamamlanır', async () => {
        const settings: JiraSyncSettings = { projectKey: 'demo', labels: ['demo-takip'], discover: true, autoMinutes: 15 };
        const calls: unknown[] = [];
        const r = await collectJiraSync(tasks, settings, async o => {
            calls.push(o);
            if ('keys' in o) return page([issue('DEMO-2', 'done')], null, []);
            return o.cursor ? page([issue('DEMO-9')]) : page([issue('DEMO-1')], '100');
        });
        expect(calls).toEqual([
            { source: { projectKey: 'DEMO', labels: ['demo-takip'] }, cursor: null },
            { source: { projectKey: 'DEMO', labels: ['demo-takip'] }, cursor: '100' },
            { keys: ['DEMO-2'] }, // DEMO-1 kaynaktan geldi; DEMO-2 açık listede yok → kapanmış olabilir
        ]);
        expect(r.issues.map(i => i.key)).toEqual(['DEMO-1', 'DEMO-9', 'DEMO-2']);
        expect(r.fromSource).toBe(2);
    });

    it('kaynak: elle eşitleme tamamını okur, ilerleme bildirir; otomatik sınırda, durdurulunca sayfa sonunda kalır', async () => {
        const settings: JiraSyncSettings = { projectKey: 'demo', discover: true, autoMinutes: 0 };
        // 125 sayfa × 100 kayıt (12.500 kayıt), sayfa imleci = sayfa numarası; Jira Server/DC toplamı bildirir
        const fetch = async (o: Parameters<Parameters<typeof collectJiraSync>[2]>[0]) => {
            if ('keys' in o) return page([], null, []);
            const n = Number(o.cursor || 0);
            return { ...page(Array.from({ length: 100 }, (_, i) => issue(`DEMO-${n * 100 + i + 1}`)), n < 124 ? String(n + 1) : null), total: 12500 };
        };
        // otomatik eşitleme (varsayılan sınır): 5.000'de durur
        const auto = await collectJiraSync([], settings, fetch);
        expect(auto).toMatchObject({ fromSource: 5000, scanned: 5000, truncated: true, stopped: false, sourceTotal: 12500 });
        expect(syncSummary({ added: 0, updated: 0, unchanged: 0, closed: 0 }, auto)).toContain('kaynaktan 5.000 / 12.500 açık kayıt okundu (otomatik eşitleme sınırı 5.000');
        // elle: sınır yüksek, soru yok; hepsi gelir, ilerleme sayfa sayfa
        const seen: SyncProgress[] = [];
        const all = await collectJiraSync([], settings, fetch, { limit: SOURCE_MANUAL_LIMIT, onProgress: p => seen.push(p) });
        expect(all).toMatchObject({ fromSource: 12500, truncated: false, sourceTotal: 12500 });
        expect(new Set(all.issues.map(i => i.key)).size).toBe(12500);
        expect(seen[0]).toEqual({ phase: 'source', done: 0, total: null });
        expect(seen.at(-1)).toEqual({ phase: 'source', done: 12500, total: 12500 });
        expect(syncSummary({ added: 0, updated: 0, unchanged: 12500, closed: 0 }, all)).toContain('kaynaktaki 12.500 açık kaydın tamamı okundu');
        // durdur: o sayfa biter, okunanlar döner
        let pages = 0;
        const stopped = await collectJiraSync([], settings, async o => { pages++; return fetch(o); }, { limit: SOURCE_MANUAL_LIMIT, shouldStop: () => pages >= 30 });
        expect(stopped).toMatchObject({ fromSource: 3000, truncated: true, stopped: true });
        expect(syncSummary({ added: 3000, updated: 0, unchanged: 0, closed: 0 }, stopped)).toContain('durduruldu: kaynaktan 3.000 / 12.500 açık kayıt okundu');
        // sınır kadar kayıtlı kaynakta kesilme yok
        const exact = await collectJiraSync([], settings, async o => ('keys' in o ? page([], null, []) : page(Array.from({ length: 100 }, (_, i) => issue(`DEMO-${Number(o.cursor || 0) * 100 + i + 1}`)), Number(o.cursor || 0) < 49 ? String(Number(o.cursor || 0) + 1) : null)));
        expect(exact).toMatchObject({ fromSource: 5000, truncated: false });
    });

    it('kaynak: okuma sırasında sayfalar kayarsa aynı kayıt bir kez alınır', async () => {
        const settings: JiraSyncSettings = { projectKey: 'demo', discover: true, autoMinutes: 0 };
        const r = await collectJiraSync([], settings, async o => ('keys' in o ? page([], null, [])
            : o.cursor ? page([issue('DEMO-2'), issue('DEMO-3')]) : page([issue('DEMO-1'), issue('DEMO-2')], '2')));
        expect(r.issues.map(i => i.key)).toEqual(['DEMO-1', 'DEMO-2', 'DEMO-3']);
        expect(r.fromSource).toBe(3);
    });

    it('uygulama: Jira\'da kapanan kayıt kapanır, planlama alanları korunur; keşif kapalıyken yeni kayıt eklenmez', () => {
        const issues = [issue('DEMO-1', 'indeterminate', { summary: 'Yeni başlık' }), issue('DEMO-2', 'done'), issue('DEMO-9')];
        const off = applyJiraSync(tasks, issues, OPTS, false);
        expect(off).toMatchObject({ added: 0, updated: 2, closed: 1 });
        expect(off.tasks.find(t => t.id === 'a')).toMatchObject({ name: 'Yeni başlık', version: 2, time: { best: 1, avg: 2, worst: 3 } });
        expect(off.tasks.find(t => t.id === 'b')).toMatchObject({ status: TaskStatus.Done, resolvedAt: '2026-11-12T10:00:00.000Z' });
        const on = applyJiraSync(tasks, issues, OPTS, true);
        expect(on.added).toBe(1);
        expect(on.tasks.at(-1)).toMatchObject({ jiraId: 'DEMO-9', id: 'jira-demo-9' });
        // İkinci tur: değişiklik yok
        expect(applyJiraSync(off.tasks, issues, OPTS, false)).toMatchObject({ added: 0, updated: 0, closed: 0 });
        expect(syncSummary(off, { missing: ['DEMO-4'], truncated: false })).toBe("2 kayıt güncellendi · 1 kayıt Jira'da kapanmış · Jira'da bulunamayan: DEMO-4");
        expect(syncSummary({ added: 0, updated: 0, unchanged: 3, closed: 0 }, { missing: [], truncated: false })).toBe('değişiklik yok (3 kayıt güncel)');
    });

    it('çalıştırma önizler; otomatik eşitleme zamanı', async () => {
        const project = { tasks, resources: [{ unit: 'Yazılım' }, { unit: 'Yazılım' }, { unit: 'Test' }], jiraSync: { discover: false, autoMinutes: 15 } };
        const r = await runProjectSync(project, async () => page([issue('DEMO-2', 'done')], null, ['DEMO-1']), undefined, new Date('2026-11-13T08:00:00Z'));
        expect(r).toMatchObject({ addNew: false, opts: { defaultUnit: 'Yazılım', importedAt: '2026-11-13T08:00:00.000Z' }, preview: { updated: 1, closed: 1 }, fetched: { missing: ['DEMO-1'] } });
        expect(hasSyncWork(project)).toBe(true);
        expect(hasSyncWork({ tasks: [task('x', '')], jiraSync: { discover: true, autoMinutes: 5 } })).toBe(false); // kaynak yok
        expect(hasSyncWork({ tasks: [], jiraSync: { labels: ['a'], discover: true, autoMinutes: 5 } })).toBe(true);

        const now = Date.parse('2026-11-13T08:00:00Z');
        expect(syncDue({ discover: false, autoMinutes: 0 }, null, now)).toBe(false);
        expect(syncDue(project.jiraSync, null, now)).toBe(true);
        expect(syncDue(project.jiraSync, '2026-11-13T07:50:00Z', now)).toBe(false);
        expect(syncDue(project.jiraSync, '2026-11-13T07:45:00Z', now)).toBe(true);
    });

    it('fark ve Jira\'ya yazılacak değişiklikler; Jira\'daki hâli almak termini de getirir', () => {
        const t = task('a', 'DEMO-1', TaskStatus.Done, { name: 'Uygulamadaki ad', priority: 'High', dueDate: '2026-12-01' });
        const i = issue('DEMO-1', 'indeterminate', { summary: 'Jira adı', priority: 'Low', due: '2026-11-20' });
        const diff = jiraDiff(t, i);
        expect(diff.map(d => d.field)).toEqual(['summary', 'priority', 'status', 'dueDate']);
        expect(diff[2]).toMatchObject({ local: 'Kapandı', remote: 'Devam Ediyor' });
        expect(diffToChanges(t, ['summary', 'status', 'dueDate'])).toEqual({ summary: 'Uygulamadaki ad', status: 'done', dueDate: '2026-12-01' });
        expect(diffToChanges({ ...t, dueDate: undefined }, ['dueDate'])).toEqual({ dueDate: null });
        expect(jiraDiff(task('a', 'DEMO-1', TaskStatus.InProgress, { name: 'Jira DEMO-1' }), issue('DEMO-1'))).toEqual([]);
        // Etiket, bileşen ve sürüm de Jira'ya yazılabilen farklardır (liste sırası önemsiz)
        const tl = task('a', 'DEMO-1', TaskStatus.InProgress, { name: 'Jira DEMO-1', labels: ['b', 'a'], components: ['Sunucu'], fixVersion: '8.2' });
        const il = issue('DEMO-1', 'indeterminate', { labels: ['a', 'b'], components: [], fixVersions: ['8.1'] });
        expect(jiraDiff(tl, il).map(d => d.field)).toEqual(['components', 'fixVersion']);
        expect(diffToChanges(tl, ['labels', 'components', 'fixVersion'])).toEqual({ labels: ['b', 'a'], components: ['Sunucu'], fixVersions: ['8.2'] });

        const pulled = pullIssueIntoTasks([t, task('z', 'DEMO-5')], i, OPTS);
        expect(pulled[0]).toMatchObject({ name: 'Jira adı', priority: 'Low', status: TaskStatus.InProgress, dueDate: '2026-11-20' });
        expect(pulled[1]).toEqual(task('z', 'DEMO-5'));
        expect('dueDate' in pullIssueIntoTasks([t], { ...i, due: null }, OPTS)[0]).toBe(false);
    });
});
