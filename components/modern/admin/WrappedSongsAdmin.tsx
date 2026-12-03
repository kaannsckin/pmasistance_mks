import React, { useEffect, useMemo, useState } from 'react';
import { WrappedSongDef, WrappedSongsConfig, WorkspaceData } from '../../../types';
import { addSong, assignSong, cleanWrappedSongs, MAX_SONG_SECONDS, MIN_SONG_SECONDS, removeSong, SONG_SECONDS, songFromFileName, updateSong, validSoundFileName } from '../../../utils/wrappedSongs';
import { listFolderSounds, playSong, stopSong } from '../../../utils/wrappedSounds';
import { Icon } from '../icons';
import { rowSep } from '../ui';

/**
 * Yönetici konsolu › Wrapped şarkıları: şarkı listesi (exe'nin yanındaki `planasistan-sesler`
 * klasöründeki dosyalardan) ve kişi atamaları. Ses dosyası çalışma alanına yazılmaz; yalnız
 * şarkının adı ve dosya adı saklanır, atama bulut üzerinden herkese uygulanır.
 */
const WrappedSongsAdmin: React.FC<{ workspace: WorkspaceData; onSave: (cfg: WrappedSongsConfig, label: string) => void }> = ({ workspace, onSave }) => {
    const saved = useMemo(() => cleanWrappedSongs(workspace.wrappedSongs), [workspace.wrappedSongs]);
    const [draft, setDraft] = useState<WrappedSongsConfig>(saved);
    useEffect(() => setDraft(saved), [saved]);
    const dirty = JSON.stringify(cleanWrappedSongs(draft)) !== JSON.stringify(saved);

    const [folder, setFolder] = useState<{ folder: string; files: { name: string; size: number }[] } | null | undefined>(undefined);
    const refresh = () => { setFolder(undefined); void listFolderSounds().then(f => setFolder(f ?? null)); };
    useEffect(refresh, []);
    const files = folder?.files.map(f => f.name) || [];
    const used = new Set(draft.songs.map(s => s.file));
    const unadded = files.filter(f => !used.has(f));

    const [manual, setManual] = useState('');
    const [q, setQ] = useState('');
    const people = useMemo(() => [...workspace.people]
        .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'tr'))
        .filter(p => `${p.firstName} ${p.lastName} ${p.departmentCode || ''}`.toLocaleLowerCase('tr-TR').includes(q.toLocaleLowerCase('tr-TR'))), [workspace.people, q]);
    const assignedCount = Object.keys(draft.assignments).length;

    const add = (file: string) => setDraft(d => addSong(d, { file, ...songFromFileName(file) }));
    const patch = (id: string, p: Partial<Omit<WrappedSongDef, 'id'>>) => setDraft(d => updateSong(d, id, p));
    const preview = (s: WrappedSongDef) => { stopSong(); void playSong({ id: `custom:${s.id}`, file: s.file, start: s.start || 0, duration: s.duration || SONG_SECONDS, managed: true, sound: 'doorbell' }); };
    const sizeOf = (name: string) => folder?.files.find(f => f.name === name)?.size;

    return (
        <div className="flex flex-col gap-5">
            <section className="m-surface rounded-2xl p-5 flex flex-col gap-3" aria-label="Ses klasörü">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="max-w-[70ch]">
                        <h2 className="m-0 text-[17px] font-semibold m-text">Ses klasörü</h2>
                        <p className="m-0 mt-0.5 text-[14px] m-text-3">
                            Sesler uygulamaya gömülmez: PlanAsistan exe'sinin yanındaki <b>planasistan-sesler</b> klasöründen okunur.
                            Klasöre mp3 / m4a / ogg / wav koyun, burada şarkı olarak tanımlayıp kişilere atayın; kaçıncı saniyeden ve ne kadar çalacağını buradan ayarlayın. Şarkı, kişinin Wrapped'ında şarkı slaytı açılınca kendiliğinden başlar, sonraki slaytlarda süresi dolana dek çalar (varsayılan 25 sn ≈ 3–4 slayt) ve sunum videosuna girer. Atama herkese uygulanır;
                            dosya her bilgisayarda bu klasörde aynı adla bulunmalıdır (bulunmazsa kısa bir ton çalar).
                        </p>
                    </div>
                    <button type="button" className="m-btn m-btn-gray" onClick={refresh}><Icon name="refresh" size={16} />Yenile</button>
                </div>
                {folder === undefined && <p className="m-0 text-[14px] m-text-3">Klasör okunuyor…</p>}
                {folder === null && <p className="m-0 text-[14px] m-ink-warn">Klasör yalnız yerel sürümde (exe) okunabilir. Burada dosya adını elle yazarak şarkı tanımlayabilirsiniz; sesler exe'de çalar.</p>}
                {folder && <>
                    <p className="m-0 text-[13px] m-text-3 break-all">{folder.folder} · {folder.files.length} ses dosyası</p>
                    {unadded.length > 0
                        ? <div className="flex flex-wrap gap-2">{unadded.map(f => (
                            <button key={f} type="button" className="m-btn m-btn-gray !min-h-[36px]" onClick={() => add(f)} title="Şarkı olarak ekle"><Icon name="plus" size={16} />{f}</button>
                        ))}</div>
                        : <p className="m-0 text-[14px] m-text-3">{folder.files.length ? 'Klasördeki bütün dosyalar şarkı listesinde.' : 'Klasör boş. Ses dosyalarını klasöre koyup Yenile\'ye basın.'}</p>}
                </>}
                <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); if (validSoundFileName(manual.trim())) { add(manual.trim()); setManual(''); } }}>
                    <label className="flex flex-col gap-1 text-[13px] m-text-3 flex-1 min-w-[220px]">
                        Dosya adıyla ekle
                        <input className="m-input" placeholder="ör. Postacı.mp3" value={manual} onChange={e => setManual(e.target.value)} />
                    </label>
                    <button type="submit" className="m-btn m-btn-gray" disabled={!validSoundFileName(manual.trim())}><Icon name="plus" size={16} />Ekle</button>
                </form>
            </section>

            <section aria-label="Şarkılar" className="flex flex-col gap-1.5">
                <h3 className="m-0 px-1 text-[15px] font-semibold m-text">Şarkılar <span className="m-text-3 font-normal m-tabular">{draft.songs.length}</span></h3>
                <div className="m-surface rounded-2xl p-1.5">
                    {!draft.songs.length && <p className="m-0 px-3 py-4 text-[14px] m-text-3">Henüz şarkı yok. Atanmamış kişilerin şarkısı işin karakterine göre seçilir (Bak Postacı Geliyor, Teams Zil Sesi …).</p>}
                    {draft.songs.map((s, i) => {
                        const sep = rowSep(i);
                        const missing = folder && !files.includes(s.file);
                        const badName = !validSoundFileName(s.file);
                        const n = Object.values(draft.assignments).filter(v => v === s.id).length;
                        return (
                            <div key={s.id} className={`grid gap-2 px-2.5 py-2.5 items-center grid-cols-[44px_1fr] md:grid-cols-[44px_1.3fr_1fr_1.2fr_110px_auto] ${sep.className}`} style={sep.style}>
                                <input className="m-input !px-1 text-center" aria-label="Simge" value={s.emoji || ''} placeholder="🎵" onChange={e => patch(s.id, { emoji: e.target.value })} />
                                <input className="m-input" aria-label="Şarkı adı" value={s.title} onChange={e => patch(s.id, { title: e.target.value })} />
                                <input className="m-input" aria-label="Sanatçı" placeholder="Sanatçı" value={s.artist || ''} onChange={e => patch(s.id, { artist: e.target.value })} />
                                <span className="flex flex-col min-w-0">
                                    {files.length > 0
                                        ? <select className="m-input" aria-label="Dosya" value={s.file} onChange={e => patch(s.id, { file: e.target.value })}>
                                            {!files.includes(s.file) && <option value={s.file}>{s.file} (klasörde yok)</option>}
                                            {files.map(f => <option key={f} value={f}>{f}</option>)}
                                        </select>
                                        : <input className="m-input" aria-label="Dosya" value={s.file} onChange={e => patch(s.id, { file: e.target.value })} />}
                                    <span className={`text-[12px] ${missing || badName ? 'm-ink-warn' : 'm-text-3'}`}>{badName ? 'Geçersiz dosya adı (kaydedilmez)' : missing ? 'Bu bilgisayarın klasöründe yok' : sizeOf(s.file) ? `${Math.round(sizeOf(s.file)! / 1024)} KB` : ''}{n ? ` · ${n} kişi` : ''}</span>
                                </span>
                                <span className="flex flex-col gap-1 text-[13px] m-text-3">
                                    <label className="flex items-center gap-1" title="Parçanın kaçıncı saniyesinden çalsın">
                                        <input type="number" min={0} step={1} className="m-input !px-2 w-16 text-right" aria-label="Başlangıç saniyesi" value={s.start || 0} onChange={e => patch(s.id, { start: Math.max(0, Number(e.target.value) || 0) })} />sn'den
                                    </label>
                                    <label className="flex items-center gap-1" title={`Kaç saniye çalsın (${MIN_SONG_SECONDS}–${MAX_SONG_SECONDS})`}>
                                        <input type="number" min={MIN_SONG_SECONDS} max={MAX_SONG_SECONDS} step={1} className="m-input !px-2 w-16 text-right" aria-label="Çalma süresi (saniye)" value={s.duration || SONG_SECONDS} onChange={e => patch(s.id, { duration: Number(e.target.value) || SONG_SECONDS })} />sn
                                    </label>
                                </span>
                                <span className="flex items-center gap-1 justify-end">
                                    <button type="button" className="m-btn m-btn-plain !min-h-[36px]" onClick={() => preview(s)} disabled={folder === null} title={folder === null ? 'Önizleme yalnız exe\'de' : 'Dinle (slaytta çalacağı gibi)'}><Icon name="play" size={16} />Dinle</button>
                                    <button type="button" className="m-btn m-btn-plain !min-h-[36px]" onClick={() => setDraft(d => removeSong(d, s.id))} aria-label={`${s.title} şarkısını sil`}><Icon name="trash" size={16} /></button>
                                </span>
                                <input className="m-input md:col-start-2 md:col-span-4 col-span-2" aria-label="Slayttaki satır" placeholder="Slayttaki satır (boşsa: Bu yıl kulaklarından hiç çıkmadı.)" value={s.line || ''} onChange={e => patch(s.id, { line: e.target.value })} />
                            </div>
                        );
                    })}
                </div>
            </section>

            <section aria-label="Kişi atamaları" className="flex flex-col gap-1.5">
                <div className="px-1 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="m-0 text-[15px] font-semibold m-text">Kişi atamaları <span className="m-text-3 font-normal m-tabular">{assignedCount} / {workspace.people.length}</span></h3>
                    <input className="m-input !min-h-[36px] !w-56" placeholder="Kişi ara" value={q} onChange={e => setQ(e.target.value)} aria-label="Kişi ara" />
                </div>
                <div className="m-surface rounded-2xl p-1.5 max-h-[520px] overflow-auto">
                    {people.map((p, i) => {
                        const sep = rowSep(i);
                        return (
                            <div key={p.id} className={`flex flex-wrap items-center gap-3 px-2.5 py-2 min-h-[52px] ${sep.className}`} style={sep.style}>
                                <span className="flex-1 min-w-[160px] flex flex-col">
                                    <span className="text-[15px] m-text truncate">{`${p.firstName} ${p.lastName}`.trim()}</span>
                                    {p.departmentCode && <span className="text-[13px] m-text-3">{p.departmentCode}</span>}
                                </span>
                                <select className="m-input !w-72" aria-label={`${p.firstName} ${p.lastName} şarkısı`} value={draft.assignments[p.id] || ''} onChange={e => setDraft(d => assignSong(d, p.id, e.target.value || undefined))} disabled={!draft.songs.length}>
                                    <option value="">Otomatik (işin karakterine göre)</option>
                                    {draft.songs.map(s => <option key={s.id} value={s.id}>{s.emoji ? `${s.emoji} ` : ''}{s.title}{s.artist ? ` — ${s.artist}` : ''}</option>)}
                                </select>
                            </div>
                        );
                    })}
                    {!people.length && <p className="m-0 px-3 py-4 text-[14px] m-text-3">Kişi bulunamadı.</p>}
                </div>
            </section>

            <div className="sticky bottom-3 z-10 self-end flex flex-wrap items-center gap-2 m-surface m-pop rounded-2xl p-2">
                {dirty && <span className="px-2 text-[14px] m-ink-warn">Kaydedilmemiş değişiklik var</span>}
                <button type="button" className="m-btn m-btn-gray" disabled={!dirty} onClick={() => setDraft(saved)}>Vazgeç</button>
                <button type="button" className="m-btn m-btn-primary" disabled={!dirty} onClick={() => { const c = cleanWrappedSongs(draft); onSave(c, `${c.songs.length} şarkı, ${Object.keys(c.assignments).length} atama`); }}><Icon name="check" size={16} />Kaydet</button>
            </div>
        </div>
    );
};

export default WrappedSongsAdmin;
