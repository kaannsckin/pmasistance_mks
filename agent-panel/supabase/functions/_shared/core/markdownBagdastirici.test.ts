import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EN_BUYUK_DOSYA, githubDosyasiOku, icerikAdresi } from './githubIcerik.ts';
import { arsivlenecekler } from './dosyaGozlemi.ts';
import { markdownNormallestir } from './markdownBagdastirici.ts';
import { profilDogrula, type Board, type ProjectProfile } from './profil.ts';

const DIZIN = new URL('./fixtures/markdown/', import.meta.url);
const ALTIN = new URL('./fixtures/markdown/beklenen/', import.meta.url);
const DEPO = 'ornek-kurum/ornek-uygulama';
const TABLO: ProjectProfile = JSON.parse(readFileSync(new URL('./fixtures/ornek-profil.json', import.meta.url), 'utf8'));
const LISTE: ProjectProfile = { ...TABLO, boards: [{ path: 'docs/PANO.md', format: 'checklist' }] };
const PANO = TABLO.boards![0] as Extract<Board, { format: 'table' }>;

const oku = (metin: string, profil = TABLO, repo = DEPO, path = 'docs/PANO.md') => markdownNormallestir(metin, { repo, path }, profil);
const tablo = (...satirlar: string[]) => ['| Kimlik | İş | Durum |', '|---|---|---|', ...satirlar].join('\n');

describe('markdown bağdaştırıcısı: altın çıktılar', () => {
    // Yeniden yazmak için: ALTIN_YAZ=1 npx vitest run <bu dosya>; farkı gözden geçirip commit edin.
    for (const ad of readdirSync(DIZIN).filter(d => d.endsWith('.md')).map(d => d.slice(0, -3)).sort()) {
        it(ad, () => {
            const sonuc = oku(readFileSync(new URL(`${ad}.md`, DIZIN), 'utf8'), ad === 'onay-kutulu-liste' ? LISTE : TABLO);
            if (process.env.ALTIN_YAZ) {
                mkdirSync(ALTIN, { recursive: true });
                writeFileSync(new URL(`${ad}.json`, ALTIN), `${JSON.stringify(sonuc, null, 2)}\n`);
            }
            expect(sonuc).toEqual(JSON.parse(readFileSync(new URL(`${ad}.json`, ALTIN), 'utf8')));
        });
    }
});

describe('markdown bağdaştırıcısı: satır kimliği', () => {
    const { columns: { key: _, ...sutunlar }, ...pano } = PANO;
    const kimliksiz: ProjectProfile = { ...TABLO, boards: [{ ...pano, columns: sutunlar }] };
    const anahtarlar = (metin: string, profil: ProjectProfile) => oku(metin, profil).isler.map(i => i.key);

    it('kimlik sütunu yoksa başlıktaki ilk iş kimliği, o da yoksa başlığın özeti', () => {
        expect(profilDogrula(kimliksiz).gecerli).toBe(true);
        const metin = tablo('| | GRV-7: iş (bkz. #3) | Bitti |', '| | Kimliksiz | Bitti |');
        expect(anahtarlar(metin, kimliksiz)).toEqual(['GRV-7', expect.stringMatching(/^satir:[0-9a-f]{16}$/)]);
    });

    it('özet durum ve satır yeri değişince aynı kalır; başlık ya da dosya değişince değişir', () => {
        const [once] = anahtarlar('- [ ] Test yaz', LISTE);
        expect(anahtarlar('# Yeni bölüm\n\n- [ ] Başka\n- [x] **Test yaz**', LISTE)[1]).toBe(once);
        expect(anahtarlar('- [ ] Test yaz!', LISTE)[0]).not.toBe(once);
        const oteki: ProjectProfile = { ...TABLO, boards: [{ path: 'B.md', format: 'checklist' }] };
        expect(oku('- [ ] Test yaz', oteki, DEPO, 'B.md').isler[0].key).not.toBe(once);
    });

    it('çok depolu profilde #12 github bağdaştırıcısıyla aynı kimliği alır', () => {
        const iki: ProjectProfile = { ...TABLO, repos: [DEPO, 'ornek-kurum/diger'], boards: [{ ...PANO, repo: DEPO }] };
        expect(anahtarlar(tablo('| #12 | İş | Bitti |', '| 12 | Sıra numarası | Bitti |'), iki)).toEqual([`${DEPO}#12`, '12']);
        expect(oku(tablo('| #12 | İş | Bitti |'), iki, 'ornek-kurum/diger').isler).toEqual([]);
        expect(oku(tablo('| #12 | İş | Bitti |'), iki, DEPO.toUpperCase()).isler).toHaveLength(1);
    });
});

describe('markdown bağdaştırıcısı: arşivleme', () => {
    const once = ['GRV-1', 'GRV-2', 'GRV-3'];

    it('dosyadan kalkan satırın kimliği döner; başlığı boş kalan satırınki dönmez', () => {
        expect(arsivlenecekler(once, oku(tablo('| GRV-1 | İş | Bitti |', '| GRV-2 | | Bitti |')))).toEqual(['GRV-3']);
    });

    it('tablo boşaldıysa hepsi arşivlenir', () => {
        expect(arsivlenecekler(once, oku(tablo()))).toEqual(once);
    });

    it('dosya beklenen biçimde değilse hiçbiri arşivlenmez', () => {
        const adiDegisen = oku(tablo('| GRV-1 | İş | Bitti |').replace('| İş |', '| Başlık |'));
        expect(adiDegisen).toMatchObject({ isler: [], tamOkundu: false, uyarilar: [{ satir: null }] });
        for (const gozlem of [adiDegisen, oku(''), oku('düz metin', LISTE), oku(tablo(), TABLO, DEPO, 'baska.md')]) {
            expect(arsivlenecekler(once, gozlem)).toEqual([]);
        }
    });

    it('iş sınırı aşılırsa kalan okunmaz ve hiçbiri arşivlenmez', () => {
        const gozlem = oku(tablo(...Array.from({ length: 2001 }, (_, i) => `| GRV-${i + 10} | İş | Bitti |`)));
        expect(gozlem.isler).toHaveLength(2000);
        expect(arsivlenecekler(once, gozlem)).toEqual([]);
    });
});

describe('markdown bağdaştırıcısı: metin', () => {
    it('durum önce harfi harfine eşlenir', () => {
        const profil: ProjectProfile = { ...TABLO, boards: [{ ...PANO, stateMap: { wip: 'in_progress', WIP: 'in_review' } }] };
        expect(oku(tablo('| A | a | WIP |', '| B | b | wip |', '| C | c | Wip |'), profil).isler.map(i => i.state))
            .toEqual(['in_review', 'in_progress', 'in_progress']);
    });

    it('sütun sınırları: uzun başlık kısalır, uzun kimlik atlanır, göreli bağlantı adres olmaz', () => {
        const gozlem = oku(tablo(`| [A](../a.md) | ${'😀'.repeat(600)} | Bitti |`, `| ${'K'.repeat(101)} | b | Bitti |`));
        expect(gozlem.isler).toHaveLength(1);
        expect([...gozlem.isler[0].title]).toHaveLength(500);
        expect(gozlem.isler[0].url).toBeNull();
        expect(gozlem.uyarilar).toMatchObject([{ satir: 4 }]);
    });

    it('kaçışlı işaretler metin sayılır: hücre içi çizgi, alt çizgi, yıldız', () => {
        expect(oku(tablo('| GRV\\_7\\_x | a \\| b \\*c\\* | Bitti |')).isler)
            .toMatchObject([{ key: 'GRV_7_x', title: 'a | b *c*', state: 'done' }]);
    });

    it('art arda gelen tablo ve başlıkla biten tablo', () => {
        expect(oku(`${tablo('| A | a | Bitti |')}\n# Bölüm\n${tablo('| B | b | Bitti |')}`).isler.map(i => i.key)).toEqual(['A', 'B']);
    });
});

describe('github dosya okuma', () => {
    const dosya = { repo: DEPO, path: 'docs/ÖRNEK pano.md', sha: 'a'.repeat(40) };
    const yanitla = (yanit: () => Response) => {
        const istekler: { adres: string; basliklar: Headers }[] = [];
        const getir = (async (adres: string, secenek: RequestInit) => {
            istekler.push({ adres, basliklar: new Headers(secenek.headers) });
            return yanit();
        }) as unknown as typeof fetch;
        return { istekler, getir };
    };

    it('dosyayı push commitinden, ham içerik olarak ister', async () => {
        const { istekler, getir } = yanitla(() => new Response('# Türkçe ı'));
        expect(await githubDosyasiOku(dosya, 'ornek-token', getir)).toEqual({ durum: 'okundu', metin: '# Türkçe ı' });
        expect(istekler[0].adres).toBe(icerikAdresi(dosya));
        expect(istekler[0].adres).toBe(`https://api.github.com/repos/${DEPO}/contents/docs/%C3%96RNEK%20pano.md?ref=${dosya.sha}`);
        expect(istekler[0].basliklar.get('accept')).toBe('application/vnd.github.raw+json');
        expect(istekler[0].basliklar.get('authorization')).toBe('Bearer ornek-token');
    });

    it('olmayan dosya, API hatası, büyük dosya ve ağ hatası ayrılır; hata metni depo adını taşımaz', async () => {
        const sonuc = (yanit: () => Response) => githubDosyasiOku(dosya, 't', yanitla(yanit).getir);
        expect(await sonuc(() => new Response('', { status: 404 }))).toEqual({ durum: 'yok' });
        expect(await sonuc(() => new Response('', { status: 403 }))).toEqual({ durum: 'hata', ileti: 'GitHub 403 döndü.' });
        expect(await sonuc(() => new Response('a'.repeat(EN_BUYUK_DOSYA + 1)))).toMatchObject({ durum: 'hata' });
        const ag = await sonuc(() => { throw new Error(`${DEPO} okunamadı`); });
        expect(ag).toMatchObject({ durum: 'hata' });
        expect(JSON.stringify(ag)).not.toContain(DEPO);
    });
});
