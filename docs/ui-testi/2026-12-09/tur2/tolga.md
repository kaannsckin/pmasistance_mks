# Tolga (ui-kirici) · Tur 2 (çapraz saldırı) · 2026-12-09

Kod: main @ 26d7b1c · port 4183 · Chromium (playwright-core), varsayılan tarayıcı (arayüz dili İngilizce, `navigator.language` tr-TR) · 1440×900 (aksi yazılmadıkça) · sistem teması açık · görünüm ve renk teması varsayılan · veri pilot (aksi yazılmadıkça).
Betikler: `tolga/betik/t2-01` … `t2-14` (14 çalıştırma, 3'ü betik hatasıyla yarıda kaldı, ardından düzeltilip yeniden çalıştırıldı ya da çıktısı kullanıldı). Çıktı günlüğü: `tolga/betik/tur2-cikti.log`. Konsol: `tolga/konsol/t2-*.json` (bütün koşularda `pageerror` / `console.error` yok). Ekran görüntüleri `tolga/ekran/t2-*.png`; hepsi açılıp bakıldı.
Ortam notu: `cdn-icons-png.flaticon.com` yüklenemiyor (sekme simgesi), bulgu değil. Tarih alanları `mm/dd/yyyy` gösteriyor (tarayıcı arayüz dili), bulgu değil.

## Doğrulama

| Bulgu | Karar | Gerekçe / kanıt |
|---|---|---|
| UI-AKS-01 (K2) | doğrulandı | Ahmet: Portföy'de PUSULA ve NEHİR "Yolunda", üst kart "Dikkat isteyen proje 2 · 1 proje kritik". Yönetim'de "Portföy sağlığı 34 · 4 sorunlu proje", "Sorunlu 4 · İzlemede 0 · Sağlıklı 0"; PUSULA 36 ve NEHİR 38 "Dikkat isteyen projeler" listesinde. Özet cümle "1 kritik, 1 riskli, 3 yolunda" diyor. `ekran/t2-01-ahmet-giris.png`, `ekran/t2-01-ahmet-yonetim.png`, `betik/t2-01-portfoy-rol.mjs` |
| UI-AKS-02 (K2) | doğrulandı | Modern formda Sprint varsayılanı "Sprint 1" (seçenekler Havuz, Sprint 1…16); depoda `version: 1`. Klasikte de "Sprint: 1". **Ağırlaştırıcı (Cem'in devir 2 sorusu):** Proje takvimindeki "Takvim dışı / gecikmiş · havuzda · efor yok · geçmiş sprintte kalan" sayacı görev eklenir eklenmez `0 · 1 · 8` → `0 · 1 · 9` oluyor. Yeni açılmış, Aralık terminli iş "geçmiş sprintte kaldı" sayılıyor. Zaman çizelgesinde Sprint 1 "1 Oca – 21 Oca". `ekran/t2-02-takvim-disi-sonra.png`, `ekran/t2-04-zaman-cizelgesi.png`, `ekran/t2-03-klasik-form.png` |
| UI-AKS-03 (K2) | doğrulandı | "RC planı" sekmesi ancak sprintler RC1… diye adlandırılınca çıkıyor. "Sprint 13 işlemleri › Yeniden adlandır" menü öğesi 900 px yüksekliğindeki pencerede `{y: 910,25, h: 44}`, yani pencerenin dışında. Fareyle görülemiyor, betik ancak `evaluate(click)` ile basabildi. `betik/t2-05-sprint-ad.mjs` (günlük: "menü öğesi kutusu") |
| UI-AKS-04 (K3) | doğrulandı | Sprint 13 → RC1, Sprint 14 → RC2: başlık "RC planı · RC1 haftası", sütunlar "RC1 · bu hafta / RC2 / Final test", düğme pasif ve altında "Bitirilecek hafta yok: takvim son haftada." yazıyor. `ekran/t2-05-aks04-rc-plani.png` |
| UI-AKS-05 (K3) | doğrulandı | Sprint 12–14 → RC1–RC3, "Haftayı bitir · RC1": sarı filtre uyarısı, kırmızı "Jira'dan okunamadı: Jira bağlantısı yapılandırılmadı.", "Raporu çıkar" pasif, alt satırda "Kararlar Jira'dan önerildi; gerekirse düzeltin." Düğmeye çift tıklayınca tek pencere açılıyor (dayandı). `ekran/t2-05-haftayi-bitir-cift.png` |
| UI-AKS-06 (K3) | doğrulandı | "Jira'dan güncelle"ye 60 ms arayla 3 kez basıldı. Tek hata satırı çıkıyor ("Güncellenemedi: Jira bağlantısı bu sunucuda yapılandırılmamış."), sonra düğmeler yer değiştiriyor: "Jira'ya gönder" (908,316) → (318,395), "Jira'dan geçmiş" (726,316) → (1122,329). Eski yere tıklayan kullanıcı boşluğa basıyor. "Jira'dan geçmiş" ve "Jira'ya gönder" bağlantı yokken açık. Basınca panel açılıyor ve PY'ye `JIRA_BASE_URL ve JIRA_TOKEN ya da JIRA_EMAIL + JIRA_API_TOKEN` gösteriyor. `ekran/t2-04-jira-guncelle-3.png`, `ekran/t2-04-jirayagonder.png`, `ekran/t2-04-jiradangecmis.png` |
| UI-AKS-07 (K3) | doğrulandı | "Onaya gönder" sonrası ekran "Yaklaşan 0 · Bu süzgeçte görüşme yok". Kayıt "Onay bekleyen 1 / Geçmiş 1" sekmesinde. Ayrıntıda yalnız "İptal et" ve "Düzenle" var. Düğmeye çift tık tek kayıt bırakıyor (dayandı). `ekran/t2-06-gonder-cift.png` |
| UI-AKS-08 (K3) | doğrulandı | Burak: "Dikkat isteyen proje 0 · Kritik proje yok". Hemen altında "KALKAN Siber İzleme kritik durumda" ve ATLAS satırları. ATLAS satırı Elif'in projesini açıyor. Devir 5'in yanıtı: Burak orada salt okur, yalnız görev ayrıntısında "Yorum yaz" açık. Riskler / Ekip sekmelerinde yazma düğmesi yok. `ekran/t2-01-burak-giris.png`, `ekran/t2-11-burak-atlas-gorev.png` |
| UI-AKS-09 (K3) | doğrulandı | Pilotta kaydırma alanı 535 px, içerik 568 / 639 / 731 px (Burak / Selin / Ahmet). Burak'ta NEHİR y=679, alan 690'da bitiyor. **Aşırı veri, 1440×800:** kaydırma alanı 590'da bitiyor, "Projeler" başlığı y=598. Bölüm hiç görünmüyor ve kaydırılabileceğine dair iz yok (Deniz T-3). K3 olarak kalsın, ama küçük ekranda başlığın tümden kaybolması önem tartışmasında dikkate alınsın. `ekran/t2-01-burak-giris.png`, `ekran/t2-14-asiri-kenar-burak-800.png` |
| UI-AKS-10 (K3) | doğrulandı | Klasik "Yeni Görev"de tarih alanı 0, etiketlerde Termin yok. Kaydedilen görevde `dueDate: ""`, `version: 1`. Kartlarda "MEDİUM / HİGH / LOW", pencere başlıksız, üstü sabit çubuğun altında. `ekran/t2-03-klasik-form.png` |
| UI-AKS-11 (K3) | doğrulandı | "Görevi ekle"den 150 ms sonra pencere kapalı, `role=status/alert/aria-live` metni 0. Bildirim yok. Kullanıcı yeniden basarsa ikinci görev oluşmuyor (tık+Enter, 40 ms aralıkla iki tık: 1 görev). `betik/t2-02-gorev-hoyrat.mjs`, `ekran/t2-02-iki-tik-sonrasi.png` |
| UI-AKS-12 (K3) | doğrulandı | Modern: PUSULA › Liste'de yenileyince Portföy açılıyor. Klasik: proje çubuğunda PUSULA seçili, ekran "Proje Portföyü". Ayrıca tarayıcının Geri tuşu uygulamadan çıkıyor (yeni bulgu UI-KRC-14). `ekran/t2-03-klasik-yenile.png`, `betik/tur2-cikti.log` ("yenileme sonrası ekran") |
| UI-AKS-13 (K2) | doğrulandı | Pano tablosu: Sprint 13 "21 Ağu – 14 Eki · 56 gün geçti · Gecikti", Sprint 14 "15 Eyl – 28 Eki · Gecikti". Zaman çizelgesi: Sprint 13 "Şimdi · 17 Kas – 7 Ara", Sprint 14 "14 Ara – 1 Oca". Proje takvimi: "H1 · Sprint 14 · 14 Ara – 1 Oca … Bugün 9 Ara". `ekran/t2-04-zaman-cizelgesi.png`, `betik/tur2-cikti.log` ("pano sprint") |
| UI-AKS-14 (K3) | doğrulandı | Ahmet Portföy: "Aktif projeler 4 · 1 proje beklemede", YILDIZ "0 görev · %0 · Yolunda". Yönetim: "4 · 1 teklif · 0 beklemede". `ekran/t2-01-ahmet-giris.png`, `ekran/t2-01-ahmet-yonetim.png` |

Sayım: 14 doğrulandı · 0 reddedildi · 0 üretilemedi · önem değişikliği önerisi yok (UI-AKS-09 için not var). UI-AKS-15 (K4) atlandı.

### Tur 1'de kalan iki boşluk

- **UI-KRC-05 (tahsis "0,5" → 5):** Temiz yeniden üretildi, **2/2**. Her seferinde taze oturum açıldı, tek hücre değiştirildi: tur 1'de Cem Bulut › Mar'a klavyeyle `0,5` yazıldı, tur 2'de Eyl'e `0,5` yapıştırıldı (`insertText`). İkisinde de kutu "05" gösteriyor, depo **5** yazıyor, yenilemeden sonra da 5 kalıyor. Hücre yalnız kırmızıya boyanıyor, `role=alert` yok, konsol temiz. Alan `type=number min=0 max=1.5 step=0.05`. Kanıt: `ekran/t2-10-krc05-tur1.png` (Mar "05", yıllık 13,64), `ekran/t2-10-krc05-tur2.png`, `betik/t2-10-krc05-temiz.mjs`. Önem K1 olarak kalır, doğrulama durumu "aday" → iki bağımsız üretim (Tur 1 + Tur 2).
- **UI-KRC-09 (rapor taslağı yenilemede kayboluyor):** İkinci ve üçüncü kez üretildi (**t2-07, t2-08: 2/2**). Haftalık rapor › PUSULA › Madde ekle › metin yazıldığında sağ üstte "Kaydedilmedi" görünüyor. Yenilemede diyalog yok, depoda ve ekranda madde yok. Kanıt: `ekran/t2-07-yazildi.png`, `ekran/t2-07-yenileme-sonrasi.png`. Aynı taslak kenar çubuğuyla başka ekrana geçince de kayboluyor (yeni bulgu UI-KRC-12, daha olası yol).

### Devir notlarının yanıtları

- **Cem 1 (Görevi ekle iki kez):** dayandı. Çift tık, tık+Enter, 40 ms aralıkla iki tık her biri 1 görev bıraktı. Klasik "Kaydet"e çift tık da 1 görev.
- **Cem 2 (Sprint 1 varsayılanı):** Proje takvimi "geçmiş sprintte kalan" sayacı +1 artıyor (bkz. UI-AKS-02 satırı).
- **Cem 3 (sprint adı):** Boş ad girilip alan terk edilince sprint varsayılan adına dönüyor (dayandı). Ters ve yinelenen RC adları uyarısız kabul ediliyor (yeni bulgu UI-KRC-15).
- **Cem 4 (görüşme):** "Onaya gönder"e çift tık 1 kayıt bıraktı (dayandı). Geçmiş tarihli görüşme "Düzenle" ile 20 Ara'ya alınınca "Yaklaşan"a geçiyor, durum `pending` kalıyor (dayandı). "İptal et" onay soruyor, çift tıkta iki kez soruyor (K4).
- **Cem 5 (rol):** Modern arayüzde başka PY'nin projesi salt okunur (yorum hariç). Klasik portföyde PY kendi projesini "Proje Yön." seçicisiyle onaysız devrediyor ve projeye erişimini kaybediyor (yeni bulgu UI-KRC-13).
- **Cem 6 (Jira düğmeleri):** Art arda basmak zararsız, tek hata satırı çıkıyor. Düğmeler yer değiştiriyor (bkz. UI-AKS-06).
- **Deniz T-1:** Klasik arayüzde belge genişliği 1366×768'de 1667 px, 1536×864'te 1624 px, aşırı veride 1440'ta 1704 px. 1920'de taşma yok. `ekran/t2-14-klasik-1366.png`
- **Deniz T-2:** Klasik tahsis tablosunda görünür alandaki iki silme düğmesinin merkezinde (1391,838) ve (1391,879) `elementFromPoint` "AI Asistanı aç" yüzen düğmesini veriyor. Oraya tıklayan asistanı açar. Satırlar kaydırınca açılıyor. Sayfanın en son satırı denenmedi. `ekran/t2-13-klasik-tahsis.png` → Deniz/Ece (K4–K3 arası)
- **Deniz T-3:** bkz. UI-AKS-09 satırı. **Deniz T-4:** denenmedi (bütçe).
- **Ece 1 (üst üste kalıcı pencereler):** üretilemedi. Uygulama Ayarları Esc ile kapanmadı (Ece'nin UI-ERS-02'si yeniden görüldü). Arkadaki örtü proje "Diğer" düğmesine tıklamayı engelledi (2,5 s zaman aşımı), fareyle ikinci pencere açılamadı. `betik/t2-13-devir.mjs`
- **Ece 2:** ayrıca denenmedi. t2-07 ve t2-08'de rehber kapatıldıktan sonra rapor ekranından kenar çubuğuna tıklanabildi (UI-KRC-12'nin yolu).

### Dayanan saldırılar (bu tur)

Görev formu: çift tık, tık+Enter, 40 ms aralıkla iki tık; klasik Kaydet çift tık, 3×Enter · Haftayı bitir çift tık · Görüşme "Onaya gönder" çift tık, geçmiş → ileri tarih · Beklenti "Yönetime ilet" çift tık, tık+2×Enter (her biri 1 kayıt), yalnız boşluktan oluşan metin reddediliyor · Jira'dan güncelle ×3 · boş sprint adı · Selin'in "İade et" ve "Onayla"ya 40 ms arayla basması (aşama `bs_review` kaldı, tutarlı) · Selin'in düzelttiği metin "Kaydet" ile kaydediliyor · bütün koşularda konsol temiz.

## Yeni bulgular

### UI-KRC-12 · Yazılmakta olan haftalık rapor, kenar çubuğundan başka ekrana geçince uyarısız kayboluyor
- Önem: K2
- Ekran: Haftalık rapor › proje raporu (Bu hafta gelişmeler) → kenar çubuğu          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Haftalık rapor › PUSULA. 2. "Madde ekle" › "Müşteriye yapılan teslimatlar" › bir cümle yaz. Sağ üstte "Kaydedilmedi" görünüyor. 3. Kenar çubuğunda "Portföy"e (ya da "Görüşmeler"e) tıkla. 4. Haftalık rapor › PUSULA'ya dön.
- Beklenen: Aynı ekranın kendi "‹ Haftalık raporlar" bağlantısı gibi "Kaydedilmemiş değişiklikler var. Çıkılsın mı?" diye sormalı ya da taslağı tutmalı.
- Gözlenen (insan dili): Hiçbir şey sorulmuyor, ekran hemen Portföy'e geçiyor. Geri dönünce madde yok, depoda da yok. Uygulama aynı ekranda bir çıkışı koruyor, ötekini korumuyor. Kullanıcı korunduğunu sanıyor. Kenar çubuğu her zaman görünür ve en sık kullanılan geçiş yolu, yenilemeden (UI-KRC-09) çok daha olası. 2/2 (Portföy, Görüşmeler). Konsol temiz.
- Kanıt: `ekran/t2-07-yazildi.png` (Kaydedilmedi rozeti), `ekran/t2-07-kenar-cubugu.png` (geçişten sonra Portföy, diyalog yok), `betik/tur2-cikti.log` ("A2 kenar çubuğu … yeni diyalog []", "A2 dönüşte madde 0")
- Olası kök neden: `components/modern/weekly/ReportEditor.tsx:510`: kirli durum yalnız editörün kendi geri bağlantısında (`window.confirm`) denetleniyor. Kenar çubuğu gezinmesi editörü sormadan söküyor. Ekranlar arası ortak bir "kaydedilmemiş değişiklik" koruması (ve `beforeunload`) yok.
- Kapsam: tek ekran (aynı durum açık görev, görüşme ve beklenti formları için de geçerli, bkz. UI-KRC-14)
- Doğrulama: aday
- Devir: Cem → kullanıcı bu farkı nasıl yaşıyor ("Kaydet"e basmadan çıkma alışkanlığı)

### UI-KRC-13 · Klasik portföyde PY, "Proje Yön." seçicisine tek dokunuşla kendi projesini devrediyor; onay yok, proje anında kayboluyor, geri alamıyor
- Önem: K2
- Ekran: Proje Portföyü › proje kartı › "Proje Yön." açılır listesi          Arayüz: klasik
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Klasik arayüzde Burak olarak aç (PUSULA ve NEHİR kartları). 2. PUSULA kartında "Proje Yön." listesinden "Elif Yılmaz"ı seç (ya da NEHİR'de "Sahip atanmadı"). 3. Yenile.
- Beklenen: PY'nin kendi projesinin sahipliğini bırakması ya onun yetkisi dışında olmalı (modern arayüzde bu seçici yok) ya da "Bu projeye erişiminizi kaybedeceksiniz" diye onay istemeli ve geri alma sunmalı.
- Gözlenen (insan dili): Seçim değiştiği anda kart portföyden kayboluyor ("Proje 2" → "1"). Onay ve bildirim yok, yenileyince de yok. Burak projesine bir daha ulaşamıyor, geri almak için müdüre gitmesi gerekiyor. Kaydırırken açılır listeye yanlışlıkla tekerlek ya da klavyeyle değer seçmek yeterli. Aynı kartta PY'ye "Projeyi sil" çöp kutusu da görünüyor (onay soruyor). 2/2 (PUSULA → Elif Yılmaz, NEHİR → Sahip atanmadı). Konsol temiz.
- Kanıt: `ekran/t2-11-klasik-py-degisti.png` (yalnız NEHİR kaldı), `ekran/t2-13-klasik-sahipsiz.png` (yalnız PUSULA kaldı), `betik/tur2-cikti.log` ("değişti true … sonra kartlar", "d yenileme sonrası")
- Olası kök neden: `components/PortfolioView.tsx:143-147`: `onChange={(e) => onSetOwner(…)}` doğrudan uygulanıyor. Yetki `utils/rbac.ts:155-156` (`canAssignProjectOwner` = `project.assignOwner` **ya da** `canEditProjectContent`), yani içerik düzenleyebilen PY sahipliği de verebiliyor. `App.tsx:892-895` (`handleSetProjectOwner`) onay ya da geri alma sunmuyor.
- Kapsam: tek ekran (klasik portföy)
- Doğrulama: aday
- Devir: Cem → PY'nin bu yetkisi olmalı mı (rol tasarımı); Ece → açılır listenin klavye/tekerlekle istemeden değişmesi

### UI-KRC-14 · Yarım kalan formlar Esc ya da tarayıcının Geri tuşuyla uyarısız kayboluyor; Geri tuşu uygulamadan çıkıyor
- Önem: K3
- Ekran: Yeni görev · Yeni görüşme · Yeni beklenti pencereleri          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. PUSULA › Liste › "Yeni görev" (ya da Görüşmeler › "Yeni görüşme", Beklentiler › "Yeni beklenti"). 2. Ad / konu alanını doldur (beklentide proje, tür ve tarih de). 3a. Esc'ye bas, ya da 3b. tarayıcının Geri tuşuna bas. 4. Formu yeniden aç.
- Beklenen: Dolu formu kapatmadan önce "Değişiklikler kaybolacak" diye sorsun ya da taslağı tutsun. Geri tuşu uygulama içinde bir önceki ekrana dönsün.
- Gözlenen (insan dili): Esc dolu pencereyi hemen kapatıyor. Yeniden açınca alanlar boş (görev, görüşme ve beklentide 3/3). Geri tuşu pencereyi kapatmakla kalmıyor, uygulamanın tamamından çıkıyor. Uygulama tarayıcı geçmişine hiç kayıt eklemediği için bir önceki sayfaya (testte yükleme sayfası, gerçekte kullanıcının önceki sitesi) gidiyor. Dönünce Portföy açılıyor, form yok, uyarı da yok (görev formu, görüşme formu: 2/2). "İleri" de taslağı geri getirmiyor. Klasik görev penceresi Esc ile hiç kapanmıyor (tutarsız).
- Kanıt: `ekran/t2-02-geri-sonrasi.png` (Geri sonrası Portföy), `betik/tur2-cikti.log` ("A Esc sonrası dialog 0 / yeniden açınca ad ''", "1 Esc sonrası dialog 0", "Esc sonrası dialog 0 / yeniden açınca metin ''", "a geri: url … → …/__ui-test-yukle", "a ileri … taslak ekranda 0")
- Olası kök neden: `components/modern/ui.tsx:150` (pencere Esc'de koşulsuz `onClose`), `:155` (örtüye tıklamak da kapatıyor). Kaynakta `pushState` / `popstate` kullanımı yok, görünüm adres çubuğunda tutulmuyor (UI-AKS-12 ile aynı kök).
- Kapsam: arayüzün tamamı (modern pencereler)
- Doğrulama: aday
- Devir: Ece → Esc'nin "kapat" ile "vazgeç ve sil" arasındaki farkı (klavye kullanıcısı için Esc olağan bir tuş); Cem → Geri tuşu beklentisi

### UI-KRC-15 · Sprint adlarında yinelenen ve ters sıralı RC adları uyarısız kabul ediliyor; RC planı iki sprinti sessizce tek "RC1" haftasında birleştiriyor
- Önem: K3
- Ekran: Zaman çizelgesi › Planı düzenle › "Sprint N işlemleri › Yeniden adlandır" → Planlama › RC planı          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. PUSULA › Zaman çizelgesi › Planı düzenle. 2. Sprint 13 → "RC2", Sprint 14 → "RC1", Sprint 15 → "RC1". 3. Planlama › RC planı.
- Beklenen: Aynı adın iki sprinte verilmesi ("RC1 zaten Sprint 14'ün adı") ve RC sırasının takvim sırasıyla çelişmesi uyarı vermeli. RC planı ya hatayı göstermeli ya da iki sprinti ayrı tutmalı.
- Gözlenen (insan dili): Üç ad da hiçbir uyarı olmadan kaydediliyor. Zaman çizelgesinde yan yana iki "RC1" şeridi var. RC planı "RC2 haftası" başlığıyla açılıyor, sütunlar "RC2 · bu hafta | RC1 | Final test" (RC2 RC1'den önce). Sprint 14 ve Sprint 15'in işleri (ör. PSL-43 ve PSL-60) tek "RC1" sütununda karışıyor. Haftalık yük ve "Haftayı bitir" bu birleşik haftaya göre hesaplanacak. Yenileyince adlar duruyor. NEHİR'de (Sprint 13 ve 14 → RC1, 15 → RC2) aynı: "RC1 · bu hafta | RC2 | Final test", `role=alert/status` 0. 2/2. Konsol temiz.
- Kanıt: `ekran/t2-05-ters-ayni.png` (iki RC1 şeridi), `ekran/t2-05-ters-rc-plani.png` (RC2 · bu hafta | RC1), `ekran/t2-12-nehir-rc.png`
- Olası kök neden: `components/modern/ModernTimeline.tsx:386` (`onRenameSprint` adı doğrulamadan yazıyor). RC haftaları ada göre (`/^RC\d+$/`) türetiliyor (`utils/export/pocPlan/download.ts:5`), aynı ad tek haftaya düşüyor.
- Kapsam: tek ekran (RC planı)
- Doğrulama: aday
- Devir: Cem → RC adlandırma yolunun zaten bulunmaz olması (UI-AKS-03) ile birlikte. Kullanıcı yanlış adı fark edecek yeri görmüyor.

### UI-KRC-16 · Beklentide geçmiş "en geç" tarihi kabul ediliyor; yeni açılan beklenti "9840 gün gecikti" görünüyor
- Önem: K3
- Ekran: Beklentiler › Yeni beklenti › "En geç ne zamana kadar?"          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Beklentiler › Yeni beklenti. 2. Metin yaz, tür seç, PUSULA'yı seç, tarihe `2020-01-01` (ya da `1999-12-31`) gir. 3. "Yönetime ilet".
- Beklenen: Bugünden önceki tarih reddedilmeli ya da "Bu tarih geçmişte" diye uyarılmalı (tarih yazarken yıl hatası olağan).
- Gözlenen (insan dili): "Yönetime ilet" açık, kayıt hemen oluşuyor. Listede "bugün açıldı · 2534 gün gecikti" (1999 için "9840 gün gecikti") kırmızı rozetiyle duruyor. Yeni açılmış bir istek yıllardır geciken iş gibi görünüyor. Müdürün beklenti sayacına ve gecikme algısına giriyor. Benzer biçimde Görüşme formu dünkü tarihi "planlanan" görüşme olarak kabul ediyor (Cem UI-AKS-07). 2/2. Konsol temiz.
- Kanıt: `ekran/t2-09-beklenti-liste.png` ("KRC2 geçmiş tarihli beklenti · bugün açıldı · 2534 gün gecikti"), `ekran/t2-12-beklenti-1999.png`, `betik/tur2-cikti.log` ("b liste satırı … 9840 gün gecikti")
- Olası kök neden: `components/modern/ModernExpectations.tsx:197`: `<input type="date">`'te `min` yok, gönderimde tarih denetimi yok.
- Kapsam: tek ekran
- Doğrulama: aday
- Devir: Cem → "gün gecikti" diline ve müdür sayacına etkisi

## Kısa notlar

- Haftayı bitir düğmesine çift tıklayınca pencere açılıyor ve alt satırdaki "Kararlar" sözcüğü seçili kalıyor (K4).
- Görüşme ayrıntısında "İptal et"e çift tık iki ayrı onay penceresi açıyor (K4).
- Klasik "Yeni Görev" penceresi Esc ile kapanmıyor, modern pencere kapanıyor (tutarsız → Ece).
- Selin'in rapor metnine eklediği "(BS düzeltmesi)" bir format hatası doğurdu ve "Onayla" pasifleşti. Kısaltma kuralı, bulgu değil. Pasif olma nedeni yalnız alt satırda yazıyor (→ Cem).
- Zaman çizelgesindeki "Aralık başlangıcı/bitişi" alanları `mm/dd/yyyy` gösteriyor (tarayıcı arayüz dili, ortam).
- Aşırı veride (1440×800) kenar çubuğu kaydırılınca "Portföy" düğmesi üstten kayboluyor, projeler bölümü ise hiç görünmüyor (UI-AKS-09'u ağırlaştırıyor).
