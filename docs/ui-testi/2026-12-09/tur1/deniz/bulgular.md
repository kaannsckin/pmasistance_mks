# Deniz (ui-gorsel) · Tur 1 bulguları · 2026-12-09

Kod: `claude/busy-albattani-sr8me4@26d7b1c` · port 4181 · persona `burak` (PY) · veri `pilot` (+ `boş`)

## Koşu özeti

- **Taranan:** 12 ekran/pencere × koşul kesişimi, yaklaşık **125 ekran × koşul** görüntüsü (151 PNG, `ekran/`).
  - Temel matris: 4 ana ekran × 8 koşul (sistem açık/koyu × uygulama Gündüz/Gece × modern/klasik).
  - Yeni ekranlar (Takvim, Görüşmeler, Beklentiler, Wrapped): çelişen koşullarda (sistem koyu + Gündüz, sistem açık + Gece), modern ve klasik.
  - Proje içi (Dashboard, Genel bakış, Whiteboard, Ayarlar › Jira): 4 koşul.
  - Renk temaları: modern Cam/Aurora/Pro/Kil × Gündüz/Gece; klasik Gök Mavisi/Zümrüt/Mor/Gün Batımı (sorunlu koşul olan Gece'de).
  - Durumlar: üzerine gelme, açılır menü, Ayarlar penceresi (düğmeye gerçekten tıklanarak), boş veri, ilk ziyaret rehberi, göz kısma (bulanık) görüntüleri.
- **Bulgu:** 12 tam bulgu: **K1: 0 · K2: 4 · K3: 6 · K4: 2**. Ayrıca 13 kısa not.
- **Ölçüm notu:** `kontrastTara`, degrade zeminli birincil düğmeleri (`m-btn-primary`) ve degrade yazıyı (Wrapped "2026") 1,0–1,3:1 diye işaretliyor. Bunlar yanlış alarm: ekran görüntüsünden piksel ölçümüyle 4,9–8,7:1 çıktı. Rapora girmedi.
- **Ortam/araç sorunu (bulgu değil, ama önemli):** `ortak.mjs` içindeki `gece` ve `gorunum` koşulları ayarı `settings.colorScheme` alanına yazıyor; uygulama `settings.colorMode` alanını okuyor (`utils/theme.ts:38`). Bu yüzden ortak betikle verilen Gece/Gündüz koşulu **etkisiz kalıyor**, uygulama her koşulda işletim sisteminin tercihini izliyor. İlk koşum (`betik/sonuc/01-portfoy-8.json`, `modern-*-classic-portfoy.png`) bu yüzden geçersiz. Sonraki bütün koşumlar `ayarlar: { colorMode }` ile yapıldı ve Ayarlar'daki düğmeye tıklanarak doğrulandı. Ayrıntı `devir.md` içinde, koordinatöre ve üç ajana.
- **Ortam:** `cdn-icons-png.flaticon.com` yüklenmedi (ağ kısıtı, bulgu değil).

**Genel izlenim:** Modern arayüz (Cam) iki modda da derli toplu. Kartlar zeminden gölge ve kenarlıkla ayrılıyor, Gece/Gündüz ayarı sistem tercihini doğru eziyor, Sistem modunda canlı geçiş çalışıyor. Sorunların ağırlığı **klasik arayüzde**: üst çubuk 1440 px'e sığmıyor, gece modunda vurgu rengi yazılar koyu griye gömülüyor, içine gömülen modern ekranlar saf siyah "yabancı panel" olarak duruyor.

---

### UI-GRS-01 · Klasik arayüzün üst çubuğu 1280–1440 px'e sığmıyor: Ayarlar, Profil, Yedek, Hızlı git ve Hakkında ekran dışında kalıyor
- Önem: K2
- Ekran: Klasik üst çubuk (her ekran)          Arayüz: klasik
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Sistem/Gündüz/Gece · renk teması=hepsi
         ekran=1280×800 ve 1440×900 (1920×1080'de sorun yok) · rol=py · veri=pilot, boş
- Adımlar: 1. Klasik arayüzü 1440×900'de aç. 2. Sağ üst köşeye bak. 3. Ayarlar'ı aç (düğme görünmediği için sayfayı sağa kaydırmak gerekir), sonra pencereyi kapat.
- Beklenen: Üst çubuğun bütün denetimleri pencereye sığar. Sığmazsa daha az önemliler bir "Diğer" menüsüne toplanır. Sayfanın yatay kaydırması olmaz.
- Gözlenen (insan dili): Sağ üstte profil düğmesi "Proje Yöneti…" diye ortadan kesiliyor. Ardındaki beş düğme (Profil değiştir, Yedek al/yükle, Hızlı git, Ayarlar, Hakkında) hiç görünmüyor ve bütün sayfa yatay kayıyor. Ayarlar açılıp kapanınca sayfa 264 px sola kayık kalıyor: Portföy'deki ilk proje kartı solda yarıya kadar kesiliyor, sağda boş bir şerit açılıyor. Kullanıcı Ayarlar'ın yerini bilmiyorsa bulamaz.
- Kanıt: `ekran/classic-acik-sistem-classic-ust-cubuk-1440.png`, `ekran/classic-acik-sistem-classic-ust-cubuk-1280.png`, `ekran/classic-acik-sistem-x-ayarlar.png` (pencerenin arkasında kaymış sayfa), `ekran/classic-acik-gece-x-sonra.png` (kapattıktan sonra kayık kalan sayfa) · ölçüm: belge genişliği 1704 px (pencere 1440), 1624 px (pencere 1280). Ekran dışındaki düğmelerin sağ kenarı 1489–1704 px.
- Olası kök neden: `components/Header.tsx:301` (ana gezinme `nav`: kırılmıyor, kaydırılamıyor) + `components/Header.tsx:314` (sağ grup `flex-none`). Toplam genişlik pencereyi aşıyor.
- Kapsam: arayüzün tamamı (klasik)
- Doğrulama: aday (3 genişlikte ölçüldü; Portföy, Haftalık rapor, Beklentiler, boş veri ekranlarında görüldü)
- Devir: Tolga: taşma, öteki genişlikler ve ekran ölçekleri. Ece: yakınlaştırmada daha erken başlıyor mu?

### UI-GRS-02 · Klasik Gece modunda vurgu rengindeki yazılar koyu gri zeminde okunmuyor (1,8–2,9:1)
- Önem: K2
- Ekran: Klasik İşgücü Tahsisi, Takvim, Portföy, Ayarlar penceresi, üst çubuk logosu          Arayüz: klasik
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Gece · renk teması=classic, emerald, purple, orange (hepsinde)
         ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Klasik arayüz, Ayarlar › Gece. 2. Tahsis'i aç. 3. Sağ üstteki Plan / Gerçekleşen / Karşılaştır seçiciye ve tablonun "Yıllık" sütununa bak.
- Beklenen: Seçili sekme ve vurgulu sayılar koyu zeminde en az 4,5:1 olur (Gece modunda vurgu renginin açık tonu kullanılır).
- Gözlenen (insan dili): Seçili "Plan" sekmesi, gri düğme üstünde koyu mavi/mor yazı olarak neredeyse kayboluyor. Hangisinin seçili olduğu ancak çerçeveden anlaşılıyor. Tablonun en önemli sütunu "Yıllık" (9,44 · 7,08 …) koyu zeminde soluk renkli ve göz kısınca okunmuyor. Aynı renk Takvim tablosunun "Yıllık" sütununda, Portföy kartındaki "%71" ilerleme etiketinde, Ayarlar'daki "Özellikler & Veri" başlığında ve logodaki "Asistan" yazısında da var. Modern arayüzün içine gömülen ekranlar Gece'de açık ton kullanıyor (`modern.css:111-113`), klasik ekranlar kullanmıyor.
- Kanıt: `ekran/classic-acik-gece-purple-tahsis.png`, `ekran/classic-acik-gece-classic-tahsis.png`, `ekran/classic-acik-gece-classic-takvim.png`, `ekran/classic-acik-gece-x-ayarlar-gorunum-tiklandi.png` · ölçüm: "Plan" #2563EB/#374151 **1,99:1**, mor #7C3AED/#374151 **1,81:1**, zümrüt #059669/#374151 2,74:1; "Yıllık" değerleri #2563EB/#1F2937 **2,84:1**, mor 2,58:1; "Asistan" #2563EB/#1E2735 2,90:1. Gece modunda Tahsis'te 48–52 metin, Takvim'de 5 metin eşiğin altında.
- Olası kök neden: `index.html:58` `.text-primary { color: var(--app-primary); }`, `--app-primary` için `.dark` karşılığı yok (`index.html:27-52`, temalar yalnız tek ton). Tahsis seçicisi: `components/AllocationView.tsx` (`bg-gray-50 … text-primary`).
- Kapsam: arayüzün tamamı (klasik, Gece)
- Doğrulama: aday (4 renk temasında, 2 sistem tercihinde tekrarlandı)
- Devir: Ece: renk körlüğü süzgecinde seçili sekme hiç ayırt ediliyor mu?

### UI-GRS-03 · Ayarlar penceresinde Gündüz/Gece seçimi "Vazgeç" ile geri alınmıyor (renk teması alınıyor)
- Önem: K3
- Ekran: Uygulama Ayarları penceresi › Görünüm          Arayüz: modern ve klasik
- Koşul: sistem teması=açık (modern), koyu (klasik) · görünüm ayarı=Sistem → Gece / Gündüz · renk teması=bubble, classic
         ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Ayarlar'ı aç. 2. Görünüm'de "Gece"yi seç (ekran hemen kararıyor). 3. "Vazgeç"e bas. 4. Sayfayı yenile.
- Beklenen: Ya Vazgeç seçimi geri alır, ya da pencere seçimin hemen kaydedildiğini açıkça söyler. Aynı penceredeki öteki seçimlerle aynı davranır.
- Gözlenen (insan dili): Vazgeç'ten sonra ekran gece modunda kalıyor, yenileyince de kalıcı (`colorMode: "dark"` depoya yazılmış). Aynı pencerede renk teması seçip (Zümrüt Ormanı) Vazgeç'e basınca ise seçim geri alınıyor. Pencere "Seçim hemen uygulanır" notunu yalnız Arayüz bölümünün altında veriyor. Kullanıcı Vazgeç'e güvenip ekranı denemek isterse beklemediği bir kalıcı değişiklikle karşılaşıyor.
- Kanıt: `ekran/modern-acik-gece-bubble-ayarlar-penceresi.png` (Vazgeç'ten hemen önce) · ölçüm: Vazgeç sonrası `html.dark=true`, yeniledikten sonra `true` (modern); klasikte Gündüz + Vazgeç sonrası `dark=false`, depoda `colorMode:"light"`; Zümrüt + Vazgeç sonrası sınıf `theme-classic` (geri alındı) · betik: `betik/ayarlar.mjs`, `betik/dogrula.mjs`
- Olası kök neden: `components/SettingsModal.tsx:219` `onChangeAppearance` tıklamada çağrılıyor → `App.tsx:1945` `handleSetAppearance` çalışma alanına hemen yazıyor. Vazgeç (`SettingsModal.tsx:326`) yalnız `onClose`.
- Kapsam: tüm arayüzler
- Doğrulama: aday (modern ve klasikte, iki yönde tekrarlandı)
- Devir: Cem: düğme anlamı ("Vazgeç" ne demek?), pencerenin hangi kısmının anında uygulandığını kullanıcı anlıyor mu?

### UI-GRS-04 · Klasik arayüze gömülen modern ekranlar ayrı bir paletle duruyor: Gece'de saf siyah blok, Gündüz'de gri levha
- Önem: K3
- Ekran: Klasik › Haftalık Rapor, Riskler, Görüşmeler, Beklentiler, Wrapped          Arayüz: klasik
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Gece (en belirgin), Gündüz · renk teması=classic, orange, purple
         ekran=1440×900 · rol=py · veri=pilot, boş
- Adımlar: 1. Klasik arayüz, Gece. 2. Portföy'den Haftalık Rapor'a geç. 3. İki ekranın zeminini ve kartlarını karşılaştır.
- Beklenen: Klasik kabuğun içindeki ekranlar kabukla aynı zemin ve yüzey ailesini kullanır (lacivert-gri #111827 / #1F2937).
- Gözlenen (insan dili): Portföy ve Tahsis lacivert-gri. Haftalık rapor, Riskler, Görüşmeler, Beklentiler ve Wrapped ise lacivert zemine yapıştırılmış, köşeleri yuvarlak, **simsiyah** bir levhanın içinde açılıyor. Kartlar nötr koyu gri (#1C1C1E). Mavi tonlu kabukla soğuk-nötr gri içerik yan yana: göz kısınca ekranın ortasında kara bir delik. Gündüz'de aynı levha açık gri (#F2F2F7), kabuk #F9FAFB: daha hafif ama yine "başka uygulamadan gelmiş" duruyor. Modern arayüzde aynı ekranlar lacivert (#111728 / #1A243D) ve uyumlu.
- Kanıt: `ekran/classic-acik-gece-classic-haftalik.png`, `ekran/classic-acik-gece-classic-wrapped.png`, `ekran/classic-acik-gece-orange-beklentiler.png`, `ekran/classic-acik-gece-classic-risk.png`, karşılaştırma `ekran/classic-acik-gece-classic-portfoy.png` · ölçüm: gömülü kök `--m-bg #000000`, `--m-surface #1C1C1E` / kabuk gövdesi #111827 (zemin kontrastı 1,18:1). Gündüz'de #F2F2F7 / #F9FAFB.
- Olası kök neden: `styles/modern.css:76-80` `.dark .ui-modern.ui-modern { --m-bg: #000000; --m-surface: #1C1C1E … }`. `m-embed` (klasik gömme) modern temanın (`mt-*`) lacivert değerlerini almıyor, `modern.css:106-113` yalnız vurgu rengini eşliyor.
- Kapsam: arayüzün tamamı (klasik içindeki modern parçalar)
- Doğrulama: aday (5 ekranda, 3 renk temasında, iki sistem tercihinde)
- Devir: yok

### UI-GRS-05 · Modern kenar çubuğunda "Projeler" bölümü 800–900 px yükseklikte kayboluyor ve kaydırma ipucu yok
- Önem: K3
- Ekran: Modern kenar çubuğu › Projeler          Arayüz: modern
- Koşul: sistem teması=açık/koyu · görünüm ayarı=Gündüz/Gece · renk teması=bubble (tamamen gizli), clay (yarım kesik satır), aurora (sığıyor)
         ekran=1280×800 (iki proje de gizli), 1440×900 (ikinci proje gizli), 1920×1080 (sorun yok) · rol=py · veri=pilot
- Adımlar: 1. Modern arayüzü 1440×900'de aç (PY Burak'ın 2 projesi var). 2. Kenar çubuğundaki "Projeler" listesine bak. 3. 1280×800'de tekrarla.
- Beklenen: Liste sığmıyorsa kaydırılabilir olduğu görünür (alt kenarda solma ya da gölge, kaydırma çubuğu, "+1 proje" gibi bir sayaç), ya da gezinme bölümü sıkıştırılır.
- Gözlenen (insan dili): 1440×900'de listede yalnız PUSULA görünüyor. Altında Asistan'a kadar boş bir alan var, NEHİR orada değilmiş gibi. Kil temasında NEHİR satırı yatay olarak ortadan biçilmiş (yazının yalnız üst yarısı görünüyor). 1280×800'de "Projeler" başlığı bile yok: Wrapped'tan sonra doğrudan Asistan geliyor. Kullanıcı kenar çubuğundan proje açılabildiğini hiç öğrenmeyebilir.
- Kanıt: `ekran/modern-acik-gunduz-bubble-kenar-800.png`, `ekran/modern-acik-gunduz-bubble-kenar-900.png`, `ekran/modern-acik-gunduz-bubble-kenar-1080.png`, `ekran/modern-acik-gece-clay-tahsis.png` (biçilmiş satır), `ekran/modern-acik-gece-bubble-portfoy.png` · ölçüm: kaydırma kabı 535 px, içerik 33 px (900) / 133 px (800) taşıyor; görünür oran PUSULA %100 / NEHİR %25 (900), ikisi de %0 (800); `mask-image: none`, görünür kaydırma çubuğu yok.
- Olası kök neden: `components/modern/ModernSidebar.tsx:200` (`flex-1 min-h-0 overflow-y-auto`: gezinme + projeler tek kaydırma kabında, ipucu yok).
- Kapsam: arayüzün tamamı (modern)
- Doğrulama: aday (3 yükseklikte ölçüldü, 3 temada görüldü)
- Devir: Ece: dar ekran ve yakınlaştırmada (%200) Projeler'e klavyeyle ulaşılabiliyor mu? Tolga: çok projeli (`aşırı`) veride liste nasıl?

### UI-GRS-06 · Takvim lejantı ve risk matrisi bölge tonları yüzeyden ayrılmıyor
- Önem: K3
- Ekran: Takvim (lejant: Uygun / Dolu / Aşırı / İzin), Risk raporu › Portföy risk matrisi          Arayüz: modern (klasikte gömülü hâli de aynı)
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Gündüz ve Gece · renk teması=bubble
         ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Takvim'i aç. 2. Tablonun altındaki lejanta bak. 3. Risk raporu › matrisin boş hücrelerine bak (yeşil/turuncu/kırmızı bölgeler).
- Beklenen: Lejant karesi en az 3:1 ile yüzeyden ayrılır (anlam taşıyan grafik öğe). Bölgeler ton farkının yanında ayrıca açıklıkla da ayırt edilir.
- Gözlenen (insan dili): Gündüz'de lejant kareleri beyaz kartın üstünde pastel lekeler: "Dolu" ile "İzin" kareleri neredeyse görünmüyor. Gece'de kareler %16 saydam ve kart zemininde kaybolup çamur rengi noktalara dönüyor. Risk matrisinde Gece'de "orta" (kahverengi) ve "yüksek" (mürdüm) bölgeler birbirine çok yakın. Gündüz'de üç bölge aynı açıklıkta pastel, yalnız renk tonuyla ayrılıyor.
- Kanıt: `ekran/modern-koyu-gunduz-bubble-takvim.png`, `ekran/modern-acik-gece-bubble-takvim.png`, `ekran/modern-koyu-gece-bubble-risk.png`, `ekran/modern-acik-gunduz-bubble-risk.png` · ölçüm: lejant/kart Gündüz Uygun 1,14 · Dolu 1,11 · Aşırı 1,18 · İzin 1,19:1. Gece kareleri `rgba(…, 0.16)`. Matris (piksel): Gece yeşil/kart 1,37, turuncu/kart 1,34, kırmızı/kart 1,17, turuncu/kırmızı 1,15, yeşil/turuncu 1,02. Gündüz bölge/kart 1,06–1,12.
- Olası kök neden: `components/modern/ModernCalendar.tsx:246-249` (lejant `m-tone-*` dolgu tonlarını kullanıyor) + `styles/modern.css:326-328` (`--m-*-tint`). Lejant için hücre tonu değil "ink" rengi ya da kenarlık gerekir.
- Kapsam: tek ekran (iki ekran, aynı ton sistemi)
- Doğrulama: aday
- Devir: Ece: protanopi/deuteranopi süzgecinde Dolu/Aşırı ve matrisin orta/yüksek bölgesi ayırt ediliyor mu?

### UI-GRS-07 · "Gün Batımı" renk temasında Beklentiler'in "Normal" önceliği turuncu oluyor ve "Önemli"den ayırt edilmiyor
- Önem: K3
- Ekran: Beklentiler (öncelik kartları, grup başlıkları, satırlar)          Arayüz: klasik (gömülü modern ekran)
- Koşul: sistem teması=açık · görünüm ayarı=Gündüz ve Gece · renk teması=orange (Gün Batımı)
         ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Ayarlar › Klasik › Gün Batımı. 2. Beklentiler'i aç. 3. Kritik / Önemli / Normal kartlarının noktalarına bak.
- Beklenen: Öncelik renkleri anlam rengidir ve temadan bağımsız kalır ("aynı anlam aynı renk"). Normal, Önemli'den açıkça ayrılır.
- Gözlenen (insan dili): Gök Mavisi temasında Normal mavi. Gün Batımı'nda Normal de turuncu oluyor: Önemli ile Normal kartlarının noktaları aynı turuncu ailesinden. Liste satırının solundaki şeritte de öncelik renkle okunuyor, bu temada ayırt edilmiyor. Zümrüt'te Normal yeşile dönüyor ve "iyi/tamam" anlamını çağrıştırıyor.
- Kanıt: `ekran/classic-acik-gece-orange-beklentiler.png`, `ekran/classic-acik-gunduz-orange-beklentiler.png`, karşılaştırma `ekran/modern-acik-gunduz-bubble-beklentiler.png` · ölçüm (nokta zemin rengi): Gün Batımı Gündüz Önemli rgb(224,120,0) / Normal rgb(181,71,8). Gece Önemli #FF9F0A / Normal #FF9F5A. Cam'da Normal rgb(43,82,199).
- Olası kök neden: `components/modern/ModernExpectations.tsx:30` `normal: { tone: 'm-tone-accent', dot: 'var(--m-accent)' … }`: anlam rengi tema vurgusuna bağlanmış. `styles/modern.css:110,113` turuncu tema vurgusu.
- Kapsam: tek ekran (vurgu rengini anlam rengi olarak kullanan başka yerler de olabilir)
- Doğrulama: aday (Gündüz ve Gece'de, 6 tema karşılaştırıldı)
- Devir: Ece: renk körlüğünde öncelik yalnız renge mi dayanıyor?

### UI-GRS-08 · Klasik Portföy kartında güncelleme tarihi iki modda da okunmuyor, "Yolunda" rozeti eşiğin altında
- Önem: K2
- Ekran: Klasik Portföy › proje kartı alt satırı ve durum rozeti          Arayüz: klasik
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Gündüz ve Gece · renk teması=hepsi
         ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Klasik Portföy'ü aç. 2. Kartın sol altındaki saat simgeli tarihe ve başlığın altındaki yeşil "Yolunda" rozetine bak. 3. Gece'de tekrarla.
- Beklenen: Tarih ikincil bilgi olarak bile en az 4,5:1 olur. Rozet yazısı okunur.
- Gözlenen (insan dili): Gündüz'de "16.10.2026" beyaz kartta çok açık gri bir iz: göz kısınca yok. Gece'de koyu gri kartta koyu gri yazı, yine yok. Gece için seçilen ton Gündüz'den daha da koyu (ters yönde). Yeşil "Yolunda" rozetindeki beyaz yazı iki modda da eşiğin altında.
- Kanıt: `ekran/classic-acik-gunduz-classic-portfoy.png`, `ekran/classic-koyu-gece-classic-portfoy.png`, `ekran/classic-acik-sistem-classic-ust-cubuk-1280.png` · ölçüm: tarih #D1D5DB/#FFFFFF **1,47:1** (Gündüz), #4B5563/#1F2937 **1,94:1** (Gece); "Yolunda" #FFFFFF/#10B981 2,54:1. Klasik Portföy Gündüz'de 30/77 metin eşiğin altında.
- Olası kök neden: `components/PortfolioView.tsx:223` `text-gray-300 dark:text-gray-600`. Rozet: `components/PortfolioView.tsx:37` (`green: '#10b981'` zemin, beyaz yazı).
- Kapsam: tek ekran
- Doğrulama: aday (2 sistem × 2 görünüm × 4 renk teması)
- Devir: yok

### UI-GRS-09 · Klasik İşgücü Tahsisi: kilitli plan değerleri Gündüz'de okunmuyor, Gece'de kilitli olduğu hiç görünmüyor
- Önem: K2
- Ekran: Klasik Tahsis › Tahsis Tablosu (onaya gönderilmiş, kilitli plan)          Arayüz: klasik
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Gündüz ve Gece · renk teması=classic, orange, purple
         ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Klasik arayüzde Tahsis'i aç (PUSULA planı onaya gönderilmiş, tablo kilitli). 2. Aylık AA hücrelerini oku. 3. Gece'ye geçip tekrar bak.
- Beklenen: Kilitli değerler okunabilir kalır (salt okunur, ama yine veri). Kilit durumu iki modda aynı biçimde gösterilir.
- Gözlenen (insan dili): Gündüz'de tablonun bütün hücreleri soluk gri kutularda soluk gri rakamlar: ekranın ana verisi göz kısınca tek bir gri doku. Gece'de aynı hücreler parlak beyaz rakamla, düzenlenebilir görünüyor. Kilitli olduğunu yalnız üstteki sarı uyarı satırı söylüyor. Yani bir modda okunmuyor, ötekinde durum ipucu kayıp.
- Kanıt: `ekran/classic-acik-gunduz-orange-tahsis.png`, `ekran/classic-acik-gunduz-classic-tahsis.png`, `ekran/classic-acik-gece-purple-tahsis.png` · ölçüm: hücre yazısı #9CA3AF/#F9FAFB **2,43:1** (Gündüz). Klasik Tahsis Gündüz'de 135/317 metin (Gün Batımı'nda 181/317) eşiğin altında. Gece'de hücre yazısı `dark:text-gray-200`.
- Olası kök neden: `components/AllocationView.tsx:268` `disabled:text-gray-400` (Gündüz) ve aynı öğedeki `dark:text-gray-200`. Tailwind sıralamasında `dark:` değişkeni `disabled:` değişkenini eziyor, Gece'de devre dışı görünümü hiç uygulanmıyor.
- Kapsam: tek ekran
- Doğrulama: aday (3 renk temasında)
- Devir: Ece: ekran okuyucu bu hücreleri "devre dışı düzenleme alanı" diye mi okuyor, değer okunuyor mu?

### UI-GRS-10 · Wrapped kahraman kartında süsler içerikle çakışıyor: yeşil yay "indir" düğmesinin üstünden geçiyor, büyük sayı pembe dairede soluk
- Önem: K3
- Ekran: Wrapped › Örnek veriyle önizle › kahraman kartı          Arayüz: modern (klasikte gömülü hâli de)
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Gündüz ve Gece · renk teması=bubble
         ekran=1440×900 · rol=py · veri=pilot (örnek veri)
- Adımlar: 1. Wrapped'ı aç. 2. "Örnek veriyle önizle"ye bas. 3. Mor/pembe kahraman kartına bak.
- Beklenen: Süs şekilleri (çizgiler, daire, yay) metin ve düğmelerin arkasında, onlara değmeden kalır. Ana sayı zeminle en az 3:1 ayrılır.
- Gözlenen (insan dili): Yeşil yay "Sunumu video olarak indir" düğmesinin sağ ucunu kesiyor: "indir" kelimesi yeşil şeridin üstünde. Sarı "1.575" sayısının yarısı pembe dairenin üstünde ve orada parlıyor ama keskinliğini kaybediyor. Düğme ile süs aynı düzlemdeymiş gibi görünüyor.
- Kanıt: `ekran/modern-koyu-gunduz-bubble-wrapped-ornek.png`, `ekran/modern-acik-gece-bubble-wrapped-ornek.png` · ölçüm (piksel): sarı #FFE251 / pembe #FF54DA **2,16:1** (büyük yazı için gereken 3:1). "saat" beyaz/pembe 5,5:1.
- Olası kök neden: `components/modern/ModernWrapped.tsx:153` (`wr-deco` katmanı), `:837-861` (kahraman kartı, `wr-hero-num`), `styles/modern.css:861-867` (`.wr-hero::after`).
- Kapsam: tek ekran
- Doğrulama: aday (iki modda aynı)
- Devir: Tolga: uzun adlı kişi, 5+ haneli saat ve dar ekranda süsler daha çok çakışıyor mu?

### UI-GRS-11 · Koyu modda açılır menüler alttaki karttan ayrılmıyor
- Önem: K4
- Ekran: Ekip ve tahsis › Araçlar menüsü (aynı `m-pop` yüzeyi başka menülerde de var)          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Gece · renk teması=bubble
         ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Gece modunda Ekip ve tahsis'i aç. 2. Sağ üstteki "Araçlar"a bas. 3. Menünün sol kenarının "Atıl" kartıyla kesiştiği yere bak, gözünü kıs.
- Beklenen: Menü kendi kenarıyla ya da belirgin bir açıklık farkıyla altındaki karttan ayrılır (koyu zeminde siyah gölge görünmez).
- Gözlenen (insan dili): Menü "Atıl" kartının üstüne biniyor. Kartın yazısı ("kişinin…") menünün kenarında kesiliyor ama menünün nerede başladığını yalnız bu kesik yazı söylüyor. Bulanık görüntüde menü ile kart tek bir lacivert blok.
- Kanıt: `ekran/modern-acik-gece-bubble-tahsis-araclar-menu.png`, `ekran/modern-acik-gece-bubble-tahsis-araclar-menu-bulanik.png` · ölçüm: menü #202B44 / kart #1A243D ≈ 1,1:1, kenarlık 0 px. Gölge `rgba(3,8,20,.51) 0 20px 58px` (koyu zeminde görünmüyor), üstte yalnız 1 px'lik iç parlama.
- Olası kök neden: `styles/modern.css:97` (`--m-pop-shadow` Gece'de yalnız gölge), `components/modern/ModernSidebar.tsx:126` ile aynı `m-pop` yüzeyi. Pro temasında 1 px'lik halka var (`modern.css:198`), Cam'da yok.
- Kapsam: arayüzün tamamı (modern Cam, Gece)
- Doğrulama: aday
- Devir: Ece: bu menü Esc ile kapanmıyor (ayrıntı devir.md'de).

### UI-GRS-12 · Ayarlar penceresi Gece'de gündüz parçaları taşıyor: tema önizlemeleri hep açık, klasikte seçili renk kartı açık mavi
- Önem: K4
- Ekran: Uygulama Ayarları penceresi › Arayüz / Görünüm & Tema / Görünüm & Renk          Arayüz: modern ve klasik
- Koşul: sistem teması=açık · görünüm ayarı=Gece · renk teması=bubble, classic
         ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Ayarlar'ı aç, Gece'yi seç. 2. Klasik/Modern ve Cam/Aurora/Pro/Kil önizleme kartlarına bak. 3. Klasik arayüzde seçili "Gök Mavisi" kartına bak.
- Beklenen: Önizlemeler seçili moda göre (Gece'de koyu) çizilir. Seçili renk kartı koyu pencerenin içinde koyu bir vurgu tonu alır.
- Gözlenen (insan dili): Pencere koyulaşıyor ama altı önizleme küçük gündüz ekranları olarak kalıyor. Kullanıcı Kil'in gecede nasıl duracağını göremiyor, koyu pencerede beyaz dikdörtgenler en parlak öğe oluyor. Klasikte seçili "Gök Mavisi" kartı koyu pencerenin ortasında açık mavi bir hap: Gündüz'den kalmış gibi.
- Kanıt: `ekran/modern-acik-gece-bubble-ayarlar-penceresi.png`, `ekran/classic-acik-gece-x-ayarlar-gorunum-tiklandi.png`
- Olası kök neden: `components/SettingsModal.tsx:262` (seçili renk kartı `bg-primary/5 …`, Gece karşılığı yok), önizleme çizimleri aynı dosyada sabit açık renkli.
- Kapsam: tek ekran (pencere)
- Doğrulama: aday
- Devir: yok

---

## Kısa notlar

1. Proje Ayarlar › Jira sekmesi, Gündüz: giriş alanlarının yer tutucusu (#9CA3AF / #FCFDFF) ≈ 2,5:1 (`modern-koyu-gunduz-bubble-jira-sekmesi-1.png`). Sekme iki modda da düzgün, göz kısma testini geçiyor ✓.
2. Ayarlar penceresinde "VERİLERİ SIFIRLA" kırmızı yazısı Gece'de 2,92:1 (modern) / 3,04:1 (klasik).
3. Ayarlar'da "Gece" (görünüm) ile "Gece Moru" (renk teması) adları çakışıyor. Erişilebilir adla arayan "Gece" yanlış düğmeyi bulabiliyor (Cem'e).
4. Whiteboard tuvali Cam/Gece'de nötr siyaha yakın (#141416). Uygulamanın lacivert ailesinden kopuk (`modern-acik-gece-bubble-whiteboard-risk.png`).
5. Proje sekmelerinde seçili sekme mavi hap, proje Ayarlar penceresindeki sekmelerde koyu hap: iki farklı "seçili" dili.
6. Kil/Gece'de seçili segment ("Tahsis", "Plan") şeritten daha koyu: seçim öteki temalardan daha zayıf okunuyor.
7. Klasikteki yüzen Asistan düğmesi renk temasından bağımsız hep mor. Tahsis'te "Yıllık" sütunu ve çöp kutusu simgelerinin üstüne biniyor (Tolga'ya).
8. Haftalık rapor yazma ekranında yapışkan alt çubuk sağ sütunun (Kaynaklar) içeriğini kesiyor, altından yazı sızıyor.
9. Klasik Portföy'de Gündüz'de "⌘K" (2,31:1), "Çoklu Proje & Program Yönetimi" alt başlığı (2,43:1), kart içi küçük etiketler (2,43:1).
10. Modern Gündüz'de kart/zemin ölçümü 1,06–1,10:1 ama göz kısma testinde kartlar gölge ve kenarla ayrılıyor ✓ (`modern-koyu-gunduz-bubble-portfoy-bulanik.png`).
11. Sistem modunda işletim sistemi tercihi canlı değişince ekran anında dönüyor, `theme-color` güncelleniyor ✓.
12. Boş veri setinde modern ve klasik Portföy/Risk boş durumları iki modda da düzgün ✓ (`modern-acik-gece-bubble-bos-portfoy.png`).
13. Ölçüm aracı: `kontrastTara` degrade zeminli düğmeleri ve degrade yazıyı yanlış işaretliyor (bkz. özet). Ortak betikte `background-image` için uyarı alanı yararlı olur.
