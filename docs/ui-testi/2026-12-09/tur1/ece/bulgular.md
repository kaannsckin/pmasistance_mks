# Ece (ui-erisim) · Tur 1 bulguları · 2026-12-09

Kod: `claude/busy-albattani-sr8me4@26d7b1c` · port 4184 · veri: pilot · arayüz: modern · 24 betik çalıştırması (`betik/01…24`).

## Koşu özeti

| Ekran | Klavye | Anlam (rol/ad) | Yakınlaştırma | Renk | Hareket | Cihaz |
|---|---|---|---|---|---|---|
| Portföy | ✗ içeriğe atla yok (19 Tab) · halka iyi | ✓ adsız öğe yok, başlıklar düzgün | ✓ 640×400 yatay kaydırma yok | — | ✓ | ✓ 375 / 768 / 1023 / 1024 yatay kaydırma yok |
| Kenar çubuğu / çekmece | ✗ çekmecede Esc yok, odak içeri girmiyor | ✗ hamburger'de `aria-expanded` yok | ✗ Projeler listesi gizli | — | — | ✗ telefonda Projeler boş görünüyor |
| Komut paleti (Ctrl+K) | ✗ Tab dışarı kaçıyor · Esc'ten sonra odak kayboluyor | ✗ `aria-activedescendant` yok | — | — | — | — |
| Proje sekmeleri / Diğer menüsü | ✗ ok tuşları çalışmıyor · menü Esc'le kapanmıyor | ✗ tabpanel ve aria-controls yok | ✓ | — | — | ✓ |
| Görev kodu düğmesi (Dashboard) | ✓ Enter / Space · ✗ açılan pencereye odak geçmiyor | ✓ "NHR-17 … ayrıntısını aç" | — | — | — | ~ 73×32 (<44) |
| Görev ayrıntısı penceresi | ✗ odak arkada kalıyor, tuzak yok | ✓ ad "Görev" (genel) | — | — | — | ✓ |
| Görev formu | ~ odak içeri giriyor · ✗ tuzak yok · ✗ kayıttan sonra odak kayboluyor | ✓ etiketler tam · ✓ hata `role=alert` · ✗ "eklendi" duyurusu yok | ✓ %200'de sığıyor | — | — | — |
| Uygulama Ayarları penceresi | ✗ odak içeri girmiyor (58 Tab) · ✗ Esc kapatmıyor | ✓ radio grupları, ok tuşları çalışıyor | — | — | — | — |
| Proje Ayarlar › Jira | ✗ açılınca odak body'ye düşüyor · ✓ sıra mantıklı | ✓ etiketler tam | — | — | — | — |
| Proje Ayarlar › Jira (zorlu renk) | ✗ giriş/seçim alanında odak görünmüyor | — | — | ✗ düğme sınırları kayboluyor | — | — |
| Takvim | ✓ (hücreler odaklanmıyor, veri tablosu) | ✓ `grid`, satır başlıkları, hücre adı "kapasite aşıldı" | — | ✗ Ekip ısı haritası yalnız renkle | — | — |
| Ekip ve tahsis (doluluk) | — | — | — | ✓ yüzde yazıyor, kırmızı/mavi ayrılıyor | — | — |
| Risk raporu matrisi | ✓ hücreler düğme | ✓ ad "Olasılık 4 × Etki 2 = 8, Orta" | — | ✗ lejantta Düşük = Yüksek | — | — |
| Proje Dashboard (zorlu renk) | — | — | — | ✗ grafikler ve ilerleme çubukları kayboluyor | — | — |
| Wrapped sunumu | ✓ odak pencerede, ← → Esc çalışıyor | ✓ | — | — | ✓ hareketi azaltta 0 animasyon, kendiliğinden ilerlemiyor | — |
| Koyu tema odak halkası | ✓ 9,2:1 | — | — | — | — | — |

Ortam notu: `cdn-icons-png.flaticon.com` simgesi ağ kısıtı yüzünden yüklenemedi. Bu bir bulgu değil.

Önem dağılımı: K2 × 5, K3 × 9.

---

### UI-ERS-01 · Açılan pencereye odak geçmiyor: görev ayrıntısı ve proje ayarları arkadaki sayfada kalıyor
- Önem: K2
- Ekran: Görev ayrıntısı (görev kodu düğmesiyle açılan), Proje ayarları (Diğer › Ayarlar), aynı `Sheet` bileşenini kullanan bütün pencereler          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Sistem · renk teması=classic
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. NEHİR › Dashboard'da "Geciken ve yaklaşan" kartındaki `NHR-17` görev kodu düğmesine Tab ile gel. 2. Enter'a bas. 3. Tab'a basmaya devam et.
- Beklenen: Pencere açılınca odak pencerenin içine (başlığa ya da Kapat'a) geçer. Tab pencerenin içinde döner. Kapanınca odak `NHR-17` düğmesine geri döner.
- Gözlenen (insan dili): Pencere açıldı ve arka plan bulanıklaştı, ama odak halkası bulanık sayfadaki `NHR-17` düğmesinde kaldı. İlk 10 Tab'da arkadaki görev kodlarını (NHR-3, NHR-10…) ve "Tümünü göster"i gezdim. Bunları göremiyordum, çünkü pencere üstlerini örtüyordu. 11. Tab'da pencereye girdim. 9 öğeden sonra Tab beni yeniden arkadaki kenar çubuğuna attı. Ekran okuyucu `aria-modal="true"` yüzünden arka planı yok sayar, ama odak tam orada: ne duyduğumla ne gördüğüm uyuşuyor. Proje ayarlarını Diğer menüsünden açınca odak `body`'ye düştü. İki ayrı oturumda ikişer kez üretildi (betik 06, 07, 10, 11). Esc pencereyi kapatıyor ve odak açan düğmede kalıyor. Bunun tek nedeni odağın oradan hiç ayrılmamış olması.
- Kanıt: `ekran/modern-acik-gorev-ayrinti.png` (odak halkası bulanık arka planda) · `ekran/modern-acik-dashboard-anahtar-odak.png` · `odak-sirasi/` (betik 06 çıktısında 40 adımlık D/İ dizisi: "D"=pencere dışı, "İ"=içi)
- Olası kök neden: `components/modern/ui.tsx:148-156` (`Sheet` yalnız Esc dinliyor. Açılışta odaklama, odak tuzağı ve kapanışta odağı geri verme yok). Ayrıntı: `components/modern/TaskDetailSheet.tsx:105`
- Kapsam: arayüzün tamamı (Sheet kullanan her pencere. Görev formu kendi alanına autofocus verdiği için içeri giriyor, ama tuzak orada da yok: 28 alandan sonra Tab kenar çubuğuna kaçıyor, `odak-sirasi/gorev-formu.txt`)
- Doğrulama: aday
- Devir: Cem (bu, görev kodu düğmesiyle yapılan "görevi aç, durumunu değiştir" işini klavyeyle fiilen engelliyor mu?)

### UI-ERS-02 · Uygulama Ayarları penceresi klavyeyle açılınca 58 Tab uzakta kalıyor ve Esc ile kapanmıyor
- Önem: K2
- Ekran: Kenar çubuğu › Ayarlar (Uygulama Ayarları)          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Sistem · renk teması=classic · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Kenar çubuğunda "Ayarlar"a Tab ile gel, Enter'a bas. 2. Pencereye ulaşana kadar Tab'a bas. 3. Pencerede bir radyo düğmesindeyken Esc'e bas.
- Beklenen: Odak pencereye geçer. Esc pencereyi kapatır ve odağı "Ayarlar" düğmesine geri verir.
- Gözlenen (insan dili): Pencere ekranın ortasında açıldı, ama odak halkası bulanık kenar çubuğundaki "Ayarlar"da kaldı. Pencerenin ilk düğmesine (Kapat) ulaşmak için **58 kez** Tab'a bastım. Bu arada projenin bütün sekmelerini ve dashboard kartlarını görmeden gezdim. Pencerenin içindeyken Esc'e bastığımda hiçbir şey olmadı (pencere açık kaldı). Odak dışarıdayken de Esc kapatmıyor. Kapatmanın tek yolu Tab'la "Kapat" ya da "Vazgeç"e gitmek. İki kez üretildi (betik 09, 10).
- Kanıt: `ekran/modern-acik-ayarlar.png` (odak halkası arkadaki "Ayarlar"da) · `odak-sirasi/ayarlar.txt` · `veri/ayarlar-aria.txt`
- Olası kök neden: `components/SettingsModal.tsx:166` (`role="dialog" aria-modal="true"`, ama Esc işleyicisi, açılışta odaklama ve odak tuzağı yok)
- Kapsam: tek ekran (klasik arayüz de aynı bileşeni kullanıyor olabilir, denenmedi)
- Doğrulama: aday
- Devir: Tolga (Esc kapatmadığı için bu pencere açıkken proje ayarlarını da açtım. İki kalıcı pencere üst üste açık kaldı. Bu üst üste binmeyi bozmayı dener misin?)

### UI-ERS-03 · Takvim › Ekip doluluk ısı haritasında "kapasite aşıldı" yalnız renkle gösteriliyor; döteranopide Aşırı ve Uygun aynı görünüyor
- Önem: K2
- Ekran: Takvim › Ekip (aylık AA ısı haritası)          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Sistem · renk teması=classic · ekran=1440×900 · rol=mudur (ahmet) · veri=pilot · süzgeç=döteranopi / protanopi
- Adımlar: 1. Takvim › Ekip'i aç. 2. Aslı Çakır (0,7 AA, aşırı) ile Barış Güneş (0,8 AA, uygun) satırlarını karşılaştır. 3. Aynısını döteranopi süzgeciyle yap.
- Beklenen: Kapasite aşımı renkten ayrı olarak da görünür (simge, ▲ işareti, kalın kenarlık, desen ya da yazı).
- Gözlenen (insan dili): Normal renkte Aslı'nın hücreleri açık pembe, Barış'ınkiler açık yeşil. Döteranopi süzgecinde ikisi de aynı bej oluyor. Hangi kişinin aşırı yüklendiğini ayırt edemedim. Hücredeki sayı da durumu söylemiyor: aşırı olan Aslı 0,7, uygun olan Barış 0,8. Sayıya bakan biri ters sonuca varır. Lejant kareleri de (Uygun / Dolu / Aşırı) soluk pastel. Ekran okuyucu "kapasite aşıldı"yı duyuyor (hücrenin aria-label'ı var), fare kullanıcısı da `title` ipucunda görüyor. Ama gören, renk körü ve klavye kullanan biri bunu hiçbir yerde göremiyor. Aynı ekranın "Toplam yük" satırında aşımı ▲ ile gösteren bir işaret zaten var, tek tek hücrelerde yok.
- Kanıt: `ekran/modern-normal-takvim-ekip.png` · `ekran/modern-deuteranopi-takvim-ekip.png` · `ekran/modern-protanopi-takvim-ekip.png` · ölçüm: aşırı hücre zemini #FDE7EA ile uygun hücre zemini #E3F4E7 arasındaki kontrast ≈ 1,05:1 (betik 14)
- Olası kök neden: `components/modern/ModernCalendar.tsx:196-199` (durum yalnız `TONE_CLASS[tone]` ile veriliyor). ▲ yalnız `:216` satırındaki toplam satırında var.
- Kapsam: tek ekran (Ekip ve tahsis ekranındaki doluluk ısı haritası yüzde yazdığı ve kırmızı/mavi kullandığı için ayrılıyor)
- Doğrulama: aday
- Devir: Deniz (renk paleti: pastel aşırı/uygun tonlarının birbirine yakınlığı)

### UI-ERS-04 · Zorlu renk (yüksek karşıtlık) modunda giriş ve seçim alanlarına gelen odak görünmüyor
- Önem: K2
- Ekran: Proje › Diğer › Ayarlar › Jira sekmesi (ve `.m-input` kullanan her alan)          Arayüz: modern
- Koşul: sistem teması=açık · forced-colors=active · renk teması=classic · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Zorlu renk açıkken proje ayarlarını aç, Jira sekmesine geç. 2. Tab ile "Proje anahtarı" alanına gel. 3. Tab'a basarak "Otomatik eşitleme" seçimine kadar ilerle.
- Beklenen: Odaktaki alan belirgin bir halkayla ya da kalın kenarlıkla ayrılır.
- Gözlenen (insan dili): Normal temada odak açık mavi bir halkayla görünüyor. Zorlu renkte ise odaktaki alan öbür alanlarla birebir aynı: hepsinde aynı ince 1 px kenarlık var. Metin kutusunda imleç yanıp söndüğü için belki fark ederim, ama "Otomatik eşitleme" seçim kutusunda odağın nerede olduğunu hiç bulamadım. Düğmeler (`outline` kullananlar) görünür kalıyor, sorun yalnız alanlarda. İki koşulda (açık ve zorlu renk) karşılaştırıldı, aynı oturum yapısıyla iki kez üretildi.
- Kanıt: `ekran/modern-zorlurenk-jira-girdi-odak.png` · `ekran/modern-zorlurenk-jira-secim-odak.png` · karşılaştırma: `ekran/modern-acik-jira-secim-odak.png` · ölçüm: odaktaki alanın stili `outline: none`, `box-shadow: none` (zorlu renk `box-shadow`'u siliyor)
- Olası kök neden: `styles/modern.css:418` (`.ui-modern .m-input:focus { outline: none; …; box-shadow: 0 0 0 3px var(--app-ring) }`. `@media (forced-colors: active)` içinde alanlar için yedek `outline` yok)
- Kapsam: arayüzün tamamı (bütün `.m-input` ve seçim alanları. Görev formundaki alanlar da aynı sınıfla görünüyor)
- Doğrulama: aday
- Devir: —

### UI-ERS-05 · Zorlu renk modunda proje Dashboard'undaki grafikler, ilerleme çubukları ve lejant kareleri kayboluyor; düğme ve kart sınırları siliniyor
- Önem: K2
- Ekran: Proje › Dashboard (Durum dağılımı, Kilometre taşları · Sprint, İlerleme, Plan / gerçekleşen), Portföy ilerleme çubukları, proje ayarları düğmeleri          Arayüz: modern
- Koşul: forced-colors=active · sistem teması=açık · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Zorlu renk açıkken NEHİR projesini aç. 2. Dashboard'a bak.
- Beklenen: Çubuk ve yığın grafikler sistem renkleriyle (`CanvasText`, `Highlight`) görünmeye devam eder. Lejant karelerinin çizgilerle eşleştiği anlaşılır. Düğmelerin sınırı olur.
- Gözlenen (insan dili): "Durum dağılımı"ndaki renkli yığın çubuk tamamen kayboldu, geriye yalnız "Yapılacak 17 (%24)" yazıları kaldı. "Kilometre taşları · Sprint"te sütunlar yok, havada asılı yüzde sayıları var. "İlerleme (kayıt)" çubuğu gitti. "Plan / gerçekleşen"de çizgiler renkli kaldı ama lejant kareleri silindi, hangi çizginin "Planlanan" olduğunu çıkaramadım. "Durum raporu", "Yeni görev", "Göstergeler", "Vazgeç / Kaydet" düğmelerinin sınırı yok, düz yazı gibi duruyorlar. Kartların sınırı yok, bütün dashboard tek bir metin akışına dönüştü. Kenar çubuğundaki proje durum noktası da kayboluyor.
- Kanıt: `ekran/modern-zorlurenk-proje.png` · `ekran/modern-zorlurenk-portfoy.png` · `ekran/modern-zorlurenk-jira-secim-odak.png` (Vazgeç/Kaydet sınırsız)
- Olası kök neden: grafik ve çubuklar `background-color` ile çiziliyor, zorlu renkte bu renk siliniyor. `styles/modern.css:411` ve `styles/glass.css:472` içindeki `forced-colors` blokları yalnız anahtarı, kenar çubuğunu ve seçim göstergesini kapsıyor (`forced-color-adjust: none` ya da `CanvasText` dolgusu yok)
- Kapsam: arayüzün tamamı
- Doğrulama: aday
- Devir: Deniz (zorlu renk modunu tema matrisine eklemesi için)

### UI-ERS-06 · Görev eklenince hiçbir onay görünmüyor ya da duyurulmuyor; odak sayfadan düşüyor
- Önem: K3
- Ekran: Proje › Yeni görev formu › "Görevi ekle"          Arayüz: modern
- Koşul: sistem teması=açık ve koyu · görünüm ayarı=Sistem / Gece · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. NEHİR'de "Yeni görev"e Tab ile gelip Enter'a bas. 2. Görev adını yaz. 3. "Görevi ekle"ye gelip Enter'a bas.
- Beklenen: "Görev eklendi" gibi bir `role="status"` duyurusu olur. Odak "Yeni görev" düğmesine ya da yeni göreve gider.
- Gözlenen (insan dili): Pencere kapandı ve odak `body`'ye düştü. Bir sonraki Tab beni sayfanın en başına, "Kullanım kılavuzu" düğmesine götürdü. Ekranda bildirim ya da toast çıkmadı. Değişen tek şey kenar çubuğundaki sayaç oldu (23 → 24). Kaydın gerçekleştiğini ancak listeyi açıp arayarak anlayabildim. 2,5 saniye boyunca DOM'a eklenen düğümleri izledim: hiçbiri `role=status` ya da `aria-live` değildi. Uygulamanın hemen hiçbir ekranında canlı bölge yok, tek istisna Jira sekmesindeki bağlantı durumu. İki kez üretildi (açık temada betik 09, koyu temada betik 21). Boş kaydetmede "Görev adı gerekli." `role="alert"` ile doğru duyuruluyor, ama odak alana gitmiyor.
- Kanıt: `ekran/modern-acik-gorev-eklendi.png` · `ekran/modern-acik-gorev-formu-bos-ekle.png`
- Olası kök neden: bilinmiyor (görev ekleme sonrası geri bildirim bileşeni yok. Sheet kapanınca odak geri verilmiyor: `components/modern/ui.tsx:148`)
- Kapsam: arayüzün tamamı (kaydet / uygula işlemleri)
- Doğrulama: aday
- Devir: Cem ("Kaydedildi mi?" sorusu gören kullanıcı için de geçerli)

### UI-ERS-07 · Komut paletinde ok tuşuyla seçilen satır ekran okuyucuya söylenmiyor; Tab paletten kaçıyor, Esc'ten sonra odak kayboluyor
- Önem: K3
- Ekran: Komut paleti (Ctrl+K / kenar çubuğu "Ara")          Arayüz: modern
- Koşul: sistem teması=açık ve koyu · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. "Ara" düğmesine Tab ile gelip Enter'a bas (ya da Ctrl+K). 2. "Sprint" yaz. 3. İki kez ↓'ya bas. 4. Tab'a bas. 5. Esc'e bas.
- Beklenen: ↓ ile değişen seçim `aria-activedescendant` üzerinden duyurulur. Odak palet içinde kalır. Esc'ten sonra odak "Ara" düğmesine döner.
- Gözlenen (insan dili): Kısayol çalışıyor ve odak arama kutusuna geçiyor, bu iyi. ↓ ile görsel seçim ilerliyor (`aria-selected` doğru satıra geçiyor), ama arama kutusunda `aria-activedescendant` yok. Ekran okuyucuda ↓'ya basınca hiçbir şey duyulmuyor. Tab ile seçenekleri tek tek gezdikten sonra beşinci Tab'da paletin dışına, arkadaki kenar çubuğuna çıktım (palet açık kaldı). Esc paleti kapatıyor, ama odak "Ara" düğmesine dönmüyor, `body`'ye düşüyor. Seçenek adlarında "↵" işareti de okunuyor ("Veri Havuzu ↵"). İki kez üretildi (betik 02 açık tema, betik 21 koyu tema).
- Kanıt: `ekran/modern-acik-palet-neh.png` · `ekran/modern-koyu-palet-ok.png` · ölçüm: `activedescendant=null`, `aria-controls="cmd-list"`, seçili sıra 0 → 1
- Olası kök neden: `components/CommandPalette.tsx:78-134` (giriş alanında `aria-activedescendant` yok, seçeneklerin `id`'si yok, odak tuzağı ve odağı geri verme yok. `:106` diyalogda `aria-modal` yok)
- Kapsam: tek ekran
- Doğrulama: aday
- Devir: —

### UI-ERS-08 · Proje sekmeleri ve "Diğer" menüsü rolünün vaat ettiği klavye davranışını vermiyor
- Önem: K3
- Ekran: Proje başlığı sekmeleri (Dashboard … Diğer), Diğer açılır menüsü          Arayüz: modern
- Koşul: sistem teması=açık · zorlu renk açık ve kapalı · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. "Pano" sekmesine Tab ile gel. 2. →, ←, End ve Home'a bas. 3. "Diğer"e gelip Enter'a bas, sonra ↓'ya bas. 4. Esc'e bas.
- Beklenen: `role="tablist"` için ←/→/Home/End sekmeler arasında dolaşır. Sekmeler `aria-controls` ile bir `tabpanel`'e bağlıdır. `role="menu"` için ↓ ilk öğeye gider, Esc menüyü kapatıp odağı "Diğer"e verir.
- Gözlenen (insan dili): Ekran okuyucu bana "sekme, 10'un 3'ü" diyor, bu yüzden ok tuşlarına bastım. Odak yerinden kıpırdamadı (iki oturumda dört tuşla denedim, seçili sekme hep "Dashboard" kaldı). Sekmeler Tab ile tek tek geziliyor, bu da her proje ekranına 10 durak ekliyor. Sayfada hiç `tabpanel` yok. "Diğer" menüsü açılınca ↓ hiçbir şey yapmadı. Menüye ancak Tab ile girebildim. Esc'e bastığımda menü açık kaldı. Menüden "Ayarlar"ı seçince odak `body`'ye düştü.
- Kanıt: betik 04 ve 23 çıktıları ("→ sonrası seçili: Dashboard") · betik 11 ("menü Esc sonrası açık mı 1") · `ekran/modern-acik-proje-diger-menu.png`
- Olası kök neden: `components/modern/ui.tsx:93` (`SelectionStrip` ok tuşlarını yalnız `role === 'radiogroup'` için işliyor. `ModernProjectHeader.tsx:128` aynı bileşeni `role="tablist"` ile kullanıyor). Diğer menüsü bileşeni: bilinmiyor.
- Kapsam: arayüzün tamamı (`SelectionStrip` + tablist kullanan her yer)
- Doğrulama: aday
- Devir: —

### UI-ERS-09 · Projeye geçince sayfa en üste kaydırılmıyor; telefonda ve %200'de kullanıcı sayfanın ortasına düşüyor
- Önem: K3
- Ekran: Portföy → proje açma          Arayüz: modern
- Koşul: ekran=375×812 (mobil, dokunmatik) ve 640×400 (%200 yakınlaştırma) · sistem teması=açık · rol=py · veri=pilot
- Adımlar: 1. Telefonda Portföy'de aşağı kaydırıp "NEHİR Veri Platformu" kartına dokun.
- Beklenen: Proje sayfası en üstten, başlık ve sekmelerle açılır.
- Gözlenen (insan dili): Proje açıldı, ama Dashboard'un ortasından, "Kilometre taşları · Sprint" kartından başladım. Proje adı (h1) ekranın 1.423 px yukarısında kalmıştı. Hangi projede olduğumu yalnız üst çubuktaki adla, sekmeleri ancak yukarı kaydırarak bulabildim. Portföy'deki kaydırma konumu (1.156 px) yeni sayfaya aynen taşınmış. %200'de (640×400) de aynısı oldu: "Durum dağılımı"nın ortasına düştüm, üstte 56 px'lik çubuk ve altta yaklaşık 70 px'lik gezinme çubuğu görünen alanın üçte birini kapladı. Odak da yeni sayfaya taşınmadığı için ekran okuyucu kullanıcısı sayfanın değiştiğini duymuyor.
- Kanıt: `ekran/modern-375-proje.png` · `ekran/modern-yakin200-proje.png` · ölçüm: kaydırma Portföy'de 1156 → proje açılınca 1503, h1 üst kenarı −1423 px
- Olası kök neden: `App.tsx` (görünüm / aktif proje değişiminde `scrollTo(0,0)` ya da başlığa odaklama yok. `grep scrollTo App.tsx` boş)
- Kapsam: arayüzün tamamı (sayfa geçişleri)
- Doğrulama: aday
- Devir: Cem (telefonda bölüm sorumlusunun "projeye bak" işini gerçek bir akışla denemesi için)

### UI-ERS-10 · Kenar çubuğundaki "Projeler" listesi görünmez bir iç kaydırma alanında kalıyor
- Önem: K3
- Ekran: Kenar çubuğu / telefon çekmecesi › Projeler          Arayüz: modern
- Koşul: ekran=1440×900, 1024×768, 1023×768, 375×812 · sistem teması=açık · rol=py · veri=pilot (2 proje)
- Adımlar: 1. Portföy'ü 1440×900'de aç ve kenar çubuğuna bak. 2. 1024×768'de tekrarla. 3. Telefonda hamburger'e dokun.
- Beklenen: İki proje kısayolu görünür, ya da altta daha fazla öğe olduğunu söyleyen bir kaydırma çubuğu / solma olur.
- Gözlenen (insan dili): 1440×900'de "Projeler" altında yalnız PUSULA var, altı boş. NEHİR'i ilk kez Tab'la üzerine gelince gördüm, çünkü alan kendiliğinden kaydı ve üstteki "Portföy" bu sefer gizlendi. 1024×768'de "Projeler" başlığı bile görünmüyor, liste "Wrapped"te bitiyor. 1023×768'de "Veri havuzu" yazısı yarıdan kesik. Telefonda çekmecede "Projeler +" başlığı görünüyor, altı tamamen boş. Projeye kısa yoldan gitmek isteyen biri hiç proje olmadığını sanıyor. Kaydırma çubuğu görünmüyor, solma ya da "daha fazla" ipucu da yok. %200 yakınlaştırmada, kaydırma çubuğu bulmakta zaten zorlanan biri için bu alan yok gibi.
- Kanıt: `ekran/modern-acik-portfoy.png` · `ekran/modern-acik-portfoy-odak15-kenar-proje.png` · `ekran/modern-1024-portfoy.png` · `ekran/modern-1023-portfoy.png` · `ekran/modern-375-cekmece-acik.png` · ölçüm (betik 20): iç alan görünür yükseklik / içerik = 535/568 (1440), 403/568 (1024), 345/568 (1023), 475/568 (375). Tam görünen proje düğmesi sayısı sırasıyla 1, 0, 0, 0
- Olası kök neden: `components/modern/ModernSidebar.tsx:200` (`flex-1 min-h-0 overflow-y-auto` iç alanı gezinme öğeleri ile projeleri birlikte sarıyor. Kaydırma çubuğu gizli)
- Kapsam: arayüzün tamamı
- Doğrulama: aday
- Devir: Deniz (görsel ipucu: solma ya da görünür kaydırma çubuğu)

### UI-ERS-11 · Telefon çekmecesi açılınca odak içeri girmiyor ve çekmece Esc ile kapanmıyor; hamburger açık/kapalı durumunu söylemiyor
- Önem: K3
- Ekran: 375 px üst çubuk › "Menüyü aç" çekmecesi          Arayüz: modern
- Koşul: ekran=375×812 (mobil, dokunmatik) · sistem teması=açık · rol=py · veri=pilot
- Adımlar: 1. Hamburger'e dokun. 2. Odağın nerede olduğuna bak. 3. Çekmecedeki "Portföy"e odaklanıp Esc'e bas.
- Beklenen: Hamburger `aria-expanded` taşır. Çekmece açılınca odak ilk öğeye geçer. Esc çekmeceyi kapatıp odağı hamburger'e geri verir.
- Gözlenen (insan dili): Çekmece soldan açıldı, ama odak "Menüyü aç" düğmesinde kaldı. Bu düğmede `aria-expanded` yok, ekran okuyucu çekmecenin açıldığını söylemiyor. Hem dışarıdayken hem çekmecenin içindeyken Esc'e bastım, iki seferde de çekmece açık kaldı (x=0). Açık çekmece alt gezinme çubuğunu örttüğü için betiğim alttaki "Görevler" düğmesine de dokunamadı. Bluetooth klavyeli tablet kullanıcısı burada sıkışır.
- Kanıt: `ekran/modern-375-cekmece-acik.png` · betik 18 ve 19 ("Esc sonrası çekmece x 0", iki kez)
- Olası kök neden: `App.tsx:3321` (`aria-label="Menüyü aç"` düğmesinde `aria-expanded` yok. App içinde Escape işleyicisi yok, `grep Escape App.tsx` boş). Çekmece: `components/modern/ModernSidebar.tsx:173`
- Kapsam: telefon ve dar ekran
- Doğrulama: aday
- Devir: —

### UI-ERS-12 · Risk matrisinde renk körlüğünde "Düşük" ve "Yüksek" aynı renk oluyor; hücrelerde görünür düzey yazısı yok
- Önem: K3
- Ekran: Risk raporu › Portföy risk matrisi          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×900 · rol=mudur (ahmet) · veri=pilot · süzgeç=döteranopi / protanopi / gri
- Adımlar: 1. Risk raporunu aç. 2. Döteranopi süzgeciyle matrise ve lejanta bak.
- Beklenen: Düzey renkten ayrı olarak da okunur (hücrede "O" / "Y" harfi, desen ya da skor). Lejant renk körlüğünde ayrılır.
- Gözlenen (insan dili): Normalde yeşil / turuncu / kırmızı olan üç lejant karesinden "Düşük" ve "Yüksek" döteranopide aynı zeytin rengine dönüyor. Boş bölgelerin "yüksek" (pembe) ve "düşük" (yeşil) zeminleri aynı bej oluyor. Dolu hücrelerde yalnız risk sayısı ("3") var. Bir hücrenin hangi bölgede olduğunu ancak olasılık × etki çarpımını kafadan hesaplayarak anlayabildim. Ekran okuyucu adı çok iyi ("Olasılık 4 × Etki 2 = 8, Orta: 3 risk"), ama bu bilgi gören kullanıcıya yalnız fareyle `title` ipucunda gösteriliyor. Bugünkü veride yüksek risk olmadığından etkisi sınırlı. Yüksek risk eklendiğinde K2'ye çıkar.
- Kanıt: `ekran/modern-normal-risk-raporu.png` · `ekran/modern-deuteranopi-risk-raporu.png` · `ekran/modern-protanopi-risk-raporu.png` · `ekran/modern-gri-risk-raporu.png`
- Olası kök neden: risk matrisi bileşeni, hücre tonu yalnız renk (dosya bu turda aranmadı. Risk raporu ekranındaki matris)
- Kapsam: tek ekran (proje › Riskler matrisi de aynı bileşense oraya da uzanır, denenmedi)
- Doğrulama: aday
- Devir: Deniz (risk paleti)

### UI-ERS-13 · Tarayıcıda yalnız yazı büyütülünce metnin çoğu büyümüyor; büyüyen kenar çubuğu etiketleri kesiliyor
- Önem: K3
- Ekran: Proje › Liste, kenar çubuğu          Arayüz: modern
- Koşul: ekran=1280×800 · `html { font-size: 200% }` (tarayıcının "yazı boyutu" ayarı) · sistem teması=açık · rol=py · veri=pilot
- Adımlar: 1. Yazı boyutunu %200'e çıkar. 2. NEHİR › Liste'yi aç.
- Beklenen: Bütün metin orantılı büyür, kesilmeden sığar.
- Gözlenen (insan dili): Yalnız proje başlığı ve kenar çubuğu etiketleri büyüdü. Düğmeler, filtreler, görev satırları ve gövde metni 13–15 px'te aynen kaldı. Büyüyen kenar çubuğu etiketleri ise genişlemeyen çubukta kesildi: "Risk ra…", "Haft…", "Görüş…", "Bekl…", "Veri h…", "Bu…". Kenar çubuğunda 93 öğe taşıyor. Tarayıcı yakınlaştırması (Ctrl +) düzgün çalışıyor, yani bir yolu var, ama yazı boyutunu kalıcı olarak büyütmüş biri için ekran yarı büyük yarı küçük kalıyor.
- Kanıt: `ekran/modern-yazi200-liste.png` · `ekran/modern-yazi200-proje.png` · ölçüm: html 32px, h1 64px, gövde metni 13px (değişmedi)
- Olası kök neden: modern CSS'te `px` cinsinden yazı boyları (ör. `styles/modern.css:417` `.m-input { font-size: 15px }`, bileşenlerde `text-[13px]`, `text-[15px]`)
- Kapsam: arayüzün tamamı
- Doğrulama: aday
- Devir: —

### UI-ERS-14 · "İçeriğe atla" bağlantısı yok: her ekranda ana içeriğe 19 Tab'la ulaşılıyor
- Önem: K3
- Ekran: Portföy, proje ekranları, Takvim (bütün modern ekranlar)          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Portföy'ü aç. 2. Tab'a bas.
- Beklenen: İlk Tab'da "İçeriğe atla" bağlantısı çıkar.
- Gözlenen (insan dili): İlk Tab "Kullanım kılavuzu" düğmesine gitti. "Excel'den aktar"a (ana içeriğin ilk düğmesi) ancak 20. Tab'da ulaştım. Proje ekranında bunun üstüne 10 sekme ekleniyor. Takvim'de 13 kenar çubuğu durağından sonra içerik başlıyor. Sayfada `nav` ve `main` yer imleri var, yani ekran okuyucu kullanıcısı yer imiyle atlayabilir. Yalnız klavye kullanan ve gören kişi için böyle bir yol yok. Sayfa sonundan sonra odak bir adım `body`'ye düşüyor (36. adım).
- Kanıt: `odak-sirasi/portfoy.json` · `odak-sirasi/takvim.json` · `odak-sirasi/OZET.txt` · betik 02 (`atla bağlantısı []`)
- Olası kök neden: `App.tsx` modern kabuk (atlama bağlantısı yok)
- Kapsam: arayüzün tamamı
- Doğrulama: aday
- Devir: —

---

## Kısa notlar

- **Hareketi azalt: geçti.** Wrapped'ta `reduce` açıkken çalışan animasyon sayısı 0. Sunum kendiliğinden ilerlemiyor (3×→ sonra 4/28). Normal kipte 6 sonsuz döngülü süsleme animasyonu ve 7 sn'lik otomatik ilerleme çubuğu var, duraklat düğmesi var (`ekran/modern-hareket-*`).
- **Wrapped sunumu klavye: geçti.** Açılınca odak pencereye geçiyor, ← → ve Esc çalışıyor, Esc'ten sonra odak "Hikâyeyi oynat"a dönüyor.
- **Koyu temada odak halkası: geçti** (3 px #A8CAFF, 9,2:1). Açık temada 5,1–6,5:1.
- **Görev kodu düğmesi (Dashboard): adı ve tuşları iyi.** Ad "NHR-17 API geçidi … ayrıntısını aç", Enter ve Space çalışıyor. Boyutu 73×32, uygulamanın 44 px ölçüsünün altında (WCAG 24 px'i geçiyor). Asıl sorun açılan pencerede (UI-ERS-01).
- **Liste, Pano ve Zaman çizelgesinde görev kodu ayrı bir düğme değil.** Liste'de `NHR-30` satır düğmesinin içinde gri yazı, Pano'da kart düğmesinin parçası. AGENTS.md kuralına (TaskKeyButton) aykırı. Klavyeyle görev yine açılabiliyor. → Deniz / Cem.
- Pano kartlarının erişilebilir adı kartın bütün metni ("Görev / NHR-38 / YENİDEN AÇILDI / 72 gün gecikti / …"), ekran okuyucuda çok uzun.
- Görev ayrıntısı penceresinin adı yalnız "Görev". Görev adı ve kodu pencere adına girmiyor.
- Boş kaydetmede "Görev adı gerekli." `role="alert"` ile duyuruluyor (iyi), ama odak hatalı alana taşınmıyor.
- "Örnek veriyle önizle" (Wrapped) Enter ile basılınca düğme yok oluyor ve odak `body`'ye düşüyor.
- Ara düğmesi Linux'ta da "⌘K" gösteriyor, erişilebilir ad ise "Ctrl+K" diyor.
- Kenar çubuğunun çekmeceye dönüştüğü kırılım 1024 değil. 1023 ve 768 px'te de kenar çubuğu duruyor (1023'te daralıyor, "Ekip çalışma alanı" iki satıra iniyor). Çekmece yalnız telefon genişliğinde çıkıyor. Yatay kaydırma hiçbir genişlikte yok.
- Telefonda proje Dashboard'unda 13 kart ayar düğmesi 32×32 ve durum satırları 32 px yüksek (<44). Portföy filtre düğmeleri 40 px.
- %200'de (640×400) görev formu sığıyor, "Görevi ekle" görünür. Üst çubuk ve alt gezinme görünen alanın yaklaşık %31'ini kaplıyor.
- Planlama sekmesi ilk açılışta rehber penceresi açıyor ve odağı pencerenin kendisine veriyor (iyi). Rehber açıkken arkadaki sekmeler tıklanmıyor.
- Ekip ve tahsis doluluk ısı haritası renk körlüğünde ayrılıyor (yüzde yazılı, kırmızı/mavi). Burada bulgu yok.
- Uygulama Ayarları'ndaki radyo grupları (Sistem / Gündüz / Gece, tema) ok tuşlarıyla doğru çalışıyor.
