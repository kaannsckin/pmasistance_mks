import { createContext } from 'react';

export const JiraBrowseContext = createContext<string | undefined>(undefined);
const publicBase = import.meta.env?.VITE_JIRA_BROWSE_URL?.trim();

/** Jira anahtarı biçimi: proje kodu + tire + sayı (DEMO-12). */
const JIRA_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

/** Geçerli bir Jira anahtarı için kayıt adresi; anahtar değilse undefined */
export const jiraIssueUrl = (key: string | undefined | null, base = publicBase): string | undefined => {
    const k = key?.trim().toUpperCase();
    if (!k || !JIRA_KEY.test(k) || !base) return undefined;
    try {
        const url = new URL(base);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) return undefined;
        url.pathname = `${url.pathname.replace(/\/+$/, '')}/${encodeURIComponent(k)}`;
        return url.href;
    } catch { return undefined; }
};
