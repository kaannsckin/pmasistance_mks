# Deniz (ui-gorsel) · UI/UX değişiklik talepleri (CR) · 2026-12-09

Görsel tasarım, tema mimarisi ve görsel hiyerarşi gözüyle 8 öneri. Her biri bu koşuda (Tur 1, Tur 2) görülen ekranlara dayanıyor. Bulgu düzeltmelerini tekrarlamıyorlar: bulgular giderildikten sonra da ekranı iyileştirecek yapısal değişiklikler.

Maketler: 2 betik (`betik/cr/m01-maket.mjs`, `m02-maket.mjs`) sayfaya **geçici CSS/HTML enjekte ederek** önce/sonra görüntüsü üretir. Kaynak kod değişmedi. Görüntüler `ekran/cr/` altında.

Dağılım: Etki Yüksek 4 · Orta 4 / Çaba S 2 · M 4 · L 2.

| CR | Başlık | Etki | Çaba |
|---|---|---|---|
| CR-GRS-01 | Katman (yükselti) jetonları: kart, yüzen katman, sabit çubuk | Yüksek | M |
| CR-GRS-02 | Tek "kayıt durumu" göstergesi ve tek bildirim dili | Yüksek | M |
| CR-GRS-03 | Açılış kabuğu ve tasarlanmış kurtarma ekranı | Yüksek | M |
| CR-GRS-04 | Geniş tablolar için ortak düzen: yapışkan ad sütunu, kart içinde kaydırma | Orta | M |
| CR-GRS-05 | Anlamsal durum paleti: aşırı yük ≠ geçersiz giriş ≠ önem | Orta | M |
| CR-GRS-06 | Tek tema mimarisi: klasik arayüz modern jetonlarla çizilsin | Yüksek | L |
| CR-GRS-07 | Kenar çubuğu: sabit ana gezinme, ayrı kaydırılan Projeler bölümü | Orta | S |
| CR-GRS-08 | Ayarlar › Görünüm ve Veri: canlı önizleme ve "tehlikeli bölge" | Orta | S |

---

### CR-GRS-01 · Katman (yükselti) jetonları: kart, yüzen katman ve sabit çubuk ayrı yüzeyler olsun
- Sorun / fırsat: Modern tasarım sisteminde "yüzey" tek kavram: `m-surface` hem sayfadaki kartları hem içeriğin **üstünde yüzen** öğeleri boyuyor. Cam teması ve Gece'de bu yüzey %86 saydam. Durum renkleri (`--m-bad-tint` vb.) Gece'de %16 saydam. Rozet için doğru olan bu değerler yüzen katmanda alttaki yazının içinden okunmasına yol açıyor: yetki bildiriminde "Hakan Öztürk" iletinin üstüne biniyor, proje takvimindeki uyarı penceresinde sprint başlıkları paragrafın arkasından görünüyor, telefonda üst ve alt çubuğun içinden liste satırları seçiliyor. Her ekran bunu kendi `background` değeriyle yamarsa sorun bir sonraki pencerede yine çıkar. Etkilenen: Gece kullanan herkes, en çok uyarıyı okuması gereken PYB destek ve PY.
  Kanıt: `ekran/cr/cr01-bildirim-karsilastirma.png`, `ekran/cr/cr01-katman-karsilastirma.png`, `ekran/t2-modern-acik-gece-375-proje-kaydirilmis.png`, `ekran/t2-modern-koyu-gunduz-takvim-katmani.png`
- Öneri: `styles/modern.css` içinde üç adlandırılmış katman tanımlansın. Her temada (Cam, Aurora, Pro, Kil × Gündüz/Gece) değeri verilsin:
  1. `--m-layer-card`: sayfadaki kart (saydam olabilir, cam etkisi burada kalır),
  2. `--m-layer-float`: bildirim, açılır menü, iletişim kutusu ve uyarı penceresi. **Her zaman opak.** Durum tonu, opak tabanın üstüne bindirilen ince bir katman olarak uygulanır: `background: linear-gradient(var(--m-bad-tint), var(--m-bad-tint)), var(--m-layer-float)`. Gölge ve 1 px ayırıcı kenar zorunlu.
  3. `--m-layer-chrome`: yapışkan üst çubuk, alt gezinme, alt eylem şeridi. En az %96 opak, bulanıklaştırma isteğe bağlı.
  
  Bileşenler bu üç sınıftan birini kullanır (`m-card`, `m-float`, `m-chrome`). Tasarım sistemi belgesine "durum tonu yalnız opak bir katmanın üstünde" kuralı eklenir. Maket: bildirim ve takvim penceresi yalnız taban değiştirilerek okunur hâle geliyor.
- Kim kazanır: herkes. En çok Gece kullanan PY ve PYB destek (uyarı ve hata iletileri) ve telefondan bakan PY.
- Etki: Yüksek. Bir jeton katmanı bu koşudaki dört ayrı saydamlık bulgusunu ve gelecekteki her yeni pencereyi birlikte çözüyor.
- Çaba: M. `styles/modern.css` (değişkenler, 4 tema × 2 mod), `App.tsx:3639` bildirim, `components/modern/planning/ProjectCalendarSheet.tsx:688`, mobil çubuk sınıfları, açılır menüler. Çoğu sınıf değişikliği.
- İlgili bulgular: UI-GRS-13, UI-GRS-16, UI-GRS-18, UI-GRS-11 (koyu menüler karttan ayrılmıyor), UI-GRS-12 (kısmen)
- Kabul ölçütü: (1) 4 tema × Gündüz/Gece'de bildirim, menü, iletişim kutusu ve sabit çubukların hesaplanmış zemini alfa ≥ 0,96. (2) Göz kısma (bulanık 5 px) görüntüsünde yüzen katman alttaki karttan ayrı bir blok olarak seçiliyor. (3) Yüzen katmanların altında kalan metin, katman açıkken görüntüde okunmuyor (Tur 2 `s07`/`s10` betikleri yeniden koşulunca).
- Bağımlılık / risk: Cam ve Aurora'nın "cam" kimliği kartta kalır, pencerelerde azalır. Tasarım kararı olarak onaylanmalı.

### CR-GRS-02 · Tek "kayıt durumu" göstergesi ve tek bildirim dili
- Sorun / fırsat: Bir değişikliğin kaydedilip kaydedilmediği her ekranda başka bir dille söyleniyor. Haftalık raporda soluk gri düz metin "Kaydedilmedi" "Taslak" rozetinden zayıf kalıyor. Görev formunda hiçbir iz yok. Liste'de içe aktarımda yeşil bir şerit ("65 görev içe aktarıldı.") ile kırmızı bir yüzen hap ("…değişiklik kaydedilmedi.") **aynı anda** çıkıyor. Biri sayfa içinde, biri altta yüzüyor, ikisi farklı biçimde. Kullanıcı hangisine inanacağını bilmiyor. Etkilenen: PY (haftalık rapor, görev), PYB destek (yetkisiz düzenleme).
  Kanıt: `ekran/cr/cr02-kaydedilmedi-karsilastirma.png`, `ekran/t2-modern-acik-gunduz-excel-yetkisiz-hemen.png`, `ekran/t2-modern-acik-gece-haftalik-yazildi.png`
- Öneri:
  1. **Kayıt durumu bileşeni** (`SaveState`): düzenlenebilir her ekranın başlık satırında, sağda aynı yerde. Durumları: *Kaydedildi* (nötr, saat bilgisiyle "14:02'de kaydedildi"), *Kaydedilmemiş değişiklik* (uyarı tonu, solda nokta, rozet biçiminde), *Kaydediliyor…*, *Kaydedilemedi* (kötü tonu, tıklanınca neden). Maket: rozet biçimi.
  2. **Bildirim yığını**: tek konum (alt orta) ve tek bileşen. Ton (iyi, uyarı, kötü, bilgi), simge ve isteğe bağlı eylem ("Geri al", "Ayrıntı"). Aynı eylemin sonucu tek iletide birleşir. Çelişen iki ileti aynı anda gösterilmez: kötü sonuç iyiyi bastırır.
  3. Sayfa içi şerit (`m-tone-ok` banner) yalnız kalıcı durumlar için kalır (ör. "Bu proje salt okunur").
- Kim kazanır: PY ve bölüm sorumlusu (rapor yazımı), PYB destek (yetki sınırını açıkça görür).
- Etki: Yüksek. Kayıt güveni bu koşunun en çok tekrar eden teması (yenilemede kayıp, iki sekme, iz bırakmayan ekleme). Görünür bir durum dili bunların hepsinde kullanıcının ilk savunması.
- Çaba: M. Yeni bileşen `components/modern/SaveState.tsx` ve bir bildirim bağlamı. Bağlanacak yerler: `components/modern/weekly/ReportEditor.tsx:549`, `components/modern/ModernTaskList.tsx` (içe aktarım şeridi), `App.tsx` `flowNotice` / `undo`.
- İlgili bulgular: UI-GRS-17, UI-AKS-11 = UI-ERS-06 (görev eklenince iz yok), UI-AKS-07, UI-KRC-09 (görsel tarafı), UI-KRC-04 (çelişen iletiler, Tur 2 notu), UI-GRS-13
- Kabul ölçütü: (1) Haftalık rapor, görev formu, görüşme formu ve proje ayarlarında kayıt durumu aynı bileşen, aynı konumda. (2) "Kaydedilmemiş değişiklik" rozeti Gündüz ve Gece'de çevresinden ≥ 3:1 ayrışıyor ve göz kısma görüntüsünde seçiliyor. (3) Yetkisiz içe aktarımda ekranda yalnız bir ileti ve o ileti kötü tonda.
- Bağımlılık / risk: CR-GRS-01 (yüzen katman). Ece ile `aria-live` düzeyi birlikte belirlenmeli.

### CR-GRS-03 · Açılış kabuğu ve tasarlanmış kurtarma ekranı
- Sorun / fırsat: Uygulamanın "yükleniyor" ve "açılamadı" anları tasarlanmamış. (a) Modern kullanıcı her açılışta bir an klasik üst çubuğu ve turuncu "kişi seçilmedi" uyarısını görüyor. Veri bozukken bu kabuk sonsuz yükleme simgesiyle kalıcı oluyor. (b) Bir kayıt okunamazsa ekran **tamamen boş**: Gece'de düz lacivert, Gündüz'de açık gri. Ne ileti ne düğme var. Kullanıcı verisinin gittiğini sanır, yenileyince (meta bozuksa) gerçekten gidiyor. Etkilenen: herkes, en çok müdür (ilk izlenim) ve PYB destek (destek talebi).
  Kanıt: `ekran/cr/cr03-kurtarma-gece-karsilastirma.png`, `ekran/cr/cr03-kurtarma-gunduz-karsilastirma.png`, `ekran/t2-modern-acik-gece-asiri-acilis-kabuk.png`, `ekran/t2-modern-acik-gece-alloc-bozuk.png`
- Öneri:
  1. **Açılış kabuğu**: `index.html`'deki erken Gece kararının yanına arayüz seçimi de yazılsın (`pm-ui-style`). Yükleme sırasında seçilen arayüzün iskeleti (modern: kenar çubuğu ve kart iskeletleri, gri bloklar) gösterilsin. Kişiye bağlı uyarılar ("kişi seçilmedi") veri gelmeden gösterilmesin.
  2. **Kurtarma ekranı** (hata sınırı ve depo okuma hatası için ortak): ortada tek kart, iki temada tasarlanmış. İçerik: başlık "PlanAsistan açılamadı", güven cümlesi "Verileriniz silinmedi", sorunlu kayıt (proje adı ve kaç öğe), birincil eylem "Sorunlu kaydı atlayarak aç", ikincil "Önce bütün verileri dışa aktar", katlanmış teknik ayrıntı ve kopyala bağlantısı. Maket: Gece ve Gündüz.
  3. Bozuk ya da eksik ayarla açıldığında görünüm tercihleri (Gece, modern, renk teması) sessizce sıfırlanmaz. Sıfırlandıysa kurtarma kartında söylenir.
- Kim kazanır: herkes. PYB destek kullanıcıya "dışa aktar ve gönder" diyebilir.
- Etki: Yüksek. K1 bulgularının (beyaz ekran, veri kaybı) kullanıcıya görünen yüzü bu ekran. Düzeltme yapılsa da bir sonraki beklenmeyen hatada kullanıcıyı boş sayfa yerine yol gösteren bir ekran karşılar.
- Çaba: M. Hata sınırı bileşeni, `App.tsx:2238` (`isModern` yüklemede), `App.tsx:374-388` (depo okunamadı yolu), `index.html` erken betik, iki tema için kart tasarımı.
- İlgili bulgular: UI-KRC-06, UI-KRC-02, UI-GRS-14
- Kabul ölçütü: (1) Modern kullanıcı açılışın hiçbir karesinde klasik üst çubuğu görmüyor (Tur 2 `s02`/`s03` kare kare koşusu). (2) `tasks[0] = null` ile açılışta kurtarma kartı Gündüz ve Gece'de görünüyor ve "dışa aktar" bir `.json` indiriyor. (3) Kurtarma kartındaki metin, iki temada da göz kısma testinde başlık + eylem olarak seçiliyor.
- Bağımlılık / risk: Kurtarma davranışı (atlayarak aç) Tolga'nın veri kaybı düzeltmeleriyle birlikte tasarlanmalı. Yanlış "atla" veriyi siler. Cem ile metin denetimi.

### CR-GRS-04 · Geniş tablolar için ortak düzen: yapışkan ve kısaltılan ad sütunu, kaydırma kartın içinde
- Sorun / fırsat: Takvim, Ekip ve tahsis ve Tahsis tablosu aynı biçimdeki bir tabloyu (solda ad, 12 ay, yıllık) farklı kurallarla çiziyor. Uzun ad, sütunu 800 px'e kadar şişiriyor ve ay sütunlarını ekran dışına itiyor. Kullanıcı sayfayı sağa kaydırınca proje adları yüzen kenar çubuğunun altında kalıyor, zemin yarıda bitiyor. Kimin satırına baktığını göremez. Pilot veride sorun görünmüyor, ama gerçek proje adları uzun. Etkilenen: PY ve bölüm sorumlusu (aylık plan), müdür (ekip görünümü).
  Kanıt: `ekran/cr/cr04-takvim-karsilastirma.png` (maket: 12 ay ve Yıllık sığıyor, sayfa 1905 → 1440 px), `ekran/t2-modern-acik-gece-asiri-takvim-saga-kaydirilmis.png`, `ekran/t2-modern-koyu-gunduz-asiri-tahsis.png`
- Öneri: Ortak bir `MonthGrid` düzeni (ya da paylaşılan CSS sınıfı):
  1. Ad sütunu sabit genişlikte (ör. 240 px), tek satır, üç noktayla kısaltılmış. Tam ad üzerine gelince ve odakta görünür. İkinci satır (birim, rol) daha küçük ikincil yazı.
  2. Ad sütunu yapışkan (`position: sticky; left: 0`), opak katman zemini ve sağında ince bir gölge. Ay hücreleri kaydırılınca altından geçer.
  3. Yatay kaydırma **kartın içinde** kalır. Sayfa hiçbir koşulda yatay kaymaz (kapsayıcılar `min-w-0`). Kart kenarında kaydırma ipucu (sağda solma) gösterilir.
  4. Süzgeç satırındaki `select`ler en çok 280 px, seçenekler açılır listede kısaltılır.
- Kim kazanır: PY, bölüm sorumlusu, müdür.
- Etki: Orta. Pilotta görünmüyor, ama kurum verisinde her gün görülecek. Üç ekran tek düzene geçiyor.
- Çaba: M. `components/modern/ModernCalendar.tsx:160-190`, `components/modern/ModernAllocation.tsx:276`, `components/AllocationView.tsx` tablo başlıkları. Ortak sınıf `styles/modern.css`.
- İlgili bulgular: UI-KRC-10, UI-KRC-11, UI-GRS-15
- Kabul ölçütü: (1) Aşırı veride Takvim, Ekip ve tahsis ve Tahsis tablosunda `document.scrollWidth == innerWidth` (1440 ve 1280). (2) Tablo kart içinde kaydırılınca ad sütunu yerinde ve okunur. (3) Uzun ad tek satırda, üç noktayla bitiyor, `title` ya da ipucuyla tam görünüyor.
- Bağımlılık / risk: Ece: yapışkan sütun ve klavye odağı ile ekran okuyucu tablo başlıkları (`th scope=row` korunmalı).

### CR-GRS-05 · Anlamsal durum paleti: aşırı yük, geçersiz giriş ve önem ayrı görsel diller olsun
- Sorun / fırsat: Kırmızı bugün en az dört anlama geliyor: aşırı tahsis (veri doğru ama yük fazla), geçersiz giriş (99 AA, "0,5" → 5), gecikmiş termin ve kritik önem. Tahsis tablosunda kullanıcı "99"u, Deniz Yavuz'un gerçekten yüklü olduğu 0,6'dan ayıramıyor: ikisi de aynı kırmızı kenarlı hücre. Isı haritası lejantı (Uygun, Dolu, Aşırı, İzin) pastel ve yüzeye yakın, risk matrisi de öyle. "Gün Batımı" renk temasında "Normal" öncelik turuncuya dönüyor, çünkü öncelik rengi vurgu rengine bağlı. Etkilenen: PY (plan girişi), bölüm sorumlusu (doluluk okuma), müdür (risk).
  Kanıt: `ekran/t2-modern-acik-gece-tahsis-tablosu.png`, `ekran/modern-acik-gece-bubble-takvim.png`, `ekran/modern-koyu-gunduz-bubble-takvim.png`, `ekran/classic-acik-gunduz-orange-beklentiler.png`
- Öneri:
  1. Durum jetonları vurgu renginden **bağımsız** ve sabit: `ok`, `warn`, `bad`, `info`, `neutral`. Her biri üç düzeyde: dolgu, mürekkep ve kenar. Renk teması (Gök Mavisi, Zümrüt, Mor, Gün Batımı) yalnız `accent`'i değiştirir.
  2. **Geçersiz giriş** ayrı bir dil: hücrede kalın kötü kenarı, sağ üstte ünlem simgesi, hücrenin altında kısa satır içi ileti ("En çok 1,5"). Değer kaydedilmez.
  3. **Aşırı yük** veri durumudur: hücre dolgusu (ısı) ve sağ üst köşede küçük bir üçgen. Kenar kırmızısı kullanılmaz.
  4. Isı haritası 4 basamaklı, açıklıkta belirgin aralıklı bir ölçek (ör. %0 / %50–85 / %85–100 / >%100). Lejant kareleri yüzeyden ≥ 3:1. Aşırı için ek doku (çapraz tarama) eklenir, böylece renk körlüğünde de ayrılır.
  5. Öncelik (Kritik, Önemli, Normal) durum değil: simge ve yazı ağırlığıyla taşınır, renk yalnız Kritik'te.
- Kim kazanır: PY ve bölüm sorumlusu (plan doğruluğu), müdür (risk okuma).
- Etki: Orta. Hatalı veri girişinin görsel olarak fark edilmesini sağlar (KRC-05'in kullanıcı tarafı). Renk körü kullanıcılar için de çalışır.
- Çaba: M. `styles/modern.css` durum değişkenleri, `index.html` klasik tema sınıfları, `components/AllocationView.tsx:250-260` hücre durumları, `components/modern/ModernCalendar.tsx` `toneOf`, risk matrisi bileşeni.
- İlgili bulgular: UI-GRS-06, UI-GRS-07, UI-ERS-03, UI-ERS-12, UI-KRC-05 (görsel tarafı)
- Kabul ölçütü: (1) Tahsis tablosunda geçersiz ve aşırı hücre gri tonlamalı görüntüde de ayırt ediliyor (simge ve desen). (2) Lejant kareleri yüzeyden ≥ 3:1, Gündüz ve Gece. (3) 4 renk temasında "Normal" önceliğin rengi değişmiyor.
- Bağımlılık / risk: Ece (döteranopi süzgeciyle doğrulama). Cem (eşik değerleri ve adlar).

### CR-GRS-06 · Tek tema mimarisi: klasik arayüz modern jetonlarla çizilsin
- Sorun / fırsat: İki arayüz iki ayrı renk sistemi taşıyor. Klasik arayüz Tailwind `gray-*` ve `--app-primary` kullanıyor, modern arayüz `--m-*` jetonları. Klasiğin içine gömülen modern ekranlar (Haftalık rapor, Wrapped, Beklentiler, Risk) Gece'de saf siyah, Gündüz'de gri levha olarak duruyor. Klasik Gece'de vurgu renkli yazılar koyu griye gömülüyor. Ayarlar penceresi Gece'de gündüz parçaları taşıyor. Klasik üst çubuk 1440 px'e sığmıyor. Her yeni ekran "hangi arayüzde, hangi temada" sorusunu iki kez çözmek zorunda. Etkilenen: klasik arayüzde kalan bütün kullanıcılar, en çok bölüm sorumlusu ve müdür (eski alışkanlık).
  Kanıt: `ekran/classic-acik-gece-classic-haftalik.png`, `ekran/classic-acik-gece-classic-risk.png`, `ekran/classic-acik-gece-classic-tahsis.png`, `ekran/classic-acik-sistem-classic-ust-cubuk-1440.png`, `ekran/t2-classic-acik-gece-asiri-tahsis.png`
- Öneri: Renk ve yüzey kararları tek yerde (modern jetonları) toplansın. "Klasik" yalnız bir **düzen ve yoğunluk** seçeneği olsun: üst gezinme ile kenar çubuğu, sık ile ferah. Adımlar: (1) Klasik bileşenlerdeki `bg-white dark:bg-gray-800`, `text-primary` gibi sabit sınıflar jeton sınıflarıyla değiştirilir. (2) Klasik renk temaları (Gök Mavisi, Zümrüt, Mor, Gün Batımı) yalnız `--m-accent` ailesini besler. (3) Gömülü ekranlar için ayrı palet (`m-embed`) kalkar. (4) Klasik üst çubuk, sığmayan öğeleri bir "Diğer" menüsüne toplayan aynı gezinme bileşenini kullanır.
- Kim kazanır: klasik arayüz kullanıcıları (bölüm sorumlusu, müdür). Bakım ekibi (tek tema sistemi).
- Etki: Yüksek. Klasik arayüzdeki görsel bulguların çoğunun (6+) ortak kökü. Ayrıca her yeni ekranın iki temada iki kez denetlenmesi gereğini kaldırır.
- Çaba: L. `index.html` tema stilleri, `components/Header.tsx`, klasik görünümler (`components/*.tsx`), `App.tsx` `modernScope`. Aşamalı yapılmalı.
- İlgili bulgular: UI-GRS-01, UI-GRS-02, UI-GRS-04, UI-GRS-08, UI-GRS-09, UI-GRS-12, UI-AKS-10 (form farkı)
- Kabul ölçütü: (1) Klasik arayüzde Gece'de gömülü ekranların zemini çevre zeminle aynı aile (ΔL < 5). (2) Klasik Gece'de vurgu yazıları ≥ 4,5:1, her 4 renk temasında. (3) 1280 ve 1440 px'de klasik sayfada yatay kaydırma yok.
- Bağımlılık / risk: Büyük yüzey. Görsel gerileme riski yüksek, ekran görüntüsü karşılaştırma testi (bu koşunun matrisi) koruma olarak kullanılmalı. Ürün kararı gerekebilir: klasik arayüz uzun vadede kalacak mı?

### CR-GRS-07 · Kenar çubuğu: ana gezinme sabit, Projeler bölümü kendi kaydırması ve ipucuyla
- Sorun / fırsat: Modern kenar çubuğunda ana gezinme (Portföy … Wrapped), Projeler listesi ve alt bölüm (Asistan, Ayarlar, kişi) tek bir kaydırma kabında. 900 px yükseklikte Projeler'de yalnız bir proje görünüyor, ikincisi (NEHİR) kabın sınırında biçiliyor (y 679–723, kap 690'da bitiyor). Altta başka öğe olduğuna dair hiçbir görsel ipucu yok. Çok projeli kullanıcıda kenar çubuğu kaydırılınca bu kez ana gezinme kayboluyor (`t2-modern-koyu-gece-excel-geri-yukle-hemen.png`: Portföy … Risk raporu yukarıda kalmış). Etkilenen: birden çok proje yöneten PY ve PYB destek.
  Kanıt: `ekran/modern-acik-gunduz-bubble-kenar-900.png`, `ekran/modern-acik-gunduz-bubble-kenar-800.png`, `ekran/t2-modern-acik-gece-asiri-portfoy.png`, `ekran/t2-modern-koyu-gece-excel-geri-yukle-hemen.png`
- Öneri: Kenar çubuğu üç bölge olsun: (1) üstte sabit ana gezinme, (2) ortada **yalnız Projeler** için esnek, kendi içinde kaydırılan alan, (3) altta sabit Asistan, Ayarlar ve kişi. Projeler alanının alt ve üst kenarında, kaydırılacak içerik varsa 24 px solma. Başlıkta sayı ("Projeler 5"), 6'dan çok projede listenin üstünde süzme kutusu ve en çok 8 satırdan sonra "Tümünü gör". Seçili proje her zaman görünür alana kaydırılır. Satır yüksekliği 44 px'te sabit kalır, biçilmiş satır görünmez.
- Kim kazanır: PY (çok projeli), PYB destek, bölüm sorumlusu.
- Etki: Orta. Projeye ulaşmanın en kısa yolu bugün 900 px'de görünmüyor.
- Çaba: S. Kenar çubuğu bileşeni (modern `m-sidebar`) yerleşim sınıfları ve solma maskesi. Süzme kutusu küçük bir ek.
- İlgili bulgular: UI-GRS-05 = UI-AKS-09 = UI-ERS-10
- Kabul ölçütü: (1) 1440×800, 900 ve 1080'de ana gezinmenin bütün öğeleri ve Projeler başlığı her zaman görünür. (2) Projeler alanında yarım biçilmiş satır yok, taşma varken alt kenarda solma görünüyor. (3) Aşırı veride (71 proje) süzme kutusu ile bir proje 2 tuşta bulunuyor.
- Bağımlılık / risk: Ece (klavye sırası, kaydırma alanına odak).

### CR-GRS-08 · Ayarlar › Görünüm ve Veri: canlı önizleme ve ayrı bir "tehlikeli bölge"
- Sorun / fırsat: Ayarlar penceresinde görünüm seçimleri (Gündüz, Gece, Sistem; Cam, Aurora, Pro, Kil) Gece'de hep **açık** renkli önizleme kartlarıyla gösteriliyor. "Vazgeç" Gece seçimini geri almıyor, renk temasını alıyor. Aynı pencerenin altında, sıradan bir anahtar görünümündeki "Yerel Kayıt" kapatılınca bütün projeler siliniyor. "VERİLERİ SIFIRLA" ise hemen altında kırmızı. Kozmetik ve geri dönüşsüz ayarlar aynı görsel ağırlıkta, aynı listede. Etkilenen: PYB destek ve ayarları kurcalayan her kullanıcı.
  Kanıt: `ekran/modern-acik-gece-bubble-ayarlar-penceresi.png`, `ekran/t2-modern-acik-gece-yerel-kayit-kapali-form.png`, `ekran/classic-acik-gece-x-ayarlar-gorunum-tiklandi.png`
- Öneri:
  1. **Görünüm** bölümü: Gündüz, Gece ve Sistem üç parçalı segment. Tema kartları seçili moda göre çizilen küçük önizlemeler (Gece'de koyu). Seçim anında uygulanır ve "Vazgeç" bütün görünüm seçimlerini birlikte geri alır: önizleme modeli tek.
  2. **Veri** bölümü ayrı bir başlık ve kart altında.
  3. Geri dönüşsüz işlemler (Yerel Kaydı kapat, Verileri sıfırla) en altta, kırmızı ince kenarlı bir **"Tehlikeli bölge"** kartında. Her biri anahtar değil düğme olarak, sonucunu söyleyen açıklamayla ("Tarayıcıdaki 5 proje silinir") ve iki adımlı onayla. Önerilen ilk eylem "Önce dışa aktar".
- Kim kazanır: PYB destek, PY. Yanlışlıkla veri kaybetme riski görsel olarak ayrılır.
- Etki: Orta. KRC-01'in kullanıcı arayüzündeki tetiği tehlikeli görünür olur. Görünüm seçiminin sonucu seçmeden önce görülür.
- Çaba: S. `components/SettingsModal.tsx` (yerleşim, önizleme kartları, `:262`), `App.tsx:1955` onay akışı.
- İlgili bulgular: UI-GRS-03 = UI-AKS-18, UI-GRS-12, UI-KRC-01 (görsel tarafı), UI-ERS-19 ("VERİLERİ SIFIRLA" kontrastı)
- Kabul ölçütü: (1) Gece'de pencere içinde açık renkli önizleme kartı yok. (2) Yerel Kayıt ve Verileri sıfırla aynı "Tehlikeli bölge" kartında ve ikisi de onay istiyor. (3) Görünümde yapılan her değişiklik "Vazgeç" ile tümüyle geri dönüyor.
- Bağımlılık / risk: Tolga'nın KRC-01 düzeltmesiyle (silme davranışı) birlikte ele alınmalı. Cem ile metin.
