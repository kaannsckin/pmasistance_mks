import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Yayın taramasının özel terim adımı, gerçek depo ve geçici bir "derleme çıktısı" klasörüyle uçtan uca. Terim her
 * çalışmada rastgele üretilir: depoda hiçbir yerde yazılı değildir, bu yüzden depo taraması temiz kalmalıdır.
 */
const rastgeleSozcuk = () => Array.from(randomBytes(12), b => String.fromCharCode(97 + (b % 26))).join('');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const terim = rastgeleSozcuk();
const ozet = sha(terim);
const ikinci = sha(rastgeleSozcuk()); // listede başka bir terim: bulgu sırası #2 olmalı
const Buyuk = terim[0].toUpperCase() + terim.slice(1);

const klasorler: string[] = [];
const cikti = (dosyalar: Record<string, string | Buffer>) => {
    const d = mkdtempSync(join(tmpdir(), 'yayin-taramasi-'));
    klasorler.push(d);
    for (const [ad, icerik] of Object.entries(dosyalar)) {
        mkdirSync(dirname(join(d, ad)), { recursive: true });
        writeFileSync(join(d, ad), icerik);
    }
    return d;
};
afterEach(() => { klasorler.splice(0).forEach(d => rmSync(d, { recursive: true, force: true })); });

const tara = (kok: string, liste?: string) => {
    const env = { ...process.env };
    delete env.PLANASISTAN_PRIVATE_TERMS_SHA256;
    if (liste !== undefined) env.PLANASISTAN_PRIVATE_TERMS_SHA256 = liste;
    const r = spawnSync(process.execPath, ['scripts/check-public-data.mjs', kok], { encoding: 'utf8', env, timeout: 60_000 });
    return { kod: r.status, cikti: `${r.stdout}${r.stderr}` };
};
const sizmadi = (metin: string) => {
    expect(metin.toLowerCase()).not.toContain(terim);
    expect(metin.toLowerCase()).not.toContain(ozet);
};

describe('yayın taraması · özel terimler', { timeout: 60_000 }, () => {
    it('terim geçmeyen depo ve çıktı geçer', () => {
        const r = tara(cikti({ 'assets/app.js': 'const KaraKaplanPano = 1;' }), `${ikinci},${ozet}`);
        expect(r.kod, r.cikti).toBe(0);
        expect(r.cikti).toContain('2 özel terimle de tarandı');
    });

    it('çıktıdaki terimi yerini ve sırasını vererek yakalar, terimi ve özeti yazmaz', () => {
        const kok = cikti({
            'assets/app.js': `x\ny\nconst Hazir${Buyuk}Pano = 1;`,
            [`assets/${terim}-logo.svg`]: '<svg/>',
            'assets/font.woff2': Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(` ${terim} `)]),
        });
        const r = tara(kok, `${ikinci},${ozet}`);
        expect(r.kod).toBe(1);
        expect(r.cikti).toMatch(/Özel terim #2: .*assets\/app\.js:3/);
        expect(r.cikti).toMatch(/Dosya adında özel terim #2: /);
        expect(r.cikti).not.toContain('font.woff2'); // ikili içerikte sözcük aranmaz
        sizmadi(r.cikti.replace(/\S*-logo\.svg/g, '')); // dosya adı bulgusu yolu yazar; başka yerde terim yok
    });

    it('kısa terimi derleme çıktısında aramaz', () => {
        // Rastgele kısa terim depoda da geçebilir (~%1); o zaman tarama depodaki yeri bildirir, çıktıyı yine bildirmez
        const harf = () => String.fromCharCode(103 + (randomBytes(1)[0] % 20));
        const kisa = `${harf()}${randomBytes(1)[0] % 10}${harf()}`;
        const r = tara(cikti({ 'assets/app.js': `const ${kisa} = 1;` }), sha(kisa));
        expect(r.cikti).not.toContain('assets/app.js');
        if (r.kod === 0) expect(r.cikti).toContain('1 kısa terim yalnız depoda');
    });

    it('özet listesi depoya ya da çıktıya yazılırsa yakalar', () => {
        const r = tara(cikti({ 'ayar.txt': `PLANASISTAN_PRIVATE_TERMS_SHA256=${ozet.toUpperCase()}` }), ozet);
        expect(r.kod).toBe(1);
        expect(r.cikti).toContain('Özel terim özeti: ');
        sizmadi(r.cikti);
    });

    it('liste verilmezse ya da boşsa tarama atlanır ve bunu söyler', () => {
        const kok = cikti({ 'assets/app.js': `const ${terim} = 1;` });
        for (const liste of [undefined, '']) {
            const r = tara(kok, liste);
            expect(r.kod, r.cikti).toBe(0);
            expect(r.cikti).toContain('Özel terim listesi verilmedi');
        }
    });

    it('geçersiz liste taramayı durdurur, değeri yazmaz', () => {
        const r = tara(cikti({ 'a.txt': 'x' }), `${ozet},${terim}`);
        expect(r.kod).toBe(1);
        expect(r.cikti).toContain('geçersiz özet: #2');
        sizmadi(r.cikti);
    });
});
