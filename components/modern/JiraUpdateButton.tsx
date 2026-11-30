import React, { useEffect, useState } from 'react';
import { Icon } from './icons';

/**
 * "Jira'dan güncelle" düğmesi: ekran, projenin Proje ayarları › Jira'daki
 * kayıtlı ayarıyla (kaynak, filtre, alan yönleri) eşitlenir. Ayar burada
 * değiştirilmez; yanındaki ikon Jira ayarlarını açar.
 */
const JiraUpdateButton: React.FC<{
    onUpdate: () => Promise<string>;
    onOpenSettings?: () => void;
    label?: string;
    /** Düğmenin açıklaması (title) */
    hint?: string;
    className?: string;
}> = ({ onUpdate, onOpenSettings, label = "Jira'dan güncelle", hint, className = '' }) => {
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
    useEffect(() => { if (!note?.ok) return; const id = setTimeout(() => setNote(null), 8000); return () => clearTimeout(id); }, [note]);
    const run = async () => {
        if (busy) return;
        setBusy(true); setNote(null);
        try { setNote({ ok: true, text: `Güncellendi: ${await onUpdate()}` }); }
        catch (e) { setNote({ ok: false, text: `Güncellenemedi: ${e instanceof Error ? e.message : String(e)}` }); }
        finally { setBusy(false); }
    };
    return (
        <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
            <button type="button" className="m-btn m-btn-gray" disabled={busy} onClick={run} title={hint || "Proje ayarları › Jira'daki kaynak ve alan yönleriyle eşitler"}>
                <Icon name="refresh" size={18} className={busy ? 'animate-spin' : ''} />{busy ? 'Güncelleniyor…' : label}
            </button>
            {onOpenSettings && <button type="button" className="m-icon-btn" aria-label="Jira ayarları" title="Jira ayarları (Proje ayarları › Jira)" onClick={onOpenSettings}><Icon name="sliders" size={18} /></button>}
            {note && <span role={note.ok ? 'status' : 'alert'} className={`text-[13px] basis-full ${note.ok ? 'm-text-2' : 'm-ink-bad'}`}>{note.text}</span>}
        </span>
    );
};

export default JiraUpdateButton;
