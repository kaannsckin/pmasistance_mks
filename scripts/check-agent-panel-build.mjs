/**
 * Ajan Paneli derleme denetimi (docs/AJAN_PANELI_PLANI.md › AP-0.6):
 *
 *   node scripts/check-agent-panel-build.mjs <acik-dist> <kapali-dist>
 *
 * acik-dist: olağan derleme. Ekran ayrı bir parçadadır, giriş paketinde yoktur; giriş paketinde yalnız menü
 * görünürlüğü ve adres girişi bulunur. kapali-dist: VITE_AJAN_PANELI=0 ile derleme. Ajan Paneli'nin hiçbir izi yoktur.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ISARETLER = {
    ekran: 'ajan-paneli-ekrani', // components/agentPanel/AgentPanelScreen.tsx (data-testid)
    baglanti: 'PLANASISTAN_AJAN_PANELI_BAGLANTI', // utils/agentPanel/connection.ts
    adres: '#ajan-paneli', // components/agentPanel/AgentPanelEntry.tsx
};

const dosyalar = dizin => readdirSync(dizin).flatMap(ad => {
    const yol = join(dizin, ad);
    return statSync(yol).isDirectory() ? dosyalar(yol) : [yol];
});

const girisPaketi = dizin => {
    const html = readFileSync(join(dizin, 'index.html'), 'utf8');
    const src = html.match(/<script[^>]*type="module"[^>]*src="\/?([^"]+\.js)"/)?.[1];
    return src ? join(dizin, src) : null;
};

/** Bulunan sorunları döner; boş liste denetimin geçtiğini gösterir. */
export const denetle = (acik, kapali) => {
    const sorunlar = [];
    const giris = girisPaketi(acik);
    if (!giris) return [`${acik}/index.html: giriş paketi bulunamadı`];
    const girisKaynak = readFileSync(giris, 'utf8');
    const ekranlar = dosyalar(acik).filter(f => f.endsWith('.js') && readFileSync(f, 'utf8').includes(ISARETLER.ekran));
    if (girisKaynak.includes(ISARETLER.ekran)) sorunlar.push('Ajan Paneli ekranı giriş paketinde: ayrı yüklenmiyor');
    else if (ekranlar.length !== 1) sorunlar.push(`Ajan Paneli ekranı tek bir ayrı parçada olmalı (bulunan: ${ekranlar.length})`);
    for (const ad of ['baglanti', 'adres']) {
        if (!girisKaynak.includes(ISARETLER[ad])) sorunlar.push(`Giriş paketinde "${ISARETLER[ad]}" yok: işaretler kaynakla uyumsuz`);
    }
    for (const dosya of dosyalar(kapali)) {
        const icerik = readFileSync(dosya, 'utf8');
        for (const isaret of Object.values(ISARETLER)) {
            if (icerik.includes(isaret)) sorunlar.push(`${dosya}: bayrak kapalıyken "${isaret}" çıktıda`);
        }
    }
    return sorunlar;
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const [acik, kapali] = process.argv.slice(2);
    if (!acik || !kapali) {
        console.error('Kullanım: node scripts/check-agent-panel-build.mjs <acik-dist> <kapali-dist>');
        process.exit(2);
    }
    const sorunlar = denetle(acik, kapali);
    sorunlar.forEach(s => console.error(`✗ ${s}`));
    if (sorunlar.length) process.exit(1);
    console.log('Ajan Paneli ayrı yükleniyor; bayrak kapalıyken çıktıda yok.');
}
