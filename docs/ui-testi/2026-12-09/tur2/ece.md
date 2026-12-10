# Ece (ui-erisim) · Tur 2 (çapraz saldırı) · 2026-12-09

Kod: main (`16fb02f`, ortak betiğin Gece/Gündüz düzeltmesi dahil; uygulama kodu 26d7b1c ile aynı) · port 4184 · veri `pilot` · 10 betik çalıştırması (`betik/25…33`, yardımcı: `betik/yardimci.mjs`).
Gece koşulu bu turda hep `gorunum: 'dark'` ile verildi ve her oturumda `html.dark` okunarak doğrulandı. "Gece" = sistem açık + Ayarlar › Gece; "koyu" = sistem koyu + Ayarlar › Sistem.

Odak halkası ölçümü (`yardimci.mjs › halkaOlc`): aynı öğenin odaklı ve odaksız ekran görüntüsü piksel piksel karşılaştırıldı. "Görünür" = iki durum arasında en az 3:1 değişen piksel sayısı öğenin çevresi kadar (1 px'lik tam bir çerçeve) ya da fazlası.

## Doğrulama

| Bulgu | Karar | Gerekçe / kanıt |
|---|---|---|
| UI-GRS-01 (K2) klasik üst çubuk taşıyor | doğrulandı | Belge 1704 px / pencere 1440, 1624 / 1280 (betik 27). Yalnız klavyeyle daha da kötü: 13. Tab "Proje Yöneticisi" düğmesine gidiyor, düğme x=1337–1489'da, sayfa kaymıyor: **odak ekranın dışında, göremiyorum** (WCAG 2.4.11). 14. Tab'da sayfa birden 264 px (1280'de 344 px) sola kayıyor, logo ve ilk proje kartı kesiliyor. Ayarlar'a 16. Tab'da ulaşıldı. Kanıt: `ekran/klasik-1440-ust-cubuk-ayarlar-odak.png`, `odak-sirasi/tur2-klasik-ust-cubuk-1440.json`. %200'de (640 px) taşma yok, ama gezinmenin kendisi kayboluyor: yeni bulgu UI-ERS-15. |
| UI-GRS-02 (K2) klasik Gece vurgu yazıları | doğrulandı | Gerçek Gece koşulunda (Gece Moru): "Plan" #7C3AED/#374151 **1,81:1**, "Yıllık" değerleri #7C3AED/#1F2937 **2,58:1** (betik 27), Deniz'in sayılarıyla birebir. Döteranopi süzgecinde seçili "Plan" sekmesi koyu kutuda koyu mavi yazı olarak tamamen kayboluyor (`ekran/klasik-gece-purple-tahsis-deuteranopi.png`). Seçili olduğu ekran okuyucuya da söylenmiyor: yeni bulgu UI-ERS-16. |
| UI-GRS-03 (K3) Vazgeç Gündüz/Gece seçimini geri almıyor | doğrulandı | Yalnız klavyeyle: radyo grubunda "Sistem"den iki kez → ile "Gece" (ekran anında karardı), 13 Tab ile "Vazgeç", Enter → pencere kapandı, `html.dark=true`; sayfa yenilenince yine koyu, depoda `colorMode:"dark"` (betik 29). Vazgeç'ten sonra odak `body`'ye düştü (UI-ERS-02 ile aynı kök). Kanıt: `ekran/modern-acik-ayarlar-gece-klavye.png`. |
| UI-GRS-04 (K3) klasiğe gömülü modern ekranlar saf siyah | doğrulandı | Klasik Gece, Haftalık rapor: gömülü kök `ui-modern m-embed` `--m-bg #000000`, `--m-surface #1C1C1E`, kabuk gövdesi rgb(17,24,39) (betik 27). Bulanık görüntüde lacivert kabuğun ortasında kara levha: `ekran/klasik-gece-purple-haftalik-bulanik.png`. |
| UI-GRS-05 (K3) kenar çubuğunda Projeler kayboluyor | doğrulandı | 1280×800 Gece'de liste görünmüyor; klavyeyle 14. ve 15. Tab'da PUSULA ve NEHİR'e geliniyor, iç alan 133 px kayıp öğeyi gösteriyor (klavye için çalışıyor, üstteki "Portföy" bu kez gizleniyor). %200'de (640×400) çekmece açıldıktan sonra 25 Tab'da projelere hiç ulaşılamadı: çekmece Tab sırasının en sonunda (bkz. devir yanıtı E-2). Benim UI-ERS-10 ile aynı bulgu; Tur 3'te birleştirilmeli. Kanıt: `ekran/modern-gece-1280-kenar-proje-odak-14.png`, `odak-sirasi/tur2-kenar-1280-gece.json`. |
| UI-GRS-06 (K3) Takvim lejantı ve risk matrisi tonları | doğrulandı | Gece'de lejant kareleri `rgba(…, 0.16)` dolgu, kenarlık 0 px (betik 30). Döteranopide Gece'de de Aslı (0,7 aşırı) ile Barış'ın (0,8 uygun) hücreleri aynı koyu haki (`ekran/modern-gece-deuteranopi-takvim-ekip.png`, karşılaştırma `modern-gece-normal-takvim-ekip.png`). Risk matrisinde lejantın "Düşük" ve "Yüksek" kareleri aynı haki, boş bölge zeminleri ayırt edilmiyor (`ekran/modern-gece-deuteranopi-risk-raporu.png`). Benim UI-ERS-03 (K2) ve UI-ERS-12 ile aynı ton sistemi; Tur 3'te birlikte ele alınmalı. |
| UI-GRS-07 (K3) Gün Batımı'nda "Normal" turuncu | doğrulandı | Klasik Gün Batımı Gündüz: Önemli rgb(224,120,0), Normal rgb(181,71,8); Gök Mavisi'nde Normal rgb(0,102,214) (betik 28). Renk körlüğü notu: döteranopide Kritik ile Önemli **her temada** aynı zeytin rengi oluyor (`ekran/klasik-gunduz-classic-beklentiler-deuteranopi.png`), ama kartlarda ve grup başlığında öncelik adı yazılı, ekran okuyucu da "Önemli 1" başlığını okuyor: erişilebilirlik engeli değil, önem K3 kalabilir. |
| UI-GRS-08 (K2) klasik Portföy tarihi ve "Yolunda" | doğrulandı | Tarih #D1D5DB/#FFFFFF **1,47:1** (Gündüz), #4B5563/#1F2937 **1,94:1** (Gece), "Yolunda" #FFFFFF/#10B981 **2,54:1** (betik 27), birebir aynı. Kanıt: `ekran/klasik-1440-ust-cubuk-ayarlar-odak.png` (kart altındaki soluk "16.10.2026"). |
| UI-GRS-09 (K2) kilitli tahsis hücreleri | doğrulandı | Gündüz yazı rgb(156,163,175) / zemin rgb(249,250,251) (≈2,4:1); Gece rgb(229,231,235) / #1F2937: kilit görsel olarak yok (betik 27, 28). Ekran okuyucu tarafı iyi: `spinbutton "Cem Bulut Oca plan (AA)" [disabled]: "0.8"`, satırın sonunda "Yetkiniz yok veya plan kilitli" okunuyor (`veri/tur2-klasik-tahsis-aria.txt`). Kilidin nedeni yalnız `title`'da ve hücre devre dışı olduğu için klavyeyle odaklanıp bu ipucunu görmek mümkün değil, ama tablonun üstündeki sarı satır aynı bilgiyi veriyor. Önem değişmez. |
| UI-GRS-10 (K3) Wrapped süsleri düğmeyle çakışıyor | doğrulandı | Gece, 1440: "Sunumu video olarak indir" düğmesiyle 2 süs öğesi kesişiyor, yeşil yay "indir" kelimesinin altından geçiyor; %200'de (640) 1 süs kesişiyor (betik 30). Klavyeyle odaklandığında beyaz odak halkası yayın üstünde yine görünür. Kanıt: `ekran/modern-gece-1440-wrapped-ornek-odak.png`. |
| UI-ERS-06, UI-ERS-07 (Tur 1, kendi) | doğrulandı (koşul geçerli) | Tur 1 betik 21 `sistem: dark, gece: true` ile koştu. Gece ayarı uygulamaya ulaşmamıştı, ama sistem koyu olduğu için ekran yine koyuydu. Bu turda gerçek Gece koşulunda (sistem açık + Ayarlar › Gece, `html.dark` doğrulandı) betik 33 ile tekrarlandı: paletin `aria-activedescendant`'ı yok, Esc'ten sonra odak `body`'de, görev eklenince canlı bölge yok, odak `body`'ye düşüyor. Sonuçlar aynı. |
| Tur 1 "koyu temada odak halkası geçti" notu (kendi) | doğrulandı (koşul geçerli) | Gerçek Gece'de de 3 px #A8CAFF, 9,2:1 (betik 33), ayrıntı aşağıdaki tabloda. Tur 1 betik 10 (Jira ayarları) `gece` kullanmıyordu; o bulgular (UI-ERS-04 vb.) etkilenmedi. |

Özet: Deniz'in K1–K3 bulguları: 10 doğrulandı, 0 reddedildi, 0 üretilemedi. Önem değişikliği önermiyorum; GRS-05 ↔ ERS-10 ve GRS-06 ↔ ERS-03/ERS-12 birleştirilmeli.

## Odak halkası: her temada ölçüm

Betik 25 (modern, NEHİR, 9 öğe × 12 koşul) ve betik 26 (klasik, Portföy'de baştan 16 Tab × 9 koşul). Ham veri: `odak-sirasi/tur2-halka-modern.json`, `odak-sirasi/tur2-halka-klasik.json`.

| Arayüz / koşul | Düğme, sekme, görev kodu, kenar çubuğu | Metin alanı ve seçim kutusu |
|---|---|---|
| Modern Cam: açık · koyu · Gece · Gündüz (sistem koyu) | görünür: 3 px vurgu rengi; açık 4,8–6,3:1, koyu/Gece 6,8–9,7:1 | zayıf: halka %22–29 saydam; görünen tek değişiklik 1 px kenar rengi (5,2–6,0:1) |
| Modern Aurora / Pro / Kil × Gündüz, Gece | görünür: Gündüz 4,4–5,9:1, Gece 6,4–13:1 | zayıf, aynı desen (Kil'de halka iç gölgeyle karışıyor) |
| Modern zorlu renk (açık ve koyu sistem) | görünür (sistem rengi, 8,7–11,3:1) | **yok**: değişen piksel yalnız imleç (30–47 px / 1348). UI-ERS-04 iki zorlu renk temasında da yeniden üretildi (`ekran/modern-zorlurenk-koyu-odak-form-secim.png`) |
| Klasik Gök Mavisi / Zümrüt / Gece Moru / Gün Batımı × Gündüz, Gece | görünür: tarayıcının varsayılan halkası (Gündüz #101010, Gece #EEEEEE; 8,9–19:1); renk teması halkayı etkilemiyor | (Portföy turunda alan yok) |
| Klasik zorlu renk | 16 öğeden 15'i görünür; bildirim düğmesi "7" (40×40) sınırda (146/160) | — |

Gözle bakış: modern düğmelerde halka her temada net (`ekran/modern-acik-gece-bubble-odak-sekme-liste.png`). Metin alanında, açık temada ince mavi kenar ve soluk hale fark ediliyor (`ekran/modern-acik-sistem-bubble-odak-form-metin.png`); %200'de görme zayıf biri için düğmelerdeki 3 px halkanın yanında belirgin biçimde zayıf. WCAG 2.4.7'yi geçiyor, ayrı bulgu açmadım (K4 düzeyinde tutarsızlık, Tur 3'te not).

## Devir notlarına yanıt

- **Deniz E-1 / Tolga 1 / Cem 1 (menüler Esc ile kapanmıyor):** üretildi, yeni bulgu UI-ERS-17.
- **Deniz E-2 (Projeler bölümüne klavyeyle ulaşma):** 1280×800'de Tab iç alanı kaydırıyor, ulaşılıyor. %200'de çekmece açıkken ilk 22 Tab arkadaki sayfada (Ara, Excel'den aktar, proje kartları, alt gezinme…) dolaşıyor, çekmecenin ilk öğesine 24. Tab'da geliniyor, projelere 25 Tab'da hiç varılmadı (betik 31, `ekran/modern-gece-yakin200-cekmece-tab25.png`). UI-ERS-11'in (çekmeceye odak geçmiyor) %200'deki karşılığı; ayrı bulgu açılmadı. Hamburger'de hâlâ `aria-expanded` yok.
- **Deniz E-3 (renk körlüğü):** Takvim / risk matrisi → GRS-06 satırı; Beklentiler → GRS-07 satırı; klasik Gece seçili segment → UI-ERS-16.
- **Deniz E-4 (kontrast):** "VERİLERİ SIFIRLA" Gece'de 2,92:1 → UI-ERS-19. Kilitli hücreler ekran okuyucuda değeriyle okunuyor (GRS-09 satırı). Jira sekmesindeki yer tutucu kontrastı bu turda ölçülmedi.
- **Cem 2 (Sprint işlemleri menüsü ekran dışına açılıyor):** klavyeyle düğmeye odaklanınca sayfa düğmeyi görünür alana kaydırdığı için menü 1440×900'de ekranın içinde açıldı ("Yeniden adlandır" y=482). Ama ↓ menüye girmiyor, Esc kapatmıyor; 4 Tab sonra odak menünün **altında kalan** görev kartına gidiyor, kart yarı yarıya menünün arkasında (`ekran/modern-acik-sprint-islemleri-menu.png`). Açık kalan örtü bir sonraki tıklamayı yuttu, betiğim burada durdu. → UI-ERS-17.
- **Cem 4 (Planlama "Jira ayarları" kısayolu):** `aria-label="Jira ayarları"`, 44×44 px; ekran okuyucu adı söylüyor. Görünür etiket yalnız fareyle açılan `title` ipucunda, klavye odağında ipucu çıkmıyor (K4, bulgu açılmadı; `ekran/modern-acik-planlama-jira-kisayol-odak.png`).
- **Cem 5 (Görüşme formu zorunlu alanlar):** üretildi → UI-ERS-18.
- **Tolga 2 (anahtarların rolü):** "Yerel Kayıt" ve "Yapay Zeka Asistanı" `input type=checkbox role="switch"`; ekran okuyucu `switch "Yerel Kayıt" [checked]` duyuruyor. Doğru davranış: `getByRole('checkbox')` bu yüzden bulmuyor, `getByRole('switch')` ile bulunur. Bulgu yok.
- **Tolga 3 (taşma):** klasik 768 px'te yatay kaydırma yok, 640 px'te de yok (gezinme gizlendiği için, UI-ERS-15).

## Yeni bulgular

### UI-ERS-15 · Klasik arayüzde 768 px'in altında (telefon ve %200 yakınlaştırma) çalışma alanı gezinmesi tamamen kayboluyor
- Önem: K2
- Ekran: Klasik üst çubuk (her ekran)          Arayüz: klasik
- Koşul: sistem teması=açık · görünüm ayarı=Gündüz (Gece'de de aynı yapı) · renk teması=classic
         ekran=640×400 (1280×800'ün %200'ü), 375×812 (mobil, dokunmatik); karşılaştırma 768×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Klasik arayüzü 1280×800 ekranda %200 yakınlaştır (ya da telefonda aç). 2. Üst çubukta Tahsis'i, Takvim'i ya da Haftalık Rapor'u ara.
- Beklenen: Gezinme daralan ekranda bir menü düğmesine (hamburger) ya da alt çubuğa taşınır; bütün ekranlara yalnız klavyeyle ve yalnız dokunarak ulaşılır.
- Gözlenen (insan dili): Ekranı büyüttüğüm anda üst çubukta yalnız logo, bildirim, bulut, profil, yedek ve Ayarlar kaldı. Portföy, Tahsis, Takvim, Riskler, Haftalık Rapor, Görüşmeler, Beklentiler, Veri Havuzu ve Wrapped düğmeleri yok; yerlerine bir menü düğmesi de gelmemiş. "Hızlı git (⌘K)" düğmesi de gizlenmiş. Tab ile gezince Ayarlar'dan sonra doğrudan proje sekmelerine (Pano, Yol Haritası…) geçtim. Tahsis'e ancak Ctrl+K'yı bildiğim için ulaşabildim (palet açıldı, "Tahsis" yazıp Enter). Telefonda klavye olmadığı için o yol da yok: dokunarak Tahsis'e, Takvim'e, Haftalık Rapor'a gitmenin bir yolunu bulamadım. 768 px'te bütün düğmeler yeniden çıkıyor. (WCAG 1.4.10 Yeniden akış, 1.4.4 Metni yeniden boyutlandırma)
- Kanıt: `ekran/klasik-yakin200-portfoy-gezinme.png`, `ekran/klasik-375-portfoy-gezinme.png`, karşılaştırma `ekran/klasik-768-portfoy-gezinme.png`, Ctrl+K yolu `ekran/klasik-yakin200-ctrlk-tahsis.png` · ölçüm: 640 ve 375 px'te görünür gezinme öğeleri Tahsis/Takvim/Haftalık Rapor/Görüşmeler/Beklentiler/Veri Havuzu/Wrapped = YOK, "menü" adlı düğme 0; 768 px'te hepsi var (betik 28). %200'de Ayarlar'a 6. Tab'da ulaşılıyor (`odak-sirasi/tur2-klasik-ust-cubuk-yakin200.json`).
- Olası kök neden: `components/Header.tsx:301` (`<nav className="hidden md:flex …">`: md altında gizleniyor, yerine hiçbir şey konmuyor). Hızlı git düğmesi de `hidden sm:flex` kabında.
- Kapsam: arayüzün tamamı (klasik)
- Doğrulama: aday (3 genişlikte, 2 oturumda üretildi: betik 27 ve 28)
- Devir: Cem: klasik arayüzü telefonda ya da büyütülmüş ekranda kullanan bir bölüm sorumlusu Ayarlar'dan modern arayüze geçmeyi akıl edebilir mi? Tolga: 640–767 arası genişliklerde üst çubuk.

### UI-ERS-16 · Klasik Tahsis'teki Plan / Gerçekleşen / Karşılaştır seçicisi hangi kipin seçili olduğunu ekran okuyucuya söylemiyor; Gece'de ve renk körlüğünde gözle de seçilmiyor
- Önem: K3
- Ekran: Klasik › Tahsis › sağ üstteki kip seçici          Arayüz: klasik
- Koşul: sistem teması=açık · görünüm ayarı=Gece · renk teması=purple (Gece Moru) · ekran=1440×900 · rol=py · veri=pilot · süzgeç=döteranopi, protanopi, gri
- Adımlar: 1. Klasik Gece'de Tahsis'i aç. 2. Seçiciye Tab ile gel, ekran okuyucunun ne dediğine bak. 3. Döteranopi süzgeciyle hangi kipin seçili olduğuna bak.
- Beklenen: Seçili kip programatik olarak bildirilir (`aria-pressed="true"`, ya da `role="radiogroup"` + `aria-checked`, ya da `role="tablist"` + `aria-selected`). Gözle de renk dışında (kalın kenarlık, işaret) ayrılır.
- Gözlenen (insan dili): Üç düğme de ekran okuyucuya yalnız "Plan, düğme", "Gerçekleşen, düğme", "Karşılaştır, düğme" diye okunuyor; hangisinin seçili olduğunu söyleyen hiçbir şey yok. Gece'de seçili "Plan" yazısı koyu gri kutuda koyu mor (1,81:1). Döteranopi süzgecinde koyu kutuda koyu mavi yazıya dönüp neredeyse yok oluyor; seçili olanı ancak kutusunun biraz açık olmasından tahmin edebildim. Ekranın bütün rakamları bu kipe göre değiştiği için "şu an planı mı gerçekleşeni mi okuyorum?" sorusunun cevabı ne gözle ne kulakla net. (WCAG 4.1.2 Ad, rol, değer; 1.4.1 Rengin kullanımı)
- Kanıt: `ekran/klasik-gece-purple-tahsis-normal.png`, `ekran/klasik-gece-purple-tahsis-deuteranopi.png`, `ekran/klasik-gece-purple-tahsis-gri.png` · ölçüm: üç düğmede de `role`, `aria-pressed`, `aria-selected`, `aria-checked`, `aria-current` yok (betik 27); "Plan" #7C3AED/#374151 1,81:1.
- Olası kök neden: `components/AllocationView.tsx:772-776` (seçim yalnız sınıfla: `mode === m ? 'bg-white dark:bg-gray-700 …' : 'text-gray-400 …'`, ARIA durumu yok).
- Kapsam: tek ekran (klasikteki benzer segment seçicilere de bakılmalı)
- Doğrulama: aday (Deniz'in UI-GRS-02'siyle aynı öğe; tek oturumda 4 süzgeçle bakıldı)
- Devir: Deniz: seçili segmentin Gece paleti (GRS-02'nin çözümüyle birlikte).

### UI-ERS-17 · `role="menu"` açılır menüler (Araçlar, İçe / dışa aktar, Sprint işlemleri) Esc ile kapanmıyor, ok tuşlarıyla gezilmiyor; açık kalan görünmez örtü sonraki tıklamayı yutuyor
- Önem: K3
- Ekran: Ekip ve tahsis › Araçlar · Proje › Liste › İçe / dışa aktar · Proje › Zaman çizelgesi › Planı düzenle › "Sprint N işlemleri"          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Sistem ve Gece · renk teması=bubble · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. "Araçlar"a Tab ile gel, Enter'a bas. 2. ↓'ya bas. 3. Esc'e bas. 4. Üç kez Tab'a bas.
- Beklenen: `aria-haspopup="menu"` ve `role="menu"` olduğu için menü açılınca odak ilk öğeye geçer, ↑/↓ öğeler arasında dolaşır, Esc menüyü kapatıp odağı "Araçlar"a geri verir, menüden Tab ile çıkınca menü kapanır.
- Gözlenen (insan dili): Ekran okuyucu "Araçlar, menü düğmesi, daraltılmış" diyor, Enter'dan sonra "genişletilmiş". Buraya kadar doğru. Ama odak düğmede kaldı, ↓ hiçbir şey yapmadı. Esc'e bastım, menü açık kaldı. Üç Tab sonra kendimi menünün üçüncü öğesinde ("Öngörü") buldum; menü hâlâ açık ve "Atıl" kartının üstünü örtüyor. Sprint menüsünde dört Tab beni menünün **arkasında kalan** bir görev kartına götürdü; kartın yarısı açık menünün altında, odak halkasının yalnız kenarını görebildim. Menüyü kapatmanın tek klavye yolu açan düğmeye geri dönüp yeniden Enter'a basmak. Fareyle de sorun var: açık kalan saydam örtü (`fixed inset-0 z-40`) sayfadaki ilk tıklamayı yutuyor; betiğim bu yüzden "Diğer" sekmesine 30 sn boyunca tıklayamadı. İçe / dışa aktar menüsünde de aynısı. Tur 1'deki "Diğer" menüsüyle (UI-ERS-08) aynı davranış: bu bir bileşenin değil, uygulamadaki menü kalıbının sorunu. (WCAG 2.1.1 Klavye, 2.4.3 Odak sırası, 2.4.11 Odak gizlenmemeli)
- Kanıt: `ekran/modern-tahsis-araclar-menu-esc-tab-sonrasi.png`, `ekran/modern-liste-ice-disa-menu-esc-tab-sonrasi.png`, `ekran/modern-acik-sprint-islemleri-menu.png` · ölçüm (betik 29, 31): Esc sonrası açık menü 1, örtü `fixed inset-0 z-40`; ↓ sonrası odak açan düğmede; 3×Tab sonrası menü açık, odak `menuitem`'da.
- Olası kök neden: `components/modern/ModernAllocation.tsx:225-232`, `components/modern/ModernTaskList.tsx:263`, `components/modern/ModernTimeline.tsx:95` (her biri menüyü kendi `useState`'iyle açıyor; tıklayınca kapanan bir örtü var, ama Escape / ok tuşu işleyicisi, açılışta odaklama ve odağı geri verme yok). Aynı kalıp `ModernWhiteboard.tsx:225,246`, `ReportEditor.tsx:633`, `ModernExecutive.tsx:335`, `ModernRequests.tsx:137` içinde de var: ortak bir `Menu` bileşeni çözüm olabilir.
- Kapsam: arayüzün tamamı (modern menüler)
- Doğrulama: aday (3 menüde, 2 betikte; Deniz ve Tolga da Tur 1'de Araçlar ve İçe/dışa aktar için gözledi)
- Devir: Tolga: açık menünün örtüsü yüzünden yutulan tıklama bir işlemi (ör. silme onayı) yarıda bırakıyor mu?

### UI-ERS-18 · Görüşme formunda zorunlu alanlar işaretsiz; "Onaya gönder" pasifken Tab sırasında yok ve nedeni düğmeye bağlı değil
- Önem: K3
- Ekran: Görüşmeler › Yeni görüşme (Yeni müşteri görüşmesi penceresi)          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Gündüz · renk teması=bubble · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Görüşmeler › "Yeni görüşme". 2. Formu yalnız Tab ile baştan sona gez. 3. Hangi alanların zorunlu olduğunu ve "Onaya gönder"in neden basılamadığını bulmaya çalış.
- Beklenen: Zorunlu alanlar etikette işaretlenir (ör. "*", "zorunlu") ve `required` / `aria-required="true"` taşır. Pasif gönder düğmesi odaklanabilir kalır (`aria-disabled`) ve nedeni `aria-describedby` ile ona bağlanır; ya da düğme hep etkin kalır ve basınca eksik alanlar hatayla gösterilir.
- Gözlenen (insan dili): On bir alanın hiçbirinde zorunluluk işareti yok; ekran okuyucu da hiçbirine "zorunlu" demiyor. Tab ile formun sonuna gelince "Vazgeç"ten sonra doğrudan pencerenin dışına, arkadaki "Kullanım kılavuzu" düğmesine çıktım. "Taslak kaydet" ve "Onaya gönder" pasif oldukları için Tab sırasında hiç yoklar; ekran okuyucu kullanıcısı bu düğmelerin varlığından haberdar olmuyor. Hangi alanların zorunlu olduğu yalnız sol alttaki 13 px'lik, hiçbir alana bağlı olmayan "Zorunlu: konu, müşteri, zaman, gündem, katılımcılarımız." satırında yazıyor. Bir alanı doldurmayı unutursam hiçbir hata ya da duyuru almıyorum, yalnız düğme soluk kalıyor. (WCAG 3.3.2 Etiketler veya talimatlar, 4.1.2 Ad, rol, değer)
- Kanıt: `ekran/modern-acik-gorusme-formu.png` (pencerenin arkasında, bulanık kenar çubuğunda "Haftalık rapor"un etrafında odak halkası: form bitince odak pencereden kaçmış) · ölçüm (betik 32): 11 alanda `required=false`, `aria-required` yok; "Onaya gönder" `disabled=true`, `aria-describedby` yok; "Zorunlu" satırı canlı bölgede değil, renk rgb(80,100,133), 13 px; Tab turu "… → on → Vazgeç → body → Kullanım kılavuzu → …".
- Olası kök neden: `components/modern/ModernMeetings.tsx:61` (`valid` yalnız düğmeyi pasifleştiriyor), `:69` (zorunlu listesi düz metin), `:71-72` (`disabled={!valid}`); alanlar `Field` bileşeninde `required` almıyor (`:75` ve sonrası). Pencereden kaçan odak: UI-ERS-01 (`components/modern/ui.tsx` `Sheet`).
- Kapsam: tek ekran (Sheet içinde `disabled` gönder düğmesi kullanan başka formlar da olabilir)
- Doğrulama: aday (Cem'in kısa not 11'inin erişilebilirlik tarafı; bir oturumda Tab turu ve DOM ölçümüyle)
- Devir: Cem: gören kullanıcı için de "neden basamıyorum?" sorusu (kendi notun).

### UI-ERS-19 · Ayarlar'daki "VERİLERİ SIFIRLA" düğmesinin yazısı Gece'de koyu zeminde okunmuyor (2,92:1)
- Önem: K3
- Ekran: Uygulama Ayarları penceresi › Özellikler & Veri › "VERİLERİ SIFIRLA"          Arayüz: modern (klasikte Deniz 3,04:1 ölçtü)
- Koşul: sistem teması=açık · görünüm ayarı=Gece · renk teması=bubble · ekran=1440×900 · rol=py · veri=pilot
- Adımlar: 1. Ayarlar'ı aç, Görünüm'de Gece'yi seç. 2. Pencerenin sonundaki kırmızı "VERİLERİ SIFIRLA" düğmesine bak.
- Beklenen: Geri dönüşsüz bir işlemin etiketi her modda en az 4,5:1 okunur (Gece'de kırmızının açık tonu kullanılır).
- Gözlenen (insan dili): Gece'de düğme lacivert pencerenin üstünde koyu kırmızı ince bir yazı; %200'de bile harfler zeminle karışıyor. Bütün verileri silen düğmenin ne dediğini okumak için eğilmem gerekti. Düğme Gündüz'de okunuyor; Gece için ayrı ton tanımlanmamış. Ölçek gereği 3:1'in altı K2 sayılır; tek, kalın, büyük harfli bir etiket olduğu ve sınırda kaldığı için K3 önerdim, Tur 3'te Deniz'in kısa not 2'siyle birlikte değerlendirilmeli. (WCAG 1.4.3 Kontrast)
- Kanıt: `ekran/modern-acik-ayarlar-gece-klavye.png` · ölçüm: #DC2626 / #202B44 **2,92:1** (betik 29)
- Olası kök neden: `components/SettingsModal.tsx:318` (`border-red-200 text-red-600 … hover:bg-red-50`, `dark:` karşılığı yok).
- Kapsam: tek ekran
- Doğrulama: aday (Deniz kısa not 2 ile aynı ölçüm: bu turda doğrulandı)
- Devir: Deniz: tehlikeli eylem renginin Gece karşılığı.
