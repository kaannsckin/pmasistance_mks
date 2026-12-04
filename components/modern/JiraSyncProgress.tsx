import React from 'react';
import { SyncProgress } from '../../utils/planning/jiraSync';
import { Icon } from './icons';

const num = (v: number) => v.toLocaleString('tr-TR');

const PHASE: Record<SyncProgress['phase'], string> = {
    source: 'Jira kaynağı okunuyor',
    linked: 'Bağlı kayıtlar okunuyor',
    push: "Jira'ya yazılıyor",
};

/** "2.000 / 2.818 kayıt" ya da toplam bilinmiyorsa "2.000 kayıt" */
export const progressCount = (p: SyncProgress): string =>
    `${num(p.done)}${p.total !== null ? ` / ${num(p.total)}` : ''} kayıt`;

/**
 * Jira eşitlemesinin ilerlemesi: aşama, sayaç ve çubuk. Toplam bilinmiyorsa
 * (Jira Cloud araması toplam bildirmez) çubuk belirsiz akar. "Durdur" okumayı
 * sayfa sonunda keser; o ana dek okunanlar uygulanır.
 */
export const JiraSyncProgressView: React.FC<{ progress: SyncProgress; stopping?: boolean; onStop?: () => void }> = ({ progress, stopping, onStop }) => {
    const pct = progress.total ? Math.min(100, Math.round(progress.done / progress.total * 100)) : null;
    return (
        <div className="flex flex-col gap-2 min-w-0">
            <div className="flex items-center justify-between gap-3 text-[14px]">
                <span className="m-text-2 truncate">{stopping ? 'Durduruluyor…' : PHASE[progress.phase]}</span>
                <span className="m-text m-tabular shrink-0">{progressCount(progress)}</span>
            </div>
            <span
                role="progressbar" aria-label={PHASE[progress.phase]} aria-valuemin={0}
                {...(pct !== null ? { 'aria-valuemax': 100, 'aria-valuenow': pct } : {})}
                className="block h-1.5 rounded-full m-fill overflow-hidden"
            >
                <span
                    className={`block h-full rounded-full ${pct === null ? 'w-1/3 animate-pulse' : 'transition-[width] duration-300'}`}
                    style={{ background: 'var(--m-accent)', ...(pct !== null ? { width: `${pct}%` } : {}) }}
                />
            </span>
            {onStop && progress.phase === 'source' && (
                <div className="flex justify-end">
                    <button type="button" className="m-btn m-btn-plain !min-h-[32px] !px-2 text-[14px]" disabled={stopping} onClick={onStop}>
                        <Icon name="x" size={15} />Durdur ve okunanları uygula
                    </button>
                </div>
            )}
        </div>
    );
};

/** Ekranın altında süren elle eşitleme ("Jira'dan güncelle") paneli */
const JiraSyncProgressPanel: React.FC<{ projectName: string; progress: SyncProgress; stopping?: boolean; onStop: () => void }> = ({ projectName, progress, stopping, onStop }) => (
    <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-[240] w-[360px] max-w-[92vw] m-surface m-pop rounded-2xl p-4 flex flex-col gap-2.5" style={{ boxShadow: 'var(--m-pop-shadow, 0 10px 30px rgba(0,0,0,.2))' }}>
        <div className="flex items-center gap-2 min-w-0">
            <Icon name="refresh" size={16} className="animate-spin shrink-0" />
            <span className="text-[15px] font-semibold m-text truncate">Jira eşitleniyor · {projectName}</span>
        </div>
        <JiraSyncProgressView progress={progress} stopping={stopping} onStop={onStop} />
    </div>
);

export default JiraSyncProgressPanel;
