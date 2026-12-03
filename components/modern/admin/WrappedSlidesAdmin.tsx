import React, { useEffect, useMemo, useRef, useState } from 'react';
import { WrappedCustomSlide, WrappedSlidesConfig, WorkspaceData } from '../../../types';
import {
    BUILTIN_SLIDES, cleanWrappedSlides, CUSTOM_PREFIX, fillTemplate, newCustomSlideId, sampleVars, SLIDE_FIELDS, slideOrder, THEME_COUNT,
} from '../../../utils/wrappedSlides';
import { Icon } from '../icons';
import { rowSep } from '../ui';

const BUILTIN = new Map(BUILTIN_SLIDES.map(s => [s.id, s]));
type TextField = 'kicker' | 'title' | 'text';

/** Yönetici slaytının canlı önizlemesi (örnek kişi verisiyle) */
const SlidePreview: React.FC<{ slide: WrappedCustomSlide }> = ({ slide }) => {
    const vars = useMemo(sampleVars, []);
    return (
        <div className={`wr-story wr-theme-${slide.theme} !w-full !h-auto min-h-[300px] !shadow-none p-6`} aria-label="Önizleme">
            <div className="wr-slide">
                {slide.kicker && <p className="wr-kicker">{fillTemplate(slide.kicker, vars)}</p>}
                {slide.emoji && <p className="wr-emoji" aria-hidden="true">{slide.emoji}</p>}
                <h2 className="wr-display">{fillTemplate(slide.title, vars) || 'Başlık'}</h2>
                {slide.text && <p className="wr-lead">{fillTemplate(slide.text, vars)}</p>}
            </div>
        </div>
    );
};

/** Yönetici slaytını düzenler: metinler, simge, renk; alan çipleri imlecin olduğu yere `{alan}` ekler */
const CustomSlideEditor: React.FC<{ slide: WrappedCustomSlide; onChange: (p: Partial<WrappedCustomSlide>) => void }> = ({ slide, onChange }) => {
    const [focus, setFocus] = useState<TextField>('title');
    const refs = { kicker: useRef<HTMLInputElement>(null), title: useRef<HTMLInputElement>(null), text: useRef<HTMLTextAreaElement>(null) };
    const insert = (key: string) => {
        const el = refs[focus].current;
        const cur = slide[focus] || '';
        const at = el?.selectionStart ?? cur.length, end = el?.selectionEnd ?? at;
        const token = `{${key}}`;
        onChange({ [focus]: cur.slice(0, at) + token + cur.slice(end) });
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + token.length, at + token.length); });
    };
    return (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_300px] px-2.5 pb-3">
            <div className="flex flex-col gap-3">
                <div className="grid gap-2 grid-cols-[64px_1fr]">
                    <label className="flex flex-col gap-1 text-[13px] m-text-3">Simge
                        <input className="m-input !px-1 text-center" value={slide.emoji || ''} placeholder="✨" maxLength={8} onChange={e => onChange({ emoji: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1 text-[13px] m-text-3">Üst satır
                        <input ref={refs.kicker} className="m-input" value={slide.kicker || ''} maxLength={60} placeholder="ör. {yıl} notu" onFocus={() => setFocus('kicker')} onChange={e => onChange({ kicker: e.target.value })} />
                    </label>
                </div>
                <label className="flex flex-col gap-1 text-[13px] m-text-3">Başlık (zorunlu)
                    <input ref={refs.title} className="m-input" value={slide.title} maxLength={120} placeholder="ör. Teşekkürler {ad}!" onFocus={() => setFocus('title')} onChange={e => onChange({ title: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1 text-[13px] m-text-3">Metin
                    <textarea ref={refs.text} className="m-input min-h-[88px]" value={slide.text || ''} maxLength={400} placeholder="ör. Bu yıl {saat} saatle ekibe çok şey kattın." onFocus={() => setFocus('text')} onChange={e => onChange({ text: e.target.value })} />
                </label>
                <div className="flex flex-col gap-1.5">
                    <span className="text-[13px] m-text-3">Kişinin verisi (tıklayınca {focus === 'kicker' ? 'üst satıra' : focus === 'text' ? 'metne' : 'başlığa'} eklenir)</span>
                    <div className="flex flex-wrap gap-1.5">
                        {SLIDE_FIELDS.map(f => (
                            <button key={f.key} type="button" className="m-btn m-btn-gray !min-h-[32px] !px-2.5 text-[13px]" onMouseDown={e => e.preventDefault()} onClick={() => insert(f.key)} title={`ör. ${f.sample}`}>
                                {f.label} <code className="m-text-3">{`{${f.key}}`}</code>
                            </button>
                        ))}
                    </div>
                </div>
                <fieldset className="m-0 p-0 border-0 flex flex-col gap-1.5">
                    <legend className="text-[13px] m-text-3 mb-1.5">Renk</legend>
                    <div className="flex flex-wrap gap-2">
                        {Array.from({ length: THEME_COUNT }, (_, t) => (
                            <button key={t} type="button" aria-label={`Renk ${t + 1}`} aria-pressed={slide.theme === t} onClick={() => onChange({ theme: t })}
                                className={`wr-theme-${t} w-9 h-9 rounded-full grid place-items-center`}
                                style={{ background: 'var(--wr-bg)', color: 'var(--wr-ink)', boxShadow: slide.theme === t ? '0 0 0 2px var(--m-surface), 0 0 0 4px var(--m-label)' : 'inset 0 0 0 1px rgba(0,0,0,.15)' }}>
                                <span className="w-3 h-3 rounded-full" style={{ background: 'var(--wr-c)' }} />
                            </button>
                        ))}
                    </div>
                </fieldset>
            </div>
            <SlidePreview slide={slide} />
        </div>
    );
};

/**
 * Yönetici konsolu › Wrapped › Slaytlar: hazır slaytları gizler / sıralar, yeni slayt ekler.
 * Düzen çalışma alanında tutulur ve herkesin Wrapped'ına aynı biçimde uygulanır.
 */
const WrappedSlidesAdmin: React.FC<{ workspace: WorkspaceData; onSave: (cfg: WrappedSlidesConfig, label: string) => void }> = ({ workspace, onSave }) => {
    const saved = useMemo(() => cleanWrappedSlides(workspace.wrappedSlides), [workspace.wrappedSlides]);
    const [draft, setDraft] = useState<WrappedSlidesConfig>(saved);
    useEffect(() => setDraft(saved), [saved]);
    const clean = cleanWrappedSlides(draft);
    const dirty = JSON.stringify(clean) !== JSON.stringify(saved);
    const invalid = draft.custom.some(c => !c.title.trim());
    const [open, setOpen] = useState<string | null>(null);

    const order = slideOrder(draft);
    const hidden = new Set(draft.hidden);
    const custom = new Map<string, WrappedCustomSlide>(draft.custom.map(c => [CUSTOM_PREFIX + c.id, c]));
    const shown = order.filter(id => !hidden.has(id)).length;

    const toggle = (id: string) => setDraft(d => ({ ...d, hidden: d.hidden.includes(id) ? d.hidden.filter(x => x !== id) : [...d.hidden, id] }));
    const move = (id: string, by: number) => setDraft(d => {
        const o = slideOrder(d), i = o.indexOf(id), j = i + by;
        if (i < 0 || j < 0 || j >= o.length) return d;
        [o[i], o[j]] = [o[j], o[i]];
        return { ...d, order: o };
    });
    const add = () => {
        const id = newCustomSlideId(draft);
        setDraft(d => {
            // yeni slayt özet kartının önüne (ya da sona) girer
            const o = slideOrder(d), at = o.indexOf('card');
            o.splice(at < 0 ? o.length : at, 0, CUSTOM_PREFIX + id);
            return { ...d, order: o, custom: [...d.custom, { id, title: '', theme: d.custom.length % THEME_COUNT }] };
        });
        setOpen(CUSTOM_PREFIX + id);
    };
    const patch = (id: string, p: Partial<WrappedCustomSlide>) => setDraft(d => ({ ...d, custom: d.custom.map(c => (c.id === id ? { ...c, ...p } : c)) }));
    const remove = (id: string) => {
        const key = CUSTOM_PREFIX + id;
        setDraft(d => ({ hidden: d.hidden.filter(x => x !== key), order: d.order.filter(x => x !== key), custom: d.custom.filter(c => c.id !== id) }));
        if (open === key) setOpen(null);
    };
    const resetLayout = () => setDraft(d => ({ ...d, hidden: [], order: [] }));

    return (
        <div className="flex flex-col gap-3">
            <section className="m-surface rounded-2xl p-5 flex flex-col gap-3" aria-label="Slaytlar">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="max-w-[70ch]">
                        <h2 className="m-0 text-[17px] font-semibold m-text">Slaytlar</h2>
                        <p className="m-0 mt-0.5 text-[14px] m-text-3">
                            Wrapped hikâyesindeki slaytları gizleyin, sıralayın ya da kendi slaytınızı ekleyin. Düzen herkesin Wrapped'ına aynı biçimde uygulanır.
                            Eklediğiniz slaytta <code>{'{ad}'}</code>, <code>{'{saat}'}</code> gibi alanlar kişinin kendi verisiyle dolar. Veri olmayan hazır slaytlar (ör. izin yoksa gizli mesai) kişide yine kendiliğinden atlanır.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className="m-btn m-btn-gray" onClick={resetLayout} disabled={!draft.hidden.length && !draft.order.length} title="Gizlenenleri gösterir, sırayı varsayılana döndürür (eklenen slaytlar kalır)"><Icon name="refresh" size={16} />Varsayılan düzen</button>
                        <button type="button" className="m-btn m-btn-primary" onClick={add}><Icon name="plus" size={16} />Yeni slayt ekle</button>
                    </div>
                </div>
                <p className="m-0 text-[13px] m-text-3 m-tabular">{shown} / {order.length} slayt gösteriliyor{draft.custom.length ? ` · ${draft.custom.length} eklenmiş slayt` : ''}</p>
            </section>

            <div className="m-surface rounded-2xl p-1.5" role="list" aria-label="Slayt sırası">
                {order.map((id, i) => {
                    const sep = rowSep(i);
                    const b = BUILTIN.get(id), c = custom.get(id);
                    const off = hidden.has(id);
                    const label = b ? b.label : (c?.title.trim() || 'Adsız slayt');
                    const expanded = !!c && open === id;
                    return (
                        <div key={id} role="listitem" className={sep.className} style={sep.style}>
                            <div className={`flex flex-wrap items-center gap-2 px-2.5 py-2 min-h-[52px] ${off ? 'opacity-60' : ''}`}>
                                <span className="w-7 text-right text-[13px] m-text-3 m-tabular">{i + 1}</span>
                                <label className="flex items-center gap-2.5 flex-1 min-w-[200px] cursor-pointer">
                                    <input type="checkbox" className="w-4 h-4" checked={!off} onChange={() => toggle(id)} aria-label={`${label} slaytını göster`} />
                                    <span className="flex flex-col min-w-0">
                                        <span className={`text-[15px] m-text truncate ${off ? 'line-through' : ''}`}>
                                            {c?.emoji ? `${c.emoji} ` : ''}{label}
                                            {c && <span className="ml-2 align-middle text-[12px] font-semibold px-1.5 py-0.5 rounded-md" style={{ background: "var(--m-accent-tint)", color: "var(--m-accent-ink)" }}>Eklenen</span>}
                                        </span>
                                        {(b?.note || (c && !c.title.trim())) && <span className={`text-[12px] ${c ? 'm-ink-warn' : 'm-text-3'}`}>{c ? 'Başlık yazılmadı (kaydedilmez)' : b!.note}</span>}
                                    </span>
                                </label>
                                <span className="flex items-center gap-1">
                                    {c && <button type="button" className="m-btn m-btn-plain !min-h-[36px]" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : id)}><Icon name={expanded ? 'x' : 'sparkles'} size={16} />{expanded ? 'Kapat' : 'Düzenle'}</button>}
                                    <button type="button" className="m-btn m-btn-plain !min-h-[36px]" disabled={i === 0} onClick={() => move(id, -1)} aria-label={`${label} yukarı`}><Icon name="arrowUp" size={16} /></button>
                                    <button type="button" className="m-btn m-btn-plain !min-h-[36px]" disabled={i === order.length - 1} onClick={() => move(id, 1)} aria-label={`${label} aşağı`}><Icon name="arrowDown" size={16} /></button>
                                    {c && <button type="button" className="m-btn m-btn-plain !min-h-[36px]" onClick={() => remove(c.id)} aria-label={`${label} slaytını sil`}><Icon name="trash" size={16} /></button>}
                                </span>
                            </div>
                            {expanded && c && <CustomSlideEditor slide={c} onChange={p => patch(c.id, p)} />}
                        </div>
                    );
                })}
            </div>

            <div className="sticky bottom-3 z-10 self-end flex flex-wrap items-center gap-2 m-surface m-pop rounded-2xl p-2">
                {(dirty || invalid) && <span className="px-2 text-[14px] m-ink-warn">{invalid ? 'Başlıksız slayt kaydedilmez' : 'Kaydedilmemiş değişiklik var'}</span>}
                <button type="button" className="m-btn m-btn-gray" disabled={!dirty} onClick={() => setDraft(saved)}>Vazgeç</button>
                <button type="button" className="m-btn m-btn-primary" disabled={!dirty} onClick={() => onSave(clean, `${clean.hidden.length} gizli, ${clean.custom.length} eklenen slayt`)}><Icon name="check" size={16} />Kaydet</button>
            </div>
        </div>
    );
};

export default WrappedSlidesAdmin;
