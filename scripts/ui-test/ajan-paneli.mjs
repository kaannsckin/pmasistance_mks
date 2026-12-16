/**
 * Ajan Paneli arayüz duman testi (docs/AJAN_PANELI_PLANI.md › Test düzeni; AP-0.7, AP-0.8):
 *
 *   node scripts/ui-test/ajan-paneli.mjs [--foto <dizin>]
 *
 * Derlenmiş uygulamayı (dist/) modern arayüzde açar; Supabase Auth ve PostgREST uçları sahtedir (ağa çıkılmaz).
 * Giriş, TOTP kaydı ve doğrulaması, ekran kabuğunda klavyeyle gezinme, sürüm bilgisi, şema uyumsuzluğu, çıkış,
 * yeniden giriş ve bağlantının kaldırılması denenir. Ana ölçütler: hiçbir veri isteği (/rest/v1) iki aşamalı
 * doğrulanmamış (aal2 olmayan) oturumla gönderilmez; şema uyumsuzken meta okumasından öte veri istenmez.
 * Tarayıcı: PW_CHROMIUM.
 */
import { readFileSync } from 'node:fs';
import * as ui from './ortak.mjs';

const PANEL = 'https://ornekpanel.supabase.co';
const KISI = { id: '00000000-0000-4000-8000-000000000001', email: 'kisi@example.org', parola: 'Ornek-Parola-1' };
const KOD = '123456';
const CALISMA_ALANI = '00000000-0000-4000-8000-0000000000aa';
const SURUM = readFileSync(new URL('../../agent-panel/supabase/functions/_shared/core/surum.ts', import.meta.url), 'utf8');
const surumDegeri = ad => SURUM.match(new RegExp(`export const ${ad} = '?([^';]+)'?;`))[1];
const fotoDizini = process.argv.includes('--foto') ? process.argv[process.argv.indexOf('--foto') + 1] : null;

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const simdi = () => Math.floor(Date.now() / 1000);

/** Sahte Supabase: Auth (parola, TOTP) ve PostgREST (meta, bootstrap_workspace). Her isteği aal düzeyiyle kaydeder. */
const sahteSupabase = () => {
    const d = { faktorler: [], istekler: [], issuer: null, sayac: 0, meta: { schema_version: Number(surumDegeri('AJAN_PANELI_SEMA_SURUMU')), min_client_schema: 1 } };
    const kullanici = () => ({
        id: KISI.id, aud: 'authenticated', role: 'authenticated', email: KISI.email, app_metadata: {}, user_metadata: {},
        created_at: '2026-12-01T00:00:00Z', factors: d.faktorler.map(f => ({ ...f })),
    });
    const jwt = aal => [b64({ alg: 'HS256', typ: 'JWT' }), b64({
        sub: KISI.id, email: KISI.email, role: 'authenticated', aal, session_id: 'oturum-1', exp: simdi() + 3600,
        amr: [{ method: aal === 'aal2' ? 'totp' : 'password', timestamp: simdi() }],
    }), 'imza'].join('.');
    const oturum = aal => ({ access_token: jwt(aal), token_type: 'bearer', expires_in: 3600, expires_at: simdi() + 3600, refresh_token: `yenile-${aal}`, user: kullanici() });
    const aalOf = istek => {
        try { return JSON.parse(Buffer.from((istek.headers().authorization || '').split('.')[1], 'base64url')).aal || 'yok'; } catch { return 'yok'; }
    };
    const cors = istek => ({
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'access-control-allow-headers': istek.headers()['access-control-request-headers'] || '*',
    });
    const isle = async route => {
        const istek = route.request();
        const adres = new URL(istek.url());
        const yol = adres.pathname, yontem = istek.method();
        const yanit = (status, body) => route.fulfill({ status, headers: cors(istek), contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
        const hata = (status, kod) => yanit(status, { error_code: kod, msg: kod });
        if (yontem === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(istek) });
        const govde = istek.postData() ? JSON.parse(istek.postData()) : {};
        d.istekler.push({ yontem, yol: `${yol}${adres.search}`, aal: aalOf(istek) });
        if (yol === '/auth/v1/token' && adres.searchParams.get('grant_type') === 'password') {
            return govde.email === KISI.email && govde.password === KISI.parola ? yanit(200, oturum('aal1')) : hata(400, 'invalid_credentials');
        }
        if (yol === '/auth/v1/token') return yanit(200, oturum(govde.refresh_token === 'yenile-aal2' ? 'aal2' : 'aal1'));
        if (yol === '/auth/v1/user') return yanit(200, kullanici());
        if (yol === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors(istek) });
        if (yol === '/auth/v1/factors' && yontem === 'POST') {
            const f = { id: `faktor-${++d.sayac}`, factor_type: 'totp', status: 'unverified', friendly_name: '', created_at: '2026-12-16T00:00:00Z', updated_at: '2026-12-16T00:00:00Z' };
            d.faktorler.push(f);
            d.issuer = govde.issuer;
            return yanit(200, { id: f.id, type: 'totp', friendly_name: '', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><rect width="2" height="2"/></svg>', secret: 'ORNEKGIZLIANAHTAR', uri: 'otpauth://totp/ornek' } });
        }
        const faktor = yol.match(/^\/auth\/v1\/factors\/([^/]+)(\/challenge|\/verify)?$/);
        if (faktor && yontem === 'DELETE') { d.faktorler = d.faktorler.filter(f => f.id !== faktor[1]); return yanit(200, { id: faktor[1] }); }
        if (faktor?.[2] === '/challenge') return yanit(200, { id: `meydan-${++d.sayac}`, type: 'totp', expires_at: simdi() + 300 });
        if (faktor?.[2] === '/verify') {
            if (govde.code !== KOD) return hata(422, 'mfa_verification_failed');
            d.faktorler.forEach(f => { if (f.id === faktor[1]) f.status = 'verified'; });
            return yanit(200, oturum('aal2'));
        }
        // RLS: meta satırını yalnız aal2 oturum görür; tek satır istenirse nesne, yoksa dizi döner
        if (yol === '/rest/v1/meta' && yontem === 'GET') {
            const satirlar = aalOf(istek) === 'aal2' ? [d.meta] : [];
            return /vnd\.pgrst\.object/.test(istek.headers().accept || '') ? (satirlar.length ? yanit(200, satirlar[0]) : yanit(406, { code: 'PGRST116' })) : yanit(200, satirlar);
        }
        if (yol === '/rest/v1/rpc/bootstrap_workspace') return aalOf(istek) === 'aal2' ? yanit(200, CALISMA_ALANI) : yanit(401, { code: '42501' });
        return yanit(404, { message: 'sahte uçta yok' });
    };
    const say = (yol, yontem) => d.istekler.filter(i => i.yol.startsWith(yol) && (!yontem || i.yontem === yontem)).length;
    return { d, isle, say };
};

const sonuclar = [];
const kontrol = (ad, kosul, ek = '') => sonuclar.push({ ad, gecti: !!kosul, ek });

const sunucu = await ui.sunucuAc(4196);
const tarayici = await ui.tarayiciAc();
const ctx = await tarayici.newContext({ viewport: { width: 1280, height: 860 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
const page = await ctx.newPage();
const sahte = sahteSupabase();
const hatalar = [], disaGiden = [];
page.on('pageerror', e => hatalar.push(`sayfa: ${e.message}`));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) hatalar.push(`konsol: ${m.text().slice(0, 200)}`); });
page.on('request', r => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(sunucu.url) && !u.startsWith(PANEL)) disaGiden.push(u); });
await ctx.route(`${PANEL}/**`, sahte.isle);

const foto = async ad => { if (fotoDizini) await page.screenshot({ path: `${fotoDizini}/${ad}.png` }); };
const baslik = ad => page.getByRole('heading', { name: ad, exact: true });
const sekme = ad => page.getByRole('tab', { name: ad, exact: true });
const seciliSekme = () => page.locator('[role="tab"][aria-selected="true"]').innerText();
const odaktakiSekme = () => page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab' ? document.activeElement.textContent : null);
const kabukHazir = () => bekle(sekme('Genel bakış'));
const ayarlaraGit = async () => { await sekme('Kaynaklar ve ayarlar').click(); return bekle(baslik('Sürüm')); };
const bekle = (locator, ms = 10000) => locator.waitFor({ timeout: ms }).then(() => true, () => false);
const menu = () => page.locator('#modern-sidebar').getByRole('button', { name: 'Ajan Paneli' });
const uyari = async () => (await page.getByRole('alert').allInnerTexts()).join(' | ');
const panelOturumu = () => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('planasistan-ajan-paneli-auth')));
const kodGir = async kod => { await page.getByLabel('Doğrulama kodu').fill(kod); await page.getByRole('button', { name: 'Doğrula' }).click(); };
const girisYap = async parola => {
    await page.getByLabel('E-posta').fill(KISI.email);
    await page.getByLabel('Parola').fill(parola);
    await page.getByRole('button', { name: 'Giriş yap' }).click();
};
const veriIstegi = () => sahte.say('/rest/v1');
const kurulum = () => sahte.say('/rest/v1/rpc/bootstrap_workspace', 'POST');

try {
    // Uygulama ilk açılışta örnek çalışma alanını yazar; modern arayüze geçilir ve bu cihaz bağlanır
    await page.goto(sunucu.url);
    await ui.hazirBekle(page);
    await page.evaluate(async ({ panel }) => {
        const db = await new Promise((res, rej) => { const o = indexedDB.open('planasistan', 1); o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error); });
        await new Promise((res, rej) => {
            const tx = db.transaction('workspace', 'readwrite');
            const s = tx.objectStore('workspace');
            const g = s.get('meta');
            g.onsuccess = () => { const m = g.result; m.workspace.settings = { ...m.workspace.settings, uiStyle: 'modern' }; s.put(m, 'meta'); };
            tx.oncomplete = res; tx.onerror = () => rej(tx.error);
        });
        db.close();
        localStorage.setItem('PLANASISTAN_AJAN_PANELI_BAGLANTI', JSON.stringify({ url: panel, anonKey: 'sb_publishable_Ornek_1' }));
    }, { panel: PANEL });
    await page.reload();
    kontrol('bağlıyken menü girişi var', await bekle(menu()));
    await menu().click();
    kontrol('oturum yokken giriş ekranı', await bekle(baslik('Giriş')));

    await girisYap('yanlis-parola');
    kontrol('yanlış parola reddedildi', await bekle(page.getByText('E-posta ya da parola yanlış.')), await uyari());

    await girisYap(KISI.parola);
    kontrol('ilk girişte TOTP kaydı', await bekle(baslik('İki aşamalı doğrulamayı kurun')));
    kontrol('QR ve elle anahtar görünüyor', await bekle(page.getByAltText('Doğrulama uygulaması için QR kodu')) && await bekle(page.getByText('ORNEKGIZLIANAHTAR')));
    kontrol('doğrulama uygulamasında ad', sahte.d.issuer === 'PlanAsistan Ajan Paneli', sahte.d.issuer);
    await foto('1-totp-kaydi');

    const kayitOncesi = sahte.d.istekler.length;
    await kodGir('12a');
    kontrol('eksik kod istemcide reddedildi', await bekle(page.getByText('Uygulamadaki 6 haneli kodu girin.')) && sahte.d.istekler.length === kayitOncesi);
    await kodGir('000000');
    kontrol('yanlış kod reddedildi', await bekle(page.getByText(/Kod doğrulanamadı/)), await uyari());
    kontrol('aal1 oturumla veri isteği yok', veriIstegi() === 0, String(veriIstegi()));

    await kodGir('123 456');
    kontrol('doğrulanınca ekran kabuğu açıldı', await kabukHazir() && await bekle(baslik('Henüz proje yok')));
    const ilkVeri = sahte.d.istekler.filter(i => i.yol.startsWith('/rest/v1')).map(i => i.yol.split('?')[0]);
    kontrol('önce şema okundu, sonra çalışma alanı kuruldu', ilkVeri[0] === '/rest/v1/meta' && ilkVeri[1] === '/rest/v1/rpc/bootstrap_workspace', ilkVeri.join());
    kontrol('çalışma alanı aal2 ile bir kez kuruldu', kurulum() === 1);
    const sekmeler = await page.getByRole('tab').allInnerTexts();
    const beklenen = ['Genel bakış', 'Pano', 'Koşular', 'Ajanlar', 'Sinyaller', 'Kararlar', 'İzlenebilirlik', 'Kaynaklar ve ayarlar'];
    kontrol('bölüm sekmeleri sırasıyla', JSON.stringify(sekmeler) === JSON.stringify(beklenen), sekmeler.join(', '));
    kontrol('ayar dışı bölümde bağlantı düğmeleri yok', await page.getByRole('button', { name: 'Bağlantıyı kaldır' }).count() === 0);
    await foto('2-genel-bakis');

    // Klavye: ← → Home End sekmeler arasında gezer ve seçer; Tab sırasında yalnız seçili sekme durak
    await sekme('Genel bakış').focus();
    await page.keyboard.press('ArrowRight');
    kontrol('sağ ok sonraki sekmeyi seçti', await seciliSekme() === 'Pano' && await odaktakiSekme() === 'Pano' && await bekle(baslik('Pano boş')));
    await page.keyboard.press('End');
    kontrol('End son sekmeyi seçti', await seciliSekme() === 'Kaynaklar ve ayarlar' && await bekle(baslik('Sürüm')));
    await page.keyboard.press('ArrowRight');
    kontrol('sondan sağ ok başa döndü', await seciliSekme() === 'Genel bakış');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Home');
    kontrol('Home ilk sekmeyi seçti', await seciliSekme() === 'Genel bakış' && await odaktakiSekme() === 'Genel bakış');
    const duraklar = await page.locator('[role="tab"][tabindex="0"]').allInnerTexts();
    kontrol('Tab sırasında tek sekme durağı', duraklar.length === 1 && duraklar[0] === 'Genel bakış', duraklar.join());
    await page.keyboard.press('Tab');
    kontrol('sekmeden sonra bölüm içeriği odakta', await page.evaluate(() => document.activeElement?.getAttribute('role')) === 'tabpanel');

    kontrol('ayarlarda sürüm ve şema', await ayarlaraGit()
        && await bekle(page.getByText(surumDegeri('AJAN_PANELI_SURUMU'), { exact: true }))
        && await bekle(page.getByText(`sunucu ${sahte.d.meta.schema_version} · bu uygulama ${surumDegeri('AJAN_PANELI_SEMA_SURUMU')} (en az ${surumDegeri('AJAN_PANELI_SEMA_MIN')} ister)`)));
    kontrol('ayarlarda oturum e-postası', await bekle(page.getByText(KISI.email)));
    await foto('3-ayarlar');

    await page.setViewportSize({ width: 390, height: 844 });
    await sekme('Genel bakış').click();
    const tasma = await page.locator('[role="tablist"][aria-label="Ajan Paneli bölümleri"]').evaluate(el => {
        const r = el.getBoundingClientRect();
        return { sag: Math.round(r.right), genislik: window.innerWidth, ic: el.scrollWidth - el.clientWidth };
    });
    kontrol('dar ekranda sekmeler taşmıyor', tasma.sag <= tasma.genislik && tasma.ic <= 0, JSON.stringify(tasma));
    if (fotoDizini) { await page.waitForTimeout(600); await foto('4-dar-ekran'); } // kenar çubuğu kapanış geçişi biter
    await page.setViewportSize({ width: 1280, height: 860 });

    await page.reload();
    await menu().click();
    kontrol('yenileyince oturum sürüyor', await kabukHazir());

    await ayarlaraGit();
    await page.getByRole('button', { name: 'Çıkış' }).click();
    kontrol('çıkışta giriş ekranı', await bekle(baslik('Giriş')));
    kontrol('çıkış yalnız bu cihaz', sahte.d.istekler.some(i => i.yol === '/auth/v1/logout?scope=local'));
    kontrol('çıkışta yerel oturum silindi', (await panelOturumu()).length === 0, (await panelOturumu()).join());

    const veriOncesi = veriIstegi();
    await girisYap(KISI.parola);
    kontrol('kayıtlı TOTP ile yalnız doğrulama', await bekle(baslik('Doğrulama kodu')));
    kontrol('ikinci kez TOTP kaydı açılmadı', sahte.d.istekler.filter(i => i.yontem === 'POST' && i.yol === '/auth/v1/factors').length === 1);
    await page.reload();
    await menu().click();
    kontrol('aal1 oturum yenileyince yine doğrulamada', await bekle(baslik('Doğrulama kodu')));
    kontrol('aal1 oturumla veri isteği yok (yeniden giriş)', veriIstegi() === veriOncesi);
    await foto('5-dogrulama');
    await kodGir(KOD);
    kontrol('yeniden girişte doğrulanınca kabuk', await kabukHazir());

    // Sunucu daha yeni bir istemci şeması istiyor: uyarı çıkar, meta okumasından öte veri istenmez
    const kurulumOncesi = kurulum();
    const uygunMeta = sahte.d.meta;
    sahte.d.meta = { schema_version: uygunMeta.schema_version + 1, min_client_schema: uygunMeta.schema_version + 1 };
    await page.reload();
    await menu().click();
    kontrol('şema uyumsuzken uyarı', await bekle(baslik('Sürümler uyuşmuyor')) && /PlanAsistan'ı güncelleyin/.test(await uyari()), await uyari());
    kontrol('şema uyumsuzken çalışma alanı istenmedi', kurulum() === kurulumOncesi, String(kurulum()));
    kontrol('şema uyumsuzken bölümler yok', await page.getByRole('tab').count() === 0);
    await foto('6-uyumsuz');
    sahte.d.meta = uygunMeta;
    await page.getByRole('button', { name: 'Yeniden dene' }).click();
    kontrol('uyum gelince yeniden denemeyle kabuk', await kabukHazir() && kurulum() === kurulumOncesi + 1);

    await ayarlaraGit();
    await page.getByRole('button', { name: 'Bağlantıyı kaldır' }).click();
    await page.getByRole('button', { name: 'Kaldır', exact: true }).click();
    kontrol('bağlantı kaldırılınca bağlantı formu', await bekle(page.getByText('Bu cihazı bağla')));
    kontrol('bağlantı kaldırılınca oturum silindi', (await panelOturumu()).length === 0);
    kontrol('bağlantı kaldırılınca menü girişi yok', await menu().count() === 0);
} catch (e) {
    kontrol('beklenmeyen hata', false, e.message.split('\n')[0]);
}

const yetkisiz = sahte.d.istekler.filter(i => i.yol.startsWith('/rest/v1') && i.aal !== 'aal2');
kontrol('bütün veri istekleri aal2', yetkisiz.length === 0, JSON.stringify(yetkisiz));
kontrol('başka sunucuya istek yok', disaGiden.length === 0, disaGiden.slice(0, 3).join(' '));
kontrol('sayfa ve konsol hatası yok', hatalar.length === 0, hatalar.join(' || '));

await tarayici.close().catch(() => {});
sunucu.kapat();
for (const s of sonuclar) console.log(`${s.gecti ? '✓' : '✗'} ${s.ad}${s.ek && !s.gecti ? ` (${s.ek})` : ''}`);
const kalan = sonuclar.filter(s => !s.gecti).length;
console.log(kalan ? `${kalan} denetim başarısız.` : `Ajan Paneli duman testi geçti (${sonuclar.length} denetim).`);
process.exit(kalan ? 1 : 0);
