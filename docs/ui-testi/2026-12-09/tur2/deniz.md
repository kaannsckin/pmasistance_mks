# Deniz (ui-gorsel) · Tur 2 (çapraz saldırı) · 2026-12-09

Kod: main (uygulama 26d7b1c, ortak betik 16fb02f: `gece`/`gorunum` artık `settings.colorMode`'a yazıyor) · port 4181 · **10 betik çalıştırması** (`betik/tur2/s01…s10`, her biri < 4 dk) · günlükler `betik/tur2/sonuc/*.log` · görüntüler `ekran/t2-*.png`.

Yöntem: Tolga'nın her K1–K3 bulgusunu kendi betiğimle, **onun koşulundan farklı bir tema koşulunda** yeniden ürettim (çoğunlukla sistem açık + uygulama Gece, ya da sistem koyu + Gündüz; bazılarında farklı proje ya da persona). Bozuk depo, boş veri ve uç veri ekranlarını 4 tema koşulunda (sistem açık/koyu × Gündüz/Gece), modern ve klasikte görüntüledim. Gece/Gündüz her oturumda kök sınıfıyla (`html.dark`) ve `pm-color-mode` ile doğrulandı.

Özet: **11 bulgunun 11'i doğrulandı**, reddedilen 0, üretilemeyen 0, önem değişikliği önerisi 0. Yeni bulgu **6** (K2: 1 · K3: 4 · K4: 1).

## Doğrulama
| Bulgu | Karar | Gerekçe / kanıt |
|---|---|---|
| UI-KRC-01 | doğrulandı | Modern ve klasikte, Gece'de (sistem açık), mert: Yerel Kayıt kapat → Uygula. Onay sorulmadı, depo `{kayit: 5}` → `{kayit: 0}`. Ekranda projeler duruyor (NEHİR 4 yerde). Yenileyince "Henüz proje yok", ama "10 haftalık rapor…" ve "34 aşırı tahsis" kalıyor. Kapatılan anahtar "VERİLERİ SIFIRLA" düğmesinin hemen üstünde, ama onun gibi tehlike rengi taşımıyor. `ekran/t2-modern-acik-gece-yerel-kayit-kapali-form.png`, `ekran/t2-modern-acik-gece-yerel-kayit-yenileme.png`, `ekran/t2-classic-acik-gece-yerel-kayit-yenileme.png` · `sonuc/s04-yerel-kayit-bos.log` |
| UI-KRC-02 | doğrulandı | meta bozuk (2 koşul), meta yok, proje eksik. 1. açılışta örnek proje eklendi, 2. açılışta depoda yalnız örnek proje kaldı (`[atlas, kalkan, nehir, pusula, yildiz]` → `[prj-mxfu…]`), 3/3. **Tema açısından ek:** görünüm tercihleri de uyarısız sıfırlanıyor. Gece + Modern + Mor seçmiş kullanıcı, sistem açıkken parlak klasik Gündüz ekranıyla karşılaşıyor (`colorMode` → yok, `pm-color-mode` → `system`, `uiStyle` → klasik, `theme` → classic). "Kapsam için kişi seçilmeli" sarı uyarısı ve "Proje 0" görünüyor. "proje-eksik" sessiz: NEHİR listeden düşüyor, ayar korunuyor. `ekran/t2-modern-acik-gece-meta-bozuk.png` · `sonuc/s02-bozuk-meta.log` |
| UI-KRC-03 | doğrulandı | Farklı proje (PUSULA), farklı koşul (sistem koyu + Gece). A eklendi → depo `['DNZ sekme A']`. B eklendi → `['DNZ sekme B']`. A yenilenince ekranda A 0, B 1. A ekranı önce görevi kaydedilmiş gösteriyordu. `ekran/t2-modern-koyu-gece-iki-sekme-A-ekledi.png`, `ekran/t2-modern-koyu-gece-iki-sekme-A-yenilendi.png` · `sonuc/s05-sekme-excel.log` |
| UI-KRC-04 | doğrulandı | Burak, NEHİR, sistem koyu + Gündüz: 72 → 144, 72 çift Jira anahtarı, önizleme yok. **Ek (Cem'e):** yetkisiz kullanıcıda (mert, KALKAN) aynı anda yeşil "65 görev içe aktarıldı." ve kırmızı "…değişiklik kaydedilmedi." çıkıyor (veri değişmiyor, 65 → 65). İki çelişen mesaj. `ekran/t2-modern-koyu-gunduz-excel-py-sonra.png`, `ekran/t2-modern-acik-gunduz-excel-yetkisiz-hemen.png` · `sonuc/s06-excel-tahsis.log` |
| UI-KRC-05 | doğrulandı | Varsayılan tarayıcı, elif, Gece ve Gündüz: `0,5` → kutuda "05", depoda **5**; `99` → **99**. Yenilemeden sonra da kalıyor. Görsel ek: tek işaret, hücrenin kırmızı kenarı (Gece: yazı #FCA5A5, zemin %30 bordo; Gündüz: #DC2626 / #FEF2F2). `aria-invalid` yok, açıklama yalnız `title` ipucunda ("Aşırı tahsis: … toplamı 5 / kapasite 0,9"). Aynı tabloda gerçek aşırı tahsisli hücreler de (Deniz Yavuz 0.6) aynı kırmızıyla boyalı. Kullanıcı "99"un geçersiz bir giriş mi, yoksa yalnız aşırı yük mü olduğunu ayıramıyor. `ekran/t2-modern-acik-gece-tahsis-tablosu.png` |
| UI-KRC-06 | doğrulandı | `tasks[0] = null`: 4 tema koşulunda modern + klasik (Gece ×2), 6/6 boş sayfa, metin 0, iki yenilemede de aynı. Beyaz ekran temayı izliyor: Gece'de düz #111827 lacivert, Gündüz'de #F9FAFB. Hiçbir koşulda ne ileti ne düğme var. `allocations: 'x'` olunca sonsuz yükleme (2 koşul), üstelik **klasik** üst çubukla (bkz. UI-GRS-14). `ekran/t2-modern-acik-gece-gorev-bozuk.png`, `ekran/t2-modern-koyu-gunduz-gorev-bozuk.png`, `ekran/t2-modern-acik-gece-alloc-bozuk.png` · `sonuc/s01-bozuk-gorev.log` |
| UI-KRC-07 | doğrulandı | Varsayılan tarayıcı, Gece, NEHİR: `1,5` → **15**, `0,25` → **25**, `2.5` → **2**. "En iyi ≤ olası ≤ en kötü olmalı." kırmızı uyarısı yanlış değerlerle tetiklendi. `ekran/t2-modern-acik-gece-gorev-formu-ondalik.png` · `sonuc/s08-form-haftalik-cevrimdisi.log` |
| UI-KRC-08 | doğrulandı | Sistem koyu + Gece: `getRegistrations()` = 0. Çevrimdışı yenilemede tarayıcının ERR_INTERNET_DISCONNECTED sayfası açıldı. Not: önizleme sunucusu `/manifest.json` ve `/sw.js` için 200 dönüyor, ama bu SPA geri dönüşüyle gelen `index.html` (dosya `dist/`te yok). `ekran/t2-modern-koyu-gece-cevrimdisi-acilis.png` |
| UI-KRC-09 | doğrulandı | Gece, NEHİR: madde yazıldı, sağ üstte "Kaydedilmedi" göründü. Yenilemede diyalog çıkmadı (`beforeunload` yok) ve madde kayboldu. Görsel ek: "Kaydedilmedi" uyarısı soluk gri düz metin (bkz. UI-GRS-17). `ekran/t2-modern-acik-gece-haftalik-yazildi.png` |
| UI-KRC-10 | doğrulandı | Aşırı veri, 3 modern koşul: sayfa 1905 px / 1440 (hepsinde aynı). Klasikte taşma yalnız üst çubuktan (1704, UI-GRS-01). Proje adları orada satır kırıyor. Gece'de sağa kaydırınca iki görsel sonuç var (bkz. UI-GRS-15). `ekran/t2-modern-acik-gece-asiri-takvim.png`, `ekran/t2-modern-acik-gece-asiri-takvim-saga-kaydirilmis.png`, `ekran/t2-classic-acik-gece-asiri-takvim.png` · `sonuc/s03-asiri.log` |
| UI-KRC-11 | doğrulandı | Aşırı veri, 3 modern koşul: 1868 px / 1440. "Tüm projeler" kutusu sağ kenardan dışarı uzuyor, "Tüm birimler" alt satıra düşüyor. Gece'de kutunun sağ ucu hiç görünmüyor: göz kısma görüntüsünde kutu, zeminde kaybolan bir şerit. Klasikte proje seçicisi de tam genişlik, ama kabın içinde kalıyor. `ekran/t2-modern-koyu-gunduz-asiri-tahsis.png`, `ekran/t2-modern-acik-gece-asiri-tahsis-bulanik.png`, `ekran/t2-classic-acik-gece-asiri-tahsis.png` |

### Devir notları (adım geçenler)

| Kaynak | Not | Sonuç |
|---|---|---|
| Tolga 1 (KRC-06) | Beyaz ekran / sonsuz yükleme temalarda | Yukarıda. Boş sayfa her temada; sonsuz yükleme klasik kabukta → UI-GRS-14 |
| Tolga 2 (KRC-02) | Klasiğe düşme, "kişi seçilmedi" | Yukarıda. Görünüm tercihlerinin de sıfırlandığı eklendi |
| Tolga 3 (KRC-10/11) | Taşan kart temalarda | Yukarıda → UI-GRS-15 |
| Tolga 4 / Cem 1 | Kenar çubuğunda yalnız bir proje (NEHİR boş) | Ölçüldü: NEHİR satırı y=679–723. Kaydırma kabı 690'da bitiyor (içerik 568 / kap 535). Satır kırpılıyor. Örtü ya da solma maskesi **yok** (`mask-image: none`), satır yalnız iç kaydırmayla görünüyor. Gece'de de aynı. Yeni bulgu değil: **UI-GRS-05** ile aynı. Aşırı veride kenar çubuğunda yine tek proje görünüyor (`ekran/t2-modern-acik-gece-asiri-portfoy.png`) |
| Tolga 5 | Ayarlar › "Gece" tıklaması ekranı değiştirmedi | **Uygulama hatası değil, betik hatası.** "Gece" denetimi `role="radio"`, `ortak.mjs` `tikla()` yalnız button/menuitem/tab/link arıyor ve `null` dönüyor (tıklama olmamış). Metinle tıklayınca `html.dark`, `--m-bg #111728` hemen uygulanıyor. `ekran/t2-modern-acik-gunduz-ayarlar-gece-tiklandi.png` · `sonuc/s09-devir-cem-tolga.log`. Koordinatöre: `tikla()` rollerine `radio` (ve `switch`, `checkbox`) eklenmeli |
| Cem 2 (AKS-06) | Jira'dan güncelle hatasında düzen kayması | Doğrulandı (Gece). Hata satırı araç çubuğunu ikiye bölüyor: "Jira'ya gönder" alt satıra, "Jira'dan geçmiş" sağa kayıyor. Hata metni Gece'de okunuyor. K4 düzen kayması, Cem'in bulgusuna ek. `ekran/t2-modern-acik-gece-planlama-once.png` ↔ `ekran/t2-modern-acik-gece-planlama-jira-hata.png` |
| Cem 3 / 4 | Klasik görev penceresi, klasik üst çubuk | 4 = UI-GRS-01. 3 bu turda denenmedi (bütçe) |
| Cem 5 | Haftalık rapor alt şeridi tam sayfa görüntüsünde içeriğe biniyor | **Reddedildi.** Gerçek kaydırmada en altta Kaynaklar kartı ile alt şerit arasında boşluk var, içerik okunuyor. Tam sayfa görüntüsünün yapay sonucu. `ekran/t2-modern-acik-gece-haftalik-en-alt.png` |
| Cem 6 | Proje takvimi açılınca üst üste iki pencere | Doğrulandı. İkinci katman yarı saydam → UI-GRS-16 |
| Ece 1 (ERS-05) | Zorlu renk temada | Gece'de de aynı: kart sınırları, durum çubuğu, kilometre taşı çubukları ve düğme sınırları siliniyor. Yalnız yüzdeler kalıyor. Ece'nin bulgusu, yeni değil. `ekran/t2-modern-koyu-gece-zorlurenk-dashboard.png` |
| Ece 2 | 375 px üst çubuk yarı saydam | Doğrulandı → UI-GRS-18 |
| Ece 3 / 4 | Lejant tonları, kaydırma ipucu | UI-GRS-06 / UI-GRS-05 ile aynı |

### Boş veri ekranları (6 ekran × 2 çelişen koşul)
Takvim, Ekip ve tahsis, Haftalık rapor, Görüşmeler, Beklentiler ve Wrapped, sistem açık + Gece ile sistem koyu + Gündüz koşullarında temiz ✓. Boş durum kartları zeminden ayrılıyor, simge, başlık ve eylem düğmesi düzeni tutarlı. Konsol temiz. `kontrastTara`'nın işaretledikleri yalnız degrade düğmeler (bilinen yanlış alarm). `ekran/t2-pano-bos-acik-gece.png`, `ekran/t2-pano-bos-koyu-gunduz.png`

## Yeni bulgular

### UI-GRS-13 · Gece'de "yalnız PY düzenleyebilir" uyarı bildirimi %84 saydam: alttaki satırın yazısı bildirimin içinden okunuyor
- Önem: K2
- Ekran: alt ortada yüzen uyarı bildirimi (`flowNotice`; ör. Liste › İçe aktarım, görev kaydetme)          Arayüz: modern ve klasik
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Gece · renk teması=classic; modern Cam, Pro, Kil
         ekran=1440×900 · rol=pyb_destek (mert) · veri=pilot
- Adımlar: 1. Gece'de mert olarak KALKAN › Liste'yi aç. 2. İçe / dışa aktar › Excel dosyasından ile herhangi bir dışa aktarımı seç (ya da klasikte Görevler › Yeni Görev › Kaydet).
- Beklenen: Bildirim, Gündüz'deki gibi opak bir zeminde durur, altındaki içerikten ayrılır.
- Gözlenen (insan dili): Kırmızı çerçeveli hap neredeyse cam gibi. "Bu projeyi yalnız projenin PY'si düzenleyebilir; değişiklik kaydedilmedi." cümlesinin üstüne alttaki görev satırının adı ve atanan kişisi ("Kural motoru için denetim kaydı", "Hakan Öztürk", "KLK-58 · U310") biniyor. İletinin ikinci yarısı okunamıyor. Bu, kullanıcıya değişikliğinin **kaydedilmediğini** söyleyen tek ileti. Gündüz'de aynı bildirim opak (#FDE7EA) ve temiz. 5/5 koşul (Cam, Pro, Kil Gece; klasik Gece). Gündüz 2/2 temiz.
- Kanıt: `ekran/t2-modern-acik-gece-cam-yetki-bildirimi.png`, `ekran/t2-modern-koyu-gece-pro-yetki-bildirimi.png`, `ekran/t2-modern-koyu-gece-kil-yetki-bildirimi.png`, `ekran/t2-classic-acik-gece-yetki-bildirimi.png`, karşılaştırma `ekran/t2-modern-koyu-gunduz-cam-yetki-bildirimi.png` · ölçüm: zemin `rgba(255, 69, 58, 0.16)`, yazı #FF8A82, `backdrop-filter: none`. Bildirimin altında ölçülen öğeler: "Kural motoru için denetim kayd…", "Hakan Öztürk" (`sonuc/s07-bildirim.log`)
- Olası kök neden: `App.tsx:3639` bildirim `m-tone-bad` sınıfını kullanıyor. Bu sınıf satır içi rozet için tasarlanmış: `styles/modern.css:93` Gece'de `--m-bad-tint` %16 saydam. Yüzen katmanda opak bir yüzeyin (`m-surface-pop`) üstüne tint bindirilmeli. Klasikte de `modernScope` içinde aynı sınıf kullanılıyor.
- Kapsam: tüm arayüzler (Gece)
- Doğrulama: aday
- Devir: Ece → canlı bölge `role=alert` var; ekran okuyucu için sorun yok, ama yakınlaştırmada üst üste binme daha geniş olabilir.

### UI-GRS-14 · Modern arayüz açılırken ve veri bozukken klasik üst çubuk ve "kişi seçilmedi" uyarısı görünüyor
- Önem: K3
- Ekran: açılış kabuğu (yükleme) / sonsuz yükleme          Arayüz: modern (seçili), klasik görünüyor
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Gece ve Gündüz · renk teması=classic
         ekran=1440×900 · rol=py (burak) · veri=aşırı; pilot + bozuk `allocations`
- Adımlar: 1. Modern arayüzü seçmiş kullanıcı olarak aşırı veriyle sayfayı yenile ve ilk kareye bak. 2. Depoda `meta.workspace.allocations` dizi değilken aç.
- Beklenen: Yükleme sırasında modern kabuk (kenar çubuğu iskeleti) ya da nötr bir yükleme ekranı. Hata durumunda modern arayüzde bir hata iletisi.
- Gözlenen (insan dili): Her açılışta önce klasik arayüzün mavi logolu üst çubuğu, "Portföy · Tahsis · Takvim…" sekmeleri ve sağda turuncu "Proje Yöneticisi / kişi seçilmedi" düğmesi beliriyor, sonra ekran modern kenar çubuğuna dönüyor. Aşırı veride klasik kabuk doğal olarak yaklaşık 155 ms görünüyor (40 ms → 195 ms). IndexedDB 1,5 s yavaşlatılınca 1,5 s boyunca görünüyor. Veri bozukken geçiş hiç olmuyor: modern kullanıcı, klasik üst çubuk ve "kişi seçilmedi" uyarısıyla dönen bir yükleme simgesine sonsuza dek bakıyor. Gece ve Gündüz'de aynı.
- Kanıt: `ekran/t2-modern-acik-gece-asiri-acilis-kabuk.png`, `ekran/t2-modern-acik-gece-acilis-600ms.png`, `ekran/t2-modern-koyu-gunduz-acilis-600ms.png`, `ekran/t2-modern-acik-gece-alloc-bozuk.png`, `ekran/t2-modern-koyu-gunduz-alloc-bozuk.png` · ölçüm: `sonuc/s03-asiri.log` "doğal açılış sırası [[40, klasik-kabuk], [195, modern]]"; `sonuc/s02-bozuk-meta.log` 150/600/1200 ms kareleri
- Olası kök neden: `App.tsx:2238`: `isModern = settings?.uiStyle === 'modern'`. Çalışma alanı yüklenene kadar `settings` tanımsız olduğu için kabuk klasik `Header` ile çiziliyor. `index.html`'deki erken karar yalnız Gece'yi biliyor, arayüz seçimini bilmiyor (Gece için yapılan `pm-color-mode` benzeri bir anahtar yok).
- Kapsam: tüm açılışlar (modern)
- Doğrulama: aday
- Devir: Tolga → yavaş cihazda ya da büyük veride görünme süresi. Cem → "kişi seçilmedi" uyarısının açılışta bir an görünmesi kullanıcıyı ürkütür mü?

### UI-GRS-15 · Takvim yatay taşınca (KRC-10) sayfa zemini yarıda bitiyor ve tablo yazısı yüzen kenar çubuğunun altından geçiyor
- Önem: K3
- Ekran: Takvim › Takvimim          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Gece (Gündüz'de de) · renk teması=classic (Cam)
         ekran=1440×900 · rol=py · veri=aşırı
- Adımlar: 1. Aşırı veriyle Takvim'i aç. 2. Kalan ayları görmek için sayfayı sağa kaydır (tek yol bu).
- Beklenen: Kaydırma kartın içinde olur. Sayfa kaydırılıyorsa bile zemin ve kenar çubuğu içerikle tutarlı kalır.
- Gözlenen (insan dili): Sağa kaydırınca lacivert degrade zemin yaklaşık 975 px'te keskin bir çizgiyle bitiyor, sağı düz koyu bir blok. Sayfa iki parçaya bölünmüş gibi görünüyor. Kenar çubuğu yerinde yüzmeye devam ediyor, proje adları ve tablonun sol kısmı onun altından geçiyor: altta "</b><img…" yazısının yarısı kenar çubuğunun kenarından taşıyor. Üst kartların ("Ara yükü", "2026 izin") yarısı kenar çubuğunun arkasında kalıyor. Kullanıcı Ara sütununu görmek için kaydırdığında hangi satırın hangi projeye ait olduğunu artık göremiyor: proje adı sütunu kenar çubuğunun altında. 3/3 modern koşulda kaydırma 465 px.
- Kanıt: `ekran/t2-modern-acik-gece-asiri-takvim-saga-kaydirilmis.png`, `ekran/t2-modern-acik-gunduz-asiri-takvim-saga-kaydirilmis.png`, karşılaştırma `ekran/t2-modern-acik-gece-asiri-takvim.png` · ölçüm: `scrollX` 465, sayfa 1905 px
- Olası kök neden: KRC-10'un kökü (`components/modern/ModernCalendar.tsx:164`). Ayrıca degrade zemin görüntü alanı genişliğinde sabitlenmiş, kenar çubuğu `sticky`/`fixed` ve içerik onun altına kayabiliyor.
- Kapsam: yatay taşan her modern ekran (Ekip ve tahsis'te de 1868 px)
- Doğrulama: aday
- Devir: —

### UI-GRS-16 · Proje takvimi içindeki "İş gücü eksik planlanmış haftalar" penceresi yarı saydam: arkadaki sprint başlıkları metnin içinden okunuyor
- Önem: K3
- Ekran: Proje › Planlama › Takvime aktar › Proje takvimi (açılınca kendiliğinden gelen ikinci pencere)          Arayüz: modern
- Koşul: sistem teması=koyu ve açık · görünüm ayarı=Gündüz ve Gece · renk teması=classic (Cam)
         ekran=1440×900 · rol=py (burak) · veri=pilot (PUSULA)
- Adımlar: 1. PUSULA › Planlama › Rehberi kapat › Takvime aktar.
- Beklenen: Uyarı penceresi opak bir yüzeyde durur, arkadaki takvim karartmayla geri çekilir.
- Gözlenen (insan dili): Proje takviminin üstüne ikinci bir pencere açılıyor, arkadaki takvim yalnız hafifçe karartılmış. Pencerenin kendisi de saydam: "H1 · Sprint 14", "14 Ara – 1 Oca", "Sürüm 28 Oca" yazıları paragrafın ve "H1 (14 Ara – 1 Oca): Kerem Doğan 10 / 9,5 g" satırının içinden okunuyor, Gündüz'de "Bu haftalarda…" cümlesinin ilk harflerine biniyor. İki pencere ve iki katman yazı aynı yerde: göz kısınca tek gri leke. İki modda da 2/2 (Cem'in "üst üste iki pencere" notunun görsel boyutu).
- Kanıt: `ekran/t2-modern-koyu-gunduz-takvim-katmani.png`, `ekran/t2-modern-acik-gece-takvim-katmani.png`, `ekran/t2-modern-acik-gece-takvime-aktar.png` · ölçüm: `m-surface` Cam'da `rgb(28 39 65 / 86%)` (Gece). Arka örtü yalnız `rgba(15,23,42,.35)`
- Olası kök neden: `components/modern/planning/ProjectCalendarSheet.tsx:687-688`: pencere `m-surface` kullanıyor (kart yüzeyi, saydam), açılır pencerelerin opak yüzeyi `m-pop` / `--m-surface-pop` değil (`styles/modern.css:290`).
- Kapsam: tek ekran (aynı desen başka `createPortal` pencerelerinde de olabilir)
- Doğrulama: aday
- Devir: Cem → pencerenin kendiliğinden açılması (Cem-6).

### UI-GRS-17 · Haftalık raporda "Kaydedilmedi" uyarısı soluk gri düz metin; "Taslak" rozetinden daha zayıf
- Önem: K3
- Ekran: Haftalık rapor › proje raporu, sağ üst durum alanı          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Gece (Gündüz'de de m-text-3) · renk teması=classic · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Haftalık rapor › NEHİR. 2. Madde ekle, bir cümle yaz. 3. Sağ üste bak.
- Beklenen: Kaydedilmemiş değişiklik görsel olarak öne çıkar (uyarı rengi, nokta ya da rozet). Özellikle tarayıcı yenilemesi uyarısız veriyi sildiği için (KRC-09) bu tek uyarı görünür olmalı.
- Gözlenen (insan dili): "Kaydedilmedi", "Taslak" rozetinin yanında 13 px, üçüncül gri (#AFC0E0) düz metin olarak duruyor. Rozet bile değil. Göz önce koyu "Taslak" hapına gidiyor, "Kaydedilmedi" bir tarih ya da alt bilgi gibi okunuyor. Sayfanın geri kalanındaki kırmızı format uyarıları çok daha baskın. Kullanıcı yenilemeden önce işini kaybedeceğini bu metinden anlamıyor.
- Kanıt: `ekran/t2-modern-acik-gece-haftalik-yazildi.png` · ölçüm: renk `rgb(175, 192, 224)`, zemin yok, 13 px (`sonuc/s08-form-haftalik-cevrimdisi.log`)
- Olası kök neden: `components/modern/weekly/ReportEditor.tsx:549`: `<span className="text-[13px] m-text-3">Kaydedilmedi</span>`
- Kapsam: tek ekran
- Doğrulama: aday
- Devir: Cem → durum dili ("Kaydedilmedi" mi, "Kaydedilmemiş değişiklik var" mı).

### UI-GRS-18 · Telefonda (375 px) üst çubuk ve alt gezinme yarı saydam: alttaki görev adları içlerinden hayalet gibi görünüyor
- Önem: K4
- Ekran: Proje › Görevler (mobil üst çubuk, alt gezinme)          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Gece ve Gündüz · renk teması=classic (Cam) · ekran=375×812 mobil · rol=py · veri=pilot
- Adımlar: 1. NEHİR'i telefonda aç. 2. Listeyi biraz kaydır.
- Beklenen: Sabit çubuklar içeriği ayırır. Bulanıklaştırma varsa alttaki yazı okunur hâlde görünmez.
- Gözlenen (insan dili): Üst çubukta "NEHİR Veri Platformu" başlığının hemen altında, çubuğun içinde "Şema doğrulama Türkçe karakt…" satırı soluk ama okunur biçimde duruyor. Alt gezinmede de "Yapılacak NHR-60" yazısı "Görevler" ve "Sprint" düğmelerinin arasından görünüyor. Gece'de belirgin, Gündüz'de daha az. Ece'nin notunu doğruluyor. Bulanıklaştırma (24 px) var, ama çubuğun alt kenarına yakın satır seçilebiliyor.
- Kanıt: `ekran/t2-modern-acik-gece-375-proje-kaydirilmis.png`, `ekran/t2-modern-acik-gunduz-375-proje-kaydirilmis.png` · ölçüm: Gece `rgba(29, 40, 66, 0.88)` + `blur(24px)`, Gündüz `rgba(249, 251, 255, 0.8)` + `blur(24px)`
- Olası kök neden: `m-mobile-bar … m-surface` (saydam kart yüzeyi). Çubuklar için daha opak bir yüzey değişkeni gerekiyor.
- Kapsam: arayüzün tamamı (mobil)
- Doğrulama: aday (Ece'nin devir notu, Deniz doğruladı)
- Devir: —

## Ortam ve araç notları
- `ortak.mjs` `tikla()` `role="radio"` düğmeleri bulmuyor. Ayarlar'daki Gündüz/Gece/Sistem ve tema kartları bu yüzden betikle "tıklanmadı" görünebilir (Tolga-5'in kaynağı). Koordinatöre.
- `kontrastTara` degrade düğmeleri yine 1,0–1,2:1 diye işaretledi (bilinen yanlış alarm, rapora girmedi).
- `cdn-icons-png.flaticon.com` yüklenmedi (ağ kısıtı).
- Bütçe: 10 / ~25 çalıştırma. Cem-3 (klasik görev penceresi) denenmedi.
