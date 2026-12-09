# Ece (ui-erisim) · UI/UX değişiklik talepleri (CR) · 2026-12-09

Göz: klavye, ekran okuyucu, telefon/tablet, %200 yakınlaştırma, renk körlüğü, zorlu renk. Dayanak: bu koşunun Tur 1–2 bulguları ve CR için koşulan iki ek betik:
- `ece/betik/34-cr-telefon-ortu.mjs`: telefonda örtülen dokunma hedefi ve canlı bölge taraması (ham veri `ece/veri/cr-telefon-ortu.json`).
- `ece/betik/35-cr-yakin-kisayol.mjs`: %200'de sabit çubukların kapladığı alan, tek harfli kısayollar.

Yollar `ui-testi/2026-12-09/` altına göredir. Kod: main 26d7b1c.

Bu CR'lar hata düzeltmesi değil, hatanın tekrar doğmasını önleyecek ortak yapılardır. Bu koşuda 72 bulgunun 41'i Kasım'da da vardı (RAPOR.md). Erişilebilirlik bulgularının çoğu, her ekranın aynı davranışı (pencere, menü, bildirim, durum rengi) kendi başına yeniden yazmasından doğuyor.

---

### CR-ERS-01 · Ortak erişilebilir katman bileşenleri: Pencere, Menü, Çekmece, Palet
- Sorun / fırsat: Uygulamada açılıp kapanan her katman odağı kendi yönetiyor ve çoğu yönetmiyor. Bu koşuda gözlenenler:
  - Görev ayrıntısında odak arkada kaldı (UI-ERS-01, `ece/ekran/modern-acik-gorev-ayrinti.png`).
  - Uygulama Ayarları 58 Tab uzakta açılıyor ve Esc ile kapanmıyor (UI-ERS-02, `ece/ekran/modern-acik-ayarlar.png`). Klasik arayüzde de aynısı oldu (Tur 2, betik 27).
  - Komut paletinden Tab dışarı kaçıyor (UI-ERS-07).
  - Diğer, Araçlar, İçe / dışa aktar ve Sprint işlemleri menüleri Esc'i ve ok tuşlarını tanımıyor; kapanmayan saydam örtü sonraki tıklamayı yutuyor (UI-ERS-08, UI-ERS-17, `ece/ekran/modern-acik-sprint-islemleri-menu.png`).
  - Telefon çekmecesine odak geçmiyor; %200'de çekmecenin ilk öğesine 24. Tab'da ulaşılıyor (UI-ERS-11, `ece/ekran/modern-gece-yakin200-cekmece-tab25.png`).
  - Görüşme formunda odak pencereden çıkıp arka sayfaya gidiyor (UI-ERS-18, `ece/ekran/modern-acik-gorusme-formu.png`).

  `aria-haspopup="menu"` + `useState` + `fixed inset-0` kalıbı en az 9 yerde ayrı ayrı yazılmış: `ModernAllocation.tsx:225`, `ModernTaskList.tsx:263`, `ModernTimeline.tsx:95`, `ModernWhiteboard.tsx:225,246`, `ReportEditor.tsx:633`, `ModernExecutive.tsx:335`, `ModernRequests.tsx:137`, `ModernProjectHeader.tsx:148`.
- Öneri: `components/modern/ui.tsx` içinde dört ortak bileşen. Ekranlar katmanı yalnız bunlarla açar:
  - **`Dialog` / `Sheet`:**
    - açılınca ilk anlamlı alana ya da başlığa odaklanır;
    - Tab ve Shift+Tab pencerenin içinde döner;
    - Esc kapatır;
    - kapanınca odağı açan öğeye geri verir;
    - arka plana `inert` verir;
    - `aria-labelledby` ile başlığı bağlar (görev penceresinin adı "Görev" değil, "NHR-17 API geçidi…" olur).
  - **`Menu`:**
    - `aria-expanded`'ı yönetir;
    - açılınca ilk öğeye odaklanır; ↑ ↓ Home End ile gezilir, harf yazınca o harfle başlayan öğeye gidilir;
    - Esc kapatıp odağı düğmeye verir; Tab ve dış tıklama kapatır;
    - görünmez örtü yerine `pointerdown` dinleyicisi kullanır, böylece tıklama yutulmaz;
    - konumu ekrana sığdırır (Sprint menüsü 1440×900'de y=910'a taşmıştı).
  - **`Drawer`:** Dialog gibi davranır, hamburger düğmesinde `aria-expanded` olur.
  - **`CommandPalette`:** combobox kalıbını kullanır (`aria-activedescendant`, seçenek kimlikleri); kapanınca odağı geri verir.

  `SettingsModal`, `CommandPalette`, `TaskDetailSheet`, `ModernMeetings` ve dokuz menü bu bileşenlere taşınır.
- Kim kazanır: Yalnız klavye kullanan herkes (Cem'in ölçümünde Gece'ye geçmek 85 tuş tuttu, 57'si kör durak), ekran okuyucu kullanıcısı (`aria-modal` ile görünen odak artık çelişmez) ve Bluetooth klavyeli tablet kullanıcısı. Fare kullanıcısı da kazanır: yutulan tıklama kalmaz (Tolga ve Deniz'in betikleri bu örtüye takılıp durdu).
- Etki: Yüksek — bu koşudaki 9 klavye bulgusunun kök nedenini tek yerde kapatır, yeni ekranlara da kendiliğinden geçer.
- Çaba: M — dört bileşen ve yaklaşık 15 çağrı yeri. Olası dosyalar: `components/modern/ui.tsx`, `components/SettingsModal.tsx`, `components/CommandPalette.tsx`, `components/modern/TaskDetailSheet.tsx`, `ModernSidebar.tsx` ve yukarıdaki menüler.
- İlgili bulgular: UI-ERS-01, UI-ERS-02, UI-ERS-07, UI-ERS-08, UI-ERS-11, UI-ERS-17, UI-ERS-18 (odak kaçışı), UI-GRS-03 (Vazgeç'ten sonra odak `body`'de), UI-GRS-11 (menü yüzeyi).
- Kabul ölçütü:
  1. Playwright sözleşme testi: uygulamadaki her `aria-haspopup` düğmesi ve her `role="dialog"` için Enter → 200 ms içinde `document.activeElement` katmanın içinde. 30 Tab boyunca dışarı çıkmıyor. Esc → katman kapalı ve odak açan öğede.
  2. Kapanmış bir katmandan sonra sayfada `fixed inset-0` öğe kalmıyor; ilk tıklama hedefine ulaşıyor.
  3. Ayarlar penceresinin ilk alanına 1 Tab'da ulaşılıyor (bugün 58).
- Bağımlılık / risk: Kasım dalındaki `eeb79ae` (Ayarlar ve Sheet odağı) aynı dosyalara dokunuyor; önce o birleştirilmeli, CR üstüne kurulmalı. `inert`'i desteklemeyen eski tarayıcılar için yedek gerekir (Electron/exe sürümü güncel Chromium'la geliyorsa sorun yok).

### CR-ERS-02 · Geri bildirim sistemi: tek duyurucu, görünür bildirim, erişilebilir form doğrulaması
- Sorun / fırsat:
  - **Sonuç bildirilmiyor.** Telefonda taranan dört ekranın hiçbirinde canlı bölge (`aria-live`, `role=status`) yok (betik 34: Portföy, Dashboard, görev formu, haftalık rapor editörü; hepsi `canlı bölge=0`). Görev eklenince ne görünür bir onay ne bir duyuru var; odak `body`'ye düşüyor (UI-ERS-06 = UI-AKS-11, `ece/ekran/modern-acik-gorev-eklendi.png`). Gece'de de aynı (Tur 2, betik 33). "Kaydedilmedi" uyarısı soluk (UI-GRS-17).
  - **Form doğrulaması görünmüyor.** Görüşme formunda zorunlu alanlar işaretsiz. "Onaya gönder" `disabled` olduğu için Tab sırasında hiç yok. Nedeni sol alttaki bağlanmamış 13 px'lik satırda (UI-ERS-18). Boş kaydette "Görev adı gerekli." duyuruluyor, ama odak alana gitmiyor.
  - **Geri al bildirimi tek ekrana kapalı.** Uygulamada yalnız silme için bir geri al bildirimi var (`App.tsx` `showUndo`), başka işlem bunu kullanamıyor.
- Öneri:
  - **(a) Duyurucu:** kabukta tek bir `<Announcer>`: bir `role="status"` (polite) ve bir `role="alert"` (assertive) bölge, ve `useAnnounce()` kancası.
  - **(b) Bildirim:** `useToast()` ile görünür bildirim. Aynı metin duyurucuya da gider. İsteğe bağlı "Geri al" ve "Göster" eylemleri vardır. Süre en az 6 sn; odak ya da fare üstündeyken durur. `showUndo` buna taşınır.
  - **(c) Form sözleşmesi:** `Field` bileşeni `required` alınca:
    - etikete "zorunlu" işareti koyar;
    - alana `aria-required` verir;
    - hatayı `aria-describedby` ile bağlar;
    - gönderimde odağı ilk hatalı alana taşır.

    Gönder düğmeleri `disabled` yerine `aria-disabled="true"` taşır: odaklanabilir kalır, basınca eksikleri söyler.
  - **(d) Kural:** "kaydet / ekle / gönder / sil" yapan her eylem bir bildirim üretir.
- Kim kazanır: Ekran okuyucu kullanıcısı (bugün kaydettiğini hiç duymuyor). Toplantı arasında 10 dakikası olan PY: Cem "Kaydedildi mi?" sorusunu her akışta sordu. Telefonda sahadan rapor gönderen bölüm sorumlusu.
- Etki: Yüksek — "kaydedildi mi?" belirsizliği hem gören hem görmeyen kullanıcıda veri kaybı korkusu yaratıyor; Tur 1 ve Tur 2'de üç ajan ayrı ayrı yakaladı.
- Çaba: M — duyurucu ve bildirim küçük. Asıl iş çağrı yerlerini (görev, risk, görüşme, beklenti, rapor, tahsis, ayarlar) bağlamak. Olası dosyalar: `App.tsx` (kabuk, `showUndo`), `components/modern/ui.tsx` (`Field`), `TaskFormSheet.tsx`, `ModernMeetings.tsx:61-72`, `weekly/ReportEditor.tsx`.
- İlgili bulgular: UI-ERS-06, UI-AKS-11, UI-AKS-07, UI-GRS-17, UI-ERS-18, UI-ERS-04 (hata metninin odağa bağlanması).
- Kabul ölçütü:
  1. Görev ekle, görüşme gönder, rapor gönder ve tahsis kaydet akışlarının her birinde 1 sn içinde canlı bölgeye metin yazılıyor; Playwright `MutationObserver` ile ölçülür.
  2. Bütün formlarda zorunlu alanların %100'ü `aria-required` taşıyor; pasif gönder düğmeleri Tab sırasında bulunuyor.
  3. Hatalı gönderimden sonra `document.activeElement` ilk hatalı alan.
- Bağımlılık / risk: CR-ERS-01'deki odak geri verme ile birlikte tasarlanmalı: pencere kapanınca odak açan düğmeye döner, duyuru ondan sonra gelir. Fazla bildirim gürültü yapar: yalnız kullanıcının kendi eylemi bildirilmeli, otomatik eşitleme değil.

### CR-ERS-03 · Telefon ve %200 için "alt bölge" düzeni: alt gezinme ile yapışkan eylem çubuğu tek tasarım
- Sorun / fırsat: Telefonda ve %200 yakınlaştırmada ekranın altını üç ayrı sabit katman paylaşıyor: üst çubuk (56 px), sayfanın yapışkan eylem çubuğu (`ReportEditor.tsx:921`, `sticky bottom-3 z-30`) ve alt gezinme (`.m-mobile-dock`, `fixed`, z=35). Birbirlerinden habersizler:
  - Haftalık raporda "Bölüm sorumlusuna gönder"in ortasına dokunulunca parmağın altındaki öğe alt gezinmedeki "Tahsis" oluyor (betik 34'ün örtü taraması). Ekip ve tahsis açılıyor, yazılan rapor siliniyor (UI-AKS-16, K1 adayı, `cem/ekran/t2-375-burak-gonder-01-once-telefon-orta.png`).
  - Aynı editörde "Plan ekle" düğmesinin ortasında "Kaydet" çubuğu var.
  - %200'de (640×400) üç çubuk görünen alanın **%36**'sını kaplıyor, eylem çubuğu alt gezinmenin altına giriyor (`ece/ekran/cr-yakin200-haftalik-editor.png`). Portföy'de bu oran %29.
  - Klavyeyle gezen biri için odak bu çubukların altında kalabiliyor (WCAG 2.4.11).
- Öneri:
  - **Ortak yuva:** kabukta tek bir `MobileBottomRegion`. Alt gezinme ve sayfa eylemleri aynı yuvayı kullanır. Sayfa bir eylem çubuğu kaydederse (`useBottomActions([...])`) çubuk alt gezinmenin **üstüne** oturur; ya da düzenleme ekranlarında alt gezinme gizlenir, yerine "← Geri" konur (kaydedilmemiş iş varsa önce sorar).
  - **Tek yükseklik değişkeni:** yükseklik `--m-bottom-inset` CSS değişkeniyle yayınlanır, `env(safe-area-inset-bottom)` dahil. `scroll-padding-bottom` ve `scroll-margin` bu değişkenden hesaplanır; böylece odaklanan ya da kaydırılan öğe çubuğun altında kalmaz.
  - **Alçak ekranda küçülme:** yükseklik 480 CSS px'in altındaysa (yakınlaştırma, yatay telefon) üst çubuk kaydırınca gizlenir, eylem çubuğu tek satıra iner. Hedef: sabit çubuklar görünen alanın en çok %20'si.
  - **Ayrılırken uyarı:** kaydedilmemiş iş varken alt gezinme ve kenar çubuğu gezinmesi sorar.
- Kim kazanır: Sahada telefonla haftalık rapor gönderen PY ve bölüm sorumlusu (bugün iş fiilen yapılamıyor ve veri kayboluyor). Ekranı %200 büyüten kullanıcı (görünen alanın üçte biri geri gelir). Bluetooth klavyeli tablet kullanıcısı.
- Etki: Yüksek — PY'nin haftalık rutininin çekirdeğindeki tek K1 adayını ve aynı kalıbı kullanan bütün editörleri kalıcı olarak çözer.
- Çaba: M — kabuk yuvası ve CSS değişkeni küçük. Yapışkan çubuk kullanan editörlerin taşınması ve gezinme koruması orta. Olası dosyalar: `App.tsx` (mobil kabuk), `styles/glass.css:288-289`, `components/modern/weekly/ReportEditor.tsx:509-510,921`, `ModernSidebar.tsx`.
- İlgili bulgular: UI-AKS-16, UI-KRC-12, UI-KRC-09, UI-KRC-14 (kaydedilmemiş iş), UI-GRS-18 (telefonda saydam çubuklar), UI-ERS-09 (telefonda sayfa ortasından açılma), Tur 2 "%200'de çubuklar %31" notu.
- Kabul ölçütü:
  1. 360×640, 375×812, 414×896 ve 640×400'de her ekranda betik 34'teki taramayla örtülen dokunma hedefi sayısı 0. Kaydırınca üst çubuğun altına giren öğeler sayılmaz, alt bölgeye girenler sayılır.
  2. 640×400'de sabit çubukların kapladığı alan ≤ %20 (bugün %29–36).
  3. Kaydedilmemiş raporla alt gezinmeye dokununca onay sorusu çıkıyor; Vazgeç rapor içeriğini koruyor.
- Bağımlılık / risk: CR-ERS-07 (gezinme sözleşmesi) ile birlikte tasarlanmalı. iOS Safari'de `100vh` / güvenli alan davranışı gerçek cihazda denenmeli. Kasım dalındaki `81204cd` (gezinme koruması) ile çakışabilir.

### CR-ERS-04 · Yalnız renge dayanmayan durum dili: `StatusMark` ve anlam paleti
- Sorun / fırsat: Durum (aşırı yük, risk düzeyi, öncelik, seçili kip) birçok ekranda yalnız renk tonuyla anlatılıyor, ve ton bazen temaya bağlı:
  - **Takvim ısı haritası:** "kapasite aşıldı" yalnız pembe; döteranopide Aşırı ile Uygun aynı bej (Gündüz) ya da aynı haki (Gece). Hücredeki sayı ters yönü gösteriyor: aşırı yüklü kişi 0,7, uygun kişi 0,8 (UI-ERS-03; `ece/ekran/modern-deuteranopi-takvim-ekip.png`, `ece/ekran/modern-gece-deuteranopi-takvim-ekip.png`). Cem bu ekranda döteranopi süzgeciyle aşırı yüklü kişiyi bulamadı.
  - **Risk matrisi:** lejantta Düşük ile Yüksek aynı renk (UI-ERS-12, `ece/ekran/modern-gece-deuteranopi-risk-raporu.png`).
  - **Lejant kareleri:** 1,1–1,2:1 ve %16 saydam (UI-GRS-06).
  - **Öncelik:** Gün Batımı temasında "Normal" turuncuya dönüyor (UI-GRS-07); döteranopide Kritik ile Önemli her temada aynı zeytin rengi (`ece/ekran/klasik-gunduz-classic-beklentiler-deuteranopi.png`).
  - **Seçili kip:** klasik tahsiste seçili kip ne gözle ne ekran okuyucuyla anlaşılıyor (UI-ERS-16).

  İyi örnek uygulamanın içinde: Ekip ve tahsis ısı haritası yüzdeyi yazıyor ve renk körlüğünde ayrılıyor. Takvim'in "Toplam yük" satırında ▲ işareti var, tek tek hücrelerde yok.
- Öneri:
  - **(a) Anlam paleti:** `utils/statusTokens.ts`'te iyi / uyarı / kötü / nötr ve öncelik tonları tanımlanır. Bu tonlar renk temasından (`--m-accent`, `--app-primary`) **bağımsızdır**; her birinin Gündüz, Gece ve zorlu renk karşılığı vardır.
  - **(b) Bileşen:** `StatusMark` = renk + şekil ya da simge + kısa metin.
    - aşırı yük ▲ ve kalın kenarlık;
    - risk düzeyi hücrede "D / O / Y" harfi ya da desen;
    - öncelik simgesi (‼ / ! / ·).
    - Lejant kareleri bu bileşenle çizilir: en az 3:1 kenarlık, aynı şekil.
  - **(c) Seçim durumu:** seçim gösteren segment, sekme ve kip düğmeleri programatik durum taşır (`aria-pressed` / `aria-checked` / `aria-selected`) ve renk dışında bir işaret verir (kalın alt çizgi ya da kenarlık).
  - **(d) Gizli bilgiyi görünür yap:** ekran okuyucunun duyduğu durum (`aria-label="… kapasite aşıldı"`) gören kullanıcıya da görünür olur. Bugün bu bilgi yalnız fareyle `title`'da çıkıyor.
- Kim kazanır: Renk körü müdür ve bölüm sorumlusu (erkeklerin yaklaşık %8'i): "kim aşırı yüklü?", "hangi risk yüksek?" kararını bu ekranlarla veriyor. Zorlu renk kullanan az gören kullanıcı. Gri tonlu çıktı alan ya da güneşte telefondan bakan herkes.
- Etki: Yüksek — müdürün kapasite ve risk kararlarını yanlış okumaya açık ekranları düzeltir; yeni grafiklere kural olarak geçer.
- Çaba: M — bileşen ve palet küçük; Takvim, risk matrisi, Beklentiler, Dashboard lejantları ve klasik segmentler taşınır. Olası dosyalar: `components/modern/ModernCalendar.tsx:196-249`, risk matrisi bileşeni, `ModernExpectations.tsx:30`, `components/AllocationView.tsx:772`, `styles/modern.css:326-328`.
- İlgili bulgular: UI-ERS-03, UI-ERS-12, UI-ERS-16, UI-GRS-06, UI-GRS-07, UI-ERS-05 (zorlu renkte kaybolan lejant ve çubuklar).
- Kabul ölçütü:
  1. Takvim, risk matrisi, Beklentiler ve Dashboard'da gri tonlama süzgeci altında her durum metin ya da şekille ayırt ediliyor: süzgeçli ekran görüntüsünde göz testi ve `StatusMark` dışında renkle durum veren öğe sayısı 0 (lint kuralı ya da test).
  2. Anlam renkleri 4 modern ve 4 klasik temada aynı değeri veriyor (birim testi).
  3. Seçim gösteren her denetimde `aria-pressed`, `aria-checked` ya da `aria-selected` var (aria ağacı testi).
- Bağımlılık / risk: Deniz'in görsel dilini (pastel tonlar) etkiler; tasarım onayı gerekir. Şekil ve harf eklemek yoğun ısı haritasında görsel kalabalık yaratabilir: yalnız uyarı ve kötü durumda işaret koymak yeterli.

### CR-ERS-05 · Tek odak göstergesi ve zorlu renk / Gece belirteç sözleşmesi
- Sorun / fırsat: Tur 2'de odak halkası 21 koşulda ölçüldü (`ece/odak-sirasi/tur2-halka-modern.json`, `…-klasik.json`).
  - **Düğmeler:** her temada iyi (3 px vurgu rengi, 4,4–13:1).
  - **Metin ve seçim alanları:** ayrı bir kural kullanıyor (`.m-input:focus { outline: none; box-shadow: … }`). Normal temalarda yalnız 1 px kenar rengi ve %22 saydam bir hale var (`ece/ekran/modern-acik-sistem-bubble-odak-form-metin.png`). Zorlu renkte gösterge hiç yok, değişen tek şey imleç (UI-ERS-04, `ece/ekran/modern-zorlurenk-koyu-odak-form-secim.png`).
  - **Zorlu renkte başka kayıplar:** grafikler, ilerleme çubukları, kart ve düğme sınırları kayboluyor (UI-ERS-05, `ece/ekran/modern-zorlurenk-proje.png`).
  - **Gece karşılığı olmayan renkler:** klasik vurgu yazıları Gece'de 1,8–2,9:1 (UI-GRS-02), "VERİLERİ SIFIRLA" 2,92:1 (UI-ERS-19), klasik tarih 1,94:1 (UI-GRS-08), kilitli hücreler (UI-GRS-09). Hepsinin ortak nedeni aynı: renk tek tonla tanımlanmış, `dark:` ya da zorlu renk karşılığı unutulmuş.
- Öneri:
  - **(a) Tek odak belirteci:** `--focus-ring` (renk, kalınlık, ofset). Bütün etkileşimli öğeler `:focus-visible { outline: var(--focus-ring) }` kullanır, alanlar dahil; `box-shadow` yalnız süs olarak kalır. Zorlu renkte `outline-color: Highlight`.
  - **(b) Anlamsal renk belirteçleri:** metin / yüzey / vurgu-yazı / tehlike-yazı / yer tutucu her zaman çift tanımlanır (Gündüz + Gece). Ham `text-red-600` ve `text-primary` kullanan klasik bileşenler belirtece taşınır.
  - **(c) Zorlu renk katmanı:** `@media (forced-colors: active)`:
    - grafik ve çubuklar `forced-color-adjust: none` ile sistem renklerinde (`CanvasText`, `Highlight`) çizilir;
    - kart ve düğmelere 1 px `ButtonBorder` sınır verilir.
  - **(d) Tema matrisi:** zorlu renk, tema matrisine resmi bir koşul olarak eklenir.
- Kim kazanır: Ekranı büyüten ve Windows yüksek karşıtlık kullanan az gören kullanıcı. Form dolduran klavye kullanıcısı (alan odağı düğmelerle aynı netlikte olur). Gece modunda çalışan herkes.
- Etki: Orta — bulguların her biri tek başına K2/K3, ama aynı belirteç eksikliği her yeni ekranda yeniden çıkıyor; kalıcı çözüm tekrarı keser.
- Çaba: M — CSS ağırlıklı. Olası dosyalar: `styles/modern.css:280,411,421,431`, `styles/glass.css:472`, `index.html:27-58` (klasik değişkenler), `components/SettingsModal.tsx:318`, `components/PortfolioView.tsx:223`, `components/AllocationView.tsx:268`.
- İlgili bulgular: UI-ERS-04, UI-ERS-05, UI-ERS-19, UI-GRS-02, UI-GRS-04, UI-GRS-08, UI-GRS-09.
- Kabul ölçütü:
  1. Betik 25 ve 26'daki piksel ölçümüyle her temada (4 modern × Gündüz/Gece, 4 klasik × Gündüz/Gece, zorlu renk açık/koyu) alanlar dahil bütün öğelerde odak "görünür". Bugün alanlarda 0/24.
  2. Gece'de `kontrastTara` ile Ayarlar, klasik Portföy ve Tahsis'te 4,5:1'in altında kalan metin sayısı 0 (degrade düğmeler hariç).
  3. Zorlu renkte Dashboard'da Durum dağılımı, İlerleme ve Plan/gerçekleşen grafikleri görünür.
- Bağımlılık / risk: Kasım dalında `955cb06` ve `5cfb08c` bu alanda kısmi düzeltmeler içeriyor, önce onlar alınmalı. Tasarım (Deniz) ile ortak.

### CR-ERS-06 · Klavye gezinme katmanı: İçeriğe atla, sayfa geçişinde odak, kısayol haritası, roving sekmeler
- Sorun / fırsat:
  - **İçeriğe atla yok.** Her ekranda ana içeriğe 19 Tab'la ulaşılıyor, proje ekranında 29 (UI-ERS-14).
  - **Sekmeler sırada çok yer kaplıyor.** Proje sekmeleri `role="tablist"` olduğu hâlde ok tuşlarıyla gezilmiyor ve Tab sırasına 10 durak ekliyor (UI-ERS-08).
  - **Sayfa geçişi duyurulmuyor.** Projeye geçince sayfa ortadan açılıyor, odak taşınmıyor, ekran okuyucu sayfanın değiştiğini duymuyor (UI-ERS-09, `ece/ekran/modern-375-proje.png`).
  - **Kısayol yardımı yok.** "?" tuşu hiçbir şey açmıyor; Ctrl+K dışında belgelenmiş kısayol yok (betik 35). Linux'ta Ara düğmesi "⌘K" gösteriyor.
  - **Harf dizileri sayfayı değiştiriyor.** Hiçbir alana odaklanmamışken "ship" yazınca Portföy'ün proje listesinin üstünde bir "Derleme · 214 test geçti" kartı açılıyor (`ece/ekran/cr-kisayol-ship.png`); "pop" da sayfaya içerik ekliyor. Bu harf dizilerini kapatmanın yolu yok. Sesli komutla ya da tek tuşla gezen kullanıcı bunları istemeden tetikler (WCAG 2.1.4 Karakter tuşu kısayolları).
- Öneri:
  - **(a) İçeriğe atla:** kabuğun ilk odaklanabilir öğesi "İçeriğe atla" bağlantısı olur, `main`'e gider.
  - **(b) Sayfa geçişi:** her görünüm ya da proje değişiminde sayfa en üste kaydırılır, odak sayfa başlığına (`h1`, `tabIndex=-1`) taşınır ve `document.title` güncellenir ("NEHİR · Dashboard — PlanAsistan").
  - **(c) Roving tabindex:** `SelectionStrip` `role="tablist"` için de roving tabindex ve ←/→/Home/End uygular; böylece sekme şeridi tek Tab durağı olur.
  - **(d) Kısayol haritası:** `?` ile açılan "Klavye kısayolları" penceresi (CR-ERS-01'in `Dialog`'u). Örnek kısayollar: g p = Portföy, g t = Takvim, n = Yeni görev, / = Ara. Bu harita Ayarlar › Erişilebilirlik'ten tümüyle kapatılabilir.
  - **(e) Sürpriz kısayolları:** "Sürpriz kısayolları" (yazılan kelimeler, Konami) aynı ayara bağlanır. "Hareketi azalt" açıksa varsayılan olarak kapalı olur.
  - **(f) Tuş etiketi:** tuş etiketi işletim sistemine göre gösterilir (Ctrl+K / ⌘K).
- Kim kazanır: Yalnız klavye kullanan ve gören kullanıcı (yer imi menüsü kullanamaz, her ekranda 19–29 Tab'dan kurtulur). Ekran okuyucu kullanıcısı (sayfa geçişini duyar). Sesli komut kullanıcısı (istem dışı sürprizler kesilir). Güç kullanıcısı PY (kısayollarla hız).
- Etki: Orta — tek tek K3 bulguları kapatır ve klavye kullanıcısının günlük maliyetini düşürür. Cem'in klavye akışlarında 29–86 tuş ölçüldü.
- Çaba: S–M — atla bağlantısı ve sayfa geçişi odağı küçük; kısayol haritası ve ayar orta. Olası dosyalar: `App.tsx:620-650` (kısayol ve sürpriz dinleyicileri), `components/modern/ui.tsx:93` (`SelectionStrip`), `ModernProjectHeader.tsx:128`, `utils/eggs*`, `SettingsModal.tsx`.
- İlgili bulgular: UI-ERS-14, UI-ERS-08, UI-ERS-09, UI-AKS-12 (yenileyince konum kaybı), UI-ERS-07 ("⌘K" etiketi).
- Kabul ölçütü:
  1. Her ekranda ilk Tab "İçeriğe atla", Enter'dan sonraki Tab ana içeriğin ilk öğesi.
  2. Proje sekme şeridi tek Tab durağı; → seçili sekmeyi değiştiriyor.
  3. Ayar kapalıyken boş alanda "ship" / "pop" yazmak DOM'u değiştirmiyor; projeye geçince `activeElement` `h1` ve `scrollY` 0.
- Bağımlılık / risk: Tek harfli kısayollar (g p, n) aynı 2.1.4 riskini taşır: varsayılanda açık olacaksa kapatılabilir olmalı ya da yalnız değiştirici tuşla çalışmalı. Sürpriz özelliği ürünün kişiliği: kaldırılmamalı, yalnız kapatılabilir olmalı.

### CR-ERS-07 · Duyarlı gezinme sözleşmesi: her gezinme yüzeyinin dar ekran karşılığı olsun (klasik dahil)
- Sorun / fırsat:
  - **Klasik arayüz daralınca gezinme kayboluyor.** 768 px'in altında (telefon ve %200 yakınlaştırma) çalışma alanı gezinmesi tamamen gizleniyor, yerine menü konmuyor. Tahsis, Takvim, Haftalık Rapor ve öteki ekranlara yalnız Ctrl+K ile ulaşılıyor, dokunmatik telefonda hiç ulaşılamıyor (UI-ERS-15; `ece/ekran/klasik-375-portfoy-gezinme.png`, `ece/ekran/klasik-yakin200-portfoy-gezinme.png`).
  - **Geniş ekranda tersi oluyor.** 1280–1440'ta üst çubuk taşıyor; klavyeyle Profil düğmesine gelince odak ekranın dışında kalıyor, sonraki Tab'da bütün sayfa 264 px kayıyor (UI-GRS-01, `ece/ekran/klasik-1440-ust-cubuk-ayarlar-odak.png`).
  - **Modern kenar çubuğunda Projeler görünmüyor.** Listede görünmez bir iç kaydırma var; 1024×768'de başlık bile yok, telefonda liste boş görünüyor (UI-ERS-10 = UI-GRS-05 = UI-AKS-09).
  - **Yazı büyütme yarım kalıyor.** Yalnız yazıyı büyüten kullanıcıda metnin çoğu `px` cinsinden olduğu için büyümüyor (UI-ERS-13, `ece/ekran/modern-yazi200-liste.png`).
- Öneri:
  - **(a) Gezinme tanımı tek yerde:** gezinme öğeleri tek bir veri listesinden üretilir (`navItems`). Her arayüz bu listeyi üç biçimde çizer: geniş (yatay çubuk ya da kenar çubuğu), orta ("Diğer ▾" taşma menüsü, öncelik sırasıyla) ve dar (çekmece, CR-ERS-01'in `Drawer`'ı). Klasik üst çubuk da bu sözleşmeye geçer: bugünkü `hidden md:flex` yerine taşma menüsü ve çekmece.
  - **(b) Projeler listesi:** kenar çubuğundaki Projeler alanı gezinme listesinden ayrılır. Kendi başlığı ve sayacı ("Projeler · 2") olur, altta solma ipucu görünür. Sığmazsa "+1 proje" bağlantısı çıkar.
  - **(c) Yazı birimleri:** tipografi `rem` / `clamp()` ile tanımlanır. Bileşenlerdeki `text-[13px]` ve `text-[15px]` ölçek belirteçlerine taşınır.
  - **(d) Reflow kuralı:** 320 CSS px'te yatay kaydırma yok ve bütün gezinme hedeflerine dokunarak ulaşılıyor.
- Kim kazanır: Klasik arayüzü telefonda ya da büyütülmüş ekranda kullanan bölüm sorumlusu (bugün ekranların çoğuna ulaşamıyor). Yazı boyutunu tarayıcıdan kalıcı büyüten az gören kullanıcı. 1280–1440 dizüstü kullanan herkes (Ayarlar'ı bulamıyordu).
- Etki: Yüksek — dar ekranda klasik arayüzde bir özelliğe hiç ulaşılamamasını (K2) ve dizüstünde ana denetimlerin kaybolmasını kalıcı çözer.
- Çaba: L — iki arayüzün gezinmesini tek veri kaynağına bağlamak ve tipografiyi `rem`'e taşımak geniş bir dokunuş. Aşamalı yapılabilir: önce klasik çekmece (S), sonra taşma menüsü (M), sonra tipografi (M). Olası dosyalar: `components/Header.tsx:290-330`, `components/modern/ModernSidebar.tsx:173-200`, `styles/modern.css`, Tailwind yapılandırması.
- İlgili bulgular: UI-ERS-15, UI-GRS-01, UI-GRS-14, UI-ERS-10, UI-GRS-05, UI-AKS-09, UI-ERS-13, UI-KRC-10, UI-KRC-11 (dar ekranda taşma).
- Kabul ölçütü:
  1. Her iki arayüzde 320, 375, 640, 768, 1024, 1280 ve 1440 px genişlikte `navItems`'daki her ekrana yalnız dokunarak ve yalnız klavyeyle ulaşılıyor (Playwright döngüsü).
  2. Hiçbir genişlikte `scrollWidth > innerWidth` yok.
  3. `html { font-size: 200% }` altında gövde metni ve düğmeler en az 1,8 kat büyüyor; kenar çubuğunda kesilen etiket sayısı 0.
- Bağımlılık / risk: CR-ERS-01 (`Drawer`, `Menu`) ve CR-ERS-03 (alt bölge) önce gelmeli. Klasik arayüzün ne kadar yaşayacağı bir ürün kararı: kısa ömürlüyse yalnız (a)'nın çekmece kısmı yapılabilir.

### CR-ERS-08 · Erişilebilirlik ve cihaz denetimi CI'da: bu koşunun ölçümlerini kalıcı teste çevir
- Sorun / fırsat: Bu koşudaki 72 bulgunun 41'i Kasım'da da vardı. Kasım düzeltmeleri main'e alınmadı ve aradaki regresyonları yakalayan hiçbir otomatik denetim yok. CI (`.github/workflows/ci.yml`) bugün tür denetimi, vitest ve derleme çalıştırıyor; tarayıcıda tek bir erişilebilirlik ya da cihaz testi yok. Bu koşunun betikleri tekrar edilebilir ölçümler zaten üretti:
  - odak halkası piksel karşılaştırması (`ece/betik/yardimci.mjs › halkaOlc`);
  - örtülen dokunma hedefi taraması (betik 34). Bu tarama UI-AKS-16'yı yakaladı, ortak `dokunmaHedefleri` yalnız boyut ölçtüğü için kaçırmıştı;
  - katman sözleşmesi (açınca odak, Esc, geri verme: betik 29);
  - yatay taşma, kontrast ve adsız öğe taramaları (`scripts/ui-test/ortak.mjs`).
- Öneri: CI'a derlemeden sonra çalışan bir `a11y` işi eklenir. İş `dist/`'i `pilot` veriyle açar ve dört denetim yapar:
  - **(1) Kural taraması:** `@axe-core/playwright` ile ana ekranlarda tarama (Portföy, Proje Dashboard/Liste/Pano, Takvim, Risk raporu, Haftalık rapor, Ayarlar), Gündüz, Gece ve zorlu renkte. Yeni "serious/critical" ihlal varsa iş kırılır.
  - **(2) Katman sözleşmesi:** her `aria-haspopup` düğmesi ve her `role=dialog` için CR-ERS-01'in kabul ölçütü.
  - **(3) Cihaz taraması:** 375×812 ve 640×400'de yatay kaydırma, örtülen dokunma hedefi ve sabit çubuk oranı (CR-ERS-03).
  - **(4) Odak halkası:** her temada piksel ölçümüyle görünür (CR-ERS-05).

  Başlangıçta bugünkü ihlaller bir "kabul edilmiş borç" dosyasına (`tests/a11y/baseline.json`) yazılır; yalnız **yeni** ihlal işi kırar, borç azaldıkça dosya küçülür. `ortak.mjs`'teki ölçüm fonksiyonları `tests/a11y/` altına taşınır, ajan betikleri de oradan kullanır.
- Kim kazanır: Bütün kullanıcılar dolaylı olarak, çünkü düzeltilen erişilebilirlik bir daha sessizce bozulmaz. Geliştirici: hatayı PR'da görür, üç ay sonra çarpışma testinde değil. Sonraki çarpışma koşuları: ajanlar bilinen sorunları yeniden bulmak yerine yeni ekranlara bakar.
- Etki: Yüksek — bu koşudaki en pahalı örüntüyü (Kasım bulgularının %57'sinin geri gelmesi) erişilebilirlik ve cihaz şeridinde durdurur.
- Çaba: M — `@axe-core/playwright` yeni bir geliştirme bağımlılığı (onay ister). CI'da Chromium kurulumu gerekir (`npx playwright install chromium`, yaklaşık 2 dk). Ölçüm kodu bu koşuda yazıldı, taşınması gerekiyor. Olası dosyalar: `.github/workflows/ci.yml`, `tests/a11y/*.spec.ts`, `scripts/ui-test/ortak.mjs`, `package.json`.
- İlgili bulgular: hepsi dolaylı. Doğrudan yakalayacakları: UI-AKS-16, UI-ERS-01, UI-ERS-02, UI-ERS-04, UI-ERS-05, UI-ERS-14, UI-ERS-15, UI-ERS-17, UI-GRS-01, UI-KRC-10, UI-KRC-11.
- Kabul ölçütü:
  1. CI'da `a11y` işi 10 dakikanın altında bitiyor ve en az 8 ekran × 3 koşul (Gündüz, Gece, zorlu renk) + 2 cihaz genişliği tarıyor.
  2. Bu koşunun bulgularından birini geri getiren bir deneme PR'ı (ör. Sheet'ten odak yönetimini silmek) işi kırıyor.
  3. `baseline.json`'daki ihlal sayısı her sürümde raporlanıyor (CI özeti).
- Bağımlılık / risk: axe her şeyi yakalamaz: renk körlüğü ve "gözle ayırt edilmiyor" yargısı insanda kalır, çarpışma testinin yerini almaz. Yanlış alarm riski var (degrade zeminli düğmeler `kontrastTara`'yı yanıltıyor, Tur 1 notu): degrade öğeler için istisna listesi gerekir. Yeni bağımlılık `npm audit` adımına girer.

---

## Etki × çaba

| | S | S–M | M | L |
|---|---|---|---|---|
| **Yüksek** | | | CR-ERS-01, CR-ERS-02, CR-ERS-03, CR-ERS-04, CR-ERS-08 | CR-ERS-07 |
| **Orta** | | CR-ERS-06 | CR-ERS-05 | |
| **Düşük** | | | | |

Önerilen sıra: CR-ERS-01 → CR-ERS-03 → CR-ERS-08 (önceki ikisinin kabul ölçütlerini kalıcı teste çevirir) → CR-ERS-02 → CR-ERS-04 → CR-ERS-05 → CR-ERS-06 → CR-ERS-07. Bu sıranın ön koşulu, Kasım dalındaki erişilebilirlik düzeltmelerinin (`eeb79ae`, `955cb06`, `5cfb08c`) önce main'e alınması.
