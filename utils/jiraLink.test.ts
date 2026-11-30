import { describe, expect, it } from 'vitest';
import { JIRA_BROWSE_BASE, jiraIssueUrl } from './jiraLink';

describe('jiraIssueUrl', () => {
    it('Jira anahtarını kayıt sayfasına çevirir', () => {
        expect(JIRA_BROWSE_BASE).toBe('https://jira.bilgem.tubitak.gov.tr/browse');
        expect(jiraIssueUrl('MPS-6567')).toBe('https://jira.bilgem.tubitak.gov.tr/browse/MPS-6567');
        expect(jiraIssueUrl(' mks-12 ')).toBe('https://jira.bilgem.tubitak.gov.tr/browse/MKS-12');
        expect(jiraIssueUrl('MKS_2-7', 'https://jira.kurum.local/browse/')).toBe('https://jira.kurum.local/browse/MKS_2-7');
    });
    it('anahtar olmayan değerlere bağlantı vermez', () => {
        for (const v of [undefined, null, '', 'Görev', 'MPS', 'MPS-', '-12', 'MPS-12/../x', '12-34']) expect(jiraIssueUrl(v)).toBeUndefined();
    });
});
