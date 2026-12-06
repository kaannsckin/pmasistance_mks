import React, { useContext } from 'react';
import { JiraBrowseContext, jiraIssueUrl } from '../../utils/jiraLink';
import { Icon } from './icons';

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

/**
 * Jira'da aç bağlantısı (yalnızca ikon): görev kodu düğmesinin yanında durur,
 * kaydı Jira'da yeni sekmede açar. Anahtar Jira biçiminde değilse çizilmez.
 */
export const JiraOpenLink: React.FC<{ issueKey?: string; className?: string }> = ({ issueKey, className = '' }) => {
    const url = jiraIssueUrl(issueKey, useContext(JiraBrowseContext));
    if (!url) return null;
    const key = issueKey!.trim().toUpperCase();
    return (
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={stop} onPointerDown={stop} draggable={false}
            title={`${key} kaydını Jira'da aç`} aria-label={`${key} kaydını Jira'da aç (yeni sekme)`}
            className={`inline-flex items-center justify-center min-w-[24px] px-1 rounded-lg m-jira-link flex-none ${className}`}>
            <Icon name="external" size={14} />
        </a>
    );
};

/**
 * Projede karşılığı olmayan Jira anahtarı (ör. başka projenin worklog'u):
 * görev ayrıntısı açılamadığı için düz etiket, ama Jira kaydına bağlantı.
 */
const JiraKeyLink: React.FC<{ issueKey: string; className?: string; title?: string }> = ({ issueKey, className = '', title }) => {
    const url = jiraIssueUrl(issueKey, useContext(JiraBrowseContext));
    if (!url) return <span className={className} title={title}>{issueKey}</span>;
    return (
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={stop} onPointerDown={stop}
            title={`${title ? `${title} · ` : ''}Jira'da aç`} className={`m-jira-text ${className}`}>
            {issueKey}
        </a>
    );
};

export default JiraKeyLink;
