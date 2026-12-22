# Ajan Paneli — yol haritası ve görevler

Tasarım: [`AJAN_PANELI.md`](AJAN_PANELI.md). Bu dosya kilometre taşlarını, sürümleri, test düzenini ve görevleri
tutar. Görev bitince onay kutusu işaretlenir ve kilometre taşı tablosu güncellenir.

**Kurallar**

- Depoya izlenen projelere ait bilgi girmez: ad, depo, yol, etiket, kişi, ölçüm değeri. Projeye özel kabul
  değerleri panelde, ilgili projenin `notes` alanında tutulur. Fikstürler sentetiktir (`ornek-kurum/ornek-uygulama`).
- Commit mesajı görev kimliğiyle biter: `… (AP-1.4)`. Bir PR bir görev ya da sıkı bağlı birkaç görevdir; ~400
  satırı geçmez.
- Bir görev "bitti" sayılmadan önce `npx tsc --noEmit`, `npx vitest run` ve açık veri denetimi
  (`node scripts/check-public-data.mjs`) temiz olmalıdır.
- Boyut: **S** küçük tek PR · **M** tek PR (~400 satır) · **L** birden fazla PR.

## Kilometre taşları

| | Kilometre taşı | Modül sürümü | Hedef | Durum |
|---|---|---|---|---|
| M0 | Temel | 0.1.0 | Güvenli boş kabuk: giriş, şema, bağlantı ayarı | Sürüyor (10/10; masaüstü girişi bekliyor) |
| M1 | GitHub gözlemi | 0.2.0 | İşler, PR'lar, CI ve review'lar panelde; izlenebilirlik ölçülüyor | Sürüyor (6/11) |
| M2 | Telemetri | 0.3.0 | Koşular, token ve maliyet panelde | Plan |
| M3 | Sinyaller ve özet | 0.4.0 | Erken uyarılar, günlük özet, saklama; **pilot sürümü** | Plan |
| P | Pilot (gözlem) | 0.4.x | 4 hafta yalnız gözlem; başlangıç değerleri | Plan |
| M4 | Okuma kanalı ve bağlam derleyici | 0.5.0 | Ajan görev paketini panelden okur; A/B ölçümü | Plan |
| M5 | Onaylı yazma ve iş verme | 0.6.0 | Ajan durum yazar, panel iş verir | Plan |
| M6 | İlk göç | 1.0.0 | Bir projenin işleri panelden yürür | Plan |
| M7 | Yeni araçlar | 1.x | Copilot, Cursor, Gemini, Jules, Managed Agents | Plan |

Sıra katıdır: bir kilometre taşı çıkış ölçütleri karşılanınca bir sonrakine geçilir. M0–M3 pilottan önce biter
(GitHub ve telemetri pilotun ilk gününden birlikte açıktır).

## Sürümleme

- **Modül sürümü.** `AJAN_PANELI_SURUMU` sabiti (semver). Her kilometre taşı bir ara sürüm (0.1, 0.2 …), pilot
  düzeltmeleri yama sürümüdür (0.4.1 …). 1.0.0, panelin bir projede iş kaynağı olduğu sürümdür. Sürüm panelin
  "Kaynaklar ve ayarlar" ekranında ve Edge Function'ların `health` yanıtında görünür.
- **Uygulama sürümü.** PlanAsistan'ın kendi kuralı sürer: `package.json` + `CHANGELOG.md` (`## vX.Y.Z`) + etiket →
  masaüstü sürümü. Kilometre taşı yayımlandığında uygulama ara sürümü artar ve CHANGELOG'da
  "**Ajan Paneli 0.x**" başlıklı bir bölüm yazılır.
- **Şema sürümü.** `meta.schema_version` tam sayıdır; her migration bir artırır. Uyum iki alt sınırla denetlenir:
  uygulama çalışabildiği en eski şemayı (`AJAN_PANELI_SEMA_MIN`) bilir, sunucu da çalışabildiği en eski uygulama
  şemasını `meta.min_client_schema` ile bildirir. Sunucu şeması uygulamanın alt sınırından eskiyse "migration'ı
  uygulayın", uygulamanın şeması sunucunun istediğinden eskiyse "PlanAsistan'ı güncelleyin" denir ve iki durumda da
  meta okumasından öte veri istenmez. Eklemeli migration `min_client_schema`yı değiştirmez; yalnız eski uygulamayı
  bozacak bir değişiklik onu yükseltir. Uygulamada sabit bir üst sınır yoktur: olsaydı her eklemeli migration eski
  masaüstü sürümlerini kilitlerdi ve Yayın adımları › 6 (geri dönüş) çalışmazdı.
- **Migration kuralı.** 0.x boyunca migration'lar yalnız ekler (tablo, sütun, indeks, politika). Bir şeyi kaldırmak ya
  da yeniden adlandırmak iki adımdır: önce yeni yapı eklenir ve kod ikisini de okur, bir sonraki ara sürümde eski yapı
  kaldırılır.

## Test düzeni

| Katman | Ne | Nerede |
|---|---|---|
| Birim | Çekirdek: durum makinesi, profil doğrulayıcı, bağdaştırıcılar, kayıt bağlama, sinyal kuralları, görev paketi | vitest, sentetik fikstürler (`tests/fixtures/ajan-paneli/`) |
| Sözleşme | Gerçek biçimli, sentetik içerikli olay örnekleri (GitHub webhook, Claude Code ve Codex OTLP/JSON, hook) → altın çıktı | vitest |
| Veritabanı | Migration'lar iki kez (yükseltme) uygulanır; RLS: `anon`, `aal1` oturum, üye olmayan `aal2`, sahip `aal2` | CI, Supabase veritabanı imajı |
| Edge Function | İşleyici mantığı (imza, anahtar, kırpma, yönlendirme) saf fonksiyonda; giriş dosyası ince | vitest + CI'da Deno tip denetimi |
| Arayüz duman | Menü görünürlüğü, giriş ve TOTP, boş durumlar, ana ekranlar; sahte Supabase uçlarıyla | Playwright: `scripts/ui-test/ajan-paneli.mjs`, CI'da |
| Canlı kabul | Sürüm AI projesine kurulduktan sonra kontrol listesi; projeye özel beklenen değerler panelde | Elle, depo dışında |

## Yayın adımları (her sürüm)

1. Kilometre taşının görevleri kapalı; CI yeşil.
2. Panelden dışa aktarma alınır (M3'ten önce veri GitHub'dan yeniden içe aktarılabilir olduğu için atlanabilir).
3. Migration'lar AI projesine uygulanır; Edge Function'lar dağıtılır; `health` yeni sürümü döner.
4. Uygulama sürümü ve CHANGELOG yazılır; etiketle masaüstü sürümü çıkar.
5. Web (Vercel) ve masaüstünde duman kontrol listesi.
6. Geri dönüş: şema yalnız eklediği için önceki uygulama sürümü çalışmaya devam eder; Edge Function önceki sürümle
   yeniden dağıtılır.

---

## M0 — Temel · 0.1.0

Hedef: girişle açılan, verisi kurallarla korunan, boş ama gezilebilir bir alan.

- [x] **AP-0.1 · Modül iskeleti ve dizin kararı** · S · bağımlı: —
  - Nasıl: Çekirdek tek kopya olarak `agent-panel/supabase/functions/_shared/core/`da; web aynı dosyaları içe alır,
    kopyalama yok. Deno girişleri kök `tsc`ten dışlanır, CI'da `deno check` ile denetlenir. İlk fonksiyon `health`
    (modül sürümünü döner). Kurallar `agent-panel/yapi.test.ts`te.
  - Bitti: Düzen tasarım belgesinde ("Depo düzeni"); `tsc` ve vitest çekirdeği kapsıyor; Deno 2 ile `deno check` ve
    yerel çalıştırma geçti; Supabase CLI ayarı okudu. Uzak projede çalıştığı AP-0.10'da görüldü.
- [x] **AP-0.2 · Çekirdek tipler ve durum makineleri** · S · bağımlı: AP-0.1
  - Nasıl: `_shared/core/states.ts`: `WorkItemState`, `RunState`, engel nedenleri, bayraklar; tanımı kurulurken
    doğrulanan `defineMachine` ile iki makine; `classify` (gözlem: `same`, `flow`, `reopen`, `invalid`) ve `can`
    (panelin kendi yazacağı geçişler için katı denetim).
  - Bitti: Geçersiz geçiş reddediliyor, biten koşu yeniden açılamıyor, çıkmaz durum yok (testli); çekirdek Deno'nun
    katı denetiminden de geçiyor (CI).
- [x] **AP-0.3 · Şema 0001: meta ve ayar tabloları** · M · bağımlı: AP-0.1
  - Nasıl: `migrations/20261216090000_temel.sql`: `meta`, `workspaces`, `members`, `projects` (`profile`, `notes`
    dahil), `sources`, `agents`. Politika yardımcıları (`aal2()`, `is_member`, `is_owner`) API'ye kapalı `private`
    şemasında. Her tabloda kısıtlayıcı `aal2` politikası; okuma üyelik, yazma sahiplik ister; `anon`dan bütün
    yetkiler alınır. Alan yalnız ilk girişle açılır ve yalnız adı değişir; üyelik ve şema sürümü istemciden yazılmaz.
    Kaynak ve ajan, projeyle aynı alanda olmak zorunda (bileşik dış anahtar). Kaynak ve ajan türü sabit liste değil
    biçimle denetlenir (yeni tür şema değişikliği istemez). Profil sürümü tetikleyiciyle artar. `bootstrap_workspace()`
    ilk girişte alanı ve sahipliği açar; kullanıcı zaten bir alanın üyesiyse onu döner. Migration sıra numarası,
    `meta.schema_version` ve `AJAN_PANELI_SEMA_SURUMU` birlikte artar (`yapi.test.ts`).
  - Bitti: Migration iki kez çalışıyor; AP-0.4 testleri geçiyor.
- [x] **AP-0.4 · CI'da veritabanı ve RLS testleri** · M · bağımlı: AP-0.3
  - Nasıl: `ci.yml`deki `ajan-paneli-veritabani` işi Supabase CLI ile gerçek veritabanı imajını açar (`db start`),
    `tests/calistir.sh` migration'ları iki kez daha uygular ve `tests/rls_test.sql`i çalıştırır. Senaryolar: yapı
    (her tabloda RLS ve kısıtlayıcı `aal2` politikası, `anon`un hiçbir tablo ve fonksiyon yetkisi olmaması), `anon`,
    `aal1` ve `aal` bilgisi olmayan oturum, sahip, izleyici ve üye olmayan `aal2`; okuma, yazma, bütünlük.
    Docker'sız yerel çalışma: `calistir.sh <db> --taklit` (boş PostgreSQL + `tests/supabase_stub.sql`).
  - Bitti: CI yeşil. Yerelde dört bilinçli bozma testleri kırdı: kısıtlayıcı politikanın izin verici yapılması,
    üyeye yazma izni, `anon` yetkisinin geri alınmaması, `aal1` oturumun kabul edilmesi.
- [x] **AP-0.5 · Cihaz başına bağlantı ayarı** · S · bağımlı: AP-0.1
  - Nasıl: `utils/agentPanel/connection.ts` (ana pakette, Supabase istemcisini içe almaz): adres ve publishable
    anahtar `normalizeCloudConnection` ile doğrulanır; gizli anahtar (`sb_secret_`, `service_role`) ve iş bulutunun
    adresi ayrı iletiyle reddedilir. Yerel depoda `PLANASISTAN_AJAN_PANELI_BAGLANTI` anahtarıyla saklanır, okunurken
    yeniden doğrulanır; Vercel ortamından ve `/api/cloud/config`ten okunmaz. Bağlantı kaldırılır ya da adres
    değişirse bu cihazdaki panel oturumu silinir. `utils/agentPanel/client.ts`: ayrı Supabase istemci örneği, kendi
    oturum anahtarıyla (`planasistan-ajan-paneli-auth`); yalnız Ajan Paneli alanı içe alabilir.
  - Bitti: Alanın görünürlüğü `hasAgentPanelConnection()`a bağlanır (arayüz AP-0.6'da). Geçersiz, gizli ya da iş
    bulutuna ait bağlantı reddediliyor; kaynakta ortam ve iş bulutu ayarı okunmuyor (testli). Dört bilinçli bozma
    testleri kırdı: gizli anahtar denetimi, iş bulutu denetimi, oturum silme ve kayıt yeniden doğrulamasının kaldırılması.
- [x] **AP-0.6 · Görünüm, menü ve ayrı yükleme** · M · bağımlı: AP-0.5
  - Nasıl: `View.AgentPanel`; React.lazy + Suspense (uygulamadaki ilk ayrı yüklenen ekran). Ana pakette yalnız
    `components/agentPanel/AgentPanelEntry.tsx`: bayrak, menü görünürlüğü (`hasAgentPanelConnection()`, aynı sekmede
    olay, başka sekmede `storage`), `#ajan-paneli` girişi ve yükleyici; parça indirilemezse yalnız alan hata gösterir.
    Ekran `AgentPanelScreen.tsx`: bağlantı yokken bağlantı formu (`checkAgentPanelConnection`), varken bağlantı ve
    kaldırma. Modern kenar çubuğu ve komut paleti girişi yalnız bağlantı varken; klasik arayüz kaldırılacağı için ona
    giriş eklenmez. Bağlantı yokken tek giriş `#ajan-paneli` adresidir (adres açıldıktan sonra temizlenir). Kurumsal
    asistanın ekran listelerine (`utils/ai/uiActions.ts`, `utils/ai/systemPrompt.ts`) eklenmez; Ajan Paneli
    açıkken asistana ekran bilgisi gitmez. `VITE_AJAN_PANELI=0` modülü derlemeden çıkarır.
  - Bitti: Giriş paketi +3,9 KB (gzip +1,5 KB), ekran ayrı parçada (3,1 KB); bayrak kapalıyken giriş paketi
    +1,1 KB (menü satırı ve görünüm sabiti) ve Ajan Paneli kodu çıktıda yok. CI'daki "Ajan Paneli ayrı yükleniyor"
    adımı ikisini denetler (`scripts/check-agent-panel-build.mjs`). Tarayıcıda (derlenmiş uygulama, modern arayüz):
    bağlantı yokken menüde ve komut paletinde giriş yok, parça indirilmiyor; `#ajan-paneli` formu açıyor; form boş,
    gizli, http ve iş bulutu adresini reddediyor; bağlanınca giriş aynı sekmede beliriyor, kaldırınca kalkıyor.
- [x] **AP-0.7 · Giriş ve TOTP** · M · bağımlı: AP-0.6
  - Nasıl: Mantık `utils/agentPanel/auth.ts` (`resolveStage`: oturum yok → giriş; `aal1` ve doğrulanmış TOTP yok →
    kayıt; `aal1` ve TOTP var → yalnız doğrulama; `aal2` → `bootstrap_workspace()` ve hazır), ekran
    `components/agentPanel/AgentPanelAuth.tsx`. Kayıtta yarım kalmış TOTP kayıtları silinir, QR (yalnız SVG veri
    adresi) ve elle anahtar gösterilir. Hatalar Türkçe iletiye çevrilir, sunucu metni gösterilmez; şema kurulu
    değilse bunu söyler. Çıkış yalnız bu cihazda (`scope: local`); sunucuya ulaşılamazsa yerel oturum yine silinir.
    Bağlantı kaldırılınca ya da değişince eski istemcinin oturum yenilemesi durdurulur (`resetAgentPanelClient`).
  - Bitti: `scripts/ui-test/ajan-paneli.mjs` (CI'da her commit'te): derlenmiş uygulama, sahte Auth ve PostgREST
    uçları; 26 denetim (yanlış parola, TOTP kaydı, eksik ve yanlış kod, doğrulama, yenileme, çıkış, yeniden girişte
    yalnız doğrulama, bağlantının kaldırılması) ve her veri isteğinin `aal2` oturumla gittiği. Çalışma alanı isteği
    `aal` denetiminden önceye alınınca hem birim testleri hem duman testi kırıldı.
- [x] **AP-0.8 · Ekran kabuğu ve sürüm bilgisi** · S · bağımlı: AP-0.7
  - Nasıl: `components/agentPanel/AgentPanelShell.tsx`: sekme listesi (Genel bakış, Pano, Koşular, Ajanlar,
    Sinyaller, Kararlar, İzlenebilirlik, Kaynaklar ve ayarlar; ← → Home End, Tab'da tek durak) ve boş durum metinleri.
    Sürüm, şema ve oturum bilgisi ile çıkış ve bağlantıyı kaldırma "Kaynaklar ve ayarlar"dadır. Şema uyumu
    planlanan MIN–MAX aralığı yerine iki alt sınırla yapıldı (yukarıda › Sürümleme): migration 2
    `meta.min_client_schema` sütununu ekler, `semaUyumu` (çekirdek `surum.ts`) karar verir. `aal2` oturumda önce
    `meta` okunur; uyumsuzsa "Sürümler uyuşmuyor" kartı çıkar, `bootstrap_workspace` çağrılmaz.
  - Bitti: Birim testleri (`surum.test.ts`, `auth.test.ts`: uyumsuz, okunamayan ve eksik şemada çalışma alanı
    istenmiyor) ve veritabanı testi (`min_client_schema` şemayı aşamaz, üye değiştiremez). Duman testi 42 denetim:
    sekme sırası, klavyeyle gezinme, sürüm ve şema satırı, 390 px'te taşma yok, şema uyumsuzken uyarı ve çalışma alanı
    isteği yok, uyum gelince "Yeniden dene" ile kabuk. Migration'daki denetim kısıtı kaldırılınca veritabanı testi
    kırıldı.
- [x] **AP-0.9 · Açık veri koruması** · S · bağımlı: —
  - Nasıl: `scripts/private-terms.mjs`; `check-public-data.mjs` onu kullanır. `PLANASISTAN_PRIVATE_TERMS_SHA256`
    virgüllü SHA-256 listesidir. Metin sözcüklere ayrılır (camelCase, kısaltma ve harf-rakam parçaları ve parça
    birleşimleri de), katlanır (küçük harf; Türkçe harfler ve aksanlar ASCII'ye), özetleri karşılaştırılır. Dosya
    adları, metin içerikleri ve OCR metni taranır; ikili içerik (NUL baytı) taranmaz. Bulgu terimle değil sırasıyla
    (`Özel terim #2: yol:satır`) yazılır. Listedeki bir özet depoda ya da çıktıda yazılıysa o da bulgudur. Üç
    karakterlik ya da daha kısa terimler yalnız depoda aranır: küçültülmüş paket derleyicinin ürettiği üç harfli
    değişken adlarının hemen hepsini, pdf.js de karışık bir dizgi tablosu içerir. Hangi özetin kısa olduğu
    bütün kısa sözcükler denenerek bulunur (bu yüzden özetler de gizlidir). CI'da ve exe iş akışında GitHub gizli
    değişkeninden verilir; değişken yoksa ya da boşsa tarama atlanır ve bunu söyler. Özet listesi
    `node scripts/private-terms.mjs < terimler.txt` ile üretilir: terim başına bir satır, tek sözcük, en az 3
    karakter; terim dosyası depo dışında durur.
  - Bitti: `private-terms.test.ts` (katlama, parçalar, kısa terim, liste ve özet üretimi) ve
    `check-public-data.test.ts` (gerçek depo ve geçici çıktı klasörü, her çalışmada rastgele terim: geçme, yakalama,
    dosya adı, ikili içerik, kısa terim, özet sızıntısı, liste yok, geçersiz liste; çıktıda terim ve özet yazılmaz).
    Kısa terim kısıtı, ikili içerik denetimi, camelCase bölmesi ve özet sızıntısı denetimi tek tek kaldırılınca testler
    kırıldı. Dört derlemeyle tam tarama ~5 sn.
- [x] **AP-0.10 · Kurulum belgesi ve AGENTS.md kuralı** · S · bağımlı: AP-0.7
  - Nasıl: `docs/AJAN_PANELI_KURULUM.md`: AI projesinin açılması, Auth ayarları (kayıt kapalı, TOTP açık, site
    adresleri: Vercel ve masaüstü yerel adresi), kullanıcının panodan oluşturulması, migration ve dağıtım komutları.
    AGENTS.md'ye "Ajan Paneli" kuralları: depoda proje bilgisi yok, fikstürler sentetik, ayarlar tek yerde, iş kimliği
    düğmesi.
  - Bitti: Ajan Paneli projesi ayrı organizasyonda belgeyle kuruldu. İki migration dosya adındaki sürümlerle CLI
    geçmişine kaydedildi (CLI 3.6.0'ın yazdığıyla aynı; `db push` "up to date"). `health` (`index.ts` ve
    `_shared/core` dosyalarıyla, `verify_jwt = false`) uzak projede `0.1.0-dev` dönüyor, POST'u 405 ile reddediyor.
    Kurulum CLI girişi olmadan Supabase bağlayıcısıyla yapıldı; `functions deploy --use-api` paketlemesi ilk CLI
    dağıtımında görülecek. Sunucu denetimleri: oturumsuz `meta` 42501, yeni kayıt kapalı,
    yalnız e-posta sağlayıcısı açık; güvenlik danışmanında yalnız beklenen `bootstrap_workspace` uyarısı. Web
    önizlemesinden bağlanıldı, TOTP kaydı yapıldı, `aal2` oturumla ilk girişte çalışma alanı açıldı. Belge bu
    kurulumla düzeltildi (kalıcı Vercel adresi, elle uygulanan migration'ın geçmişi, beklenen danışman uyarısı).
    Masaüstünden giriş M0 çıkış ölçütünde izlenir.

**Çıkış ölçütü:** Web ve masaüstünde giriş + TOTP çalışıyor; `anon` ve `aal1` hiçbir tabloyu okuyamıyor (CI); modül
ana pakete girmiyor; açık veri denetimi temiz.

## M1 — GitHub gözlemi · 0.2.0

Hedef: İzlenen projelerin işleri, PR'ları, CI'ı ve review'ları panelde; izlenebilirlik zinciri ölçülüyor.

- [x] **AP-1.1 · Proje profili şeması ve doğrulayıcı** · M · bağımlı: AP-0.2
  - Nasıl: Tasarımdaki alanlar; bağımlılık eklemeden saf doğrulayıcı; Türkçe, alan yolunu gösteren hata mesajları;
    desenler derlenerek denetlenir. Sentetik örnek profil fikstürü.
  - Bitti: `_shared/core/profil.ts` (`profilDogrula`, `profilDeseni`, `yolYaz`); alan kuralları tasarım belgesinde.
    Bütün hatalar birlikte, alan yoluyla döner; bilinmeyen alan hatadır. Desenler Unicode kipinde derlenir; derlenmeyen,
    boş metinle eşleşen ya da yakalama grubu olmayan desen reddedilir. Sentetik örnek
    `_shared/core/fixtures/ornek-profil.json`; tasarım belgesindeki örnekle aynı olduğunu test denetler.
    `profil.test.ts` 23 test (geçerli: örnek, en küçük, bütün alanlar; geçersiz: her alan ve sınır). Bilinmeyen alan,
    boş eşleşme, grup, derleme, uzantı, göreli yol, depo seçimi, durum değeri, tekrar ve eşik denetimleri tek tek
    kaldırılınca testler kırıldı. Deno katı denetiminden geçiyor.
- [x] **AP-1.2 · Şema 0002: alış ve ortak tablolar** · M · bağımlı: AP-0.3
  - Nasıl: `inbox` (`dedupe_key` tekil), `work_items`, `work_item_events`, `runs`, `attempts`, `artifacts`,
    `reviews`, `decisions`; indeksler; RLS; RLS testlerine yeni tablolar.
  - Bitti: `migrations/20261216150000_alis_ve_ortak.sql` (şema 3; `AJAN_PANELI_SEMA_MIN` 1 kalır: uygulama yeni
    tabloları henüz kullanmıyor). Tabloları yalnız sunucu yazar; istemcide yalnız okuma yetkisi, `inbox` yalnız sahibe.
    Kısıtlar: durum ve engel nedeni listeleri (`states.ts` ile aynı; `yapi.test.ts`), engelli koşuda neden zorunlu,
    bayraklar bilinen listeden, bağ güveni yalnız bağlı çıktıda, verilen kararın zamanı. Oturum kimliği çalışma
    ortamında, iş kimliği projede, teslim kimliği kaynakta tekil. Migration iki kez çalışıyor; CLI 3.6.0
    `db push` üçünü uyguladı, ikinci çalıştırma "up to date". RLS testleri: rol döngüleri bütün `public` tablolarını
    dolaşıyor (tablo listesi denetimli); sunucu yazar, sahip ve izleyici okur, izleyici ham olayı, üye olmayan hiçbirini
    görmez, istemcinin yazma yetkisi yok; anon hiçbir diziyi kullanamaz; ajan silinince bağ boşalır, proje silinince
    kayıtlar silinir. İstemci yazma yetkisi, `inbox` okuma kuralı, engel nedeni, ajan bağı, dizi ve tablo yetkisi,
    tekilleştirme, bağ güveni ve durum listesi tek tek bozulunca testler kırıldı. Uzak projeye yayın adımında uygulanır.
- [ ] **AP-1.3 · GitHub App manifesti ve kurulum adımları** · S · bağımlı: —
  - Nasıl: Salt okunur izinler: Metadata, Contents, Issues, Pull requests, Checks, Actions, Commit statuses. Olaylar:
    issues, issue_comment, label, pull_request, pull_request_review, push, check_suite, check_run, workflow_run,
    create, delete. Webhook gizli değeri ve uygulama özel anahtarı yalnız Edge Function gizli değerlerinde.
  - Bitti: Manifestle uygulama oluşturulup bir depoya kurulmuş; kurulum belgesine işlenmiş.
  - Durum: Manifest akışı yerine GitHub'ın URL parametreli kayıt sayfası seçildi: manifest dönüşümü özel anahtarı ve
    webhook gizli değerini bir API yanıtıyla döner (bir aracın ya da betiğin eline geçerdi); kayıt sayfasında ikisini
    yalnız kaydı yapan kişi girer. İzinler, olaylar (gerektirdikleri izinle) ve kayıt bağlantısı
    `_shared/core/githubUygulamasi.ts`'te; bağlantıyı `scripts/ajan-paneli-github-kayit.mjs` yazar (adresler
    depoya girmez). Kurulum belgesine 8. bölüm eklendi; belgedeki izin ve olay listeleri testle tanıma bağlı.
  - Kalan: Uygulamanın bağlantıyla oluşturulması, gizli değerlerin Supabase'e girilmesi ve bir depoya kurulması.
- [ ] **AP-1.4 · `ingest-github` Edge Function** · M · bağımlı: AP-1.2, AP-1.3
  - Nasıl: İmza doğrulama (sabit zamanlı), `X-GitHub-Delivery` ile tekilleştirme, izinli alan listesiyle kırpma,
    inbox'a yazma, normalleştirme. CPU sınırına (2 sn) yaklaşan yükler inbox'ta bırakılır, zamanlanmış iş işler.
  - Bitti: Yanlış imza 401, tekrar teslim tek kayıt, kırpılmış yükte izin dışı alan yok (testli).
  - Durum: Mantık `_shared/core/githubAlis.ts`'te (veritabanı `AlisDeposu` ile dışarıdan), supabase-js uygulaması
    `_shared/deno/alisDeposu.ts`, giriş `functions/ingest-github` (`verify_jwt = false`; kimlik doğrulaması imza).
    İmza WebCrypto `verify` ile (sabit zamanlı), imzasız istek hakkında başka bilgi verilmez. Teslim kimliği kaynak
    başına tekil (`inbox` tekil anahtarı; upsert tekrarı yok sayar). Olay başına izinli alan şeması (`GITHUB_KIRPMA`):
    e-posta, avatar, node kimliği, izinler saklanmaz; gövde ve commit mesajı 20 000, öteki metinler 200/2000
    karakter, diziler 100 öğe. Depo, kaynağın projesindeki profil `repos`'uyla eşlenir; izlenmeyen depo, abone
    olunmayan olay ve depo bilgisi olmayan olay (ör. `installation`) yazılmaz (202). Normalleştirme isteğin içinde
    yapılmaz: olay inbox'ta işlenmemiş kalır, bağdaştırıcı (AP-1.5) ve zamanlanmış iş işler; böylece büyük yük CPU
    sınırına yaklaşmaz. Sentetik fikstürler `_shared/core/fixtures/github/`. `githubAlis.test.ts` 14 test; imza,
    kalıtılan alan, fazla alan, metin ve dizi sınırı, ping, gizli değer ve teslim kimliği denetimleri tek tek
    kaldırılınca testler kırıldı (başlıktaki boyut denetimi kaldırılınca gövde boyutu denetimi aynı 413'ü verir).
  - Kalan: Uzak projeye şema 3, 4 ve 5'in uygulanması ve fonksiyonun dağıtımı; gizli değerler girildikten sonra gerçek bir teslimin inbox'a
    tek kayıt olarak düşmesi ve yanlış imzalı isteğin 401 alması.
- [x] **AP-1.5 · `github` bağdaştırıcısı** · L · bağımlı: AP-1.1, AP-1.2
  - Nasıl: issue, etiket, PR, review, push, check ve workflow olayları → ortak kayıtlar. Commit trailer ayrıştırma
    (`Co-Authored-By`, oturum trailer'ları), PR gövdesinden oturum bağlantısı, yazar türü (insan, ajan, bot).
  - Bitti: Her olay türü için sentetik fikstür + altın çıktı.
  - Durum: `core/githubBagdastirici.ts` saf işlev: kırpılmış yük + profil → iş, iş olayı, çıktı (dal, commit, PR,
    check, oturum bağı), review ve karar gözlemleri; varsayılan dala push'ta değişen pano ve katalog dosyaları
    okunacaklar listesine girer (AP-1.6, AP-1.7). Ajan kuralında yazılı her eşleyici tutmalı, ilk tutan kazanır;
    review aynı hesap ya da aynı çalışma ortamındaysa bağımsız sayılmaz; commit trailer'ı yalnız son paragraftan
    okunur, e-posta saklanmaz. Fikstürler `fixtures/github/`, altın çıktılar `fixtures/github/beklenen/` (yeniden
    yazmak için `ALTIN_YAZ=1`). Gözlemlerin veritabanına yazılması bağlamayla (AP-1.8) gelir.
- [x] **AP-1.6 · `markdown` bağdaştırıcısı** · M · bağımlı: AP-1.1
  - Nasıl: Profildeki dosya değişen push'ta Contents API ile okunur. Biçimler: tablo ve onay kutulu liste. Sütun ve
    durum eşlemesi; satır kimliği; dosyadan kalkan satır işi silmez, arşivler.
  - Bitti: Birden fazla tablo, eksik sütun, birleşik hücre ve Türkçe karakter fikstürleri.
  - Durum: `core/markdownBagdastirici.ts` (dosya metni + profil → işler, uyarılar, arşivlenecekler) ve
    `core/githubIcerik.ts` (Contents API; token ve `fetch` dışarıdan verilir). Kurallar tasarım belgesinde (Pano
    dosyaları). Fikstürler `fixtures/markdown/`, altın çıktılar `fixtures/markdown/beklenen/`.
  - Sonraya kalan: Okuma henüz çalışan akışa bağlı değil; kurulum tokeni AP-1.9'da, işlerin yazılması AP-1.8'de.
    Arşivleme için işin hangi dosyadan okunduğu bilinmeli; `work_items` bunu taşımıyor, AP-1.8'de eklenir.
- [x] **AP-1.7 · `json-catalog` bağdaştırıcısı** · S · bağımlı: AP-1.1
  - Nasıl: Profildeki yol ve basit alan yolları (nokta ve `[*]` alt kümesi).
  - Bitti: İç içe ve eksik alan fikstürleri.
  - Durum: `core/jsonKatalogBagdastirici.ts`; panoyla ortak kurallar (durum eşleme, yinelenen kimlik, sınırlar,
    arşivlenecekler) `core/dosyaGozlemi.ts`. Kurallar tasarım belgesinde (JSON kataloglar). Fikstürler
    `fixtures/json-katalog/`, altın çıktılar `beklenen/` altında. Çalışan akışa AP-1.8 ve AP-1.9'da bağlanır.
- [x] **AP-1.8 · Kayıtları bağlama** · M · bağımlı: AP-1.5
  - Nasıl: İş kimliği desenleri (dal, PR başlığı, commit), oturum bağı, ajan eşleme kuralları; bağ güveni `kesin`,
    `desen`, `tahmin`.
  - Bitti: Çakışan desen, eşleşmeyen PR ve birden fazla işe bağlanan PR testleri.
  - Durum: Desenler `core/baglama.ts`, yazım biçimi `core/yazim.ts`, işleyici `core/inboxIsle.ts` (Supabase uygulaması
    `_shared/deno/islemeDeposu.ts`). Yazma ve bağlama şema 4'te (`20261222120000_baglama.sql`), `apply_observations`
    içinde tek işlemde; işin kaynağı `work_item_sources`'ta. Kurallar tasarım belgesinde (Yazma, Kayıtları bağlama).
    Veritabanı testleri `tests/baglama_test.sql`; `yazim.test.ts` yazım alanlarının fonksiyonun sütunlarıyla aynı
    olduğunu denetler.
  - Sonraya kalan: Uzak projeye şema 3, 4 ve 5 birlikte uygulanır (AP-1.4 › Kalan).
- [ ] **AP-1.9 · Geçmiş içe aktarma, gece eşitlemesi, yeniden işleme** · M · bağımlı: AP-1.4, AP-1.8
  - Nasıl: `github-sync` fonksiyonu (kurulum tokeniyle; son N gün ya da son N PR; `per_page=100&page=N` ile
    sayfalama). Gece pg_cron ile çalışıp kaçan webhook'ları tamamlar. Profil değişince inbox'tan yeniden işleme.
  - Bitti: Webhook fonksiyonu kapalıyken açılan bir PR gece eşitlemesiyle panele geliyor (canlı kabulde denenir).
  - Durum: Kod bitti. Kurulum tokeni ve istekler `core/githubApi.ts`, eşitleme `core/esitleme.ts`, işleyici `core/isci.ts`,
    giriş `functions/github-sync`; şema 5 (`20261222150000_esitleme.sql`): eşitleme durumu, profil değişince yeniden
    işleme, işi üstlenme ve pg_cron zamanlaması. Kurallar tasarım belgesinde (Eşitleme, Profil değişince). Uzak projeye
    hiç uygulanmamış şema 4 yerinde düzeltildi (profil sürümü denetimi, yinelenen olay). Eşitleme, bu deponun gerçek
    API yanıtlarıyla yerel veritabanında uçtan uca denendi: 45 gün, 54 PR, 177 istek; ikinci eşitleme yeni kayıt yazmadı.
  - Kalan: Dağıtım, `private.worker` adresinin yazılması ve yukarıdaki canlı deneme (AP-1.3'teki gizli değerlerden sonra).
- [ ] **AP-1.10 · Kaynaklar ve ayarlar ekranı** · M · bağımlı: AP-1.1, AP-0.8
  - Nasıl: Proje ekleme, profil düzenleyici (doğrulayıcıyla, hatalar satırında), GitHub kaynağını bağlama, ajan
    tanımları, kaynak sağlığı (son olay, son hata), `notes` alanı.
  - Bitti: Geçersiz profil kaydedilmiyor; sağlık bilgisi canlı veriyle doğru.
  - Durum: Kod bitti. Ekran `components/agentPanel/AgentPanelSettings.tsx` (proje ve ajan pencereleri `ProjectSheet.tsx`,
    `AgentSheet.tsx`), veri `utils/agentPanel/settings.ts`, profil metni ve satırlı hatalar `utils/agentPanel/profileText.ts`.
    Arada başka yerde değişen kaydın üzerine yazılmaz; görüntüleyici düzenleyemez. Kaynak buradan bağlanır, kapatılır,
    hemen eşitlenir ve geçmiş süresi değişir. Ekran şema 5'i kullandığı için `AJAN_PANELI_SEMA_MIN` 5 oldu. Proje ve ajan
    silme yok (ajanın etkinliği kapatılır). Duman testi 63 denetim.
  - Kalan: Sağlık bilgisinin canlı veriyle denenmesi (AP-1.4 ve AP-1.9 › Kalan ile birlikte).
- [ ] **AP-1.11 · Genel bakış, Pano, İş ayrıntısı, İzlenebilirlik** · L · bağımlı: AP-1.8
  - Nasıl: Tasarımdaki ekranlar. İş kimliği düğmesi için `TaskKeyButton` kardeşi bir bileşen; GitHub bağlantısı
    ayrıntıda. İzlenebilirlik: zincirin her halkası için kapsam ve boşluk listesi.
  - Bitti: Duman testi; boş, tek iş ve çok iş durumları.

**Çıkış ölçütü:** İzlenen projeler bağlı ve geçmiş içe aktarılmış; izlenebilirlik değerleri, elle ölçülmüş değerlerle
(projenin `notes` alanında) aynı pencerede uyuşuyor; gece eşitlemesi kaçan olayı tamamlıyor.

## M2 — Telemetri · 0.3.0

Hedef: Ajan koşuları, token ve maliyet panelde; oturum → commit → PR zinciri kapanıyor.

- [ ] **AP-2.1 · Şema 0003: tüketim ve telemetri** · M · bağımlı: AP-1.2
  - Nasıl: `usage`, güne göre bölümlü `telemetry_events`; `runs`a `session_ref`, model, son sinyal; `sources`a anahtar
    özeti, kapsam, iptal zamanı.
  - Bitti: Migration iki kez çalışıyor; RLS testleri geçiyor.
- [ ] **AP-2.2 · Alma anahtarları** · S · bağımlı: AP-2.1
  - Nasıl: Üretim (yalnız bir kez gösterilir), SHA-256 özetle saklama, iptal, kaynak başına dakikalık hız sınırı.
  - Bitti: İptal edilen anahtar 401; sınır aşımı 429 (testli).
- [ ] **AP-2.3 · `ingest-otlp` Edge Function** · M · bağımlı: AP-2.2
  - Nasıl: OTLP/HTTP JSON `/v1/logs` ve `/v1/metrics`; protobuf için açıklayıcı 415. İzinli öznitelik listesi;
    telemetri yükleri inbox'ta 7 gün.
  - Bitti: Prompt ya da araç içeriği taşıyan öznitelik kaydedilmiyor (testli).
- [ ] **AP-2.4 · `otel-claude-code` bağdaştırıcısı** · M · bağımlı: AP-2.3
  - Nasıl: Token, maliyet ve aktif süre metrikleri; API isteği, araç sonucu (yalnız ad, süre, başarı) ve bağlam
    sıkıştırma olayları; `session.id` → koşu.
  - Bitti: Sentetik fikstür + altın çıktı.
- [ ] **AP-2.5 · `otel-codex` ve `otel-genai` bağdaştırıcıları** · M · bağımlı: AP-2.3
  - Nasıl: Codex olayları; bilinmeyen araçlar için OpenTelemetry GenAI kurallarıyla genel eşleme.
  - Bitti: Sentetik fikstür + altın çıktı.
- [ ] **AP-2.6 · Hook ve bildirim alışı (isteğe bağlı kaynak)** · S · bağımlı: AP-2.2
  - Nasıl: `ingest-hook`; Claude Code hook yükleri (oturum başı ve sonu, alt ajan sonu, sıkıştırma öncesi, bildirim)
    ve Codex `notify` yükü; yalnız üst veri.
  - Bitti: Sentetik fikstür + altın çıktı.
- [ ] **AP-2.7 · Koşu birleştirme ve durum türetme** · M · bağımlı: AP-2.4, AP-2.5, AP-1.8
  - Nasıl: Aynı oturumun telemetri, hook ve GitHub izleri tek koşuda; durum ve `stale` bayrağı türetilir.
  - Bitti: Sırasız gelen olaylarla aynı sonuç (testli).
- [ ] **AP-2.8 · Telemetri kurulum belgesi** · S · bağımlı: AP-2.3
  - Nasıl: Claude Code (kullanıcı ayarı ve bulut ortam değişkenleri), Codex (`~/.codex/config.toml` `[otel]`);
    prompt kaydı kapalı; dışa aktarma aralığı 30–60 sn; bulut ortamının ağ izin listesi. Depoya ayar dosyası eklenmez.
  - Bitti: Belgeyle bir yerel ve bir bulut oturumu bağlanmış.
- [ ] **AP-2.9 · Koşular, Ajanlar, Maliyet ekranları** · L · bağımlı: AP-2.7
  - Nasıl: Tasarımdaki ekranlar; önbellek isabet oranı; tamamlanan iş başına maliyet.
  - Bitti: Duman testi; canlı ve biten koşu görünümleri.

**Çıkış ölçütü:** Bir Claude ve bir Codex oturumu baştan sona görünüyor (oturum → commit → PR); token toplamı aracın
kendi sayacından en fazla %5 sapıyor; günlük Edge Function çağrı sayısı ölçülmüş ve aylık kotanın yarısının altında
kalıyor.

## M3 — Sinyaller ve özet · 0.4.0 (pilot sürümü)

Hedef: Erken uyarılar, günlük özet, saklama ve yedek; pilota hazır.

- [ ] **AP-3.1 · Şema 0004: sinyaller ve günlük özet** · S · bağımlı: AP-2.1
  - Nasıl: `signals`, `daily_rollups` (pg_cron ve pg_net AP-1.9'da açıldı).
  - Bitti: Migration iki kez çalışıyor; RLS testleri geçiyor.
- [ ] **AP-3.2 · Sinyal kuralları** · L · bağımlı: AP-3.1
  - Nasıl: Tasarımdaki 12 kural çekirdekte saf fonksiyon; her biri kanıt döner; eşikler varsayılan + profilden.
  - Bitti: Her kural için tetikleyen ve tetiklemeyen fikstür.
- [ ] **AP-3.3 · Sinyal taraması** · S · bağımlı: AP-3.2
  - Nasıl: `signals-scan` fonksiyonu 5 dakikada bir (pg_cron + pg_net); açar, günceller, kapatır; aynı sinyali
    çoğaltmaz.
  - Bitti: Art arda iki taramada aynı sinyal tek kayıt.
- [ ] **AP-3.4 · Günlük özet** · M · bağımlı: AP-3.1
  - Nasıl: SQL fonksiyonu: biten iş, maliyet, token, önbellek isabeti, yeniden çalışma, review reddi, çevrim süresi,
    izlenebilirlik kapsamı.
  - Bitti: Sentetik veriyle elle hesaplanan değerlerle aynı.
- [ ] **AP-3.5 · Saklama ve bölüm bakımı** · S · bağımlı: AP-3.1
  - Nasıl: Süresi dolan inbox ve telemetri kayıtlarını silme; ileri tarihli bölümleri önceden açma.
  - Bitti: Bölümsüz güne kayıt düşmüyor (testli).
- [ ] **AP-3.6 · Dışa aktarma** · S · bağımlı: AP-1.10
  - Nasıl: Panelden bütün tabloların sayfalı JSON indirmesi; son dışa aktarma 7 günü geçince hatırlatma.
  - Bitti: Dışa aktarılan dosya sentetik bir projeye geri yüklenebiliyor.
- [ ] **AP-3.7 · Sinyaller ve Kararlar ekranları** · M · bağımlı: AP-3.3
  - Nasıl: Önem, kanıt, "gördüm" işareti (yalnız panel veritabanına yazar); karar kuyruğu yaşa göre.
  - Bitti: Duman testi.
- [ ] **AP-3.8 · Geçmiş veride kural doğrulaması** · S · bağımlı: AP-3.3, AP-1.9
  - Nasıl: Kurallar içe aktarılmış geçmişte çalıştırılır; çıkan her sinyal elle "gerçek / yanlış alarm" diye
    işaretlenir. Sonuç panelde, depoda değil.
  - Bitti: Kural başına yanlış alarm oranı biliniyor; gürültülü kuralların eşiği ayarlanmış.
- [ ] **AP-3.9 · Pilot kontrol listesi ve haftalık özet** · S · bağımlı: AP-3.4
  - Nasıl: Panelde LLM'siz haftalık özet; pilot ölçütlerinin listesi ve ölçüm yeri.
  - Bitti: Bir haftalık özet sentetik veride üretilmiş.

**Çıkış ölçütü:** Kurallar geçmiş veride doğrulanmış; Supabase kotalarının (veritabanı, Edge Function, çıkış trafiği)
yarısının altındayız; dışa aktarma çalışıyor.

## Pilot · 0.4.x (4 hafta)

Yalnız gözlem: izlenen depolar, md dosyaları, rutinler ve ajan davranışı değişmez; panel hiçbir yere yazmaz.
Düzeltmeler 0.4.x yamalarıyla gelir; yeni özellik eklenmez.

- [ ] **AP-P.1 · Pilot başlangıcı** · S
  - Nasıl: Projeler, kaynaklar ve ajanlar tanımlı; telemetri açık; başlangıç değerleri ve beklenen değerler projenin
    `notes` alanında.
- [ ] **AP-P.2 · Haftalık gözden geçirme (×4)** · S
  - Nasıl: Kaynak uyuşmazlıkları, sinyal isabeti, izlenebilirlik boşlukları, kota kullanımı; çıkan düzeltmeler
    görev olarak eklenir.
- [ ] **AP-P.3 · Pilot raporu ve karar** · S
  - Nasıl: Aşağıdaki ölçütler tek tek; görev başına token ve maliyetin başlangıç değeri.

**Çıkış ölçütü (M4'e geçiş):** İzlenebilirlik kapsamı ölçülüyor ve boşluklar adlandırılmış; panel md dosyaları ve
mevcut raporlarla tutarlı, uyuşmazlıkların her biri açıklanmış; erken uyarıların çoğu gerçek bir soruna karşılık
geliyor; panelin bakımı zaman almıyor.

## M4 — Okuma kanalı ve bağlam derleyici · 0.5.0

Hedef: Ajan görev paketini panelden okur; token tasarrufu A/B ile ölçülür.

- [ ] **AP-4.1 · Görev paketi biçimi** · M · bağımlı: P
  - Nasıl: Hedef, kabul ölçütü, ilgili kararlar, son durum, kurallar, dönüş biçimi; token bütçesi ~1K; çekirdekte
    tahmini sayım.
  - Bitti: Bütçeyi aşan paket kırpılıp işaretleniyor (testli).
- [ ] **AP-4.2 · Bağlam derleyici** · M · bağımlı: AP-4.1
  - Nasıl: İş + kararlar + profilde tanımlı ders ve kural kaynaklarından ilgili parçalar → paket. Belirlenimci; LLM yok.
  - Bitti: Aynı girdiden aynı paket.
- [ ] **AP-4.3 · Uzak MCP sunucusu (salt okunur)** · L · bağımlı: AP-4.2
  - Nasıl: Edge Function, Streamable HTTP, durumsuz. En fazla 6 araç: görev paketi, karar kuyruğu, proje özeti,
    sinyaller, iş arama, koşu özeti. Ajan başına statik anahtar.
  - Bitti: Claude Code ve Codex'ten bağlanıp araçlar çağrılmış.
- [ ] **AP-4.4 · Araç tanımı bütçesi denetimi** · S · bağımlı: AP-4.3
  - Nasıl: Bütün araç tanımlarının token tahmini CI'da ölçülür; ~2K'yı geçerse test kırılır.
  - Bitti: CI adımı var.
- [ ] **AP-4.5 · A/B deney düzeni** · M · bağımlı: AP-4.3
  - Nasıl: Aynı tür işlerde paketle ve paketsiz koşular etiketlenir; panelde karşılaştırma: görev başına token,
    maliyet, yeniden çalışma, review reddi.
  - Bitti: Karşılaştırma ekranı; en az bir projede yeterli örnek.
- [ ] **AP-4.6 · Ajan bağlantıları ekranı** · S · bağımlı: AP-4.3
  - Nasıl: MCP adresi, ajan anahtarı üretimi, istemci başına kurulum parçacıkları.
  - Bitti: Parçacıkla kurulum çalışıyor.
- [ ] **AP-4.7 · PlanAsistan bağları** · M · bağımlı: AP-3.4
  - Nasıl: Takvimde rutin zamanları ve karar tarihleri; asistana salt okunur araçlar (yalnız alan açıkken ve kişisel
    sağlayıcıyla); ayrı haftalık özet. Kurumsal proxy'ye bu veri gitmez.
  - Bitti: Alan kapalıyken hiçbir yerde Ajan Paneli verisi görünmüyor (testli).

**Çıkış ölçütü:** A/B'de görev paketiyle görev başına token belirgin düşük; yeniden çalışma ve review reddi artmamış.

## M5 — Onaylı yazma ve iş verme · 0.6.0

- [ ] **AP-5.1 · MCP yazma araçları ve onay kuyruğu** · L — durum bildir, karar iste, tek satır ilerleme notu;
  panelde onay.
- [ ] **AP-5.2 · OAuth** · L — MCP yetkilendirme belirtimine uygun; OAuth isteyen istemciler için.
- [ ] **AP-5.3 · İş verme bağdaştırıcıları** · L — GitHub (issue, etiket, atama, yorumla çağırma), rutin başlatma,
  Managed Agents; masaüstünden yerel CLI (`claude -p`, `codex exec`).
- [ ] **AP-5.4 · Bütçe sınırları** · M — koşu, gün ve proje; yaklaşınca sinyal, aşınca iş verme durur.
- [ ] **AP-5.5 · Denetim günlüğü** · S — paneldeki her yazma ve iş verme kaydı.
- [ ] **AP-5.6 · Md üretimi** · M — panel durumundan profildeki şablonla pano ve durum dosyaları; göçün ön koşulu.

**Çıkış ölçütü:** Bir projede bir hafta boyunca iş verme ve durum yazma panelden; md dosyaları panelle tutarlı.

## M6 — İlk göç · 1.0.0

- [ ] **AP-6.1 · Göç planı** · S — proje başına sıra ve geri dönüş yolu.
- [ ] **AP-6.2 · Göç aracı** · M — md ve GitHub'dan panele tam içe aktarma; panelden md'ye geri yazma.
- [ ] **AP-6.3 · Ajan talimatlarının geçişi** · S — izlenen projenin kendi deposunda yapılır, bu depoda değil.
- [ ] **AP-6.4 · Kararlılık dönemi** · S — iki hafta; token ve maliyet başlangıç değerleriyle karşılaştırılır.

**Çıkış ölçütü:** Bir projenin işleri panelden yürüyor; geri dönüş bir kez denenmiş.

## M7 — Yeni araçlar · 1.x

Her biri: katalog kaydı + bağdaştırıcı + sentetik fikstür; şema değişmez.

- [ ] **AP-7.1 · Copilot** — GitHub bot olayları, görev API'si, MCP için statik başlık.
- [ ] **AP-7.2 · Cursor** — webhook ve bulut ajan API'si.
- [ ] **AP-7.3 · Gemini CLI, Antigravity, Jules** — OTel, hook, MCP; Jules API.
- [ ] **AP-7.4 · Managed Agents gözlemi** — imzalı webhook'lar.
