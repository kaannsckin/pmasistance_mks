import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AJAN_PANELI_SEMA_SURUMU } from './supabase/functions/_shared/core/surum.ts';
import { RUN_BLOCK_REASONS, RUN_FLAGS, RUN_STATES, WORK_ITEM_STATES } from './supabase/functions/_shared/core/states.ts';

// Ajan Paneli dizin kuralları: docs/AJAN_PANELI.md › Depo düzeni.
const FONKSIYONLAR = 'agent-panel/supabase/functions';
const ORTAK = join(FONKSIYONLAR, '_shared');
const CEKIRDEK = join(ORTAK, 'core');

const dosyalar = (dizin: string): string[] => readdirSync(dizin, { withFileTypes: true }).flatMap(giris => {
    const yol = join(dizin, giris.name);
    return giris.isDirectory() ? dosyalar(yol) : [yol];
});

const yorumsuz = (kaynak: string): string =>
    kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const iceAlinanlar = (kaynak: string): string[] =>
    [...yorumsuz(kaynak).matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g)].map(m => m[1] ?? m[2]);

// Çekirdek hem web'de (Vite) hem Edge Function'da (Deno) çalışır: yalnız web standartlarını kullanır.
const CALISMA_ORTAMI = /\b(?:Deno|process|window|document|localStorage|sessionStorage)\s*\.|\brequire\s*\(/;

const cekirdekIhlalleri = (dosya: string, kaynak: string): string[] => {
    const ihlaller: string[] = [];
    for (const yol of iceAlinanlar(kaynak)) {
        if (!yol.startsWith('./') && !yol.startsWith('../')) {
            ihlaller.push(`${dosya}: paket ya da çalışma ortamı içe alımı (${yol})`);
            continue;
        }
        if (!yol.endsWith('.ts')) ihlaller.push(`${dosya}: Deno göreli içe alımda uzantı ister (${yol})`);
        if (relative(resolve(CEKIRDEK), resolve(dirname(dosya), yol)).startsWith('..')) {
            ihlaller.push(`${dosya}: çekirdek dışına içe alım (${yol})`);
        }
    }
    const genel = yorumsuz(kaynak).match(CALISMA_ORTAMI);
    if (genel) ihlaller.push(`${dosya}: çalışma ortamına özgü ad (${genel[0].trim()})`);
    return ihlaller;
};

const fonksiyonlar = readdirSync(FONKSIYONLAR, { withFileTypes: true })
    .filter(giris => giris.isDirectory() && !giris.name.startsWith('_'))
    .map(giris => giris.name);

describe('Ajan Paneli dizin kuralları', () => {
    it('çekirdek yalnız kendi içinden, uzantılı göreli yolla içe alır ve çalışma ortamına bağlanmaz', () => {
        const kaynaklar = dosyalar(CEKIRDEK).filter(dosya => dosya.endsWith('.ts') && !dosya.endsWith('.test.ts'));
        expect(kaynaklar.length).toBeGreaterThan(0);
        expect(kaynaklar.flatMap(dosya => cekirdekIhlalleri(dosya, readFileSync(dosya, 'utf8')))).toEqual([]);
    });

    it('çekirdek denetimi ihlalleri yakalar', () => {
        const dosya = join(CEKIRDEK, 'ornek.ts');
        expect(cekirdekIhlalleri(dosya, "import { a } from './a.ts';\n// Deno.env yorumda sayılmaz")).toEqual([]);
        expect(cekirdekIhlalleri(dosya, "import { z } from 'zod';")).toHaveLength(1);
        expect(cekirdekIhlalleri(dosya, "import { b } from './b';")).toHaveLength(1);
        expect(cekirdekIhlalleri(dosya, "import { c } from '../deno/c.ts';")).toHaveLength(1);
        expect(cekirdekIhlalleri(dosya, "const k = Deno.env.get('K');")).toHaveLength(1);
        expect(cekirdekIhlalleri(dosya, "const v = process.env.V;")).toHaveLength(1);
    });

    it('ortak kod yalnız core (saf) ve deno (çalışma ortamına özgü) klasörlerinde durur', () => {
        // tsconfig'deki `functions/*/index.ts` kalıbı _shared/index.ts'yi de dışlardı.
        const girisler = readdirSync(ORTAK, { withFileTypes: true });
        expect(girisler.filter(giris => !giris.isDirectory()).map(giris => giris.name)).toEqual([]);
        expect(girisler.map(giris => giris.name).filter(ad => !['core', 'deno'].includes(ad))).toEqual([]);
    });

    it('her fonksiyonun ince bir Deno girişi ve config.toml’da açık JWT kararı var', () => {
        const ayar = readFileSync('agent-panel/supabase/config.toml', 'utf8');
        expect(fonksiyonlar.length).toBeGreaterThan(0);
        for (const ad of fonksiyonlar) {
            expect(ad, 'fonksiyon adı küçük harf ve tire').toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
            const icerik = readdirSync(join(FONKSIYONLAR, ad));
            expect(icerik.filter(dosya => !['index.ts', 'deno.json'].includes(dosya)), `${ad}: mantık _shared'de`).toEqual([]);
            expect(icerik, ad).toContain('index.ts');
            const giris = readFileSync(join(FONKSIYONLAR, ad, 'index.ts'), 'utf8');
            const yasak = iceAlinanlar(giris).filter(yol => !yol.startsWith('../_shared/') && !/^(?:jsr|npm):/.test(yol));
            expect(yasak, `${ad}: yalnız ../_shared/, jsr: ve npm: içe alınır`).toEqual([]);
            const bolum = ayar.match(new RegExp(`^\\[functions\\.${ad}\\]\\s*\\n((?:(?!^\\[)[\\s\\S])*)`, 'm'));
            expect(bolum?.[1], `${ad}: [functions.${ad}] verify_jwt`).toMatch(/^verify_jwt\s*=\s*(?:true|false)\s*$/m);
        }
    });

    it('migration’lar sıralı; her biri sıra numarasıyla şema sürümünü yazar ve kod son sürümü bilir', () => {
        const dizin = 'agent-panel/supabase/migrations';
        const dosyalar = readdirSync(dizin).filter(ad => ad.endsWith('.sql')).sort();
        expect(dosyalar.length).toBeGreaterThan(0);
        dosyalar.forEach((ad, i) => {
            expect(ad, 'ad biçimi: <14 haneli zaman>_<ad>.sql').toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
            const surumler = [...readFileSync(join(dizin, ad), 'utf8').matchAll(/private\.set_schema_version\((\d+)\)/g)]
                .map(m => Number(m[1]));
            expect(surumler, `${ad}: yalnız kendi sıra numarası`).toEqual([i + 1]);
        });
        expect(AJAN_PANELI_SEMA_SURUMU).toBe(dosyalar.length);
    });

    it('veritabanındaki durum listeleri çekirdekteki durum makineleriyle aynı', () => {
        const sema = readdirSync('agent-panel/supabase/migrations').filter(ad => ad.endsWith('.sql')).sort()
            .map(ad => readFileSync(join('agent-panel/supabase/migrations', ad), 'utf8')).join('\n');
        // Kısıt son tanımıyla geçerlidir; değer listesi ilk "(...)" içindeki tırnaklı metinlerdir.
        const liste = (kisit: string): string[] => {
            const tanimlar = [...sema.matchAll(new RegExp(`constraint ${kisit} check \\((?:\\w+ <@ array\\[|\\w+ in \\()([^\\])]*)`, 'g'))];
            expect(tanimlar.length, `${kisit} tanımı`).toBeGreaterThan(0);
            return [...tanimlar.at(-1)![1].matchAll(/'([^']+)'/g)].map(m => m[1]);
        };
        expect(liste('work_items_state_check')).toEqual([...WORK_ITEM_STATES]);
        expect(liste('runs_state_check')).toEqual([...RUN_STATES]);
        expect(liste('runs_block_reason_check')).toEqual([...RUN_BLOCK_REASONS]);
        expect(liste('runs_flags_check')).toEqual([...RUN_FLAGS]);
    });

    it('Deno dosyaları kök tür denetiminin dışında, çekirdek içinde', () => {
        const ayar = JSON.parse(readFileSync('tsconfig.json', 'utf8'));
        expect(ayar.exclude).toEqual(expect.arrayContaining([
            'agent-panel/supabase/functions/*/index.ts',
            'agent-panel/supabase/functions/_shared/deno',
        ]));
        expect(existsSync(CEKIRDEK)).toBe(true);
    });

    it('kurulum belgesi CI ile aynı Supabase CLI sürümünü kullanır', () => {
        const ci = readFileSync('.github/workflows/ci.yml', 'utf8').match(/uses: supabase\/setup-cli@\S+\s+with:\s+version: (\S+)/);
        expect(ci?.[1], 'ci.yml › supabase/setup-cli sürümü').toMatch(/^\d+\.\d+\.\d+$/);
        const belge = readFileSync('docs/AJAN_PANELI_KURULUM.md', 'utf8');
        const surumler = [...belge.matchAll(/npx supabase@([\w.-]+)/g)].map(m => m[1]);
        expect(surumler.length).toBeGreaterThan(0);
        expect(new Set(surumler)).toEqual(new Set([ci![1]]));
        expect(belge).not.toMatch(/npx supabase(?!@)/); // sürümsüz çağrı yok
    });
});
