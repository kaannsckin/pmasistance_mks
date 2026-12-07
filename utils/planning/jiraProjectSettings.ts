import { JiraFilterRef, JiraSyncSettings, Project } from '../../types';
import { defaultTestSettings } from '../testBoard';

/**
 * Projenin Jira ayarlarının tamamı (Proje ayarları › Jira): Jira projesi,
 * alan bazında kaynak / filtre (planlama ve eşitleme, testler, kayıt geçmişi,
 * RC planı · haftayı bitir),
 * eşitleme kipi ve alan yönleri. Diğer ekranlar bu ayarı okur, yalnız
 * "Güncelle" düğmesi taşır.
 */
export interface JiraProjectSettings {
    /** Projenin Jira anahtarı: worklog, haftalık rapor, sprintler ve kayıt geçmişi bunu kullanır */
    projectKey: string;
    /** Planlama / canlı eşitleme (kaynak, kip, alan yönleri) */
    sync: JiraSyncSettings;
    /** Test panosunun kayıtlı filtresi */
    testFilter?: JiraFilterRef;
}

const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{1,19}$/;
const LABEL_RE = /^[^\s"\\,()]{1,100}$/;
const FILTER_RE = /^\d{1,12}$/;

/** Kayıtlı ayardan düzenlenecek taslak (son eşitleme damgası ayar değildir) */
export const jiraSettingsOf = (p: Pick<Project, 'jiraProjectKey' | 'jiraSync' | 'testBoard'>): JiraProjectSettings => {
    const { lastSyncAt: _at, ...sync } = p.jiraSync || { discover: false, autoMinutes: 0 };
    const tf = p.testBoard?.settings.filterId;
    return {
        projectKey: p.jiraProjectKey || p.jiraSync?.projectKey || '',
        sync: JSON.parse(JSON.stringify(sync)) as JiraSyncSettings,
        ...(tf ? { testFilter: { id: tf, ...(p.testBoard!.settings.filterName ? { name: p.testBoard!.settings.filterName } : {}) } } : {}),
    };
};

const cleanFilter = (f: JiraFilterRef | undefined): JiraFilterRef | undefined => {
    const id = f?.id.trim();
    return id ? { id, ...(f!.name?.trim() ? { name: f!.name.trim() } : {}) } : undefined;
};

/** Boş alanları atar, anahtarları büyük harfe çevirir (karşılaştırma ve kayıt biçimi) */
export const cleanJiraSettings = (s: JiraProjectSettings): JiraProjectSettings => {
    const sync = s.sync;
    const labels = [...new Set((sync.labels || []).map(l => l.trim()).filter(Boolean))];
    const filterId = sync.filterId?.trim();
    const history = cleanFilter(sync.historyFilter);
    const rcPlan = cleanFilter(sync.rcPlanFilter);
    const test = cleanFilter(s.testFilter);
    return {
        projectKey: s.projectKey.trim().toUpperCase(),
        sync: {
            ...(sync.projectKey?.trim() ? { projectKey: sync.projectKey.trim().toUpperCase() } : {}),
            ...(labels.length ? { labels } : {}),
            ...(filterId ? { filterId, ...(sync.filterName ? { filterName: sync.filterName } : {}) } : {}),
            discover: !!sync.discover,
            autoMinutes: sync.autoMinutes || 0,
            ...(sync.fields ? { fields: sync.fields } : {}),
            ...(sync.autoPeople ? { autoPeople: true } : {}),
            ...(history ? { historyFilter: history } : {}),
            ...(rcPlan ? { rcPlanFilter: rcPlan } : {}),
        },
        ...(test ? { testFilter: test } : {}),
    };
};

/** Geçersiz değerler (kayıt engellenir) */
export const jiraSettingsProblems = (s: JiraProjectSettings): string[] => {
    const c = cleanJiraSettings(s);
    return [
        c.projectKey && !KEY_RE.test(c.projectKey) ? 'Jira proje anahtarı geçersiz (ör. DEMO).' : '',
        c.sync.projectKey && !KEY_RE.test(c.sync.projectKey) ? 'Eşitleme kaynağındaki proje anahtarı geçersiz.' : '',
        (c.sync.labels || []).some(l => !LABEL_RE.test(l)) ? 'Etiket boşluk, tırnak, virgül ya da parantez içeremez.' : '',
        [c.sync.filterId, c.sync.historyFilter?.id, c.sync.rcPlanFilter?.id, c.testFilter?.id].some(id => id && !FILTER_RE.test(id)) ? 'Filtre numarası yalnız rakam olmalı.' : '',
        c.sync.discover && !c.sync.projectKey && !c.sync.labels?.length && !c.sync.filterId ? 'Yeni kayıt eklemek için planlama kaynağında proje, etiket ya da filtre seçin.' : '',
    ].filter(Boolean);
};

export const jiraSettingsChanged = (project: Pick<Project, 'jiraProjectKey' | 'jiraSync' | 'testBoard'>, draft: JiraProjectSettings): boolean =>
    JSON.stringify(cleanJiraSettings(jiraSettingsOf(project))) !== JSON.stringify(cleanJiraSettings(draft));

/**
 * Ayarı projeye yazar: eşitleme ayarı (son eşitleme damgası korunur), proje
 * anahtarı ve test filtresi. Test panosu yoksa filtre seçilince varsayılan
 * kolonlarla kurulur; filtre değişince eski kayıtlar bir sonraki
 * güncellemede yenilenir.
 */
export const applyJiraSettings = (p: Project, draft: JiraProjectSettings, now = new Date()): Project => {
    const s = cleanJiraSettings(draft);
    const out: Project = {
        ...p,
        jiraSync: { ...s.sync, ...(p.jiraSync?.lastSyncAt ? { lastSyncAt: p.jiraSync.lastSyncAt } : {}) },
    };
    if (s.projectKey) out.jiraProjectKey = s.projectKey; else delete out.jiraProjectKey;
    const tb = p.testBoard;
    if (s.testFilter) {
        const same = tb?.settings.filterId === s.testFilter.id;
        out.testBoard = tb
            ? { ...tb, settings: { ...tb.settings, filterId: s.testFilter.id, ...(s.testFilter.name ? { filterName: s.testFilter.name } : same && tb.settings.filterName ? { filterName: tb.settings.filterName } : {}) }, ...(same ? {} : { items: undefined, fetchedAt: undefined }) }
            : { settings: defaultTestSettings(s.testFilter.id, s.testFilter.name, now) };
        if (!same && out.testBoard.settings.filterName && !s.testFilter.name) delete out.testBoard.settings.filterName;
    }
    return out;
};

/** Denetim kaydı için kısa özet */
export const jiraSettingsSummary = (draft: JiraProjectSettings): string => {
    const s = cleanJiraSettings(draft);
    const src = [s.sync.projectKey && `proje ${s.sync.projectKey}`, s.sync.labels?.length && `etiket ${s.sync.labels.join(', ')}`, s.sync.filterId && `filtre ${s.sync.filterName || `#${s.sync.filterId}`}`].filter(Boolean).join(' + ');
    return [
        s.projectKey ? `Jira projesi ${s.projectKey}` : 'Jira projesi yok',
        `planlama: ${src || 'yalnız bağlı kayıtlar'}`,
        s.testFilter ? `testler: filtre ${s.testFilter.name || `#${s.testFilter.id}`}` : '',
        s.sync.historyFilter ? `geçmiş: filtre ${s.sync.historyFilter.name || `#${s.sync.historyFilter.id}`}` : '',
        s.sync.rcPlanFilter ? `RC planı: filtre ${s.sync.rcPlanFilter.name || `#${s.sync.rcPlanFilter.id}`}` : '',
        s.sync.autoMinutes ? `otomatik ${s.sync.autoMinutes} dk` : 'otomatik kapalı',
    ].filter(Boolean).join(' · ');
};
