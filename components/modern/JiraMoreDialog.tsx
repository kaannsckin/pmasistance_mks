import React, { useEffect, useRef } from 'react';
import { SOURCE_BATCH } from '../../utils/planning/jiraSync';
import { Icon } from './icons';

const num = (v: number) => v.toLocaleString('tr-TR');

/**
 * Kademeli Jira eşitlemesi: kaynaktan bir kademe (5000 kayıt) alındı ve kaynakta kayıt kaldı.
 * "Sıradaki 5000" kaldığı yerden sürer; "Burada bitir" eldekileri uygular.
 * Pencere olarak ("Jira'dan güncelle") ya da satır içinde (aralık eşitlemesi) gösterilir.
 */
export const JiraMorePrompt: React.FC<{ got: number; projectName?: string; onAnswer: (more: boolean) => void; autoFocus?: boolean }> = ({ got, projectName, onAnswer, autoFocus }) => {
    const more = useRef<HTMLButtonElement>(null);
    useEffect(() => { if (autoFocus) more.current?.focus(); }, [autoFocus]);
    return (
        <div className="flex flex-col gap-3">
            <p className="m-0 text-[14px] m-text-2">
                {projectName ? <><b>{projectName}</b> · </> : null}Jira kaynağından <b>{num(got)}</b> kayıt alındı; kaynakta daha fazla kayıt var.
                Sıradaki {num(SOURCE_BATCH)} kayıt alınsın mı? Bitirirseniz şimdiye dek alınanlar uygulanır.
            </p>
            <div className="flex flex-wrap gap-2 justify-end">
                <button type="button" className="m-btn m-btn-gray" onClick={() => onAnswer(false)}>Burada bitir</button>
                <button ref={more} type="button" className="m-btn m-btn-primary" onClick={() => onAnswer(true)}><Icon name="download" size={16} />Sıradaki {num(SOURCE_BATCH)} kaydı al</button>
            </div>
        </div>
    );
};

const JiraMoreDialog: React.FC<{ got: number; projectName?: string; onAnswer: (more: boolean) => void }> = ({ got, projectName, onAnswer }) => {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onAnswer(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onAnswer]);
    return (
        <div className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true" aria-labelledby="jira-more-title">
            <div className="m-surface m-pop rounded-2xl p-5 flex flex-col gap-2 max-w-[460px] w-full">
                <h2 id="jira-more-title" className="m-0 text-[17px] font-semibold m-text">Jira'dan devam edilsin mi?</h2>
                <JiraMorePrompt got={got} projectName={projectName} onAnswer={onAnswer} autoFocus />
            </div>
        </div>
    );
};

export default JiraMoreDialog;
