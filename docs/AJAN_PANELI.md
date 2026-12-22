# Ajan Paneli — tasarım

Yapay zekâ ajanlarıyla geliştirilen projeleri tek yerden izlemek için PlanAsistan içinde ayrı, girişle açılan bir
alan. Yol haritası, kilometre taşları ve görevler: [`AJAN_PANELI_PLANI.md`](AJAN_PANELI_PLANI.md).

## İlkeler

- **Önce gözlem.** İlk sürümler yalnız okur; izlenen depolara, dosyalara ve ajanlara hiçbir şey yazmaz. Yazma ve iş
  verme, gözlem dönemi (pilot) ölçütleri karşılandıktan sonra gelir.
- **Önce belirlenimci veri.** GitHub olayları, git trailer'ları ve araçların kendi telemetrisi kodla toplanır; LLM
  tokeni harcanmaz. LLM yalnız istenen özetlerde ve ham veriden değil hazır özetlerden çalışır.
- **Projeden bağımsız.** Depoda izlenen projelere ait hiçbir bilgi bulunmaz: depo adı, etiket öneki, dosya yolu, kişi,
  ölçüm değeri. Projeye özgü her şey veritabanındaki **proje profilinde** durur. Testler yalnız sentetik veriyle
  yazılır.
- **Araçtan bağımsız.** Claude Code, Codex ve ileride eklenecek araçlar bir **çalışma ortamı kataloğunda** tanımlanır.
  Yeni araç eklemek = katalog kaydı + bağdaştırıcı; şema değişmez.
- **Ayrı veri.** Alanın verisi iş çalışma alanından ayrı bir Supabase projesindedir. Haftalık rapor, kurumsal
  asistan ve kurumsal AI proxy'si bu veriyi görmez (bağlar için bkz. "PlanAsistan ile bağlar").
- **Ana ölçüt token.** Panelin amacı, ajanın görev başına okuduğu bağlamı ve araç tanımlarını küçültmek, kayıt tutma
  işini koda almaktır. Her aşama önce ölçer; ölçülmeden hiçbir proje panele taşınmaz.

## Mimari

```
GitHub App (salt okunur) ──webhook──▶ ingest-github ┐
Claude Code / Codex OTel ──OTLP/JSON─▶ ingest-otlp   ├─▶ inbox ─▶ bağdaştırıcılar ─▶ ortak tablolar ─▶ zamanlanmış işler
Hook / notify (isteğe bağlı) ────────▶ ingest-hook   ┘                                                (sinyal, özet, saklama)
                                                                                    │
                                           PlanAsistan › Ajan Paneli (web + masaüstü) ◀── RLS (aal2)
```

- **Uygulama.** Ajan Paneli ayrı yüklenen bir parçadır (React.lazy); bağlantı tanımlı değilse indirilmez ve menüde
  görünmez. Bağlantı bilgisi (Supabase adresi + publishable anahtar) Vercel ortamına konmaz; her cihazda ayrıca
  girilir ve yalnız o cihazda saklanır. Derleme bayrağıyla (`VITE_AJAN_PANELI=0`) modül derlemeden tamamen
  çıkarılabilir.
- **Ayrı Supabase projesi.** Postgres, Auth, Edge Function'lar ve zamanlanmış işler (pg_cron + pg_net). Vercel'deki
  sunucu fonksiyonu sayısı değişmez. Kurulum ve güncelleme: `docs/AJAN_PANELI_KURULUM.md`.
- **İki adımlı alış.** Gelen ham olay kırpılarak `inbox`a yazılır (tekilleştirme anahtarıyla). Bağdaştırıcılar
  ardından ortak tabloları üretir. Proje profili değişirse olaylar inbox'tan yeniden işlenir.
- **Ortak çekirdek.** Bağdaştırıcılar, durum makinesi, kayıt bağlama, sinyal kuralları ve profil doğrulayıcı saf
  TypeScript'tir (Node ve Deno API'si kullanmaz). Edge Function'lar ve web aynı dosyaları kullanır; testler vitest ile
  çalışır. Yeri ve kuralları: "Depo düzeni".

## Depo düzeni

```
agent-panel/
├── yapi.test.ts                  bu bölümdeki kuralları denetler
└── supabase/                     Ajan Paneli'nin Supabase projesi: npx supabase --workdir agent-panel <komut>
    ├── config.toml               her fonksiyonun verify_jwt kararı açıkça burada
    ├── migrations/               şema (AP-0.3)
    ├── tests/                    RLS ve yetki testleri: tests/calistir.sh <db> [--taklit] (Docker'sız yerel çalışma)
    └── functions/
        ├── _shared/core/         saf çekirdek; web (Vite) ve Deno aynı dosyaları kullanır
        ├── _shared/deno/         yalnız Edge Function'a özgü yardımcılar (ortam değişkeni, supabase-js istemcisi)
        └── <fonksiyon>/index.ts  ince Deno girişi
components/agentPanel/            arayüz: AgentPanelEntry.tsx ana pakette, AgentPanelScreen.tsx ayrı parça (AP-0.6)
utils/agentPanel/                 web tarafı: bağlantı ve istemci (AP-0.5)
```

- **Tek kopya.** Çekirdek, Supabase'in paylaşılan kod için belgelediği `functions/_shared/` altındadır; web onu
  `@/agent-panel/supabase/functions/_shared/core/…` yoluyla içe alır. Kopyalama ya da eşitleme adımı yoktur.
  Fonksiyon klasörü dışından içe alma Supabase'de belgelenmediği için çekirdek `utils/` altına konmadı.
- **Saflık.** Çekirdek yalnız kendi içinden ve `.ts` uzantılı göreli yolla içe alır (Deno uzantı ister); paket içe
  almaz; `Deno`, `process`, `window`, `document`, `localStorage` kullanmaz. Fetch API (`Request`, `Response`) serbesttir.
- **İnce giriş.** Fonksiyon klasöründe yalnız `index.ts` (gerekirse `deno.json`) bulunur; giriş yalnız `../_shared/`,
  `jsr:` ve `npm:` içe alır. Mantık ve testi `_shared/core`tadır.
- **Tür denetimi.** Deno'ya özgü dosyalar (`functions/*/index.ts`, `_shared/deno/`) kök `tsconfig.json`'dan
  dışlanır; CI'daki `edge-fonksiyonlari` işi girişleri ve bütün çekirdeği `deno check --node-modules-dir=none` ile denetler (kökteki `package.json` yüzünden; `npm:` paketleri Deno önbelleğinden çözülür). Deno katı
  (`strict`) denetler, kök `tsconfig` denetlemez: çekirdek ikisinden de geçmelidir. `_shared` doğrudan dosya içermez
  (dışlama kalıbı onu da kapsardı).
- **Web tarafı.** `utils/agentPanel/connection.ts` ana pakettedir ve Supabase istemcisini içe almaz: bağlantıyı
  doğrular, saklar ve alanın görünüp görünmeyeceğini söyler. `client.ts` ayrı Supabase istemcisini kurar; yalnız
  Ajan Paneli alanından (`agentPanel/` klasörleri) içe alınır. İkisi de dağıtım ortamını ve iş bulutunun ayarını
  okumaz (`connection.test.ts` denetler). Ana paketten Ajan Paneli'ne tek kapı
  `components/agentPanel/AgentPanelEntry.tsx`tir; ekran ve ondan içe alınan her şey ayrı parçada kalır
  (`scripts/check-agent-panel-build.mjs` derlemede denetler). Giriş adımları `AgentPanelAuth.tsx`, bölüm sekmeleri
  `AgentPanelShell.tsx`tedir. Arayüz yalnız modern arayüz içindir.
- **Testler** vitest ile, test ettikleri dosyanın yanında (`*.test.ts`).

## Güvenlik

- **Giriş.** Supabase Auth, e-posta + parola. Yeni kayıt kapalıdır; kullanıcı Supabase panosundan oluşturulur. İlk
  girişte TOTP kaydı zorunludur; veri yalnız iki aşamalı doğrulanmış oturumla (`aal2`) okunur. İstemci de `aal2`
  olmadan veri isteği göndermez (`utils/agentPanel/auth.ts`) ve önce `meta` satırıyla şema uyumunu denetler; uyumsuzsa
  başka veri istemez. Oturum bu cihazda, iş bulutunun oturumundan ayrı anahtarla saklanır, çıkış yalnız bu cihazı
  kapatır.
- **Veritabanı kuralları.** Her tabloda `aal2` isteyen kısıtlayıcı (restrictive) bir politika ve izin veren
  politikalar vardır: okuma çalışma alanı üyeliği, yazma sahiplik ister; izleyici (`viewer`) yalnız okur. `anon`
  rolüne hiçbir tabloda ve fonksiyonda yetki yoktur. Politika yardımcıları API'ye açık olmayan `private`
  şemasındadır. Çalışma alanı yalnız ilk girişte açılır; üyelik ve şema sürümü istemciden yazılmaz. Edge Function'lar
  servis anahtarını yalnız kendi ortamında kullanır; tarayıcıya hiçbir gizli değer gitmez.
- **Webhook.** GitHub olayları `X-Hub-Signature-256` ile sabit zamanlı karşılaştırmayla doğrulanır; `X-GitHub-Delivery`
  ile tekilleştirilir.
- **Alma anahtarı.** Telemetri ve hook kaynakları kaynak başına bir anahtar kullanır. Anahtar yalnız kendi kaynağına
  kayıt ekler, hiçbir şey okuyamaz; veritabanında SHA-256 özeti tutulur, bir kez gösterilir, iptal edilebilir ve hız
  sınırına tabidir. Bu sayede bulut ortam değişkeninde durması kabul edilebilir bir risktir.
- **Saklanmayanlar.** Prompt, kod, diff, yorum metni, araç girdisi ve çıktısı saklanmaz. Her bağdaştırıcı bir izinli
  alan listesiyle çalışır; listede olmayan alan inbox'a bile yazılmaz. Yorumlardan yalnız yazar, yazar türü (insan,
  ajan, bot) ve zaman alınır.
- **Saklama süresi.** `inbox`: 30 gün (telemetri 7 gün). `telemetry_events`: 30 gün. Koşu, tüketim, sinyal ve günlük
  özetler kalıcıdır.
- **Yedek.** Ücretsiz planda indirilebilir yedek yoktur; panelden haftalık JSON dışa aktarma yapılır.
- **Açık depo.** İzlenen projelerin adları gibi sözcükler yayın taramasında yalnız SHA-256 özetleriyle aranır
  (`PLANASISTAN_PRIVATE_TERMS_SHA256`, `scripts/private-terms.mjs`; kurulum: `docs/GUVENLIK_VE_KURUM_KURULUMU.md`).
  Liste depo gizli değişkenindedir; depoda ne terim ne özet bulunur.

## Veri modeli

Bütün tablolarda `workspace_id` ve yukarıdaki RLS politikaları bulunur. Pilotta tek kullanıcı vardır; model çok
kullanıcıya açılabilir. Kayıtlar birbirine aynı alan içinden bağlanır (`workspace_id`'li bileşik dış anahtar).

Alış ve ortak tabloları (`inbox`'tan `decisions`'a) yalnız sunucu yazar (Edge Function'lar, `service_role`); istemci
okur ve yazma yetkisi taşımaz. Ham olayları (`inbox`) yalnız sahip görür. İş ve koşu silinmez: kaynaktan kalkan iş
arşivlenir (`archived_at`), ajan silinince iş ve koşuda yalnız ajan bağı boşalır. Bir çıktı birden fazla işe
bağlanabilir (iki işi kapatan PR): her bağ ayrı satırdır, bağsız çıktı da tek satır olarak kaydedilir. Review'lar PR'a
dış kimliğiyle (`sahip/ad#12`) bağlanır.

| Katman | Tablo | Ana alanlar |
|---|---|---|
| Meta | `meta` | `schema_version`, `min_client_schema` (sunucunun çalışabildiği en eski uygulama şeması) |
| Ayar | `workspaces`, `members` | ad; üye, rol (`owner`, `viewer`) |
| | `projects` | `slug`, ad, `profile` (jsonb), `profile_version`, `notes` (projeye özel kabul değerleri burada durur) |
| | `sources` | tür (`github`, `otlp`, `hook`), ayar, `key_hash`, `revoked_at`, son olay, son hata, son eşitleme ve kaldığı yer |
| | `agents` | ad, çalışma ortamı, model, rol, eşleme kuralları, bütçe |
| Alış | `inbox` | kaynak, tür, `dedupe_key` (kaynakta tekil), kırpılmış yük, işlenme zamanı, deneme sayısı, hata |
| Ortak | `work_items` | `key`, başlık, `state`, `source_state`, öncelik, kilometre taşı, sahip ajan, etiketler, üst iş, adres |
| | `work_item_sources` | işin her kaynağı (GitHub issue'su, dosya): son söylediği başlık ve durum, son görülme, kalkma zamanı |
| | `work_item_events` | durum değişimi, etiket, atama, arşiv; önceki ve yeni değer, yapan, yapan türü |
| | `runs` | ajan, çalışma ortamı, `session_ref`, tetikleyici, `state`, bayraklar, iş, başlangıç, bitiş, son sinyal, model |
| | `attempts` | iş, koşu, sıra, tür (`implement`, `ci_fix`, `review_fix`, `retry`), sonuç |
| | `artifacts` | tür (dal, commit, PR, kontrol, oturum bağlantısı, belge), dış kimlik, başlık, adres, sha, durum, yazar, dal, aday iş kimlikleri, ilişkili kayıtlar, bağ güveni |
| | `reviews` | PR, inceleyen, inceleyen türü, yazardan bağımsız mı, karar, zaman |
| | `decisions` | `key`, başlık, durum, isteyen, istenme zamanı, son tarih, karar veren, karar zamanı |
| Tüketim | `usage` | koşu × model: girdi, çıktı, önbellek okuma ve yazma tokeni, tutar, aktif süre |
| | `telemetry_events` | koşu, zaman, ad, izinli öznitelikler (güne göre bölümlü) |
| Türetilen | `signals` | tür, önem, konu, açılış, son görülme, kapanış, kanıt, "gördüm" zamanı |
| | `daily_rollups` | proje × ajan × gün metrikleri |

Geçiş tabloları `_shared/core/states.ts`tedir; aşağısı özetidir.

**İş öğesi durumları:** `backlog → ready → claimed → in_progress → in_review ⇄ changes_requested → accepted → done`;
her etkin durumdan `blocked` ve `canceled`. `accepted` = profildeki "bitti" kuralı karşılandı (ör. merge + CI yeşil).
Engel kalkınca iş kaldığı yere döner, `accepted` ya da `done`a atlayamaz. `done` ve `canceled` yeniden açılabilir
(`backlog`, `ready`, `in_progress`). Kaynağın kendi durumu `source_state`te ayrıca tutulur.

**Gözlemde geçiş sınıfları:** `same`, `flow` (izinli), `reopen` (yeniden açılış), `invalid`. Kaynağın söylediği durum
her zaman kaydedilir; `invalid` geçiş reddedilmez, sinyal adayıdır (ör. `ready → done` kanıtsız bitti). Katı denetim
(`can`) yalnız panelin kendi yazacağı geçişler içindir (M5).

**Koşu durumları:** `queued → working ⇄ blocked{approval | input | auth | plan | budget} → awaiting_followup`;
bitiş durumları `succeeded`, `failed`, `canceled`, `expired`, `rejected`. `blocked` koşunun nedeni zorunludur, başka
durumda neden olmaz. Biten koşu yeniden açılmaz: bitmiş koşudan sonra gelen olay yeni bir koşu ya da deneme başlatır;
yeniden deneme, CI düzeltmesi ve review dönüşü yeni bir `attempt`tır. `stale` ve `retrying` durum değil, bayraktır ve
bitmiş koşuda düşer.

## Proje profili

Profil, `projects.profile` alanında JSON olarak durur ve çekirdekteki doğrulayıcıyla denetlenir
(`_shared/core/profil.ts`, `profilDogrula`). Depoda yalnız şeması ve sentetik bir örneği bulunur
(`_shared/core/fixtures/ornek-profil.json`; aşağıdaki örnekle aynı olduğunu test denetler).

| Alan | Ne tanımlar | Kural |
|---|---|---|
| `repos` | İzlenen depolar | Zorunlu; `sahip/ad`, en çok 20, tekrarsız |
| `workItemKey` | İş kimliği desenleri (`patterns`) ve aranacağı yerler (`in`: `branch`, `pr_title`, `pr_body`, `commit`) | Desen kimliği yakalayan bir grup içerir |
| `states` | Etiket öneki (`labelPrefix`) → ortak durum eşlemesi (`map`) | Eşleme değerleri ortak iş durumlarıdır |
| `boards` | Markdown pano dosyaları: `path`, `format` (`table` ya da `checklist`), `columns` (`key`, `title`, `state`), `stateMap` | `columns` yalnız tabloda; `columns.state` ile `stateMap` birlikte. Onay kutulu listede işaretli satır `done`, işaretsiz `ready` |
| `catalogs` | JSON kataloglar: `path`, öğe yolu (`items`), alan eşlemesi (`fields`: `key`, `title`, `state`), `stateMap` | Yollar nokta ile, dizi öğeleri `[*]` ile (yalnız `items`) |
| `decisions` | Kararların okunacağı etiketler (`labels`) ya da dosyalar (`paths`) | En az biri |
| `agentRules` | Dal öneki, trailer adı ya da bot hesabı → çalışma ortamı (`runtime`) | En az bir eşleyici; `runtime` katalogdan |
| `sessionLinks` | Commit trailer adları (`trailers`) ve PR gövdesindeki oturum bağlantısı desenleri (`prBodyPatterns`) | Desen bağlantıyı yakalayan bir grup içerir |
| `doneRule` | "Bitti" kuralı: `merged` ya da `merged_and_ci_green` | |
| `signals` | Sinyallerin projeye özel ayarı: `enabled`, eşikli sinyallerde `threshold` | Eşik sıfırdan büyük |

Bütün alanlar `repos` dışında isteğe bağlıdır. Bilinmeyen alan hatadır (yazım yanlışı sessizce yok sayılmaz). Dosya
yolları depo köküne göre görelidir (`.md`, katalogda `.json`); birden fazla depo izlenirken her dosyanın `repo`'su
yazılır. Desenler Unicode kipinde derlenerek denetlenir, en çok 200 karakterdir ve boş metinle eşleşemez. Hatalar
alan yoluyla döner (`boards[0].stateMap.Bitti`); profil düzenleyici onları satırında gösterir.

Sentetik örnek:

```json
{
  "repos": ["ornek-kurum/ornek-uygulama"],
  "workItemKey": { "patterns": ["#(\\d+)", "\\b(GRV-\\d+)\\b"], "in": ["branch", "pr_title", "commit"] },
  "states": { "labelPrefix": "durum:", "map": { "hazir": "ready", "yapiliyor": "in_progress", "incelemede": "in_review" } },
  "boards": [{ "path": "docs/PANO.md", "format": "table", "columns": { "key": "Kimlik", "title": "İş", "state": "Durum" },
               "stateMap": { "Yapılacak": "ready", "Sürüyor": "in_progress", "Bitti": "done" } }],
  "agentRules": [{ "branchPrefix": "claude/", "runtime": "claude_code" }, { "branchPrefix": "codex/", "runtime": "codex" }],
  "sessionLinks": { "trailers": ["Claude-Session"] },
  "doneRule": "merged_and_ci_green"
}
```

## Bağdaştırıcılar

Her bağdaştırıcı saf bir fonksiyondur: `normalize(ham olay, profil, bağlam) → ortak kayıtlar`. Aynı girdi her zaman
aynı çıktıyı verir; bu yüzden altın çıktılarla test edilir ve inbox'tan yeniden işlenebilir.

| Bağdaştırıcı | Kaynak | Ürettiği |
|---|---|---|
| `github` | issue, etiket, PR, review, push (trailer'lar dahil), check, workflow | iş, olay, çıktı, review, karar |
| `markdown` | Profilde tanımlı pano dosyası (değiştiği push'ta okunur) | iş, durum, uyarı |
| `json-catalog` | Profilde tanımlı JSON katalog (değiştiği push'ta okunur) | iş, durum, uyarı |
| `otel-claude-code`, `otel-codex`, `otel-genai` | OTLP/HTTP JSON log ve metrikleri | koşu, tüketim, telemetri olayı |
| `hook-claude-code`, `notify-codex` | Hook ve bildirim yükleri (isteğe bağlı) | koşu durumu |

**Pano dosyaları.** `markdown`, profildeki sütunları taşıyan her tabloyu okur; öteki tablolar, kod blokları ve
yorumlar sayılmaz. Hücre metni biçimlendirmeden arındırılır; durum önce harfi harfine, sonra büyük-küçük harf ayrımı
olmadan eşlenir, eşlemede olmayan durum boş kalır ve uyarı olur. `^^` hücresi üst hücreyle birleşiktir. HTML tablo
okunmaz. Onay kutulu listede her kutu, iç içe olanlar dahil, ayrı iştir.

Satır kimliği kimlik sütunudur (`#12` issue ile aynı iştir). Kimlik sütunu yoksa ve listelerde başlıktaki ilk iş
kimliğidir; o kimlik dosyada birden fazla satırda geçiyorsa ya da hiç yoksa başlığın özetidir (`satir:…`), bu yüzden
başlığı değişen kimliksiz satır yeni iş sayılır.

Dosyadan kalkan satırın işi silinmez, arşivlenir. Dosya yoksa, beklenen tablo ya da liste bulunamadıysa ya da 2.000 iş
sınırı aşıldıysa hiçbir iş arşivlenmez: sütun adı değişen pano bütün işleri arşive göndermez.

**JSON kataloglar.** `json-catalog`, `items` yolundaki dizilerin öğelerini okur; sondaki `[*]` isteğe bağlıdır. Alan
değeri metin, sayı ya da doğru/yanlış olabilir; durum eşlemesi panolarla aynıdır. Kimliği ya da başlığı olmayan öğe
uyarıyla atlanır. Bir üst öğede dizi hiç yazılmamışsa o öğe boş sayılır. Arşivleme kuralı da aynıdır: dosya geçerli
JSON değilse, öğe dizisi bulunamadıysa, dizi yerine başka değer varsa ya da hiçbir öğede kimlik yoksa hiçbir iş
arşivlenmez.

**Yazma.** Bir inbox kaydının bütün gözlemleri veritabanındaki `apply_observations` fonksiyonuyla tek işlemde yazılır;
fonksiyonu yalnız sunucu çalıştırır. Olaylar sırasız ve tekrar gelebilir: eski gözlem yeniyi ezmez, işlenmiş kayıt
yeniden yazılmaz. Bir kaydın hatası ötekileri durdurmaz; kayıt artan aralıkla (1, 4, 16, 64 dakika) beş kez denenir,
hata inbox'ta kalır.

**Eşitleme.** Webhook'tan gelen olayları işleyen ve kaçanları tamamlayan tek fonksiyon `github-sync`'tir. pg_cron dakikada
bir bakar; bekleyen kayıt ya da eşitleme varsa fonksiyonu pg_net ile uyandırır. Aynı anda tek işleyici çalışır; süresi
yetmezse kalanı sonraki çağrı sürdürür.

- Yeni kaynakta son 90 gün (kaynağın `historyDays` ayarı), sonra her gece (00.15 UTC) son eşitlemeden bir gün öncesinden
  bu yana değişenler okunur: issue'lar, PR'lar (commit, review ve kontrolleriyle), varsayılan dalın commit'leri, pano ve
  kataloglar. PR'a bağlı olmayan dallar, yorumlar ve etiket olayları yalnız webhook'tan gelir.
- Okunan kayıt webhook biçiminde (`<olay>.sync`) inbox'a yazılır ve aynı yoldan işlenir. Değişmemiş kayıt ikinci kez
  yazılmaz.
- GitHub istek sınırı dolarsa açılacağı ana dek beklenir. Erişilemeyen depo ötekileri durdurmaz, sorun kaynağın
  `sync_error` alanına yazılır ve sonraki gece aynı aralık yeniden okunur.
- GitHub'a uygulamanın kurulum tokeniyle gidilir: bir saatlik, yalnız o depoya ve salt okur; hiçbir yere yazılmaz.
- Fonksiyonun çağrı anahtarını veritabanı üretir; kimse girmez, kopyalamaz ve okuyamaz.

**Profil değişince.** Projenin inbox'taki olayları yeni profille yeniden işlenir ve geçmiş baştan eşitlenir. Aday iş
kimlikleri ve bağlar yenilenir, aynı iş olayı ikinci kez yazılmaz, profilden çıkan dosyanın işleri arşiv kuralına girer.
Geçmişteki durum değişimleri ve önceden bulunan oturum bağlantıları silinmez.

**Aynı iş, birden fazla kaynak.** Bir iş hem issue hem pano satırı olabilir; her kaynağın son söylediği
`work_item_sources`'ta ayrı durur. İşin durumu ve başlığı **son değişen** kaynağınkidir: değişmeyen pano, kapanan
issue'yu geri açmaz. Sonradan katılan kaynak durumu ezmez. Etiket ve kilometre taşı yalnız GitHub'dan gelir. İş, hiçbir
kaynağı kalmayınca arşivlenir; pano satırı silinen issue arşivlenmez.

**Kayıtları bağlama.** İş kimliği dal adından, PR başlığından ya da commit mesajından; oturum commit trailer'ından,
PR gövdesindeki bağlantıdan ya da telemetrideki oturum kimliğinden bulunur. Her bağın güveni saklanır, tahmin bağları
ekranda işaretlenir:

| Güven | Bağ |
|---|---|
| `kesin` | Kimlik birebir: oturum → koşu, issue'ya yazılmış oturum bağlantısı → iş |
| `desen` | Dal, commit ve PR'ın metnindeki kimlik, profildeki desenle |
| `tahmin` | Kendi kimliği olmayan dal ve commit, aynı dalın PR'ının işine; kimliği olmayan PR, aynı dalın commit'lerinin işine. PR kapandıktan sonraki commit sayılmaz; tahminden yeni tahmin üretilmez |

- Kontrol ve oturum bağlantısı, ait olduğu PR'ın ya da commit'in işine aynı güvenle bağlanır.
- İki desen aynı metin parçasını yakalarsa profilde önce yazılan geçerlidir. Yalnız rakam yakalayan desen issue
  numarasıdır. Dal adında harf büyüklüğü sayılmaz (`claude/grv-7`).
- İşi henüz panelde olmayan kimlik çıktıda aday olarak durur; iş gelince bağ kendiliğinden kurulur.
- Oturum bağlantısı bir koşu açar (`awaiting_followup`; canlı olup olmadığını telemetri söyler). Koşu, oturum tek bir
  işe bağlıysa o işe; çalışma ortamında tek etkin ajan varsa o ajana bağlanır. Birden fazlaysa boş kalır.

## Çalışma ortamı kataloğu

| Çalışma ortamı | Gözlem kanalları | Oturum kimliği | İş verme (M5) |
|---|---|---|---|
| `claude_code` (yerel, bulut, rutin) | GitHub, OTel, hook | `Claude-Session` trailer'ı, PR bağlantısı, OTel `session.id` | rutin başlatma, `claude -p`, Managed Agents |
| `codex` (CLI) | GitHub, OTel, notify | OTel oturum kimliği | `codex exec`, app-server |
| `codex_cloud` | GitHub | PR gövdesindeki görev bağlantısı | `@codex` |
| `copilot`, `cursor`, `gemini`, `jules`, `antigravity`, `managed_agents` | Katalogda tanımlı, bağdaştırıcısı M7'de | | |
| `unknown` | GitHub | — | — |

Katalog kaydı şunları tutar: görünen ad, bot hesapları, dal önekleri, oturum bağlantısı desenleri, desteklenen gözlem
ve iş verme kanalları.

## Sinyaller

Sinyaller LLM'siz kurallardır ve zamanlanmış olarak çalışır. Her kural kanıt kaydıyla döner. Eşikler varsayılan
değerlidir; profilde değiştirilebilir.

| Sinyal | Kural |
|---|---|
| `duplicate_run` | Aynı işte birden fazla canlı koşu ya da açık PR |
| `done_without_evidence` | Merge ve yeşil CI yokken kapanış ya da panoda bitti |
| `self_review` | Onay veren, yazarla aynı ajan ya da aynı çalışma ortamı |
| `ci_repeat_fail` | Aynı kontrol aynı PR'da 2+ kez kırıldı |
| `stale_run` | `working` koşuda N dakikadır sinyal yok |
| `idle_routine` | Zamanlanmış koşu çıktı üretmeden bitti |
| `decision_age` | Bekleyen karar N günden eski |
| `trace_gap` | PR'da iş kimliği ya da oturum bağlantısı yok |
| `compaction_storm` | Bir koşuda N'den fazla bağlam sıkıştırma |
| `budget` | Koşu ya da gün maliyeti eşiği aştı |
| `file_conflict` | İki açık PR aynı dosyaya dokunuyor |
| `source_mismatch` | Pano dosyası ile GitHub farklı durum gösteriyor |

## Ekranlar

1. **Giriş:** e-posta + parola; ilk girişte TOTP kaydı.
2. **Genel bakış:** proje kartları — canlı koşular, bekleyen kararlar, açık sinyaller, bugünkü maliyet, izlenebilirlik
   kapsamı.
3. **Pano:** ortak durum sütunları; kaynağın kendi durumu küçük etiketle.
4. **İş ayrıntısı:** zincir zaman çizelgesi (durum değişimleri, koşular, commit'ler, PR, CI, review, merge), maliyet,
   sinyaller.
5. **Koşular:** canlı ve geçmiş koşular; durum, son sinyalden beri süre, token, önbellek isabeti, sıkıştırma sayısı.
6. **Ajanlar:** tamamlanan iş başına maliyet, yeniden çalışma oranı, review reddi, çevrim süresi.
7. **Sinyaller:** önem, kanıt, "gördüm" işareti.
8. **Kararlar:** yaşına göre sıralı bekleyen kararlar.
9. **İzlenebilirlik:** zincirin her halkası için kapsam ve boşluk listesi.
10. **Kaynaklar ve ayarlar:** bütün ayarlar burada — projeler ve profil düzenleyici, kaynaklar ve sağlıkları, alma
    anahtarları, ajanlar, saklama süreleri, dışa aktarma. Başka ekran ayar alanı taşımaz.

İş kimliği bir düğmedir ve iş ayrıntısını açar; GitHub'a giden bağlantı ayrıntı ekranındadır.

## PlanAsistan ile bağlar (M4)

- **Takvim:** rutin zamanları ve karar son tarihleri, yalnız alan açıkken.
- **Asistan:** Ajan Paneli verisine salt okunur araçlar, yalnız alan açıkken ve kişisel bir sağlayıcı seçiliyken;
  kurumsal AI proxy'si üzerinden bu veri gönderilmez.
- **Haftalık:** iş raporuna karışmayan ayrı bir haftalık özet.

## Token hedefleri

Pilot dönemi başlangıç değerlerini ölçer: oturum başına başlangıç bağlamı, görev başına token ve maliyet, önbellek
isabet oranı. M4 hedefleri:

| Kalem | Hedef |
|---|---|
| Görev başına bağlam | Görev paketi en fazla ~1K token |
| Ajanın gördüğü araç tanımları | Toplam en fazla ~2K token (karşılaştırma: yaygın proje yönetimi MCP sunucuları 17K–30K) |
| Kayıt tutma (pano, durum, rapor) | Kod üretir; ajan yalnız tek satır durum yazar |
