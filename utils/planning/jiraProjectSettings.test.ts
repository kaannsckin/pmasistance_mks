import { describe, expect, it } from 'vitest';
import { Project } from '../../types';
import { createProject } from '../workspace';
import { applyJiraSettings, jiraSettingsChanged, jiraSettingsOf, jiraSettingsProblems, jiraSettingsSummary } from './jiraProjectSettings';

const NOW = new Date('2026-11-30T09:00:00Z');
const base = (extra: Partial<Project> = {}): Project => createProject('ORNEK', {
    jiraProjectKey: 'ORNEK',
    jiraSync: { projectKey: 'ORNEK', labels: ['takip'], discover: true, autoMinutes: 15, lastSyncAt: '2026-11-29T10:00:00Z', fields: { labels: 'push' } },
    ...extra,
});

describe('Proje ayarları › Jira', () => {
    it('taslak kayıtlı ayardan kurulur; son eşitleme damgası ayar sayılmaz', () => {
        const p = base();
        const d = jiraSettingsOf(p);
        expect(d.projectKey).toBe('ORNEK');
        expect(d.sync).not.toHaveProperty('lastSyncAt');
        expect(jiraSettingsChanged(p, d)).toBe(false);
        expect(jiraSettingsChanged(p, { ...d, sync: { ...d.sync, autoMinutes: 5 } })).toBe(true);
    });

    it('alan bazında filtre: planlama, testler ve kayıt geçmişi ayrı; test panosu yoksa kurulur', () => {
        const p = base();
        const d = jiraSettingsOf(p);
        const out = applyJiraSettings(p, { ...d, projectKey: 'ornek', sync: { ...d.sync, filterId: '100', filterName: 'Planlama', historyFilter: { id: '300', name: 'Kapanan' } }, testFilter: { id: '200', name: 'demo_testset' } }, NOW);
        expect(out.jiraProjectKey).toBe('ORNEK');
        expect(out.jiraSync).toMatchObject({ filterId: '100', filterName: 'Planlama', historyFilter: { id: '300', name: 'Kapanan' }, lastSyncAt: '2026-11-29T10:00:00Z' });
        expect(out.testBoard?.settings).toMatchObject({ filterId: '200', filterName: 'demo_testset' });
        expect(out.testBoard?.settings.columns.length).toBeGreaterThan(0);
    });

    it('RC planı hafta geçişi filtresi eşitleme ayarında saklanır ve özette görünür', () => {
        const p = base();
        const d = jiraSettingsOf(p);
        const draft = { ...d, sync: { ...d.sync, rcPlanFilter: { id: ' 400 ', name: 'test-aralik' } } };
        expect(jiraSettingsChanged(p, draft)).toBe(true);
        const out = applyJiraSettings(p, draft, NOW);
        expect(out.jiraSync?.rcPlanFilter).toEqual({ id: '400', name: 'test-aralik' });
        expect(jiraSettingsSummary(jiraSettingsOf(out))).toContain('RC planı: filtre test-aralik');
        expect(jiraSettingsProblems({ ...draft, sync: { ...draft.sync, rcPlanFilter: { id: 'abc' } } })).toContain('Filtre numarası yalnız rakam olmalı.');
    });

    it('test filtresi değişince eski kayıtlar bırakılır, kolonlar korunur', () => {
        const p = applyJiraSettings(base(), { ...jiraSettingsOf(base()), testFilter: { id: '200', name: 'eski' } }, NOW);
        const withItems: Project = { ...p, testBoard: { ...p.testBoard!, items: [], fetchedAt: '2026-11-29T00:00:00Z', settings: { ...p.testBoard!.settings, columns: [{ id: 'c', name: 'Tek', when: [] }] } } };
        const out = applyJiraSettings(withItems, { ...jiraSettingsOf(withItems), testFilter: { id: '201' } }, NOW);
        expect(out.testBoard?.settings).toMatchObject({ filterId: '201', columns: [{ id: 'c', name: 'Tek', when: [] }] });
        expect(out.testBoard?.settings.filterName).toBeUndefined();
        expect(out.testBoard?.fetchedAt).toBeUndefined();
        // Aynı filtre: kayıtlar ve ad korunur
        const same = applyJiraSettings(withItems, jiraSettingsOf(withItems), NOW);
        expect(same.testBoard).toMatchObject({ fetchedAt: '2026-11-29T00:00:00Z', settings: { filterId: '200', filterName: 'eski' } });
    });

    it('geçersiz değerler kaydı engeller', () => {
        const d = jiraSettingsOf(base());
        expect(jiraSettingsProblems(d)).toEqual([]);
        expect(jiraSettingsProblems({ ...d, projectKey: '1x' })[0]).toMatch(/proje anahtarı/);
        expect(jiraSettingsProblems({ ...d, sync: { ...d.sync, labels: ['iki kelime'] } })[0]).toMatch(/Etiket/);
        expect(jiraSettingsProblems({ ...d, testFilter: { id: '12a' } })[0]).toMatch(/Filtre/);
        expect(jiraSettingsProblems({ ...d, sync: { discover: true, autoMinutes: 0 } })[0]).toMatch(/Yeni kayıt/);
        expect(jiraSettingsSummary(d)).toContain('planlama: proje ORNEK + etiket takip');
    });
});
