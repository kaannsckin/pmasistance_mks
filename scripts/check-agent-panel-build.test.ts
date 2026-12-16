import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { denetle, ISARETLER } from './check-agent-panel-build.mjs';

const kok: string[] = [];
const dizin = (dosyalar: Record<string, string>) => {
    const d = mkdtempSync(join(tmpdir(), 'ajan-derleme-'));
    kok.push(d);
    for (const [ad, icerik] of Object.entries(dosyalar)) {
        mkdirSync(dirname(join(d, ad)), { recursive: true });
        writeFileSync(join(d, ad), icerik);
    }
    return d;
};
afterEach(() => { kok.splice(0).forEach(d => rmSync(d, { recursive: true, force: true })); });

const HTML = '<script type="module" crossorigin src="/assets/index-1.js"></script>';
const GIRIS = `menu("${ISARETLER.baglanti}","${ISARETLER.adres}");import("./AgentPanelScreen-1.js")`;
const EKRAN = `x({"data-testid":"${ISARETLER.ekran}"})`;
const kapali = () => dizin({ 'index.html': HTML, 'assets/index-1.js': 'menu()' });

describe('Ajan Paneli derleme denetimi', () => {
    it('ayrı parça ve temiz kapalı derleme geçer', () => {
        const acik = dizin({ 'index.html': HTML, 'assets/index-1.js': GIRIS, 'assets/AgentPanelScreen-1.js': EKRAN });
        expect(denetle(acik, kapali())).toEqual([]);
    });

    it('giriş paketine gömülen ekranı yakalar', () => {
        const acik = dizin({ 'index.html': HTML, 'assets/index-1.js': GIRIS + EKRAN });
        expect(denetle(acik, kapali()).join()).toMatch(/giriş paketinde: ayrı yüklenmiyor/);
    });

    it('kaynakla uyumsuz işaretleri yakalar', () => {
        const acik = dizin({ 'index.html': HTML, 'assets/index-1.js': 'menu()', 'assets/AgentPanelScreen-1.js': 'x()' });
        const sorunlar = denetle(acik, kapali()).join('\n');
        expect(sorunlar).toMatch(/tek bir ayrı parçada olmalı \(bulunan: 0\)/);
        expect(sorunlar).toMatch(/PLANASISTAN_AJAN_PANELI_BAGLANTI/);
    });

    it('bayrak kapalıyken kalan izi yakalar', () => {
        const acik = dizin({ 'index.html': HTML, 'assets/index-1.js': GIRIS, 'assets/AgentPanelScreen-1.js': EKRAN });
        const kirli = dizin({ 'index.html': HTML, 'assets/index-1.js': `menu("${ISARETLER.adres}")` });
        expect(denetle(acik, kirli)).toEqual([expect.stringMatching(/bayrak kapalıyken "#ajan-paneli" çıktıda/)]);
    });
});
