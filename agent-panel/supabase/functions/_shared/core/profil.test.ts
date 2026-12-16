import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { profilDeseni, profilDogrula, yolYaz, type ProfilHatasi } from './profil.ts';

const ORNEK = JSON.parse(readFileSync(new URL('./fixtures/ornek-profil.json', import.meta.url), 'utf8'));
const DEPO = 'ornek-kurum/ornek-uygulama';

const hatalar = (profil: unknown): ProfilHatasi[] => {
    const sonuc = profilDogrula(profil);
    return 'hatalar' in sonuc ? sonuc.hatalar : []; // kök tsconfig katı değil: gecerli ile daraltma olmaz
};
const yollar = (profil: unknown): string[] => hatalar(profil).map(hata => hata.yol);
const ile = (ek: Record<string, unknown>) => ({ repos: [DEPO], ...ek });

describe('profilDogrula: geçerli profiller', () => {
    it('örnek profil geçerli ve tasarım belgesindeki örnekle aynı', () => {
        const belge = readFileSync(new URL('../../../../../docs/AJAN_PANELI.md', import.meta.url), 'utf8');
        const bolum = belge.slice(belge.indexOf('## Proje profili'));
        const blok = bolum.match(/```json\n([\s\S]*?)```/);
        expect(blok, 'belgede örnek profil bloğu').not.toBeNull();
        expect(JSON.parse(blok![1])).toEqual(ORNEK);
        expect(profilDogrula(ORNEK)).toEqual({ gecerli: true, profil: ORNEK });
    });

    it('yalnız depo listesi yeter', () => {
        expect(profilDogrula({ repos: [DEPO] }).gecerli).toBe(true);
    });

    it('bütün alanlar birlikte', () => {
        const profil = {
            repos: [DEPO, 'ornek-kurum/ornek-katalog'],
            workItemKey: { patterns: ['(?<kimlik>ORN-\\d+)'], in: ['pr_body'] },
            boards: [
                { repo: DEPO, path: 'PANO.md', format: 'checklist' },
                { repo: 'ORNEK-KURUM/ornek-uygulama', path: 'docs/isler.MD', format: 'table', columns: { title: 'Başlık' } },
            ],
            catalogs: [{
                repo: 'ornek-kurum/ornek-katalog', path: 'veri/katalog.json', items: 'paketler[*].isler',
                fields: { key: 'kimlik', title: 'ust.ad', state: 'durum' }, stateMap: { acik: 'backlog', kapali: 'done' },
            }],
            decisions: { labels: ['karar'], paths: ['docs/KARARLAR.md'] },
            agentRules: [{ trailer: 'Co-Authored-By', runtime: 'unknown' }, { botLogin: 'ornek-ajan[bot]', runtime: 'copilot' }],
            sessionLinks: { prBodyPatterns: ['oturum: (\\S+)'] },
            doneRule: 'merged',
            signals: { stale_run: { threshold: 45 }, budget: { enabled: true, threshold: 2.5 }, self_review: { enabled: false } },
        };
        expect(hatalar(profil)).toEqual([]);
    });

    it('kök dizi kataloğu', () => {
        expect(hatalar(ile({ catalogs: [{ path: 'k.json', items: '[*]', fields: { key: 'id', title: 'ad' } }] }))).toEqual([]);
    });
});

describe('profilDogrula: geçersiz profiller', () => {
    it('nesne olmayan profil', () => {
        for (const deger of [null, [], 'profil', 3]) expect(hatalar(deger)).toEqual([{ yol: '', ileti: 'Nesne olmalı.' }]);
    });

    it('boş profil ve yazım yanlışı: depo eksik, bilinmeyen alan adıyla gösterilir', () => {
        expect(yollar({})).toEqual(['repos']);
        const sonuc = hatalar({ repo: [DEPO] });
        expect(sonuc.map(hata => hata.yol)).toEqual(['repo', 'repos']);
        expect(sonuc[0].ileti).toMatch(/^Bilinmeyen alan\. Geçerli alanlar: repos, workItemKey/);
    });

    it('depo listesi: biçim, tekrar, boş ve sınır', () => {
        expect(yollar({ repos: [] })).toEqual(['repos']);
        expect(yollar({ repos: 'ornek-kurum/ornek-uygulama' })).toEqual(['repos']);
        expect(yollar({ repos: ['ornek', 'a/b/c', '-a/b', 'a/..', 'a/b c', DEPO, DEPO.toUpperCase()] }))
            .toEqual(['repos[0]', 'repos[1]', 'repos[2]', 'repos[3]', 'repos[4]', 'repos[6]']);
        expect(hatalar({ repos: [DEPO, DEPO.toUpperCase()] })[0].ileti).toMatch(/^Tekrarlanmış değer/);
        expect(yollar({ repos: Array.from({ length: 21 }, (_, i) => `ornek-kurum/d${i}`) })).toEqual(['repos']);
    });

    it('desenler derlenerek denetlenir', () => {
        const desen = (patterns: unknown[]) => hatalar(ile({ workItemKey: { patterns, in: ['branch'] } }));
        expect(desen(['(\\d+'])[0]).toMatchObject({ yol: 'workItemKey.patterns[0]', ileti: expect.stringMatching(/^Desen derlenemedi/) });
        expect(desen(['#(\\d*)'])).toEqual([]);
        expect(desen(['(\\d*)'])[0].ileti).toMatch(/boş metinle eşleşiyor/);
        expect(desen(['GRV-\\d+'])[0].ileti).toMatch(/yakalayan bir grup/);
        expect(desen(['(?:GRV)-\\d+'])[0].ileti).toMatch(/yakalayan bir grup/);
        expect(desen(['\\p{L}+-(\\d+)'])).toEqual([]); // Unicode kipi
        expect(desen(['x'.repeat(201)])[0].ileti).toMatch(/En çok 200/);
        expect(desen([])[0].yol).toBe('workItemKey.patterns');
        expect(yollar(ile({ sessionLinks: { prBodyPatterns: ['oturum'] } }))).toEqual(['sessionLinks.prBodyPatterns[0]']);
    });

    it('iş kimliğinin arandığı yerler', () => {
        expect(yollar(ile({ workItemKey: { patterns: ['#(\\d+)'], in: ['branch', 'issue', 'branch'] } })))
            .toEqual(['workItemKey.in[1]', 'workItemKey.in[2]']);
        expect(yollar(ile({ workItemKey: { patterns: ['#(\\d+)'] } }))).toEqual(['workItemKey.in']);
    });

    it('durum eşlemesi ortak durumlara gider; Türkçe anahtar yolda tırnaklı', () => {
        expect(yollar(ile({ states: { labelPrefix: 'durum:', map: { hazir: 'hazır', 'yapılıyor': 'doing' } } })))
            .toEqual(['states.map.hazir', 'states.map["yapılıyor"]']);
        expect(yollar(ile({ states: { labelPrefix: ' ', map: {} } }))).toEqual(['states.labelPrefix', 'states.map']);
        expect(yollar(ile({ states: { labelPrefix: 'd:', map: [] } }))).toEqual(['states.map']);
    });

    it('tablo pano: sütunlar ve durum eşlemesi birlikte', () => {
        const pano = (ek: Record<string, unknown>) => yollar(ile({ boards: [{ path: 'PANO.md', format: 'table', ...ek }] }));
        expect(pano({})).toEqual(['boards[0].columns']);
        expect(pano({ columns: { title: 'İş', state: 'Durum' } })).toEqual(['boards[0].stateMap']);
        expect(pano({ columns: { title: 'İş' }, stateMap: { Bitti: 'done' } })).toEqual(['boards[0].stateMap']);
        expect(pano({ columns: { key: 'İş', title: ' İş' } })).toEqual(['boards[0].columns.title']);
        expect(pano({ columns: { title: 'İş', durum: 'Durum' } })).toEqual(['boards[0].columns.durum']);
        expect(pano({ columns: { title: 'İş', state: 'Durum' }, stateMap: { Bitti: 'tamam' } })).toEqual(['boards[0].stateMap.Bitti']);
    });

    it('onay kutulu liste sütun almaz; geçersiz biçim tek hata verir', () => {
        expect(yollar(ile({ boards: [{ path: 'P.md', format: 'checklist', columns: { title: 'İş' } }] }))).toEqual(['boards[0].columns']);
        expect(yollar(ile({ boards: [{ path: 'P.md', format: 'tablo', columns: { title: 'İş' } }] }))).toEqual(['boards[0].format']);
        expect(yollar(ile({ boards: [{ path: 'P.md' }] }))).toEqual(['boards[0].format']);
        expect(yollar(ile({ boards: ['P.md'] }))).toEqual(['boards[0]']);
    });

    it('dosya yolları depo köküne göre göreli ve doğru uzantılı', () => {
        const yolu = (path: string) => yollar(ile({ boards: [{ path, format: 'checklist' }] }));
        for (const path of ['/docs/P.md', '../P.md', 'docs//P.md', 'docs/./P.md', 'docs\\P.md', 'docs/P.txt', '']) {
            expect(yolu(path), path).toEqual(['boards[0].path']);
        }
        expect(yollar(ile({ decisions: { paths: ['KARAR.txt'] } }))).toEqual(['decisions.paths[0]']);
        expect(yollar(ile({ catalogs: [{ path: 'k.yaml', items: 'a', fields: { key: 'k', title: 't' } }] }))).toEqual(['catalogs[0].path']);
    });

    it('birden fazla depoda dosyanın deposu yazılır ve listede olmalı', () => {
        const iki = { repos: [DEPO, 'ornek-kurum/diger'] };
        expect(yollar({ ...iki, boards: [{ path: 'P.md', format: 'checklist' }] })).toEqual(['boards[0].repo']);
        expect(yollar({ ...iki, boards: [{ repo: 'ornek-kurum/yok', path: 'P.md', format: 'checklist' }] })).toEqual(['boards[0].repo']);
        expect(yollar(ile({ catalogs: [{ repo: 'ornek-kurum/yok', path: 'k.json', items: 'a', fields: { key: 'k', title: 't' } }] })))
            .toEqual(['catalogs[0].repo']);
    });

    it('katalog alan yolları', () => {
        const katalog = (items: string, fields: Record<string, unknown>, ek = {}) =>
            yollar(ile({ catalogs: [{ path: 'k.json', items, fields, ...ek }] }));
        expect(katalog('a..b', { key: 'k', title: 't' })).toEqual(['catalogs[0].items']);
        expect(katalog('a[0]', { key: 'k', title: 't' })).toEqual(['catalogs[0].items']);
        expect(katalog('a', { key: 'k[*]', title: '1ad' })).toEqual(['catalogs[0].fields.key', 'catalogs[0].fields.title']);
        expect(katalog('a', { key: 'k' })).toEqual(['catalogs[0].fields.title']);
        expect(katalog('a', { key: 'k', title: 't', state: 'd' })).toEqual(['catalogs[0].stateMap']);
        expect(katalog('a', { key: 'k', title: 't' }, { stateMap: { a: 'done' } })).toEqual(['catalogs[0].stateMap']);
    });

    it('kararlar ve oturum bağları en az bir kaynak ister', () => {
        expect(yollar(ile({ decisions: {} }))).toEqual(['decisions']);
        expect(yollar(ile({ decisions: { labels: ['karar', 'KARAR'] } }))).toEqual(['decisions.labels[1]']);
        expect(yollar(ile({ sessionLinks: {} }))).toEqual(['sessionLinks']);
        expect(yollar(ile({ sessionLinks: { trailers: ['Claude Session'] } }))).toEqual(['sessionLinks.trailers[0]']);
    });

    it('ajan kuralları: eşleyici ve çalışma ortamı', () => {
        const kural = (k: Record<string, unknown>) => yollar(ile({ agentRules: [k] }));
        expect(kural({ runtime: 'codex' })).toEqual(['agentRules[0]']);
        expect(kural({ branchPrefix: 'claude/' })).toEqual(['agentRules[0].runtime']);
        expect(kural({ branchPrefix: 'claude/', runtime: 'claude' })).toEqual(['agentRules[0].runtime']);
        expect(kural({ branchPrefix: 'a b/', runtime: 'codex' })).toEqual(['agentRules[0].branchPrefix']);
        expect(kural({ trailer: 'Co Authored', runtime: 'codex' })).toEqual(['agentRules[0].trailer']);
        expect(kural({ botLogin: 'ajan@ornek', runtime: 'codex' })).toEqual(['agentRules[0].botLogin']);
    });

    it('sinyal ayarları: bilinen tür, eşik yalnız eşikli sinyalde ve pozitif', () => {
        expect(yollar(ile({ signals: { stale: { threshold: 5 } } }))).toEqual(['signals.stale']);
        expect(yollar(ile({ signals: { self_review: { threshold: 1 } } }))).toEqual(['signals.self_review.threshold']);
        for (const threshold of [0, -1, '5', Number.POSITIVE_INFINITY, Number.NaN]) {
            expect(yollar(ile({ signals: { stale_run: { threshold } } })), String(threshold)).toEqual(['signals.stale_run.threshold']);
        }
        expect(yollar(ile({ signals: { stale_run: { enabled: 'evet' } } }))).toEqual(['signals.stale_run.enabled']);
    });

    it('"bitti" kuralı', () => {
        expect(yollar(ile({ doneRule: 'merged_and_green' }))).toEqual(['doneRule']);
    });

    it('bütün hatalar birlikte döner', () => {
        expect(yollar({ repos: ['x'], doneRule: 'x', agentRules: [{}], fazla: 1 }))
            .toEqual(['fazla', 'repos[0]', 'agentRules[0].runtime', 'agentRules[0]', 'doneRule']);
    });

    it('çok uzun metin ve çok öğeli liste', () => {
        expect(yollar(ile({ decisions: { labels: ['k'.repeat(201)] } }))).toEqual(['decisions.labels[0]']);
        expect(yollar(ile({ decisions: { labels: Array.from({ length: 51 }, (_, i) => `k${i}`) } }))).toEqual(['decisions.labels']);
    });
});

describe('yardımcılar', () => {
    it('yolYaz', () => {
        expect(yolYaz([])).toBe('');
        expect(yolYaz(['boards', 0, 'stateMap', 'Bitti'])).toBe('boards[0].stateMap.Bitti');
        expect(yolYaz(['states', 'map', 'iş durumu'])).toBe('states.map["iş durumu"]');
    });

    it('profilDeseni Unicode kipinde derler', () => {
        expect(profilDeseni('#(\\d+)').flags).toBe('u');
        expect(() => profilDeseni('\\-')).toThrow(); // Unicode kipinde gereksiz kaçış hatadır
    });
});
