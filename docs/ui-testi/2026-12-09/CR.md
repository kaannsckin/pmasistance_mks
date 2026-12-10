# UI/UX iyileştirme değişiklik talepleri (CR) · 2026-12-09

Çarpışma testinin üçüncü koşusundan sonra üç ajandan, Deniz (görsel), Cem (akış) ve Ece (erişilebilirlik), hata düzeltmelerinin ötesinde iyileştirme önerileri alındı. Ajanlar 24 öneri yazdı; birleştirilince **14 CR** kaldı (klasik arayüz kararından sonra 14 + 1; klasik CR'ı kapatıldı). Her CR bu koşuda görülen ekranlara ve ölçümlere dayanır. Ajanların tam metni: `tur1/<ajan>/cr.md`; Deniz'in önce/sonra maketleri: `kanit/cr/`.

**Ana gözlem:** Üç ajan birbirinden habersiz aynı üç konuya vardı: kayıt güveni ("kaydedildi mi?"), telefonda alt bölge ve ortak pencere/menü katmanı. 72 bulgunun yaklaşık yarısı bu üç kök nedenden çıkıyor. Bu yüzden bu üç konu, hata hata düzeltmek yerine ortak bileşen olarak ele alınmalı.

## Öncelik özeti

| # | CR | Kaynak | Etki | Çaba | Kapattığı bulgular |
|---|---|---|---|---|---|
| 1 | Kaydetme ve geri bildirim sözleşmesi | AKS-03, GRS-02, ERS-02 | Yüksek | M | UI-AKS-16 (K1), UI-KRC-12, -09, -14, UI-AKS-11 = UI-ERS-06, UI-AKS-07, UI-GRS-17, UI-ERS-18 |
| 2 | Telefon "saha kipi": role göre alt gezinme ve eylem çubuğu yuvası | AKS-04, ERS-03 | Yüksek | M | UI-AKS-16 (K1), UI-GRS-18, UI-ERS-09, -10, -11, UI-AKS-09 |
| 3 | Ortak katman sistemi: davranış (odak) ve yüzey (opaklık) | ERS-01, GRS-01 | Yüksek | M | UI-ERS-01, -02, -07, -08, -11, -17, UI-GRS-11, -13, -16, -18 |
| 4 | Proje sağlığının tek tanımı ve "Neden?" açıklaması | AKS-01 | Yüksek | M | UI-AKS-01, -08, -14 |
| 5 | Ayarlar: hemen uygulanan / uygula ayrımı, canlı önizleme, tehlikeli bölge | AKS-08, GRS-08 | Orta | S | UI-KRC-01'in tetiği, UI-GRS-03 = UI-AKS-18, UI-GRS-12, UI-ERS-19 |
| 6 | Kenar çubuğu: sabit ana gezinme, Projeler bölümü kendi kaydırmasıyla | GRS-07 | Orta | S | UI-GRS-05 = UI-AKS-09 = UI-ERS-10 |
| 7 | Yalnız renge dayanmayan durum dili (`StatusMark`, anlam paleti) | ERS-04, GRS-05 | Yüksek | M | UI-ERS-03, -05, -12, -16, UI-GRS-06, -07, UI-KRC-05'in görsel tarafı |
| 8 | Tasarlanmış açılış kabuğu ve kurtarma ekranı | GRS-03 | Yüksek | M | UI-KRC-02, -06'nın kullanıcıya görünen yüzü, UI-GRS-14 |
| 9 | Erişilebilirlik ve cihaz denetimi CI'da | ERS-08 | Yüksek | M | Geri dönüşleri önler (bu koşuda 41 bulgu Kasım'dan geri geldi) |
| 10 | Terim sözlüğü ve durum kovaları tek kaynaktan | AKS-06 | Orta | M | UI-AKS-10, -15, -17, -19 |
| 11 | Her görünümün adresi olsun; klavye gezinme katmanı (içeriğe atla, sayfa geçişinde odak) | AKS-07, ERS-06 | Orta | M | UI-AKS-12, UI-ERS-07, -08, -09, -14 |
| 12 | Geniş tablolar için ortak düzen | GRS-04 | Orta | M | UI-KRC-10, -11, UI-GRS-15 |
| 13 | Haftalık ritüel tek akışta: "Haftayı bitir" görünür, Jira yokken de çalışır | AKS-05 | Yüksek | L | UI-AKS-03, -04, -05, -06, -13 |
| 14 | Rol bazlı "Bugün" ana ekranı | AKS-02 | Yüksek | L | UI-AKS-08, -15; günlük işler 3–6 tıktan 0–1 tıka |
| — | ~~Klasik arayüz: tek tema mimarisi ve duyarlı gezinme~~ · kapatıldı, klasik atıl kalır | GRS-06, ERS-07 | — | — | kapsam dışı |
| 15 | Odak ve zorlu renk belirteçleri (yalnız modern) | ERS-05 | Orta | M | UI-ERS-04, -05, -13 |

## Önerilen sıra

0. **Ön koşul:** Kasım düzeltmelerinin main'e alınması (`RAPOR.md` › Kasım düzeltmeleri ve main). CR 3, 5 ve 7 o düzeltmelerin üstüne kurulur.
1. **Hızlı ve güvenlik:** CR 5 ve 6 (ikisi de S). CR 5, K1 bulgusu UI-KRC-01'in arayüzdeki tetiğini görünür kılıyor.
2. **Ortak katman:** CR 1, 2, 3. Telefondaki K1 adayı (UI-AKS-16) ve bulguların yaklaşık yarısı bu üç CR'a bağlı. Aynı haftada yapılmalı: üçü de kabuk düzenine, bildirime ve gezinme korumasına dokunuyor.
3. **Güven ve okuma:** CR 4, 7, 8, ardından CR 9 (yapılan düzeltmeyi kalıcı kılar).
4. **Sürtünme:** CR 10, 11, 12, 15.
5. **Ürün işleri:** CR 13 ve 14. İkisi de L; tasarım incelemesiyle başlamalı.

## Karar gerektirenler

- **Klasik arayüz: karar verildi (10 Aralık), atıl kalır.** Klasik arayüze yatırım yapılmaz; tek tema mimarisi, klasik için duyarlı gezinme ve klasik tema belirteçleri CR'ı kapatıldı. Yalnız klasikte görülen 10 bulgudan 9'u kapsam dışına alındı (UI-ERS-15, UI-GRS-01, -02, -04, -07, -08, -09, UI-ERS-16, UI-AKS-10). **UI-KRC-13 kapsamda kalır:** klasik Portföy'de PY projesini onaysız devredip kaybediyor; bu bir veri bütünlüğü sorunu ve klasik açık kaldıkça yaşanabilir. Modern arayüzde açılışta klasik üst çubuğun görünmesi (UI-GRS-14) modern bulgusu olarak CR 8'de kalır.
- **Yeni bağımlılık.** CR 9 için `@axe-core/playwright` (geliştirme bağımlılığı) ve CI'da Chromium kurulumu gerekiyor.
- **PY'nin elle verdiği durum.** CR 4'te proje sağlığını hesaplanan skor belirler; PY'nin elle seçtiği durum ayrı bir "PY görüşü" etiketi olarak kalır. Bu, ekranlarda gösterilen ana durumun kaynağını değiştiren bir ürün kararıdır.

## CR'lar

### CR 1 · Kaydetme ve geri bildirim sözleşmesi
Üç ajan ayrı ayrı önerdi. Her yazma işi (görev, risk, görüşme, beklenti, rapor, tahsis, ayar) aynı biçimde onay verir: görünür bildirim ("Göster" / "Geri al"), ekran okuyucuya duyuru (tek canlı bölge) ve düzenleme ekranlarında aynı yerde duran tek bir kayıt durumu rozeti ("Kaydedilmemiş değişiklik" / "Kaydedildi 14:02"). Uygulama genelinde bir gezinme koruması kaydedilmemiş taslaktan çıkmadan önce sorar: kenar çubuğu, alt gezinme, Geri tuşu, yenileme, Esc. Pencere kapanınca odak açan öğeye döner.
- **Kabul:** Telefonda ve masaüstünde yazılmış rapor hiçbir gezinme yolunda sorusuz kaybolmaz. Görev ekledikten sonra görevi bulmak için gereken ek tık 2'den 0'a iner. Her kayıt ekran okuyucuda bir kez duyurulur.
- **Olası dosyalar:** `components/modern/ui.tsx`, `App.tsx` (bildirim), `components/modern/weekly/ReportEditor.tsx`, `components/modern/TaskFormSheet.tsx`; yeni `SaveState` bileşeni.

### CR 2 · Telefon "saha kipi"
Alt gezinme role göre dolar. Bugün dört rolde de "Portföy | Tahsis | Takvim | Menü" var; PY'nin haftalık raporu çubukta yok. Sayfanın yapışkan eylem çubuğu, alt gezinmenin üstünde ayrılmış bir yuvaya (`--dock-h`) taşınır. Projeye geçince sayfa en üstten açılır. %200 yakınlaştırmada sabit çubuklar görünen alanın en çok %20'sini kaplar (bugün %36).
- **Kabul:** 360, 375 ve 414 px'te "Bölüm sorumlusuna gönder" her kaydırma konumunda tıklanabilir. PY rapora 1 dokunuşla ulaşır (bugün 2).
- **Olası dosyalar:** `components/modern/MobileDock.tsx`, `styles/glass.css`, haftalık rapor editörü.

### CR 3 · Ortak katman sistemi
**Davranış (Ece):** Pencere, menü, çekmece ve palet için tek odak sözleşmesi: açılınca odak içeri girer, Tab içeride döner, Esc kapatır, odak açan düğmeye geri döner, tıklamayı yutan görünmez örtü kalmaz. Aynı menü kalıbı bugün en az 9 yerde ayrı ayrı yazılmış. **Yüzey (Deniz):** Kart, yüzen katman ve sabit çubuk ayrı belirteçlerle çizilir. Yüzen katman her temada opaktır; durum tonu bunun üstüne biner. Gece'deki saydam bildirim, pencere ve menü sorunları tek yerden çözülür.
- **Kabul:** Uygulamadaki bütün pencere ve menüler tek bileşenden gelir. Gece'de hiçbir yüzen katmanın arkasındaki yazı okunmaz. Ayarlar açılınca odak ilk denetime gelir (bugün ilk düğmeye 58 Tab), Esc pencereyi kapatır.
- **Maket:** `kanit/cr/cr01-bildirim-karsilastirma.jpg`, `kanit/cr/cr01-katman-karsilastirma.jpg`.

### CR 4 · Proje sağlığının tek tanımı
Portföy, Yönetim, proje rozeti ve "Dikkat gerektirenler" aynı hesaplanan skoru okur. Her rozetin "Neden?" açıklaması vardır (ör. "23 görev termini geçti · SPI 0,82"). PY'nin elle verdiği durum ayrı bir "PY görüşü" etiketi olur. PY'nin portföyünde başka PY'lerin projeleri ayrı bir bölümde durur.
- **Kabul:** Aynı proje bütün ekranlarda aynı durumu ve aynı sayıyı gösterir. Üst KPI ("Kritik proje yok") ile alttaki liste çelişmez.
- **Olası dosyalar:** `components/modern/ModernPortfolio.tsx`, `components/modern/ModernExecutive.tsx`, sağlık skoru yardımcıları.

### CR 5 · Ayarlar: davranışı tahmin edilebilir, veriyi silen ayarlar ayrı
Görünüm ve renk teması seçilince canlı önizleme gösterilir. "Vazgeç" bütün seçimleri geri alır. Veriyi silen ya da yazmayı durduran ayarlar (Yerel Kayıt, Verileri sıfırla) ayrı bir "tehlikeli bölge"de durur, sonucunu açıkça yazar ve onay ister.
- **Kabul:** Vazgeç'ten sonra ekran açılıştaki gibidir. Tehlikeli bölgedeki her eylem ne olacağını (ör. "5 proje silinecek") söyleyen bir onay ister.
- **Olası dosyalar:** `components/SettingsModal.tsx`, `App.tsx` onay akışı.

### CR 6 · Kenar çubuğu
Ana gezinme sabit kalır. Projeler bölümü kendi kaydırmasıyla, solma ipucuyla ve 8'den fazla projede bir süzme kutusuyla gelir.
- **Kabul:** 800 ve 900 px yükseklikte Projeler bölümü ve en az 3 proje görünür.

### CR 7 · Yalnız renge dayanmayan durum dili
Tek bir `StatusMark` bileşeni durumu renk, simge ve kısa yazıyla birlikte verir. Ayrı bir anlam paleti tanımlanır: aşırı yük, geçersiz giriş, önem ve risk düzeyi birbirinden ve vurgu renginden ayrılır. Takvim doluluğu, risk matrisi, Beklentiler, Dashboard lejantları ve klasik segmentler buna taşınır.
- **Kabul:** Döteranopi, protanopi ve gri tonlama süzgeçlerinde "Aşırı" ile "Uygun", "Düşük" ile "Yüksek" ayırt edilir. Zorlu renk modunda lejant ve çubuklar görünür kalır.

### CR 8 · Açılış kabuğu ve kurtarma ekranı
Beyaz ekran ve sonsuz yükleme yerine iki temada tasarlanmış bir kart gelir: "Açılamadı, verileriniz silinmedi", "Sorunlu kaydı atlayarak aç", "Önce dışa aktar". Modern kullanıcı açılışta klasik üst çubuğu görmez.
- **Kabul:** Bozuk görev, bozuk `meta` ve engelli depo durumlarının üçünde de kullanıcı bir eylem görür ve veri yerinde kalır.
- **Maket:** `kanit/cr/cr03-kurtarma-gece-karsilastirma.jpg`.

### CR 9 · Erişilebilirlik ve cihaz denetimi CI'da
Bu koşunun ölçümleri kalıcı teste dönüşür: axe taraması, katman sözleşmesi, örtülen dokunma hedefi, odak halkası ve dar ekranda taşma. Bugünkü ihlaller "kabul edilmiş borç" dosyasına yazılır; yalnız yeni ihlal işi kırar.
- **Kabul:** Bir PR, UI-AKS-16 ya da UI-ERS-02 benzeri bir geri dönüşü birleştirmeden önce yakalar.
- **Gerekli:** `@axe-core/playwright` geliştirme bağımlılığı, CI'da Chromium.

### CR 10 · Terim sözlüğü ve durum kovaları
Bir kavram tek adla anılır. Açık işler bugün üç ekranda üç adla ve iki ayrı sayıyla gruplanıyor. Kısaltmalar (SPI, CPI, AA) ilk görüldükleri yerde açıklanır. Klasik ve modern formlar aynı alan adlarını kullanır.

### CR 11 · Adres ve klavye gezinmesi
Her görünümün bir adresi olur (proje, sekme, açık görev): yenileyince kalınan yerde kalınır, bağlantı paylaşılabilir. Bu, CR 14'ün ve bildirimlerin de temeli. Bunun yanında "İçeriğe atla" bağlantısı, sayfa geçişinde odağın başlığa taşınması, kısayol haritası ve sekmelerde ok tuşlarıyla gezinme gelir.
- **Kabul:** Yenileme sonrası aynı proje ve sekme açılır. Ana içeriğe her ekranda 1 Tab'la ulaşılır (bugün 19).

### CR 12 · Geniş tablolar
Takvim, tahsis ve klasik tahsis tabloları ortak bir düzene geçer: ad sütunu yapışkan ve kısaltılmış, kaydırma kartın içinde.
- **Kabul:** `asiri` veri setinde hiçbir ekran sayfayı yatay kaydırmaz.
- **Maket:** `kanit/cr/cr04-takvim-karsilastirma.jpg`.

### CR 13 · Haftalık ritüel tek akışta
"Haftayı bitir" proje takviminde ve haftalık raporda görünür bir eylem olur. RC adlandırmasına bağlı kalmaz. Jira yokken elle karar girilerek tamamlanabilir; rapor taslağı bu akıştan hazır gelir.
- **Kabul:** PY, Jira bağlantısı olmadan haftayı en çok 3 adımda bitirir.

### CR 14 · Rol bazlı "Bugün" ana ekranı
Her rol açılışta kendi yapılacaklarını görür. PY: yazılmamış raporlar, geciken görevler, açık beklentiler. Bölüm sorumlusu: onay bekleyen raporlar ve planlar. Müdür: sağlığı bozulan projeler. PYB destek: eksik veri.
- **Kabul:** Ölçülen günlük işler 3–6 tıktan 0–1 tıka iner.

## Ek gözlem

Ece, hiçbir alana odaklanılmamışken klavyeyle "ship" yazınca Portföy'de bir kart açıldığını ve kapatılamadığını gördü (`App.tsx:620-650`, kısayol dinleyicisi). Bu bir bulgu; CR 11'deki kısayol haritasıyla birlikte ele alınmalı.
