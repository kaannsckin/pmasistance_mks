import { describe, expect, it } from 'vitest';
import { isKimlikleriniBul, oturumKimligi } from './baglama.ts';
import type { ProjectProfile, WorkItemKeyPlace } from './profil.ts';

const DEPO = 'ornek-kurum/ornek-uygulama';
const profil = (patterns: string[], yerler: WorkItemKeyPlace[] = ['branch', 'pr_title', 'pr_body', 'commit'], repos = [DEPO]): ProjectProfile =>
    ({ repos, workItemKey: { patterns, in: yerler } });
const GRV = '\\b(GRV-\\d+)\\b';
const NO = '#(\\d+)';

describe('iş kimliği desenleri', () => {
    it('birden fazla iş: her kimlik bir kez, metindeki sırayla', () => {
        expect(isKimlikleriniBul({ pr_title: '#12 ve GRV-7: GRV-7, GRV-8' }, profil([GRV, NO]), DEPO)).toEqual(['#12', 'GRV-7', 'GRV-8']);
        expect(isKimlikleriniBul({ branch: 'claude/grv-7', pr_title: 'GRV-7: iş' }, profil([GRV]), DEPO)).toHaveLength(1);
    });

    it('çakışan desenler: aynı parçayı önce yazılan desen alır', () => {
        // İkinci desen "GRV-7" içindeki 7'yi issue numarası sanırdı
        expect(isKimlikleriniBul({ pr_title: 'GRV-7 ve İş-9' }, profil([GRV, '-(\\d+)']), DEPO)).toEqual(['GRV-7', '#9']);
        expect(isKimlikleriniBul({ pr_title: 'GRV-7' }, profil(['-(\\d+)', GRV]), DEPO)).toEqual(['#7']);
        expect(isKimlikleriniBul({ pr_title: 'GRV-7#12' }, profil([GRV, NO]), DEPO), 'bitişik parçalar çakışmaz').toEqual(['GRV-7', '#12']);
    });

    it('eşleşmeyen metin ve aranmayan yer', () => {
        expect(isKimlikleriniBul({ pr_title: 'Düzeltme' }, profil([GRV, NO]), DEPO)).toEqual([]);
        expect(isKimlikleriniBul({ pr_body: 'GRV-7' }, profil([GRV], ['pr_title']), DEPO)).toEqual([]);
        expect(isKimlikleriniBul({ pr_title: 'GRV-7' }, { repos: [DEPO] }, DEPO)).toEqual([]);
    });

    it('harf büyüklüğü yalnız dal adında sayılmaz', () => {
        expect(isKimlikleriniBul({ branch: 'claude/grv-7-duzeltme' }, profil([GRV]), DEPO)).toEqual(['grv-7']);
        expect(isKimlikleriniBul({ commit: 'grv-7' }, profil([GRV]), DEPO)).toEqual([]);
    });

    it('çok depolu profilde issue numarası deposuyla yazılır', () => {
        expect(isKimlikleriniBul({ commit: 'Düzelt (#12)' }, profil([NO], undefined, [DEPO, 'ornek-kurum/diger']), DEPO)).toEqual([`${DEPO}#12`]);
    });

    it('çok uzun aday atılır, aday sayısı sınırlıdır', () => {
        expect(isKimlikleriniBul({ commit: 'x'.repeat(101) }, profil(['(x+)']), DEPO)).toEqual([]);
        expect(isKimlikleriniBul({ commit: Array.from({ length: 80 }, (_, i) => `#${i + 1}`).join(' ') }, profil([NO]), DEPO)).toHaveLength(50);
    });
});

describe('oturum kimliği', () => {
    it('adresin son parçası; sorgu, çapa ve sondaki çizgi sayılmaz', () => {
        for (const adres of ['https://claude.ai/code/session_x', 'https://claude.ai/code/session_x/', 'https://claude.ai/code/session_x?a=b/c#d']) {
            expect(oturumKimligi(adres)).toBe('session_x');
        }
        expect(oturumKimligi(' 0199-ab ')).toBe('0199-ab');
    });
});
