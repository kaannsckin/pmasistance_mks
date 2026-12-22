# Ajan Paneli kurulumu

Ajan Paneli, PlanAsistan'ın iş bulutundan ayrı bir Supabase projesinde çalışır (tasarım: [AJAN_PANELI.md](AJAN_PANELI.md),
yol haritası: [AJAN_PANELI_PLANI.md](AJAN_PANELI_PLANI.md)). Bu belge projeyi sıfırdan açar, şemayı ve fonksiyonları
kurar, uygulamayı bağlar. Her adımın sonunda neyin doğrulanacağı yazılıdır.

Bu belgede ve depoda proje adresi, ref, anahtar, parola ya da izlenen projelere ait bilgi bulunmaz; örneklerde
`<proje-ref>`, `<yayımlanabilir-anahtar>` ve `<vercel-adresi>` yer tutucuları kullanılır.

## Ön koşullar

- İş bulutundan ayrı bir Supabase organizasyonu.
- Depo kopyası ve Node 22. Supabase CLI depo kökünden `npx supabase@3.6.0` ile çalışır: CI ile aynı sürümdür
  (`agent-panel/yapi.test.ts` denetler). Docker gerekmez.
- Telefonda bir doğrulama uygulaması (Google Authenticator, Microsoft Authenticator, 1Password…).

## 1. Projeyi açın

1. Ayrı organizasyonda yeni proje açın.
   - **Ad:** genel bir ad (ör. `ajan-paneli`); izlenen projelerin adını vermeyin.
   - **Bölge:** iş bulutuna yakın bir bölge (ör. Frankfurt).
   - **Veritabanı parolası:** parola yöneticisine kaydedin; depoya, sohbete ya da kayıtlara yazmayın.
   - **Data API:** açık kalsın. Tarayıcı tablolara PostgREST ile erişir; satır kuralları (RLS) korur.
2. Project Settings › General'daki **Reference ID** proje ref'idir; proje adresi `https://<proje-ref>.supabase.co`'dur.

Ücretsiz planda 7 gün az kullanılan proje duraklatılabilir; panodan yeniden başlatılır. İndirilebilir yedek yoktur:
yedek, panelin dışa aktarmasıyla alınır.

## 2. Giriş ayarları (Authentication)

- **Yeni kayıt kapalı:** Sign In / Providers sayfasında "Allow new users to sign up" kapatılır. Hesap yalnız panodan
  açılır.
- **Sağlayıcılar:** yalnız e-posta (Email) açık; anonim giriş ve öteki sağlayıcılar kapalı.
- **Parola:** en az 12 karakter önerilir (aynı sayfadaki parola ayarı).
- **Çok aşamalı doğrulama:** Multi-Factor sayfasında TOTP (App Authenticator) etkin olmalıdır; yeni projelerde
  varsayılan olarak açıktır. Telefon ile doğrulama kapalı kalır.
- **Adresler (URL Configuration):** Site URL olarak Vercel adresi; Redirect URLs'e Vercel adresi ve masaüstünün yerel
  adresi `http://127.0.0.1:5180` (masaüstü `PORT` ile başka porta alındıysa o port). Panel e-posta bağlantısı
  kullanmaz; ayar, olası bir yönlendirmenin yabancı adrese gitmesini önler. Vercel'in commit'e özgü önizleme adresi
  her commit'te değişir; kalıcı adresi (üretim ya da dal adresi) yazın.

Kayıt ayarı 6. adımda sunucudan denetlenir; kullanıcıyı açmadan önce kapatın.

## 3. Kullanıcı

Authentication › Users › **Add user** › Create new user: e-posta, güçlü parola, **Auto Confirm User** işaretli.
Çok aşamalı doğrulamayı panodan kurmayın: ilk girişte uygulama TOTP kaydını kendisi ister.

## 4. Şema

Komutlar depo kökünden çalışır. `link` ve `db push` veritabanı parolasını sorabilir (1. adımdaki parola).

```bash
npx supabase@3.6.0 --workdir agent-panel login
```

```bash
npx supabase@3.6.0 --workdir agent-panel link --project-ref <proje-ref>
```

```bash
npx supabase@3.6.0 --workdir agent-panel db push --remote --dry-run
```

```bash
npx supabase@3.6.0 --workdir agent-panel db push --remote
```

```bash
npx supabase@3.6.0 --workdir agent-panel migration list --remote
```

- `--dry-run` uygulanacak migration'ları listeler; ilk kurulumda hepsi listelenir.
- `migration list` çıktısında her satırın yerel ve uzak sütunu dolu olmalıdır. Aynı `db push` yeniden çalıştırılınca
  "up to date" der.
- `link`, bağlantı bilgisini `agent-panel/supabase/.temp` altına yazar; bu klasör git'e girmez.
- Migration panodaki SQL Editor'da ya da başka bir araçla elle uygulandıysa CLI geçmişi
  (`supabase_migrations.schema_migrations`) boş kalır ve `db push` onu yeniden uygulamak ister. Geçmişi dosya
  adındaki sürümle kaydedin: `npx supabase@3.6.0 --workdir agent-panel migration repair --remote --status applied
  <sürüm>`. Migration'lar yeniden çalıştırılabildiği için yeniden uygulamak da zarar vermez.

## 5. Edge Function'lar

```bash
npx supabase@3.6.0 --workdir agent-panel functions deploy --use-api
```

```bash
curl -s https://<proje-ref>.supabase.co/functions/v1/health
```

- `--use-api` paketlemeyi Supabase sunucusunda yapar (Docker gerekmez). Ortak çekirdek (`functions/_shared/core`)
  fonksiyonla birlikte paketlenir.
- Her fonksiyonun JWT kararı `agent-panel/supabase/config.toml`'dadır. `health` herkese açıktır ve veri okumaz.
  `ingest-github` JWT istemez; GitHub'ın imzasını `GITHUB_WEBHOOK_SECRET` ile doğrular (8. bölüm). Bu gizli değer
  tanımlı değilken her isteğe 500 döner. `github-sync`'i yalnız veritabanının zamanlayıcısı çağırır; anahtarını veritabanı
  üretir.
- İlk dağıtımdan sonra bir kez, SQL Editor'da zamanlayıcıya fonksiyonun adresini verin. Adres yazılana dek olaylar
  inbox'ta bekler:

  ```sql
  update private.worker set url = 'https://<proje-ref>.supabase.co/functions/v1/github-sync' where id;
  ```

  Çağrı anahtarını yenilemek için: `update private.worker set token = default where id;`
- Beklenen yanıt `{"durum":"ok","modul":"ajan-paneli","surum":"…"}`. `surum`,
  `agent-panel/supabase/functions/_shared/core/surum.ts`'deki `AJAN_PANELI_SURUMU` ile aynı olmalıdır; uygulamada
  Kaynaklar ve ayarlar › Sürüm satırında da görünür.

## 6. Sunucu denetimleri

Yayımlanabilir anahtar Project Settings › API Keys › **Publishable key**'dir (`sb_publishable_…`).

```bash
curl -s https://<proje-ref>.supabase.co/auth/v1/settings -H "apikey: <yayımlanabilir-anahtar>"
```

Yanıtta `"disable_signup":true` görünmelidir (yeni kayıt kapalı).

```bash
curl -s https://<proje-ref>.supabase.co/rest/v1/meta -H "apikey: <yayımlanabilir-anahtar>"
```

Yanıt `"code":"42501"` (permission denied) olmalıdır: oturumsuz istek hiçbir tabloyu okuyamaz. Satır dönerse durun;
şema eksik ya da yanlış uygulanmıştır.

Panoda Advisors › Security Advisor tek uyarı göstermelidir: `public.bootstrap_workspace` SECURITY DEFINER olup oturum
açmış kullanıcıca çağrılabilir (`0029_authenticated_security_definer_function_executable`). Bu beklenir: fonksiyon
ilk girişte çalışma alanını açar ve iki aşamalı doğrulanmış oturum ister; `anon` çağıramaz. Başka bulgu çıkarsa
durun.

## 7. Uygulamayı bağlayın (her cihazda bir kez)

1. PlanAsistan'ı modern arayüzde açın ve adresin sonuna `#ajan-paneli` ekleyin: web için
   `https://<vercel-adresi>/#ajan-paneli`, masaüstü için `http://127.0.0.1:5180/#ajan-paneli`.
2. **Bu cihazı bağla** formuna proje adresini ve yayımlanabilir anahtarı girin. Gizli (secret, service_role) anahtar
   hiçbir zaman girilmez; form reddeder. Bağlantı yalnız bu cihazda saklanır, iş bulutu ayarına karışmaz. Bağlanınca
   kenar çubuğunda ve komut paletinde **Ajan Paneli** görünür.
3. **Giriş** › e-posta ve parola › ilk girişte TOTP kaydı (QR kodu ya da elle anahtar) › 6 haneli kod.
4. **Genel bakış** açılır. İlk girişte çalışma alanı açılır ve kullanıcı sahibi (`owner`) olur. Kaynaklar ve ayarlar
   › Sürüm satırı `sunucu N · bu uygulama N` gösterir.

Web ve masaüstü ayrı cihaz sayılır: her biri bir kez bağlanır. TOTP kaydı hesap başına bir kez yapılır; sonraki
cihazlarda yalnız kod sorulur. Vercel'de ortam değişkeni gerekmez; `VITE_AJAN_PANELI=0` ile derlenen sürümde alan hiç
bulunmaz.

## 8. GitHub uygulaması

Ajan Paneli GitHub'ı kendi GitHub uygulamasıyla izler. Uygulama yalnız okur. Kayıt, GitHub'ın önceden doldurulmuş
"New GitHub App" sayfasında yapılır. Webhook gizli değeri ve özel anahtar yalnız sizin elinizden geçer: GitHub
ekranına ve Supabase'in Edge Function gizli değerlerine. Bunları depoya, sohbete ya da bir kayda yazmayın.

1. Kayıt bağlantısını üretin (depo kökünden). Uygulama adı GitHub'da benzersiz olmalıdır ve en çok 34 karakter
   olabilir; izlenen projelerin adını vermeyin. Uygulamayı bir kuruluşa kaydedecekseniz kuruluşun adını sona ekleyin.

   ```bash
   node scripts/ajan-paneli-github-kayit.mjs <uygulama-adı> https://<proje-ref>.supabase.co https://<vercel-adresi>
   ```

2. Bağlantıyı açın ve sayfayı denetleyin:
   - **Webhook:** Active işaretli, adres `https://<proje-ref>.supabase.co/functions/v1/ingest-github`.
   - **Webhook secret:** parola yöneticisinde en az 32 karakterlik rastgele bir değer üretip GitHub sayfasındaki bu
     alana yapıştırın. Bu alan bağlantıyla doldurulamaz.
   - **SSL verification:** Enable (varsayılan) kalır.
   - **Repository permissions:** yalnız şunlar, hepsi Read-only: Actions, Checks, Commit statuses, Contents, Issues,
     Metadata, Pull requests. Organization ve Account izinleri boş kalır.
   - **Subscribe to events:** yalnız şunlar: Check run, Check suite, Create, Delete, Issue comment, Issues, Label,
     Pull request, Pull request review, Push, Workflow run.
   - **Where can this GitHub App be installed?** Only on this account.
3. **Create GitHub App**'e basın. Açılan sayfadaki **App ID** gizli değildir; bir sonraki adımda kullanılır.
4. Uygulama ayarlarında sol menüden **Credentials › Key pairs › New key**: bir `.pem` dosyası iner. (Eski
   arayüzde aynı düğme General sayfasının altında, Private keys › Generate a private key'dir.)
5. Supabase panosunda Edge Functions › **Secrets** sayfasında üç gizli değer ekleyin:

   | Ad | Değer |
   |---|---|
   | `GITHUB_APP_ID` | App ID |
   | `GITHUB_APP_PRIVATE_KEY` | `.pem` dosyasının bütün içeriği (BEGIN ve END satırları dahil) |
   | `GITHUB_WEBHOOK_SECRET` | 2. adımdaki webhook gizli değeri |

   Ardından `.pem` dosyasını silin. Anahtar kaybolursa GitHub'da yenisi üretilir, eskisi silinir.
   Değerleri panoda Edge Functions › Secrets › Add new secret ile girin; adlar birebir yazılır.
6. Uygulama sayfasında **Install App** › hesabınız › **Only select repositories** › izlenecek depolar.
7. Doğrulama: uygulama ayarlarında **Advanced › Recent Deliveries** altında kurulum teslimi (`installation`)
   görünür. `ingest-github` dağıtılana dek teslimler 404 alır; bu beklenir. Dağıtımdan sonra GitHub'daki
   **Redeliver** düğmesiyle yeniden gönderilebilirler.
8. PlanAsistan'da Ajan Paneli › **Kaynaklar ve ayarlar**: **Proje ekle** ile projenin adını ve profilini girin (en az
   `repos`), ardından **GitHub'ı bağla**'ya basın. Son 90 gün birkaç dakika içinde okunur; kaynağın durumu aynı yerde
   görünür. Uygulamanın kurulu olduğu depolar ile profildeki `repos` aynı olmalıdır.

İzinler ve olaylar `agent-panel/supabase/functions/_shared/core/githubUygulamasi.ts` dosyasında tanımlıdır.
Bu listenin onunla aynı olduğunu `githubUygulamasi.test.ts` denetler. İzin ya da olay değişirse uygulama
ayarlarından (Permissions & events) aynı değişiklik yapılır; kurulu hesaplar yeni izni onaylar.

## 9. Depo ve entegrasyonlar

- Ajan Paneli projesini Supabase'in GitHub ya da Vercel entegrasyonuna bağlamayın: şema ve fonksiyonlar bu belgedeki
  komutlarla, sürüm adımlarında dağıtılır.
- İş bulutunun Supabase GitHub entegrasyonu kök `supabase/` klasörünü izler; `agent-panel/` değişiklikleri onu
  tetiklemez (PR'da "Supabase Preview" denetimi atlandı görünür). Entegrasyonun klasör ayarını değiştirmeyin.
- İzlenen projelerin adlarını yayın taramasına tanıtmak için özel terim listesi:
  [GUVENLIK_VE_KURUM_KURULUMU.md](GUVENLIK_VE_KURUM_KURULUMU.md) › Yayın sırası, 3. adım.

## 10. Güncelleme (her sürüm)

[Yayın adımları](AJAN_PANELI_PLANI.md#yayın-adımları-her-sürüm) sırasıyla: önce şema (`db push --remote`, önce
`--dry-run`), sonra fonksiyonlar (`functions deploy --use-api`; `health` yeni sürümü dönmeli), en son uygulama.
Migration'lar yalnız eklediği için eski uygulama sürümleri yeni şemayla çalışmayı sürdürür; eski uygulamayı bozacak
bir değişiklikte sunucu `meta.min_client_schema` ile uygulamanın güncellenmesini ister.

## 11. Sorun giderme

| Uygulamadaki ileti | Yapılacak |
|---|---|
| Bu adres iş bulutunun adresi. Ajan Paneli ayrı bir Supabase projesi ister. | Ajan Paneli projesinin adresini girin (1. adım). |
| Gizli (secret ya da service_role) anahtar tarayıcıda kullanılmaz. … | Publishable anahtarı girin (6. adım). |
| E-posta ya da parola yanlış. | Kullanıcı panoda var mı, parola doğru mu (3. adım). |
| E-posta adresi doğrulanmamış. … | Kullanıcıyı "Auto Confirm User" ile açın ya da panoda doğrulayın. |
| Supabase projesinde TOTP kapalı: … | Multi-Factor sayfasında TOTP'yi açın (2. adım). |
| Bu Supabase projesinde Ajan Paneli şeması kurulu değil. … | Şemayı kurun (4. adım). |
| Ajan Paneli sunucusu bu uygulamadan eski … | `db push --remote` ile migration'ları uygulayın (4. adım). |
| Bu PlanAsistan sürümü Ajan Paneli sunucusuyla çalışamıyor … | PlanAsistan'ı güncelleyin: masaüstünde yeni sürüm, webde Vercel dağıtımı. |
| Sunucuya ulaşılamadı. … | Proje adresini denetleyin; proje duraklatıldıysa panodan yeniden başlatın. |
| Çok fazla deneme yapıldı. … | Bir dakika bekleyin; kod denemeleri IP başına sınırlıdır. |

**GitHub verisi gelmiyor:** SQL Editor'da kaynağın son durumuna ve bekleyen kayıtlara bakın. Kaynağı hemen yeniden
eşitlemek için `sync_finished_at` boşaltılır.

```sql
select last_event_at, last_error, last_synced_at, sync_finished_at, sync_error from public.sources where kind = 'github';
select kind, attempts, error, next_attempt_at from public.inbox where processed_at is null order by id limit 20;
update public.sources set sync_finished_at = null where kind = 'github';
```

**Doğrulama uygulaması kayboldu:** SQL Editor'da kullanıcının TOTP kaydını ve açık oturumlarını silin. Oturumlar en
geç bir saat içinde (erişim belirtecinin süresi) kapanır; sonraki girişte uygulama yeni TOTP kaydı ister.

```sql
delete from auth.mfa_factors where user_id = (select id from auth.users where email = '<e-posta>');
delete from auth.sessions where user_id = (select id from auth.users where email = '<e-posta>');
```
