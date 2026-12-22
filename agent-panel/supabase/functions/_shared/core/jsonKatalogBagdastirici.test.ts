import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { arsivlenecekler, EN_COK_UYARI } from './dosyaGozlemi.ts';
import { jsonKatalogNormallestir } from './jsonKatalogBagdastirici.ts';
import { profilDogrula, type Catalog, type ProjectProfile } from './profil.ts';

const DIZIN = new URL('./fixtures/json-katalog/', import.meta.url);
const ALTIN = new URL('./fixtures/json-katalog/beklenen/', import.meta.url);
const DEPO = 'ornek-kurum/ornek-uygulama';
const KATALOG: Catalog = {
    path: 'docs/katalog.json', items: 'paketler[*].isler', fields: { key: 'kimlik', title: 'bilgi.ad', state: 'bilgi.durum' },
    stateMap: { 'sırada': 'ready', 'sürüyor': 'in_progress', bitti: 'done' },
};
const PROFIL: ProjectProfile = { repos: [DEPO], catalogs: [KATALOG] };
const DUZ: Catalog = { path: KATALOG.path, items: 'isler', fields: { key: 'k', title: 't' } };

const oku = (deger: unknown, katalog: Catalog = DUZ, repos = [DEPO], repo = DEPO) =>
    jsonKatalogNormallestir(typeof deger === 'string' ? deger : JSON.stringify(deger), { repo, path: katalog.path }, { repos, catalogs: [katalog] });
const anahtarlar = (...girdi: Parameters<typeof oku>) => oku(...girdi).isler.map(i => i.key);

describe('json-catalog bağdaştırıcısı: altın çıktılar', () => {
    it('test profili geçerli', () => expect(profilDogrula(PROFIL).gecerli).toBe(true));

    // Yeniden yazmak için: ALTIN_YAZ=1 npx vitest run <bu dosya>; farkı gözden geçirip commit edin.
    for (const ad of readdirSync(DIZIN).filter(d => d.endsWith('.json')).map(d => d.slice(0, -5)).sort()) {
        it(ad, () => {
            const sonuc = oku(readFileSync(new URL(`${ad}.json`, DIZIN), 'utf8'), KATALOG);
            if (process.env.ALTIN_YAZ) {
                mkdirSync(ALTIN, { recursive: true });
                writeFileSync(new URL(`${ad}.json`, ALTIN), `${JSON.stringify(sonuc, null, 2)}\n`);
            }
            expect(sonuc).toEqual(JSON.parse(readFileSync(new URL(`${ad}.json`, ALTIN), 'utf8')));
        });
    }
});

describe('json-catalog bağdaştırıcısı: öğe yolu', () => {
    const is = (k: string) => ({ k, t: 'İş' });

    it('sondaki [*] isteğe bağlı; kök dizi ve nesne içinden geçen yol okunur', () => {
        expect(anahtarlar({ isler: [is('A')] })).toEqual(['A']);
        expect(anahtarlar({ isler: [is('A')] }, { ...DUZ, items: 'isler[*]' })).toEqual(['A']);
        expect(anahtarlar([is('A'), is('B')], { ...DUZ, items: '[*]' })).toEqual(['A', 'B']);
        expect(anahtarlar([{ isler: [is('A')] }, { isler: [is('B')] }], { ...DUZ, items: '[*].isler' })).toEqual(['A', 'B']);
        expect(oku({ ust: { isler: [is('A')] } }, { ...DUZ, items: 'ust.isler' }).isler[0].yer).toBe('ust.isler[0]');
    });

    it('kalıtılan özellik alan sayılmaz', () => {
        expect(oku({}, { ...DUZ, items: 'constructor' })).toMatchObject({ tamOkundu: false, uyarilar: [{ yer: null }] });
        expect(oku({ isler: [{ k: 'A' }] }, { ...DUZ, fields: { key: 'k', title: 'constructor.name' } }).isler).toEqual([]);
    });

    it('doğru/yanlış ve sayı durumları eşlenir', () => {
        const katalog: Catalog = { ...DUZ, fields: { ...DUZ.fields, state: 'd' }, stateMap: { true: 'done', false: 'ready', 0: 'backlog' } };
        expect(oku({ isler: [true, false, 0].map((d, i) => ({ ...is(`K${i}`), d })) }, katalog).isler.map(i => i.state)).toEqual(['done', 'ready', 'backlog']);
    });

    it('çok depolu profilde yalnız kendi deposundan okunur ve #12 github ile aynı kimliği alır', () => {
        const repos = [DEPO, 'ornek-kurum/diger'];
        expect(anahtarlar({ isler: [is('#12')] }, { ...DUZ, repo: DEPO }, repos)).toEqual([`${DEPO}#12`]);
        expect(anahtarlar({ isler: [is('#12')] }, { ...DUZ, repo: DEPO }, repos, 'ornek-kurum/diger')).toEqual([]);
    });

    it('aynı dosyanın iki kataloğu birlikte okunur', () => {
        const profil: ProjectProfile = { repos: [DEPO], catalogs: [DUZ, { ...DUZ, items: 'hatalar' }] };
        const sonuc = (icerik: unknown) => jsonKatalogNormallestir(JSON.stringify(icerik), { repo: DEPO, path: DUZ.path }, profil);
        expect(sonuc({ isler: [is('A')], hatalar: [is('B')] })).toMatchObject({ gorulenler: ['A', 'B'], tamOkundu: true });
        expect(sonuc({ isler: [is('A')] })).toMatchObject({ gorulenler: ['A'], tamOkundu: false });
    });

    it('sütun sınırları ve BOM', () => {
        const sonuc = oku(`\uFEFF${JSON.stringify({ isler: [{ k: 'A', t: '😀'.repeat(600) }, is('K'.repeat(101))] })}`);
        expect(sonuc.isler).toHaveLength(1);
        expect([...sonuc.isler[0].title]).toHaveLength(500);
        expect(sonuc.uyarilar).toMatchObject([{ yer: 'isler[1]' }]);
    });
});

describe('json-catalog bağdaştırıcısı: arşivleme', () => {
    const once = ['A', 'B', 'C'];
    const kalkan = (icerik: unknown, katalog?: Catalog) => arsivlenecekler(once, oku(icerik, katalog));

    it('katalogdan kalkan iş döner; başlığı boş kalan dönmez', () => {
        expect(kalkan({ isler: [{ k: 'A', t: 'İş' }, { k: 'B', t: ' ' }] })).toEqual(['C']);
    });

    it('boşalan dizi hepsini arşivler', () => {
        expect(kalkan({ isler: [] })).toEqual(once);
        expect(kalkan({ paketler: [] }, KATALOG)).toEqual(once);
    });

    it('bozuk JSON, bulunamayan yol ya da dizi yerine başka değer hiçbirini arşivlemez', () => {
        const bozuk = oku('{ "gizli-icerik": ');
        expect(bozuk).toMatchObject({ isler: [], tamOkundu: false, uyarilar: [{ yer: null }] });
        expect(JSON.stringify(bozuk)).not.toContain('gizli-icerik');
        expect(arsivlenecekler(once, bozuk)).toEqual([]);
        expect(kalkan({ baska: [] })).toEqual([]);
        expect(kalkan({ isler: { A: {} } })).toEqual([]);
        expect(kalkan({ isler: [{ id: 'A', t: 'Kimlik alanının adı değişti' }] })).toEqual([]);
        expect(kalkan({ paketler: [{ ad: 'işi yazılmamış' }] }, KATALOG)).toEqual([]);
        const biriBozuk = oku({ paketler: [{ isler: [{ kimlik: 'A', bilgi: { ad: 'İş' } }] }, { isler: 'yok' }] }, KATALOG);
        expect(biriBozuk).toMatchObject({ gorulenler: ['A'], tamOkundu: false, uyarilar: [{ yer: 'paketler[1].isler' }] });
    });

    it('uyarı sayısı sınırlıdır; kalan sayısı yazılır', () => {
        const { uyarilar } = oku({ isler: Array.from({ length: EN_COK_UYARI + 7 }, () => 1) });
        expect(uyarilar).toHaveLength(EN_COK_UYARI + 1);
        expect(uyarilar.at(-1)).toEqual({ yer: null, ileti: '7 uyarı daha var.' });
    });
});
