import React, { useMemo, useState } from 'react';
import { EMPTY_FILTER, filterCount, SwimlaneMode, SWIMLANES, TimelineFilter } from '../../utils/timelineFilters';
import { Icon } from './icons';

type Opt = { value: string; n: number };
type Key = 'units' | 'people' | 'types' | 'statuses' | 'labels';
const GROUPS: [Key, string][] = [['units', 'Ekip'], ['people', 'Kişi'], ['types', 'Tür'], ['statuses', 'Durum'], ['labels', 'Etiket']];

/** Çoklu seçim açılır listesi (Jira hızlı filtreleri gibi) */
const MultiFilter: React.FC<{ label: string; options: Opt[]; value: string[]; onChange: (v: string[]) => void }> = ({ label, options, value, onChange }) => {
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState('');
    const shown = useMemo(() => options.filter(o => o.value.toLocaleLowerCase('tr-TR').includes(q.toLocaleLowerCase('tr-TR'))), [options, q]);
    const toggle = (v: string) => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]);
    return (
        <div className="relative">
            <button type="button" className={`m-btn ${value.length ? 'm-btn-primary' : 'm-btn-gray'} !min-h-[38px]`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}>
                {label}{value.length ? ` · ${value.length === 1 ? value[0] : value.length}` : ''}
                <Icon name="chevronDown" size={16} />
            </button>
            {open && (
                <>
                    <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => setOpen(false)}></div>
                    <div role="listbox" aria-multiselectable="true" aria-label={label} className="absolute left-0 top-full mt-1.5 z-50 w-72 m-surface m-pop rounded-2xl p-2 flex flex-col gap-1">
                        {options.length > 8 && <input className="m-input !min-h-[36px]" placeholder={`${label} ara`} value={q} onChange={e => setQ(e.target.value)} autoFocus />}
                        <div className="max-h-72 overflow-auto flex flex-col">
                            {shown.map(o => (
                                <label key={o.value} className="m-row-link flex items-center gap-2 min-h-[36px] px-2 rounded-lg text-[14px] cursor-pointer">
                                    <input type="checkbox" checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
                                    <span className="flex-1 truncate m-text">{o.value}</span>
                                    <span className="text-[12px] m-text-3 m-tabular">{o.n}</span>
                                </label>
                            ))}
                            {!shown.length && <span className="px-2 py-3 text-[13px] m-text-3">Seçenek yok</span>}
                        </div>
                        {value.length > 0 && <button type="button" className="m-btn m-btn-plain !min-h-[34px] self-start" onClick={() => onChange([])}>Seçimi temizle</button>}
                    </div>
                </>
            )}
        </div>
    );
};

const TimelineFilterBar: React.FC<{
    filter: TimelineFilter;
    onFilter: (f: TimelineFilter) => void;
    swimlane: SwimlaneMode;
    onSwimlane: (m: SwimlaneMode) => void;
    options: Record<Key, Opt[]>;
    shown: number;
    total: number;
}> = ({ filter, onFilter, swimlane, onSwimlane, options, shown, total }) => {
    const n = filterCount(filter);
    return (
        <section aria-label="Filtre ve kulvar" className="m-surface rounded-2xl p-3 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-[14px] m-text-2">
                Kulvar
                <select className="m-input !min-h-[38px] !py-0" value={swimlane} onChange={e => onSwimlane(e.target.value as SwimlaneMode)} aria-label="Kulvar (swimlane)">
                    {SWIMLANES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
            </label>
            <span className="w-px h-6 m-fill-2" aria-hidden="true"></span>
            {GROUPS.map(([k, label]) => options[k].length > 0 && (
                <MultiFilter key={k} label={label} options={options[k]} value={filter[k]} onChange={v => onFilter({ ...filter, [k]: v })} />
            ))}
            <input className="m-input !min-h-[38px] !w-60 !flex-none" placeholder="Anahtar, ad, kişi ara" value={filter.text} onChange={e => onFilter({ ...filter, text: e.target.value })} aria-label="Görev ara" />
            <label className="flex items-center gap-1.5 text-[14px] m-text-2 cursor-pointer">
                <input type="checkbox" checked={filter.openOnly} onChange={e => onFilter({ ...filter, openOnly: e.target.checked })} />
                Yalnız açık işler
            </label>
            {n > 0 && <button type="button" className="m-btn m-btn-plain !min-h-[38px]" onClick={() => onFilter(EMPTY_FILTER)}>Filtreleri temizle ({n})</button>}
            <span className="ml-auto text-[13px] m-text-3 m-tabular">{n ? `${shown} / ${total} görev gösteriliyor` : `${total} görev`}</span>
        </section>
    );
};

export default TimelineFilterBar;
