import React, { useEffect, useRef, useState } from 'react';
import { JiraSyncSettings, Project } from '../../../types';
import { DayRange, formatRange } from '../../../utils/calendarRange';
import { fetchIntegrationHealth, fetchJiraSyncPage, IntegrationHealth, JiraIssueRecord, updateJiraIssue } from '../../../utils/integrations';
import { JiraImportOptions } from '../../../utils/planning/jiraImport';
import { JiraPushOutcome, runFullSync, sourceLabel, sourceOf, writeSyncState } from '../../../utils/planning/jiraSync';
import { Icon } from '../icons';
import { JiraMorePrompt } from '../JiraMoreDialog';

/**
 * Termin aralığını Jira ile eşitle (Takvim / Zaman çizelgesindeki seçili
 * aralık): planlama kaynağında Jira termin tarihi aralığa giren kayıtlar,
 * projenin kayıtlı Jira ayarına (Proje ayarları › Jira: kaynak, alan yönleri)
 * göre eşitlenir. Ayar burada değiştirilmez; yalnız aralıktaki yeni
 * kayıtların eklenip eklenmeyeceği seçilir.
 */

interface Props {
    project: Project;
    period: DayRange;
    onApply: (issues: JiraIssueRecord[], opts: JiraImportOptions, addNew: boolean, label: string, pushed?: JiraPushOutcome, settings?: JiraSyncSettings) => void;
    onClose: () => void;
    onOpenSettings?: () => void;
}

const num = (v: number) => v.toLocaleString('tr-TR');

const JiraSync: React.FC<Props> = ({ project, period, onApply, onClose, onOpenSettings }) => {
    const saved: JiraSyncSettings = project.jiraSync || { discover: false, autoMinutes: 0 };
    const [health, setHealth] = useState<IntegrationHealth | null>(null);
    const [discover, setDiscover] = useState(!!saved.discover);
    const [busy, setBusy] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    // Kaynakta 1000'den fazla kayıt: kademe sonunda devam sorusu (satır içinde)
    const [more, setMore] = useState<{ got: number; answer: (more: boolean) => void } | null>(null);
    const abort = useRef<AbortController | null>(null);

    useEffect(() => {
        const c = new AbortController();
        fetchIntegrationHealth(c.signal).then(setHealth).catch(() => undefined);
        return () => { c.abort(); abort.current?.abort(); };
    }, []);

    const settings: JiraSyncSettings = { ...saved, discover };
    const source = sourceOf(settings);
    const canRun = !!health?.jira && !!source && busy === null;

    const run = async () => {
        if (!health || !canRun) return;
        setError(null); setDone(null);
        const c = new AbortController();
        abort.current = c;
        setBusy(0);
        try {
            const update = health.jiraUpdate ? (key: string, changes: Parameters<typeof updateJiraIssue>[1]) => updateJiraIssue(key, changes, health.authMode, c.signal) : null;
            const confirmMore = (got: number) => new Promise<boolean>(resolve => setMore({ got, answer: m => { setMore(null); resolve(m); } }));
            const r = await runFullSync({ ...project, jiraSync: settings }, o => fetchJiraSyncPage(o, health.authMode, c.signal), update, setBusy, period, confirmMore);
            const label = formatRange(period);
            if (r.shouldApply) onApply(r.issues, r.opts, r.addNew, label, r.pushed, settings);
            writeSyncState(project.id, { at: new Date().toISOString(), ok: true, text: `${label} · ${r.text}` });
            setDone(r.text);
        } catch (e) {
            if ((e as Error)?.name !== 'AbortError') setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(null);
        }
    };

    return (
        <section aria-labelledby="js-title" className="m-surface rounded-2xl p-5 flex flex-col gap-3.5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 id="js-title" className="m-0 text-[17px] font-semibold m-text">Aralığı Jira ile eşitle</h3>
                    <p className="m-0 mt-0.5 text-[14px] m-text-3"><b>{formatRange(period)}</b> · Planlama kaynağında Jira termin tarihi aralığa giren kayıtlar, Proje ayarları › Jira'daki alan yönlerine göre eşitlenir.</p>
                </div>
                <button type="button" className="m-icon-btn" aria-label="Kapat" onClick={() => { abort.current?.abort(); onClose(); }}><Icon name="x" size={18} /></button>
            </div>
            {health && !health.jira ? (
                <p className="m-0 rounded-xl m-fill-2 p-3.5 text-[14px] m-text-2">{health.unreachable ? 'Entegrasyon sunucusuna ulaşılamadı.' : 'Jira bağlantısı sunucuda yapılandırılmadı: JIRA_BASE_URL ve JIRA_TOKEN tanımlanmalı.'}</p>
            ) : (
                <>
                    <p className="m-0 text-[14px] m-text-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        {source ? <span>Kaynak · {sourceLabel(settings)}</span> : <span role="alert" className="m-ink-warn">Planlama kaynağı seçilmemiş (proje, etiket ya da kayıtlı filtre).</span>}
                        {onOpenSettings && <button type="button" className="m-btn m-btn-plain !min-h-[32px] !px-2 text-[14px]" onClick={onOpenSettings}><Icon name="sliders" size={15} />Jira ayarları</button>}
                    </p>
                    <label className="flex items-center gap-2.5 text-[15px] m-text min-h-[40px] cursor-pointer">
                        <input type="checkbox" className="w-4 h-4" checked={discover} disabled={busy !== null} onChange={e => setDiscover(e.target.checked)} />
                        Aralıktaki yeni kayıtları da ekle
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" className="m-btn m-btn-primary" disabled={!canRun} onClick={run}>
                            <Icon name="refresh" size={18} />{busy !== null ? `Eşitleniyor… ${num(busy)}` : 'Bu aralığı eşitle'}
                        </button>
                        {busy !== null && !more && <button type="button" className="m-btn m-btn-plain" onClick={() => abort.current?.abort()}>Durdur</button>}
                    </div>
                    {more && <div role="group" aria-label="Jira'dan devam" className="rounded-xl m-fill-2 p-3.5"><JiraMorePrompt got={more.got} onAnswer={more.answer} autoFocus /></div>}
                    {error && <p role="alert" className="m-0 text-[14px] m-ink-bad">{error}</p>}
                    {done && <p role="status" className="m-0 text-[14px] m-text-2">Eşitlendi: {done}</p>}
                </>
            )}
        </section>
    );
};

export default JiraSync;
