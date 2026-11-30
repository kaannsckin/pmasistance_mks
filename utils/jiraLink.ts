/**
 * Jira kayıt bağlantısı: bir Jira anahtarını (ör. MPS-6567) kurumun Jira
 * sunucusundaki kayıt sayfasına çevirir:
 *   https://jira.bilgem.tubitak.gov.tr/browse/MPS-6567
 * Adres derlemede VITE_JIRA_BROWSE_URL ile değiştirilebilir.
 */

export const JIRA_BROWSE_BASE = (import.meta.env?.VITE_JIRA_BROWSE_URL?.trim() || 'https://jira.bilgem.tubitak.gov.tr/browse').replace(/\/+$/, '');

/** Jira anahtarı biçimi: proje kodu + tire + sayı (MPS-6567, MKS_2-12) */
const JIRA_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

/** Geçerli bir Jira anahtarı için kayıt adresi; anahtar değilse undefined */
export const jiraIssueUrl = (key: string | undefined | null, base: string = JIRA_BROWSE_BASE): string | undefined => {
    const k = key?.trim().toUpperCase();
    if (!k || !JIRA_KEY.test(k)) return undefined;
    return `${base.replace(/\/+$/, '')}/${encodeURIComponent(k)}`;
};
