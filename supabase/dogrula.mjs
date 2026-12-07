#!/usr/bin/env node
/**
 * PlanAsistan Supabase kurulum doğrulayıcısı.
 *
 * Kullanım:
 *   node supabase/dogrula.mjs <PROJECT_URL> <ANON_KEY>          # şema + ayar kontrolü
 *   node supabase/dogrula.mjs <PROJECT_URL> <ANON_KEY> --e2e    # + uçtan uca test
 *
 * --e2e modu geçici bir test kullanıcısı (e2e-*@example.com) oluşturur,
 * çalışma alanı açar, RLS gizliliğini doğrular ve çalışma alanını siler.
 * Test kullanıcısı Authentication → Users ekranından elle silinebilir.
 *
 * Gereksinim: Node 18+ (yerleşik fetch).
 */

const [, , rawUrl, anonKey, flag] = process.argv;

const ok = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => console.log(`  ✗ ${msg}`);
const info = (msg) => console.log(`  · ${msg}`);
const section = (msg) => console.log(`\n${msg}`);

if (!rawUrl || !anonKey) {
    console.log('Kullanım: node supabase/dogrula.mjs https://XXXX.supabase.co ANON_KEY [--e2e]');
    process.exit(1);
}

let url = rawUrl.trim().replace(/\/+$/, '');
// Dashboard linki yapıştırıldıysa gerçek API adresine çevir
const dashMatch = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
if (dashMatch) {
    url = `https://${dashMatch[1]}.supabase.co`;
    info(`Dashboard adresi algılandı → API adresi kullanılıyor: ${url}`);
}

const headers = { apikey: anonKey };
let errorCount = 0;

const get = async (path, extraHeaders = {}) => {
    const res = await fetch(`${url}${path}`, { headers: { ...headers, ...extraHeaders } });
    let body = null;
    try { body = await res.json(); } catch { /* boş gövde */ }
    return { status: res.status, body };
};

const checkTable = async (table) => {
    const { status, body } = await get(`/rest/v1/${table}?select=*&limit=1`);
    if (status === 200) {
        if (!Array.isArray(body) || body.length) {
            fail(`${table}: anonim istek veri döndürdü`);
            errorCount++;
            return false;
        }
        ok(`${table} tablosu kurulu, anonim istek veri döndürmüyor`);
        return true;
    }
    if ([401, 403].includes(status) && body?.code === '42501') {
        ok(`${table} tablosu anonim rolün erişimine kapalı`);
        return true;
    }
    if (status === 404 || body?.code === 'PGRST205') {
        fail(`${table} tablosu YOK — supabase/schema.sql henüz çalıştırılmamış`);
    } else if (status === 401) {
        fail(`${table}: anahtar reddedildi (anon anahtarını kontrol edin)`);
    } else {
        fail(`${table}: beklenmeyen yanıt (${status}) ${JSON.stringify(body)?.slice(0, 120)}`);
    }
    errorCount++;
    return false;
};

const run = async () => {
    console.log(`PlanAsistan Supabase doğrulaması → ${url}`);

    // ---- 1) Erişim + auth ayarları ----
    section('1) Bağlantı ve kimlik doğrulama ayarları');
    let settings;
    try {
        const res = await get('/auth/v1/settings');
        if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
        settings = res.body;
        ok('Proje erişilebilir, anon anahtarı geçerli');
    } catch (e) {
        fail(`Projeye ulaşılamadı: ${e.message} — URL'yi ve internet bağlantısını kontrol edin`);
        process.exit(1);
    }
    if (settings.disable_signup) {
        fail('E-posta ile kayıt KAPALI (Authentication → Providers → Email → Enable Sign up)');
        errorCount++;
    } else {
        ok('E-posta ile kayıt açık');
    }
    if (settings.mailer_autoconfirm) {
        // Doğrulama kapalıyken herkes başkasının e-postasıyla parolalı hesap açıp "doğrulanmış"
        // sayılır; yönetici o e-postaya erişim verince hesabı açan kişi verilere ulaşır.
        fail('E-posta doğrulaması KAPALI (autoconfirm): başkasının e-postasıyla hesap açılabilir. Authentication → Providers → Email → Confirm email seçeneğini açın');
        errorCount++;
    } else {
        ok('E-posta doğrulaması açık: hesap yalnız e-postaya gelen kodla doğrulanır');
    }

    // ---- 2) Şema ----
    section('2) Veritabanı şeması (schema.sql)');
    const t1 = await checkTable('workspaces');
    const t2 = await checkTable('workspace_private');
    const t3 = await checkTable('workspace_members');
    const t4 = await checkTable('workspace_projects');
    // Asistan hafızası (isteğe bağlı): yoksa yalnız hafıza bulut eşitlemesi çalışmaz
    if (!(await checkTable('assistant_memory'))) info('assistant_memory yok: asistan hafızası buluta eşitlenmez (schema.sql\'i yeniden çalıştırın)');
    if (!(await checkTable('workspace_whiteboard_items'))) info('workspace_whiteboard_items yok: whiteboard panoları buluta eşitlenmez ve eş zamanlı düzenleme yalnız aynı tarayıcıda çalışır (schema.sql\'i yeniden çalıştırın)');
    const schemaReady = t1 && t2 && t3 && t4;
    // app_settings: istemciye kapalı olmalı (RLS açık, politika yok) → anonim okuma boş döner
    const st = await get('/rest/v1/app_settings?select=id&limit=1');
    if (st.status === 200 && Array.isArray(st.body) && st.body.length === 0) ok('app_settings tablosu kurulu ve istemcilere kapalı (yönetici panelinden AI ayarı için)');
    else if (st.status === 200) { fail('app_settings istemciye açık görünüyor: tabloda RLS açık ve politika olmamalı'); errorCount++; }
    else if (st.body?.code === '42501') ok('app_settings tablosu istemcilere kapalı');
    else info('app_settings tablosu doğrulanamadı (schema.sql ile kurulur)');
    if (!schemaReady) {
        info('Çözüm: Dashboard → SQL Editor → New query → supabase/schema.sql içeriğini yapıştırın → Run');
    }

    // ---- 3) Uçtan uca test (isteğe bağlı) ----
    if (flag === '--e2e') {
        section('3) Uçtan uca test (--e2e)');
        if (!schemaReady) {
            fail('Şema eksikken E2E atlanıyor.');
            process.exit(1);
        }
        const email = `e2e-${Date.now().toString(36)}@example.com`;
        const password = `Test-${Math.random().toString(36).slice(2, 10)}!9`;
        info(`Test kullanıcısı: ${email}`);

        const signupRes = await fetch(`${url}/auth/v1/signup`, {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
        });
        const signup = await signupRes.json();
        if (!signupRes.ok) {
            fail(`Kayıt başarısız: ${signup.msg || signup.error_description || signupRes.status}`);
            process.exit(1);
        }
        const token = signup.access_token;
        if (!token) {
            info('Kayıt alındı ama oturum dönmedi → e-posta doğrulaması açık (önerilen ayar).');
            info('Uçtan uca test yalnız geçici bir deneme projesinde, doğrulama kapatılarak çalıştırılır. Test kullanıcısını Users ekranından silebilirsiniz.');
            process.exit(errorCount ? 1 : 0);
        }
        ok('Kayıt + otomatik giriş çalışıyor');
        const authed = { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

        // Uygulamanın ilk aktarım işlemi: çalışma alanı, proje ve özel belge
        const { randomUUID } = await import('node:crypto');
        const wsId = randomUUID();
        const wsRes = await fetch(`${url}/rest/v1/rpc/create_planasistan_workspace`, {
            method: 'POST',
            headers: authed,
            body: JSON.stringify({ p_id: wsId, p_name: 'E2E Test', p_core: { probe: true }, p_projects: [{ id: 'e2e-proje', name: 'E2E' }], p_private: { notes: {}, customerRequests: {} } }),
        });
        const wsBody = await wsRes.json();
        if (!wsRes.ok && (wsBody?.code === '42501' || /row-level security/i.test(wsBody?.message || ''))) {
            ok('Yeni kayıt olan hesap çalışma alanı açamıyor (yalnız ilk kurulum ve erişim yöneticileri açar)');
            info('Uçtan uca testin devamı boş bir deneme projesinde çalıştırılabilir.');
            process.exit(errorCount ? 1 : 0);
        }
        if (!wsRes.ok || wsBody !== wsId) {
            fail(`Çalışma alanı oluşturulamadı: ${JSON.stringify(wsBody).slice(0, 160)}`);
            process.exit(1);
        }
        ok(`Çalışma alanı oluşturuldu (${wsId})`);

        // Tetikleyici: üyelik + private satırı
        const memRes = await fetch(`${url}/rest/v1/workspace_members?workspace_id=eq.${wsId}&select=role`, { headers: authed });
        const members = await memRes.json();
        if (Array.isArray(members) && members[0]?.role === 'pyb_destek') {
            ok('Tetikleyici çalıştı: kurucu pyb_destek rolüyle üye');
        } else {
            fail(`Üyelik tetikleyicisi beklenen sonucu vermedi: ${JSON.stringify(members).slice(0, 120)}`);
            errorCount++;
        }
        const privRes1 = await fetch(`${url}/rest/v1/workspace_private?workspace_id=eq.${wsId}&select=workspace_id`, { headers: authed });
        const priv1 = await privRes1.json();
        if (Array.isArray(priv1) && priv1.length === 1) {
            ok('pyb_destek rolü private (not) verisini görebiliyor');
        } else {
            fail('private satırı görünmüyor (tetikleyici/politika sorunu)');
            errorCount++;
        }

        // Proje satırı: üye yazar, okur; sürüm koşullu güncelleme eski sürümle eşleşmez
        const prRes = await fetch(`${url}/rest/v1/workspace_projects?workspace_id=eq.${wsId}&select=project_id`, { headers: authed });
        const projects = await prRes.json();
        const stale = await fetch(`${url}/rest/v1/workspace_projects?workspace_id=eq.${wsId}&project_id=eq.e2e-proje&version=eq.0`, {
            method: 'PATCH', headers: { ...authed, Prefer: 'return=representation' }, body: JSON.stringify({ version: 1 }),
        });
        const staleRows = await stale.json().catch(() => null);
        if (prRes.ok && projects?.[0]?.project_id === 'e2e-proje' && Array.isArray(staleRows) && staleRows.length === 0) {
            ok('Proje satırı yazıldı; eski sürümle güncelleme reddedildi (çakışma koruması)');
        } else {
            fail(`Proje satırı denetimi başarısız (HTTP ${prRes.status}): ${JSON.stringify(staleRows).slice(0, 120)}`);
            errorCount++;
        }

        // Rolü müdüre çevir → private RLS ile GİZLENMELİ
        const setOwnerRole = role => fetch(`${url}/rest/v1/rpc/save_planasistan_member`, {
            method: 'POST', headers: authed,
            body: JSON.stringify({ p_workspace: wsId, p_email: email, p_role: role, p_person_id: null,
                p_project_ids: null, p_access_admin: true, p_remove: false }),
        });
        const roleRes = await setOwnerRole('mudur');
        const privRes2 = await fetch(`${url}/rest/v1/workspace_private?workspace_id=eq.${wsId}&select=workspace_id`, { headers: authed });
        const priv2 = await privRes2.json();
        if (roleRes.ok && Array.isArray(priv2) && priv2.length === 0) {
            ok('RLS DOĞRULANDI: Müdür rolü private (not/istek) verisini OKUYAMIYOR');
        } else {
            fail(`RLS beklenen gibi çalışmadı: müdür private görebiliyor (${JSON.stringify(priv2).slice(0, 80)})`);
            errorCount++;
        }

        // Temizlik: rolü geri al + çalışma alanını sil (cascade)
        await setOwnerRole('pyb_destek');
        const delRes = await fetch(`${url}/rest/v1/workspaces?id=eq.${wsId}`, { method: 'DELETE', headers: authed });
        if (delRes.ok) {
            ok('Test çalışma alanı silindi (temizlik tamam)');
            info(`Kalan tek iz: ${email} kullanıcısı — Authentication → Users ekranından silebilirsiniz.`);
        } else {
            info(`Test çalışma alanı silinemedi (elle silin): ${wsId}`);
        }
    }

    section(errorCount === 0
        ? '✅ SONUÇ: Kurulum hazır. Uygulamadaki bulut penceresine URL + anon anahtarını yapıştırabilirsiniz.'
        : `⚠️ SONUÇ: ${errorCount} sorun bulundu — yukarıdaki ✗ maddelerini giderin.`);
};

run().catch(e => { fail(`Beklenmeyen hata: ${e.message}`); process.exit(1); });
