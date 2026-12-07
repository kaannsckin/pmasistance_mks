import React, { useEffect, useMemo, useState } from 'react';
import { JiraFilterRef, JiraSyncDirection, JiraSyncFieldId, JiraSyncSettings, Project } from '../../types';
import { fetchIntegrationHealth, fetchJiraMeta, IntegrationHealth, JiraMeta } from '../../utils/integrations';
import { AUTO_SYNC_OPTIONS, JIRA_SYNC_EVENT, linkedSyncKeys, parseLabels, readSyncState } from '../../utils/planning/jiraSync';
import { DIRECTION_LABEL, EXCEL_TRACKING_FIELDS, fieldPolicy, JIRA_SYNC_FIELDS } from '../../utils/planning/jiraFieldSync';
import { JiraProjectSettings } from '../../utils/planning/jiraProjectSettings';
import { relativeTime } from '../../utils/recentChanges';
import { Icon } from './icons';
import { Field } from './ui';

/**
 * Proje ayarları › Jira: projenin bütün Jira ayarları tek yerde. Jira projesi,
 * alan bazında kaynak ve kayıtlı filtre (planlama ve eşitleme, testler, kayıt
 * geçmişi, RC planı · haftayı bitir), eşitleme kipi, alan yönleri (uygulama ↔ Jira) ve kişi ekleme.
 * Planlama, pano, testler gibi ekranlar bu ayarı kullanır, yalnız "Güncelle"
 * düğmesi taşır. Değişiklik sayfanın "Kaydet" düğmesiyle yazılır.
 */

interface Props {
    project: Project;
    value: JiraProjectSettings;
    onChange: (next: JiraProjectSettings) => void;
    disabled?: boolean;
}

const num = (v: number) => v.toLocaleString('tr-TR');

/** Kayıtlı filtre seçici: Jira'da favorilere eklenen filtreler ya da filtre numarası */
const FilterPicker: React.FC<{ id: string; value?: JiraFilterRef; meta: JiraMeta | null; disabled?: boolean; allowEmpty?: boolean; emptyLabel?: string; onChange: (f: JiraFilterRef | undefined) => void }> = ({ id, value, meta, disabled, allowEmpty = true, emptyLabel = '— seçilmedi —', onChange }) => {
    const cur = value?.id || '';
    if (meta?.filters.length) {
        return (
            <select id={id} className="m-input" value={cur} disabled={disabled} onChange={e => {
                const f = meta.filters.find(x => x.id === e.target.value);
                onChange(f ? { id: f.id, name: f.name } : e.target.value ? { id: e.target.value, name: value?.name } : undefined);
            }}>
                {(allowEmpty || !cur) && <option value="">{emptyLabel}</option>}
                {cur && !meta.filters.some(f => f.id === cur) && <option value={cur}>{value?.name || `#${cur}`}</option>}
                {meta.filters.map(f => <option key={f.id} value={f.id} title={f.jql}>{f.name}</option>)}
            </select>
        );
    }
    return (
        <input id={id} className="m-input" inputMode="numeric" value={cur} placeholder="Filtre no (ör. 12345)" disabled={disabled}
            onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 12); onChange(v ? { id: v, ...(v === value?.id && value.name ? { name: value.name } : {}) } : undefined); }} />
    );
};

const JiraSettingsPanel: React.FC<Props> = ({ project, value, onChange, disabled }) => {
    const [health, setHealth] = useState<IntegrationHealth | null>(null);
    const [meta, setMeta] = useState<JiraMeta | null>(null);
    const [metaError, setMetaError] = useState<string | null>(null);
    const [state, setState] = useState(() => readSyncState(project.id));
    const [labelText, setLabelText] = useState((value.sync.labels || []).join(', '));

    useEffect(() => {
        const c = new AbortController();
        fetchIntegrationHealth(c.signal).then(h => {
            setHealth(h);
            if (h.jira) fetchJiraMeta(h.authMode, c.signal).then(setMeta).catch(e => { if ((e as Error)?.name !== 'AbortError') setMetaError(e instanceof Error ? e.message : String(e)); });
        }).catch(() => undefined);
        const onState = () => setState(readSyncState(project.id));
        window.addEventListener(JIRA_SYNC_EVENT, onState);
        return () => { c.abort(); window.removeEventListener(JIRA_SYNC_EVENT, onState); };
    }, [project.id]);

    const sync = value.sync;
    const setSync = (patch: Partial<JiraSyncSettings>) => onChange({ ...value, sync: { ...sync, ...patch } });
    const shownFields = sync.fields ? fieldPolicy(sync) : fieldPolicy(undefined);
    const setField = (id: JiraSyncFieldId, d: JiraSyncDirection) => setSync({ fields: { ...shownFields, [id]: d } });
    const linked = useMemo(() => linkedSyncKeys(project.tasks, sync).length, [project.tasks, sync]);
    const pushes = !!sync.fields && Object.values(shownFields).some(d => d === 'push' || d === 'both');

    const projectSelect = (id: string, cur: string, onPick: (k: string) => void, emptyLabel = '— seçilmedi —') => (
        meta?.projects.length ? (
            <select id={id} className="m-input" value={cur.toUpperCase()} disabled={disabled} onChange={e => onPick(e.target.value)}>
                <option value="">{emptyLabel}</option>
                {cur && !meta.projects.some(p => p.key === cur.toUpperCase()) && <option value={cur.toUpperCase()}>{cur.toUpperCase()}</option>}
                {meta.projects.map(p => <option key={p.key} value={p.key}>{p.key} · {p.name}</option>)}
            </select>
        ) : (
            <input id={id} className="m-input uppercase" value={cur} maxLength={20} placeholder="Ör. MKS" disabled={disabled} onChange={e => onPick(e.target.value.replace(/\s/g, ''))} />
        )
    );

    return (
        <div className="flex flex-col gap-5">
            {health && !health.jira ? (
                <p role="status" className="m-0 rounded-xl m-fill-2 p-3.5 text-[14px] m-text-2">{health.unreachable ? 'Entegrasyon sunucusuna ulaşılamadı; ayarlar yine kaydedilebilir.' : 'Jira bağlantısı sunucuda yapılandırılmadı (JIRA_BASE_URL ve JIRA_TOKEN). Ayarlar kaydedilir, bağlantı kurulunca kullanılır.'}</p>
            ) : (
                <p className="m-0 text-[14px] m-text-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {meta ? <span className="m-ink-ok flex items-center gap-1"><Icon name="check" size={16} />Bağlı: {meta.user || 'Jira'}</span> : metaError ? <span className="m-ink-bad">{metaError}</span> : <span className="m-text-3">Bağlantı denetleniyor…</span>}
                    <span>Bağlı kayıt: <strong className="m-tabular">{num(linked)}</strong></span>
                    {health && <span className="m-text-3">Jira'ya yazma: {health.jiraUpdate ? 'açık' : 'kapalı (JIRA_ALLOW_UPDATE)'}</span>}
                </p>
            )}

            <section aria-labelledby="pj-project" className="flex flex-col gap-2">
                <h3 id="pj-project" className="m-0 text-[15px] font-semibold m-text">Jira projesi</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Proje anahtarı" htmlFor="pj-key" hint="Worklog, haftalık rapor, Jira sprintleri, kayıt geçmişi ve Jira'ya gönderme bu projeyi kullanır">
                        {projectSelect('pj-key', value.projectKey, k => onChange({ ...value, projectKey: k }))}
                    </Field>
                </div>
            </section>

            <section aria-labelledby="pj-areas" className="flex flex-col gap-3">
                <div>
                    <h3 id="pj-areas" className="m-0 text-[15px] font-semibold m-text">Alanlara göre kaynak ve filtre</h3>
                    <p className="m-0 mt-0.5 text-[13px] m-text-3">Her ekran kendi kaynağını kullanır; ör. test panosunun filtresi planlamanınkinden farklı olabilir. Filtre listesinde Jira'da favorilerinize eklediğiniz kayıtlı filtreler görünür.</p>
                </div>

                <div className="rounded-xl m-fill-2 p-3.5 flex flex-col gap-3">
                    <div>
                        <span className="text-[14.5px] font-semibold m-text">Planlama ve eşitleme</span>
                        <p className="m-0 text-[13px] m-text-3">Planlama, pano ve liste "Jira'dan güncelle" ile bu kaynaktan eşitlenir. Bağlı kayıtlar her zaman yenilenir; kaynak yeni kayıtlar ve termin aralığı eşitlemesi içindir.</p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <Field label="Proje" htmlFor="pj-sync-project">
                            {projectSelect('pj-sync-project', sync.projectKey || '', k => setSync({ projectKey: k || undefined }))}
                        </Field>
                        <Field label="Etiket(ler)" htmlFor="pj-sync-labels" hint="Virgülle ayırın; herhangi biri eşleşir">
                            <input id="pj-sync-labels" className="m-input" value={labelText} placeholder="Ör. mks-takip" disabled={disabled}
                                onChange={e => { setLabelText(e.target.value); const l = parseLabels(e.target.value); setSync({ labels: l.length ? l : undefined }); }} />
                        </Field>
                        <Field label="Kayıtlı filtre" htmlFor="pj-sync-filter">
                            <FilterPicker id="pj-sync-filter" meta={meta} disabled={disabled} value={sync.filterId ? { id: sync.filterId, name: sync.filterName } : undefined}
                                onChange={f => setSync({ filterId: f?.id, filterName: f?.name })} />
                        </Field>
                    </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="rounded-xl m-fill-2 p-3.5 flex flex-col gap-2">
                        <span className="text-[14.5px] font-semibold m-text">Testler</span>
                        <Field label="Test panosu filtresi" htmlFor="pj-test-filter" hint={project.testBoard ? 'Açık ve kapalı tüm kayıtlar okunur; kolon kuralları Testler › Kolonlar\'da.' : 'Seçilince Testler sekmesi varsayılan kolonlarla kurulur.'}>
                            <FilterPicker id="pj-test-filter" meta={meta} disabled={disabled} allowEmpty={!project.testBoard} value={value.testFilter} onChange={f => onChange({ ...value, testFilter: f })} />
                        </Field>
                    </div>
                    <div className="rounded-xl m-fill-2 p-3.5 flex flex-col gap-2">
                        <span className="text-[14.5px] font-semibold m-text">Kayıt geçmişi (tahmin eğitimi)</span>
                        <Field label="Geçmiş aktarım filtresi" htmlFor="pj-history-filter" hint="Planlama › Jira'dan geçmiş. Boşsa Jira projesinin bütün kayıtları; seçilirse proje + filtre.">
                            <FilterPicker id="pj-history-filter" meta={meta} disabled={disabled} emptyLabel="— tüm proje —" value={sync.historyFilter} onChange={f => setSync({ historyFilter: f })} />
                        </Field>
                    </div>
                    <div className="rounded-xl m-fill-2 p-3.5 flex flex-col gap-2">
                        <span className="text-[14.5px] font-semibold m-text">RC planı · haftayı bitir</span>
                        <Field label="Testler ve yeni kayıtlar filtresi" htmlFor="pj-rcplan-filter" hint="Planlama › RC planı › Haftayı bitir. Test durumları ve planda olmayan yeni kayıtlar bu filtreden okunur (ör. gib_test_aralık); açık ve kapalı tüm kayıtlar.">
                            <FilterPicker id="pj-rcplan-filter" meta={meta} disabled={disabled} value={sync.rcPlanFilter} onChange={f => setSync({ rcPlanFilter: f })} />
                        </Field>
                    </div>
                </div>
            </section>

            <section aria-labelledby="pj-mode" className="flex flex-col gap-2">
                <h3 id="pj-mode" className="m-0 text-[15px] font-semibold m-text">Eşitleme</h3>
                <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                    <label className="flex items-center gap-2.5 text-[15px] m-text min-h-[40px] cursor-pointer">
                        <input type="checkbox" className="w-4 h-4" checked={!!sync.discover} disabled={disabled} onChange={e => setSync({ discover: e.target.checked })} />
                        Planlama kaynağındaki yeni açık kayıtları da ekle
                    </label>
                    <Field label="Otomatik eşitleme" htmlFor="pj-auto">
                        <select id="pj-auto" className="m-input" value={sync.autoMinutes || 0} disabled={disabled} onChange={e => setSync({ autoMinutes: Number(e.target.value) })}>
                            {AUTO_SYNC_OPTIONS.map(m => <option key={m} value={m}>{m ? `${m} dakikada bir` : 'Kapalı (yalnız Güncelle ile)'}</option>)}
                        </select>
                    </Field>
                    <label className="flex items-center gap-2.5 text-[15px] m-text min-h-[40px] cursor-pointer">
                        <input type="checkbox" className="w-4 h-4" checked={!!sync.autoPeople} disabled={disabled} onChange={e => setSync({ autoPeople: e.target.checked || undefined })} />
                        Jira'daki atanan kişileri Veri Havuzu'na ve proje ekibine ekle
                    </label>
                </div>
            </section>

            <fieldset className="m-0 p-0 border-0 flex flex-col gap-2">
                <legend className="text-[15px] font-semibold m-text mb-1">Alanlar ve yön</legend>
                <p className="m-0 text-[13px] m-text-3">
                    Her alan için yön seçin. <strong>Uygulama → Jira</strong> ve <strong>Çift yönlü</strong> alanlar uygulamada değişince Jira'ya yazılır; etiket, bileşen ve sürüm de dahil (bileşen ve sürüm Jira projesinde tanımlı olmalı).
                    Çift yönlüde son eşitlemeden beri hangi taraf değiştiyse o kazanır; iki taraf da değiştiyse Jira esas alınır ve çakışma bildirilir.
                    {!sync.fields && ' Şu an eski davranış geçerli: tüm alanlar Jira\'dan alınır.'}
                </p>
                <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                    {JIRA_SYNC_FIELDS.map(f => (
                        <label key={f.id} className="flex items-center justify-between gap-3 text-[14px] m-text min-w-0" title={f.hint}>
                            <span className="truncate">{f.label}</span>
                            <select className="m-input max-w-[190px]" value={shownFields[f.id]} disabled={disabled} onChange={e => setField(f.id, e.target.value as JiraSyncDirection)}>
                                {(f.pushable ? ['off', 'pull', 'push', 'both'] as const : ['off', 'pull'] as const).map(d => <option key={d} value={d}>{DIRECTION_LABEL[d]}</option>)}
                            </select>
                        </label>
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="m-btn m-btn-gray" disabled={disabled} onClick={() => setSync({ fields: { ...EXCEL_TRACKING_FIELDS } })}>Excel takibi önerisi</button>
                    {sync.fields && <button type="button" className="m-btn m-btn-plain" disabled={disabled} onClick={() => setSync({ fields: undefined })}>Eski davranışa dön (tümü Jira'dan)</button>}
                    <span className="text-[13px] m-text-3">Öneri: durum, atanan, termin, harcanan süre ve sürüm Jira'dan; başlık, not, etiket ve öncelik Excel'de kalır.</span>
                </div>
                {pushes && health && !health.jiraUpdate && (
                    <p role="alert" className="m-0 text-[14px] m-ink-warn">Jira'ya yazan alan seçtiniz ama sunucuda JIRA_ALLOW_UPDATE kapalı; bu alanlar yazılmaz, yalnız bekleyen olarak bildirilir.</p>
                )}
            </fieldset>

            {state && (
                <p role="status" className={`m-0 text-[14px] flex items-start gap-1.5 ${state.ok ? 'm-text-2' : 'm-ink-bad'}`}>
                    <Icon name={state.ok ? 'clock' : 'alert'} size={16} className="mt-0.5 shrink-0" />
                    <span>Son eşitleme {relativeTime(state.at)}: {state.text}</span>
                </p>
            )}
        </div>
    );
};

export default JiraSettingsPanel;
