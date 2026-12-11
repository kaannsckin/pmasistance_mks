import React, { useState } from 'react';
import { IssueType, PlanningSettings, SqueezeScore } from '../../types';
import { ISSUE_TYPE_LABELS } from '../../utils/planning/lifecycle';
import { DEFAULT_PLANNING_SETTINGS, ISSUE_TYPE_ORDER, planningSettingsOf, SQUEEZE_LABEL, SQUEEZE_SCORES } from '../../utils/planning/planningSettings';
import { Sheet, ToggleSwitch } from './ui';

/**
 * Ekip ve kapasite › Planlama ayarları: birleşik yoğunluk ağırlıkları, kapanan
 * iş sinyali ve kaynakları, iş türü ağırlıkları, sıkışma payı ve sapma eşiği.
 * Yetkisi olmayan salt okur. Jira filtreleri burada değil, Proje › Ayarlar › Jira'dadır.
 */

const WEIGHTS: { key: keyof PlanningSettings['weights']; label: string; hint: string; color: string }[] = [
    { key: 'squeeze', label: 'Sıkışma puanı', hint: 'İş paketi × ay puanının kişiye yansıyan değeri', color: 'var(--m-series-1)' },
    { key: 'worklog', label: 'Worklog doluluğu', hint: 'Girilen saat ÷ çalışılabilir saat', color: 'var(--m-series-2)' },
    { key: 'closed', label: 'Kapanan iş', hint: 'Kişinin kendi aylık ortalamasına göre', color: 'var(--m-hold)' },
];

const SOURCES: { key: keyof PlanningSettings['closedSources']; label: string; hint: string }[] = [
    { key: 'estimate', label: 'Jira tahmini efor', hint: 'Çoğu işte boş; doluysa en güvenilir' },
    { key: 'spent', label: 'Kayda girilmiş toplam worklog', hint: 'Billing hours girildiği için genelde dolu' },
    { key: 'type', label: 'İş türü ağırlığı', hint: 'Aşağıdaki tablodan' },
];

const parseNum = (text: string): number | null => {
    const n = Number(text.replace(/[%+\s]/g, '').replace('−', '-').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
};
const fmt = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');

/** Yazarken metni korur, alandan çıkınca sayıya çevirir */
const NumInput: React.FC<{ id: string; label: string; value: number; onChange: (v: number) => void; disabled?: boolean; suffix?: string; prefix?: string }> = ({ id, label, value, onChange, disabled, suffix, prefix }) => {
    const [text, setText] = useState<string | null>(null);
    return (
        <span className="inline-flex items-center gap-1.5">
            {prefix && <span aria-hidden="true" className="text-[14px] m-text-3">{prefix}</span>}
            <input id={id} aria-label={label} inputMode="decimal" className="m-input !h-9 !py-0 !w-[88px] text-center text-[14px] m-tabular" disabled={disabled}
                value={text ?? fmt(value)}
                onChange={e => { setText(e.target.value); const n = parseNum(e.target.value); if (n !== null) onChange(n); }}
                onBlur={() => setText(null)} />
            {suffix && <span aria-hidden="true" className="text-[14px] m-text-3">{suffix}</span>}
        </span>
    );
};

const Section: React.FC<{ title: string; subtitle?: string; children: React.ReactNode }> = ({ title, subtitle, children }) => (
    <section className="m-surface rounded-2xl p-4 flex flex-col gap-3">
        <div>
            <h3 className="m-0 text-[16px] font-semibold m-text">{title}</h3>
            {subtitle && <p className="m-0 mt-0.5 text-[13px] m-text-3">{subtitle}</p>}
        </div>
        {children}
    </section>
);

interface Props {
    settings: PlanningSettings;
    canEdit: boolean;
    onSave: (settings: PlanningSettings) => void;
    onClose: () => void;
}

const PlanningSettingsSheet: React.FC<Props> = ({ settings, canEdit, onSave, onClose }) => {
    const [draft, setDraft] = useState<PlanningSettings>(settings);
    const ro = !canEdit;
    const set = (patch: Partial<PlanningSettings>) => setDraft(d => ({ ...d, ...patch }));
    const w = draft.weights;
    const active = { ...w, closed: draft.useClosed ? w.closed : 0 };
    const total = active.squeeze + active.worklog + active.closed || 1;
    const pct = (k: keyof PlanningSettings['weights']) => Math.round((active[k] / total) * 100);
    const changed = JSON.stringify(planningSettingsOf(draft)) !== JSON.stringify(planningSettingsOf(settings));

    return (
        <Sheet title="Planlama ayarları" xl onClose={onClose}
            subtitle={`Analiz ve 2027 önerisinin kuralları. ${canEdit ? 'PY, bölüm sorumlusu ve plan onaylayan değiştirir.' : 'Değiştirme yetkin yok; salt okunur.'}${settings.updatedAt ? ` Son değişiklik ${new Date(settings.updatedAt).toLocaleDateString('tr-TR')}${settings.updatedBy ? `, ${settings.updatedBy}` : ''}.` : ''}`}
            footer={canEdit ? (
                <>
                    <button type="button" className="m-btn m-btn-gray" onClick={() => setDraft({ ...DEFAULT_PLANNING_SETTINGS })}>Varsayılana dön</button>
                    <span className="flex-1" />
                    <button type="button" className="m-btn m-btn-gray" onClick={onClose}>Vazgeç</button>
                    <button type="button" className="m-btn m-btn-primary" disabled={!changed} onClick={() => { onSave(planningSettingsOf(draft)); onClose(); }}>Kaydet</button>
                </>
            ) : <button type="button" className="m-btn m-btn-gray ml-auto" onClick={onClose}>Kapat</button>}>
            <div className="grid gap-4 md:grid-cols-2 items-start">
                <Section title="Birleşik yoğunluk ağırlıkları" subtitle="Oranlar toplamı %100 olacak biçimde ölçeklenir. Verisi olmayan sinyalin payı diğerlerine dağılır.">
                    {WEIGHTS.map(x => (
                        <div key={x.key} className="flex flex-col gap-1">
                            <div className="flex justify-between text-[14px]">
                                <label htmlFor={`pw-${x.key}`} className="font-semibold m-text">{x.label}</label>
                                <span className="font-semibold m-tabular m-text">{x.key === 'closed' && !draft.useClosed ? 'kapalı' : `%${pct(x.key)}`}</span>
                            </div>
                            <input id={`pw-${x.key}`} type="range" min={0} max={100} step={5} disabled={ro || (x.key === 'closed' && !draft.useClosed)}
                                value={Math.round(w[x.key] * 100)} onChange={e => set({ weights: { ...w, [x.key]: Number(e.target.value) / 100 } })}
                                aria-valuetext={`%${pct(x.key)}`} style={{ accentColor: 'var(--m-accent)' }} />
                            <span className="text-[12.5px] m-text-3">{x.hint}</span>
                        </div>
                    ))}
                    <span aria-hidden="true" className="flex h-2.5 rounded-full overflow-hidden m-fill">
                        {WEIGHTS.map(x => <span key={x.key} style={{ width: `${pct(x.key)}%`, background: x.color }} />)}
                    </span>
                    <div className="flex items-start gap-3 text-[14px]">
                        <ToggleSwitch label="Kayıt az girildiyse worklog payını sıkışma puanına kaydır" checked={draft.shiftLowRecord} disabled={ro} onChange={v => set({ shiftLowRecord: v })} />
                        <span className="flex flex-col gap-1">
                            <span className="m-text">Kayıt az girildiyse worklog payını sıkışma puanına kaydır</span>
                            <span className="text-[12.5px] m-text-3 inline-flex items-center gap-1.5 flex-wrap">Kayıt girilen gün oranı
                                <NumInput id="pw-low" label="Kayıt girilen gün eşiği (yüzde)" value={draft.lowRecordThreshold * 100} disabled={ro || !draft.shiftLowRecord} prefix="%" onChange={v => set({ lowRecordThreshold: Math.min(100, Math.max(0, v)) / 100 })} />
                                altındaysa</span>
                        </span>
                    </div>
                </Section>

                <Section title="Kapanan işin ağırlığı" subtitle="Her iş için sıradaki ilk dolu bilgi kullanılır; kapatılan adım atlanır.">
                    <div className="flex items-start gap-3 text-[14px] rounded-xl m-fill-2 px-3 py-2.5">
                        <ToggleSwitch label="Kapanan iş sinyalini kullan" checked={draft.useClosed} disabled={ro} onChange={v => set({ useClosed: v })} />
                        <span className="flex flex-col"><span className="font-semibold m-text">Kapanan iş sinyalini kullan</span><span className="text-[12.5px] m-text-3">Kapalıyken payı diğer ikisine dağılır</span></span>
                    </div>
                    <ol className="list-none m-0 p-0 flex flex-col gap-2">
                        {SOURCES.map((x, i) => (
                            <li key={x.key} className="flex items-start gap-3 text-[14px]">
                                <span className="w-5 font-bold m-tabular" style={{ color: 'var(--m-accent)' }}>{i + 1}</span>
                                <ToggleSwitch label={x.label} checked={draft.closedSources[x.key]} disabled={ro} onChange={v => set({ closedSources: { ...draft.closedSources, [x.key]: v } })} />
                                <span className="flex flex-col"><span className="m-text">{x.label}</span><span className="text-[12.5px] m-text-3">{x.hint}</span></span>
                            </li>
                        ))}
                        <li className="flex items-start gap-3 text-[14px]">
                            <span className="w-5 font-bold m-tabular" style={{ color: 'var(--m-accent)' }}>4</span>
                            <span className="flex flex-col"><span className="m-text">Düz sayım (her iş 4 saat)</span><span className="text-[12.5px] m-text-3">Her zaman son adım</span></span>
                        </li>
                    </ol>
                </Section>

                <Section title="İş türü ağırlıkları" subtitle="Yalnız efor ve worklog bilgisi olmayan işlerde kullanılır (saat).">
                    <table className="w-full text-[14px]">
                        <caption className="sr-only">İş türüne göre ağırlıklar</caption>
                        <thead><tr><th scope="col" className="text-left text-[12.5px] font-semibold m-text-3 pb-1">Jira iş türü</th><th scope="col" className="text-left text-[12.5px] font-semibold m-text-3 pb-1">Ağırlık</th></tr></thead>
                        <tbody>
                            {ISSUE_TYPE_ORDER.map((t: IssueType) => (
                                <tr key={t}>
                                    <th scope="row" className="text-left font-normal m-text py-1">{ISSUE_TYPE_LABELS[t]}</th>
                                    <td className="py-1"><NumInput id={`pt-${t}`} label={`${ISSUE_TYPE_LABELS[t]} ağırlığı (saat)`} value={draft.typeWeights[t]} disabled={ro} suffix="sa" onChange={v => set({ typeWeights: { ...draft.typeWeights, [t]: Math.max(0, v) } })} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Section>

                <Section title="Sıkışma payı (2027 talebine)" subtitle="2026'daki puana göre aynı ayın talebine eklenen pay.">
                    <table className="w-full text-[14px]">
                        <caption className="sr-only">Sıkışma puanına göre talep payı</caption>
                        <thead><tr><th scope="col" className="text-left text-[12.5px] font-semibold m-text-3 pb-1">Puan</th><th scope="col" className="text-left text-[12.5px] font-semibold m-text-3 pb-1">Talebe pay</th></tr></thead>
                        <tbody>
                            {SQUEEZE_SCORES.map((k: SqueezeScore) => (
                                <tr key={k}>
                                    <th scope="row" className="text-left font-normal m-text py-1">{k} · {SQUEEZE_LABEL[k]}</th>
                                    <td className="py-1"><NumInput id={`pm-${k}`} label={`Puan ${k} payı (yüzde)`} value={draft.squeezeMargin[k] * 100} disabled={ro} prefix="%" onChange={v => set({ squeezeMargin: { ...draft.squeezeMargin, [k]: v / 100 } })} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Section>

                <Section title="Plan sapması" subtitle="Gerçekleşen planın bu orandan fazla üstünde ya da altındaysa ay işaretlenir.">
                    <label className="flex items-center gap-3 text-[14px] m-text" htmlFor="pd-threshold">
                        Eşik <NumInput id="pd-threshold" label="Plan sapması eşiği (yüzde)" value={draft.deviationThreshold * 100} disabled={ro} prefix="%" onChange={v => set({ deviationThreshold: Math.min(100, Math.max(1, v)) / 100 })} />
                    </label>
                </Section>
            </div>
            <p className="m-0 text-[13px] m-text-3">Jira filtreleri burada değil, Proje › Diğer › Ayarlar › Jira sekmesindedir.</p>
        </Sheet>
    );
};

export default PlanningSettingsSheet;
