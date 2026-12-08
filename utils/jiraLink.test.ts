import { describe, expect, it } from 'vitest';
import { jiraIssueUrl } from './jiraLink';

describe('jiraIssueUrl', () => {
    const base = 'https://jira.example.org/jira/browse/';

    it('Jira anahtarını yapılandırılmış kayıt sayfasına çevirir', () => {
        expect(jiraIssueUrl(' demo-12 ', base)).toBe('https://jira.example.org/jira/browse/DEMO-12');
        expect(jiraIssueUrl('DEMO_2-7', base)).toBe('https://jira.example.org/jira/browse/DEMO_2-7');
        expect(jiraIssueUrl('DEMO-12')).toBeUndefined();
    });

    it('geçersiz anahtarları ve güvenli olmayan adresleri bağlantıya çevirmez', () => {
        for (const key of [undefined, null, '', 'Görev', 'DEMO', 'DEMO-', '-12', 'DEMO-12/../x', '12-34']) {
            expect(jiraIssueUrl(key, base)).toBeUndefined();
        }
        expect(jiraIssueUrl('DEMO-12', 'javascript:void(0)')).toBeUndefined();
        expect(jiraIssueUrl('DEMO-12', 'https://user:pass@jira.example.org/browse')).toBeUndefined();
    });
});
