# Cem (ui-akis) · Tur 2 (çapraz saldırı) · 2026-12-09

Kod: main `26d7b1c` · port 4182 · veri: pilot · 19 betik çalıştırması (`cem/betik/tur2/c01…c14`, yardımcı `cem/betik/t2yardim.mjs`). Ekran görüntüleri: `cem/ekran/t2-*.png` (hepsi Read ile açılıp bakıldı).

Yöntem: Ece'nin klavye ve telefon bulgularını gerçek işlerle denedim. Her işte tuş ya da dokunma sayısını, gözle görülemeyen odak duraklarını (odaktaki öğe ekranda değil ya da üstünde başka katman var) ve işin sonunda kaydın gerçekten oluşup oluşmadığını (IndexedDB ya da ekrandaki durum) ölçtüm.

| İş | Koşul | Sonuç | Ölçüm |
|---|---|---|---|
| Görevi aç, durumunu değiştir (Burak, NEHİR) | 1440, yalnız klavye | tamamlandı (iki kez) | 86 tuş · 10 kör durak · depoda kayıt var |
| Görevi aç, durumunu değiştir | 375, dokunma | tamamlandı | 7 dokunma · 8 sn · NHR-36 "Geliştirmede"ye geçti |
| PUSULA haftalık raporunu yaz ve gönder | 1440, yalnız klavye | tamamlandı | 61 tuş · 1 kör durak · "Bölüm sorumlusuna gönderildi." |
| PUSULA haftalık raporunu yaz ve gönder | 375 / 360 / 414, dokunma | **yapılamadı** (sayfa ortasından) · yalnız sayfanın en altına inilince oldu | Gönder'e dokununca Ekip ve tahsis açıldı, rapor silindi (UI-AKS-16) |
| Gece moduna geç | 1440, yalnız klavye | tamamlandı | ~85 tuş · Kapat'a ulaşana kadar 57 kör durak |
| Riskler sekmesine geç · Diğer › Ayarlar (Jira) | 1440, yalnız klavye | tamamlandı | ok tuşları çalışmıyor, Tab ile 39 / 45 tuş |
| Paletle projeye git (Ctrl+K) | 1440, yalnız klavye | tamamlandı | 1,8 sn · sonra odak body'ye düşüyor |
| Görev ekle | 1440, yalnız klavye | tamamlandı, onay yok | 29 Tab · 2,5 sn içinde hiçbir duyuru yok |
| Aşırı yüklü kişiyi bul (Selin, Takvim › Ekip) | döteranopi süzgeci | **yapılamadı** bu ekranda (Ekip ve tahsis'te yapılabiliyor) | 5 "aşıldı" hücre yalnız renkle |

## Doğrulama

| Bulgu | Karar | Gerekçe / kanıt |
|---|---|---|
| UI-ERS-01 | önem değişmeli (K2 → K3) | Üretildi, iki kez. NHR-17'ye Enter'la basınca pencere açıldı, ama odak bulanık arka plandaki düğmede kaldı. Durum seçimine 15 Tab'da ulaştım, 10'u pencerenin arkasında ve görünmezdi. "Tamam" ile kapatınca odak `body`'ye düştü. Sıradaki görev için kenar çubuğundan başlayıp yine 64 Tab gerekti. İş açısından durum değişikliği yapılabildi ve kaydedildi (86 tuş). Can sıkıcı ve pahalı, ama engelleyici değil: K3. (Ekran okuyucunun `aria-modal` ile çelişkisini Ece değerlendirsin.) `ekran/t2-klavye-burak-durum-01-pencere.png`, `-03-degisti.png`, `-04-sonra.png` |
| UI-ERS-02 | doğrulandı | İki kez üretildi. Ayarlar'da odak arkadaki "Ayarlar" düğmesinde kaldı. Pencerenin ilk öğesine (Kapat) 58 Tab'da ulaştım, bunların 57'si gözle görülemiyordu. Esc pencereyi kapatmadı. İş (Gece moduna geçmek) ancak 57 kör Tab'dan sonra yapılabildi. Gören bir klavye kullanıcısı burada klavyenin bozuk olduğunu düşünür. K2 kalsın. `ekran/t2-klavye-burak-gece-01-ayarlar.png` (odak halkası bulanık kenar çubuğunda), `-04-radyo.png`, `-05-uygulandi.png` |
| UI-ERS-03 | doğrulandı | Selin olarak Takvim › Ekip'i açtım. Emre Koç (Tem) ve Gizem Yıldız (Ağu) "0,8 · kapasite aşıldı" (izin yüzünden). Normal renkte pembe, döteranopide öbür 0,8'lerle aynı bej. Yazan tek şey `aria-label`. Sayı da yanıltıyor: Burak'ın 0,8'i uygun, Emre'nin 0,8'i aşım. "Aşırı yüklü kişiyi bul" işi bu ekranda renk körü kullanıcı için yapılamıyor. Ekip ve tahsis ekranında yapılabiliyor. K2 kalsın. `ekran/t2-normal-selin-takvim-ekip.png`, `ekran/t2-deuteranopi-selin-takvim-ekip.png` |
| UI-ERS-04 | doğrulandı | Zorlu renkte Jira sekmesinde "Proje anahtarı" ve "Otomatik eşitleme" odaktayken `outline: none`, `box-shadow: none`. Odaktaki seçim kutusu öbürlerinden ayırt edilmiyor. Eşitleme kipini klavyeyle seçen kişi hangi alanda olduğunu göremez. K2 kalsın. `ekran/t2-zorlurenk-burak-jira-secim-odak.png`, `-alan-odak.png` |
| UI-ERS-05 | doğrulandı | Zorlu renkte NEHİR Dashboard'unda Durum dağılımı çubuğu, İlerleme çubuğu ve Kilometre taşı sütunları kayboldu. Plan / gerçekleşen'in lejant kareleri gitti, iki çizgiden hangisinin plan olduğunu anlayamadım. Kart ve düğme sınırları yok, "Yeni görev" düz yazı gibi duruyor. Sayılar metin olduğu için PY durumu yine okuyabiliyor, ama grafik özelliği hiç çalışmıyor. K2 kalsın. `ekran/t2-zorlurenk-burak-dashboard.png` |
| UI-ERS-06 | doğrulandı | Klavyeyle görev ekledim. Form kapandı, odak `body`'ye düştü, 2,5 sn boyunca hiçbir onay ya da duyuru gelmedi. Yalnız sayaç 23 → 24 ve "Yapılacak 17 → 18" değişti. Benim Tur 1 bulgum UI-AKS-11 ile aynı: Tur 3'te birleştirilmeli. K3. `ekran/t2-klavye-burak-gorev-ekle-sonra.png` |
| UI-ERS-07 | doğrulandı (kısmen) | Ctrl+K arama kutusuna odak veriyor. "PUSULA" yazıp Enter'a bastım, proje 1,8 sn'de açıldı. Ardından odak `body`'ye düştü (iki kez). `aria-activedescendant` ve Tab kaçışını ayrıca ölçmedim. İş engellenmiyor, K3 uygun. Betik çıktısı c07 (b) |
| UI-ERS-08 | doğrulandı | İki kez üretildi. Dashboard sekmesinde → odağı kıpırdatmadı. Diğer menüsünde ↓ hiçbir şey yapmadı, Esc menüyü kapatmadı (10 öğe açık kaldı). Tab ile Riskler'e 39 tuşta, "Ayarlar (Jira, sürüm, bileşen)"a 10 Tab'da ulaşıldı. İş yapılabiliyor. K3 kalsın. `ekran/t2-klavye-burak-diger-menu.png` |
| UI-ERS-09 | doğrulandı | Telefonda NEHİR'i açınca kaydırma 1149 px'te kaldı, proje başlığı (h1) ekranın 1069 px üstündeydi. Ben görev listesinin ortasına ("Yapılacak 17") düştüm. Sekmeleri ve "Yeni görev"i ancak yukarı kaydırınca buldum. Durum değiştirme işi yine 7 dokunuşta bitti. K3 kalsın. `ekran/t2-375-burak-durum-04-proje.png`, `-05-ust.png` |
| UI-ERS-10 | doğrulandı | Telefon çekmecesinde Burak'ta "Projeler +" başlığının altı bomboş. Selin'de dört projeden yalnız "ATLAS"ın üst yarısı görünüyor. 1440'taki hâli benim Tur 1 bulgum UI-AKS-09 ile aynı: birleştirilmeli. Portföy'den gidilebildiği için K3. `ekran/t2-375-burak-durum-02-cekmece.png`, `ekran/t2-375-selin-cekmece.png` |
| UI-ERS-11 | önem değişmeli (K3 → K4) | Üretildi: hamburger'de `aria-expanded` yok (null), açılınca odak "Menüyü aç"ta kalıyor, Esc çekmeceyi kapatmıyor. Ama dokunmatik kullanıcı çekmeceyi dışarı dokunarak ya da × ile kapatabiliyor (denendi). Çekmece yalnız telefon genişliğinde çıkıyor (768'de kenar çubuğu duruyor). Bu yüzden harici klavye senaryosu dar. İş açısından K4. Ekran okuyucu (VoiceOver) etkisini Ece değerlendirsin, onun gerekçesiyle K3'te kalabilir. Betik çıktısı c09 (b), `ekran/t2-375-selin-cekmece.png` |
| UI-ERS-12 | doğrulandı | Döteranopide lejantta "Düşük" ile "Yüksek" aynı zeytin rengi. Hücrelerde yalnız sayı var (ör. "3"), düzey yalnız `aria-label`'da ("Olasılık 4 × Etki 2 = 8, Orta"). Ahmet'in "yüksek risk var mı?" işi engellenmiyor, çünkü üstteki kart ve özet cümlesi bunu yazıyla söylüyor ("Yüksek risk 0"). K3 kalsın. `ekran/t2-deuteranopi-ahmet-risk-raporu.png` |
| UI-ERS-13 | doğrulandı | `html` %200'de kenar çubuğu etiketleri kesiliyor: "Risk ra…", "Haft…", "Görüş…", "Bekl…", "Veri h…". Gövde ve düğmeler büyümüyor (sekme 14 px, düğme 17 px). Kenar çubuğu kaydığı için Portföy ve Takvim yukarıda yarım kalıyor. Simgeler sayesinde "Haftalık rapor" yine bulunabiliyor. K3 kalsın. `ekran/t2-yazi200-burak-liste.png` |
| UI-ERS-14 | doğrulandı | Portföy breadcrumb'ına 20., ilk proje sekmesine 23. Tab'da ulaşılıyor, "İçeriğe atla" yok. NHR-17 görev koduna 64 Tab. K3 kalsın. Betik çıktısı c01 (ilk 25 durak) |

Özet: 12 doğrulandı · 2 önem değişmeli (ERS-01 K2→K3, ERS-11 K3→K4) · 0 reddedildi · 0 üretilemedi. Birleştirme önerisi: ERS-06 = AKS-11, ERS-10 = AKS-09.

## Yeni bulgular

### UI-AKS-16 · Telefonda haftalık raporun "Bölüm sorumlusuna gönder" düğmesi alt gezinmenin altında kalıyor; düğmeye dokununca Ekip ve tahsis açılıyor ve yazılan rapor uyarısız siliniyor
- Önem: K1
- Ekran: Haftalık rapor › proje raporu (alttaki yapışkan eylem çubuğu) + telefon alt gezinmesi          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Sistem · renk teması=varsayılan (Cam)
         ekran=375×812, 360×640, 414×896 (mobil, dokunmatik) · rol=py (burak) · veri=pilot
- Adımlar: 1. Telefonda Menü › Haftalık rapor › Rehberi kapat › PUSULA'ya dokun. 2. "Madde ekle" › "Müşteriye yapılan teslimatlar", bir cümle yaz. "Plan ekle", bir cümle yaz. Puan olarak 7'yi seç. 3. Sayfanın en altına inmeden, ekranın altında alt gezinmenin arkasından soluk görünen mavi "Bölüm sorumlusuna gönder" düğmesine dokun. 4. Menü › Haftalık rapor'a geri dön.
- Beklenen: Gönder düğmesi her zaman alt gezinmenin üstünde, dokunulabilir durur. Kaydedilmemiş bir rapordan ayrılırken (alt gezinmeyle bile) "Kaydedilmemiş değişiklikler var" uyarısı çıkar.
- Gözlenen (insan dili): Raporu yazdım, puanı verdim. Ekranın altında "Sonraki aşama: Bölüm sorumlusunda · Kaydet" çubuğu var, onun altında da yarı saydam alt gezinmenin arkasından mavi bir "Bölüm sorumlusuna gönder" düğmesi seçiliyordu. Ona dokundum. Uygulama beni "Ekip ve tahsis" ekranına götürdü. Haftalık rapora geri döndüğümde PUSULA "Yazılmadı" görünüyordu, yazdığım iki madde ve puan gitmişti. Ne bir uyarı çıktı ne de bir onay sorusu. Düğmenin ortasında parmağın altındaki öğe alt gezinmedeki "Tahsis". 360×640 ve 414×896'da da aynısı oldu. Raporu ancak sayfanın en sonuna kaydırınca gönderebildim: yapışkan çubuk o zaman alt gezinmenin üstüne çıkıyor ve düğme gerçekten tıklanıyor (ayrı oturumda doğrulandı, "Bölüm sorumlusuna gönderildi."). 768 px'te alt gezinme olmadığı için sorun yok. Bu iş PY'nin haftalık rutininin çekirdeği. Ece'nin sahadan telefonla bakan kullanıcısı tam bu yolu deneyecek. (Rapor: 11 dokunma, 13 sn, sonuç: veri kaybı.)
- Kanıt: `ekran/t2-375-burak-gonder-01-once-telefon-orta.png` (Gönder alt gezinmenin arkasında) · `ekran/t2-375-burak-gonder-02-sonra-telefon-orta.png` (Ekip ve tahsis açıldı) · `ekran/t2-375-burak-gonder-03-geri-telefon-orta.png` (PUSULA "Yazılmadı") · `ekran/t2-375-burak-haftalik-07-gonder.png` (ilk karşılaşma, c04) · `ekran/t2-375-burak-gonder-01-once-telefon.png` (en altta düğme görünür) · `ekran/t2-414-burak-haftalik-gonder-konum.png` · ölçüm: 375×812'de yapışkan çubuk y=719–839, alt gezinme `fixed` y=779–839 z=35, Gönder y=744–788, düğme ortasında elementFromPoint="Tahsis". 414×896'da Gönder y=828–872, alt gezinme üstü 824. Dört koşuda tekrarlandı (c04, c05, c06 ×2, c14).
- Olası kök neden: `components/modern/weekly/ReportEditor.tsx:921` (`sticky bottom-3 z-30`: telefonda alt gezinmenin yüksekliğini hesaba katmıyor, z-index alt gezinmeden düşük) · `styles/glass.css:288-289` (`.m-mobile-dock { position: fixed; z-index: 35 }`) · kayıp: `ReportEditor.tsx:509-510`'daki "Kaydedilmemiş değişiklikler" onayı yalnız editörün kendi Geri düğmesinde var. Alt gezinme / kenar çubuğuyla ayrılınca devreye girmiyor (koşuda `dialog` olayı yok).
- Kapsam: telefon genişliği (alt gezinmenin göründüğü her ekran. Aynı `sticky bottom-*` kalıbını kullanan başka editörler de etkilenebilir, denenmedi)
- Doğrulama: aday
- Devir: Tolga (kaydedilmemiş raporla alt gezinmeden / kenar çubuğundan ayrılmak masaüstünde de veri kaybettiriyor mu?), Ece (düğmenin alt gezinmeyle örtüşmesi dokunma hedefi ölçümünde neden yakalanmadı?)

### UI-AKS-17 · Aynı projenin açık işleri üç ekranda üç farklı adla ve iki farklı sayıyla gruplanıyor: "Süreçte 6" / "Geliştirmede 5" / "Devam ediyor 5"
- Önem: K3
- Ekran: Proje › Dashboard (Durum dağılımı) ↔ Proje › Pano ↔ Proje › Liste          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=Sistem ve Gece · renk teması=varsayılan · ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. NEHİR › Dashboard'da "Durum dağılımı"na bak. 2. Pano'ya geç. 3. Liste'ye geç.
- Beklenen: Bir durum kovası her ekranda aynı adı taşır ve aynı sayıyı verir. Yeniden açılmış bir görev her yerde aynı kovada sayılır.
- Gözlenen (insan dili): Dashboard'daki renkli çubuğun lejantı "Yapılacak 17 · Süreçte 6 · Tamamlandı 49" diyor. Hemen altındaki listede "Yapılacak 17 · Geliştirmede 5 · Yeniden Açıldı 1". Yani "Süreçte" = Geliştirmede + Yeniden Açıldı, ama "Yeniden Açıldı"nın noktası Yapılacak'ın mor rengiyle boyanmış. Pano'da ise sütunlar "YAPILACAK 18 · DEVAM EDİYOR 5": yeniden açılan NHR-38 bu kez Yapılacak sütununda. Liste'nin başlığı da "Süreçte". Aynı proje, aynı dakika: "işte olan" iş Dashboard'a göre 6, Pano'ya göre 5. Haftalık raporda "kaç iş sürüyor?" yazacak PY hangisini yazacağını bilemez.
- Kanıt: `ekran/t2-klavye-burak-diger-menu.png` (Dashboard lejantı ve liste, Gece) · `ekran/t2-klavye-burak-gorev-ekle-sonra.png` (aynı, açık tema) · `ekran/t2-modern-burak-anahtar-pano.png` (YAPILACAK 18 · DEVAM EDİYOR 5, NHR-38 "YENİDEN AÇILDI" Yapılacak'ta) · `ekran/t2-yazi200-burak-liste.png` ("Süreçte 6")
- Olası kök neden: bilinmiyor (Dashboard kova eşlemesi ile Pano sütun eşlemesi ayrı tanımlanmış görünüyor. Deniz'in C-5 devir notuyla aynı kök)
- Kapsam: arayüzün tamamı (proje görünümleri)
- Doğrulama: aday
- Devir: Deniz ("Yeniden Açıldı" noktasının rengi ile kovası uyuşmuyor)

### UI-AKS-18 · Ayarlar'da "Vazgeç" Gece/Gündüz seçimini (modernde stil seçimini de) geri almıyor; klasikte renk temasını geri alıyor
- Önem: K3
- Ekran: Uygulama Ayarları penceresi          Arayüz: modern ve klasik
- Koşul: sistem teması=açık · görünüm ayarı=Sistem → Gece · renk teması=Cam / Gök Mavisi · ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Ayarlar'ı aç. 2. Gece'yi seç. Modernde "Aurora"yı, klasikte "Zümrüt Ormanı"nı seç. 3. "Vazgeç"e bas. 4. Sayfayı yenile.
- Beklenen: "Vazgeç" pencerede yapılan bütün seçimleri geri alır. Hemen uygulanan seçimler varsa bunu ekran söyler (şu an yalnız "Arayüz" için "Seçim hemen uygulanır" yazıyor).
- Gözlenen (insan dili): Modernde Gece'yi ve Aurora'yı seçip Vazgeç'e bastım. Ekran gece kaldı ve Aurora'da kaldı, yeniledikten sonra da öyle (depoda `colorMode=dark`, `modernTheme=aurora`). Klasikte aynı işi yaptım: Gece kaldı, ama Zümrüt Ormanı geri alındı (`theme=classic`). "Vazgeç" düğmesinin neyi geri aldığını tahmin etmenin yolu yok. Ben denemek için seçmiştim ve kalıcı oldu.
- Kanıt: `ekran/t2-modern-burak-vazgec-sonra-yenile.png` (Vazgeç + yenile sonrası koyu Aurora) · `ekran/t2-klasik-burak-ayarlar-secim.png` (klasik pencere: Gece ile Gece Moru yan yana) · `ekran/t2-classic-burak-vazgec-sonra-yenile.png` · betik c13 çıktısı
- Olası kök neden: bilinmiyor (görünüm ve modern stil seçimi hemen kalıcı ayara yazılıyor, renk teması taslakta tutuluyor. `components/SettingsModal.tsx`)
- Kapsam: tüm arayüzler
- Doğrulama: aday (Deniz'in UI-GRS-03'ünü modern stil seçimiyle genişletiyor: birleştirilebilir)
- Devir: —

### UI-AKS-19 · Haftalık rapor › Kaynaklar'da toplantı notu ham markdown olarak görünüyor
- Önem: K4
- Ekran: Haftalık rapor › proje raporu › Kaynaklar › Bu haftanın notları          Arayüz: modern
- Koşul: sistem teması=açık · ekran=375×812 ve 1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. PUSULA haftalık raporunu aç. 2. Kaynaklar'a in.
- Beklenen: Not biçimlenmiş (kalın başlık) ya da düz metin olarak görünür.
- Gözlenen (insan dili): "\*\*Haftalık koordinasyon — PUSULA Saha Mobil Uygulaması\*\* \_Kaynak: Confluence › PSL › Toplantı Notları › 2026-12-07\_" yazıyor. Yıldızlar ve alt çizgiler okunuyor ama işi engellemiyor.
- Kanıt: `ekran/t2-375-burak-gonder-01-once-telefon.png`
- Olası kök neden: bilinmiyor
- Kapsam: tek ekran
- Doğrulama: aday (Deniz'in C-5 notunu doğruluyor)
- Devir: —

## Devir notlarına yanıtlar

**Ece → Cem**
1. *Portföy rakamları çelişiyor:* Benim Tur 1 bulgum UI-AKS-08 ile aynı. Bu turda Gece'de de üretildi: Dikkat isteyen proje 0, listede "KALKAN … kritik durumda" (`ekran/t2-modern-burak-vazgec-sonra-yenile.png`).
2. *Yeni görev "Sprint 1"e düşüyor:* UI-AKS-02 ile aynı. Yeni etkisi: tek bir görev eklenince Dashboard'daki "Plan / gerçekleşen" grafiğinin ekseni "3 Ağu–7 Ara"dan "19 Oca–7 Ara"ya genişliyor ve eğriler sağa sıkışıyor (`ekran/t2-klavye-burak-gorev-ekle-sonra.png` ile `ekran/t2-klavye-burak-durum-01-pencere.png` arkası). UI-AKS-02'ye kanıt olarak eklenmeli.
3. *Görev kodu düğmesi kuralı:* NEHİR'de taradım. Dashboard'da 10 TaskKeyButton var (kurala uygun). **Pano**'da anahtar kart düğmesinin içinde düz metin (72 kart). **Liste**'de satır düğmesinin içinde gri metin (28 görünür satır). İkisi de AGENTS.md'deki "görev listelenen her ekranda" kuralına aykırı. Zaman çizelgesi, Planlama, Riskler, Ekip ve Genel bakış görünümlerinin ilk ekranında görev anahtarı hiç görünmüyor (Zaman çizelgesi kartlarında anahtar yok, kural orada da beklenir). Görev yine açılabildiği için iş engellenmiyor. K3, kural ihlali olarak ayrı bulguya dönüşebilir. `ekran/t2-modern-burak-anahtar-pano.png`, `-liste.png`, `-zaman-cizelgesi.png`
4. *ERS-01/02/09 gerçek işi engelliyor mu?* Hayır, üçünde de iş bitti. Pahalı olanı ERS-02 (57 kör Tab). Telefonda asıl engel bu bulgular değil, UI-AKS-16.

**Deniz → Cem**
- C-1 (Vazgeç): Üretildi ve genişletildi. Bkz. UI-AKS-18.
- C-2 ("Gece" ↔ "Gece Moru"): Klasikte "GÖRÜNÜM & RENK" başlığı altında "Gece" düğmesiyle "Gece Moru" teması birkaç santim arayla duruyor (`ekran/t2-klasik-burak-ayarlar-secim.png`). İnsan için küçük bir karışıklık. Erişilebilir adla tam eşleşme (`/^Gece$/`) doğru öğeyi buluyor. K4.
- C-3: UI-AKS-01 / UI-AKS-08 kapsıyor.
- C-4: Klasik Tahsis'te Burak, ATLAS satırlarını (Elif'in projesi) "Kilitli" görüyor. Açıklama metni şöyle: "Rol seçiminde Elif Yılmaz kişisini seçin ya da proje kartından PY'yi değiştirin." Yani başka bir PY'nin kimliğine geçmeyi kullanıcıya kendisi öneriyor (`ekran/t2-klasik-burak-tahsis.png`). Pilotta persona değiştirmek bilerek açık olabilir, ama gerçek kullanımda rol görünürlüğü sorusu. Koordinatöre sorulmalı.
- C-5: "Süreçte / Geliştirmede" → UI-AKS-17 (Pano'daki "Devam ediyor" ile genişletildi). Ham markdown → UI-AKS-19.

**Tolga → Cem**
1. UI-KRC-01: Metin aynen şu: "Yerel Kayıt — Projeleri çevrimdışı açmak için tarayıcıda sakla." Kapatmanın sonucunu söylemiyor. Hemen altındaki "VERİLERİ SIFIRLA" düğmesinin de açıklaması yok. Dil açısından doğrulandı. Silme davranışını ben üretmedim.
2. UI-KRC-04: Denenmedi (dosya indirme bu turun bütçesine sığmadı).
3. UI-KRC-05: Doğrulandı. Klasik Tahsis tablosunda hücreler "0.8 / 0.64" (nokta), aynı ekranın başlığı "Plan Σ 63,13 AA" ve uyarı "0,7/0,5" (virgül). Yıllık sütunu "9,44" (`ekran/t2-klasik-burak-tahsis.png`). K3 uygun.
4. Yılsız tarih: Pilot veride bütün terminler 2026 içinde olduğu için üretilemedi. Görev ayrıntısında da "Termin 7 Eyl" yılsız. Yıl değişince aynı sorun çıkar, Tolga'nın gözlemi akış açısından makul.
5. Takvim "Ara yükü" ↔ hücre renkleri: Aşırı veriyle denenmedi. Pilotta "Aşırı yük 1 · kapasitesini aşan kişi (bu ay)" kartı hangi kişi olduğunu söylemiyor, kırmızı hücreyi aramak gerekiyor (`ekran/t2-normal-selin-takvim-ekip.png`).
6. UI-KRC-08: Denenmedi (ağ şeridi).

## Notlar ve yeni devirler

- **Ece:** 375×812 mobil öykünmede `innerWidth` 393 çıktı (görünür alan 375). İçerik cihaz genişliğinden geniş olduğu için sayfa hafifçe uzaklaştırılmış açılıyor olabilir. Yatay kaydırma ölçümü bunu yakalamıyor (c05 çıktısı: `[393, 851, 812]`).
- **Ece:** Haftalık rapor rehberini kapatınca odak "Haftalık rapor" düğmesine doğru dönüyor (iyi). Projeyi seçince ve rapor gönderilince ise `body`'ye düşüyor (c02).
- **Tolga:** UI-AKS-16'daki kayıp, alt gezinme / kenar çubuğuyla ayrılmaktan kaynaklanıyor. Editörün kendi "Geri" onayı bunu korumuyor. Masaüstünde kenar çubuğuyla ayrılmayı dener misin?
- Telefonda proje, Görevler (liste) görünümünde açıldı, Ece'nin koşusunda ise Dashboard'da. Hangi görünümün açılacağı tutarsız olabilir (bu turda kökünü aramadım).
