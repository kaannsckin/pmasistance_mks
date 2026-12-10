# Cem (ui-akis) · UI/UX değişiklik talepleri (CR) · 2026-12-09

Dayanak: Tur 1 işleri (`cem/isler.md`), terim sözlüğü (`cem/terimler.md`), Tur 2 iş denemeleri (`cem/tur2.md`) ve bu adım için 1 ek betik (`cem/betik/cr/r01-rol-acilis.mjs`: dört rolün açılış ekranı, kenar rozetleri, telefon alt gezinmesi). Bu taleplerde hata düzeltmesi yok; hatalar giderildikten sonra işi kısaltacak ya da güvenli kılacak değişiklikler var.

Ek betikten iki gözlem:
- Dört rol de (PY, bölüm sorumlusu, PYB destek, müdür) aynı Portföy ekranıyla açılıyor. Müdürün kenar çubuğunda ilk öğe "Yönetim", ama açılış yine Portföy.
- Dört rolün telefondaki alt gezinmesi aynı: "Portföy | Tahsis | Takvim | Menü". PY'nin haftalık işi (Haftalık rapor) bu çubukta yok.

---

### CR-AKS-01 · Proje sağlığının tek tanımı: her ekranda aynı rozet, aynı sayı ve "neden?" açıklaması
- Sorun / fırsat: Aynı proje için üç ölçü yan yana duruyor. Portföy rozeti elle girilen "Yolunda / Riskli / Kritik" değerini, Yönetim hesaplanan skoru ("Sağlıklı / İzlemede / Sorunlu", 34/100) gösteriyor. "Dikkat gerektirenler" listesi ise üçüncü bir kurala göre "KALKAN kritik durumda" diyor. Selin'in Portföy'ünde üst kart "Dikkat isteyen proje 2 · 1 proje kritik", ama dört rozetin hiçbiri "Kritik" değil. PUSULA "Yolunda", oysa 20 görevi gecikmiş. Müdür karar verirken hangisine inanacağını bilmiyor. Kanıt: `ekran/modern-ahmet-portfoy-01-tam.png`, `ekran/modern-ahmet-yonetim-01.png`, `ekran/cr-modern-selin-acilis.png`, `ekran/t2-modern-burak-vazgec-sonra-yenile.png`.
- Öneri: Sağlık tek bir modelden (`healthModel`) gelsin ve tek bir ad takımı kullansın (ör. Sağlıklı / İzlemede / Sorunlu). Portföy rozeti, proje başlığı rozeti, Dikkat gerektirenler, Yönetim ve haftalık rapordaki "Proje sağlığı puanı" bu modeli okusun. PY'nin elle verdiği durum kaybolmasın, "PY görüşü: Yolunda" adıyla ayrı ve küçük bir etiket olarak dursun. Hesap ile görüş ayrışırsa küçük bir "farklı" işareti çıksın. Her rozete tıklanınca bir "Neden?" açılır paneli açılsın: skoru oluşturan 3–4 girdi (geciken oranı, SPI, açık yüksek risk, PY puanı) ve eşikler.
- Kim kazanır: Müdür (Ahmet) en çok; bölüm sorumlusu ve PYB destek portföy okumasında; PY kendi projesinin neden "Sorunlu" göründüğünü anlar.
- Etki: Yüksek. Bugün en üst düzey karar ekranı kendi içinde çelişiyor, güveni ve karar kalitesini doğrudan etkiliyor.
- Çaba: M. Rozet ve KPI kaynağı değişir, model zaten var. `components/modern/ModernPortfolio.tsx` (KPI ve rozet), `components/modern/ModernExecutive.tsx`, `utils/healthModel`, `utils/execOverview`, `App.tsx` (`buildTodoItems`), klasik portföy kartı.
- İlgili bulgular: UI-AKS-01, UI-AKS-08, UI-AKS-14, Deniz devir C-3
- Kabul ölçütü: 1) Pilot veride beş projenin her birinin durumu Portföy, Yönetim, proje başlığı ve Dikkat gerektirenler'de aynı ad ve renkle görünür (4 ekran × 5 proje = 20 eşleşme, 20/20). 2) Üst karttaki "kritik/sorunlu" sayısı listedeki rozetlerin sayımına eşittir. 3) Her rozetten "Neden?" en çok 1 tıkla açılır.
- Bağımlılık / risk: Eşikler (skorun hangi aralığı "Sorunlu") yönetimce onaylanmalı. Elle durumun anlamı değiştiği için pilot kullanıcıya bir satırlık duyuru gerekir.

### CR-AKS-02 · Rol bazlı "Bugün" ana ekranı: her rol açılışta kendi yapılacak işlerini görsün
- Sorun / fırsat: Dört rolün dördü de aynı Portföy'le açılıyor (`cr-modern-{burak,selin,mert,ahmet}-acilis.png`). Burak'ın haftalık işleri (yazılmamış 2 rapor, yanıt bekleyen 1 beklenti, iki projede 43 geciken görev) yalnız kenar çubuğu rozetlerinde ve proje içi süzgeçlerde. Kendi geciken görevlerini görmek için bugün proje başına 3 tık gerekiyor (proje → Pano → "Gecikenler" / "Sadece benim işlerim"), iki proje için 6 tık. Selin, onay bekleyen raporu Haftalık rapor'a girip bulmak zorunda (3 tık). Kendi bölümünün doluluğunu görmek için "Tüm birimler" süzgecini her seferinde değiştiriyor (+1 tık). Ahmet'in kenar çubuğu "Yönetim"le başlıyor, ama açılış Portföy.
- Öneri: Kenar çubuğunun en üstüne rol bazlı bir "Bugün" ekranı gelsin ve açılış ekranı bu olsun. Kartlar role göre:
  - **PY:** bu haftanın raporları (durum + son gün), bana atanmış ya da projemde geciken görevler (ilk 5 + "tümü"), yanıt bekleyen beklentiler, bu haftaki görüşmeler, "Haftayı bitir" (bkz. CR-AKS-05).
  - **Bölüm sorumlusu:** onay bekleyen raporlar (satırda "İncele"), kendi bölümünde aşırı tahsis (süzgeç varsayılan olarak kendi birimi), kaynak talepleri.
  - **PYB destek:** yayınlanacak hafta ve eksik raporlar, tahsis ↔ maliyet farkları.
  - **Müdür:** CR-AKS-01'deki tek sağlık tanımıyla portföy özeti ve karar bekleyen beklentiler.

  Portföy kenar çubuğunda kalsın. Kullanıcı açılış ekranını Ayarlar'dan değiştirebilsin.
- Kim kazanır: Dört rol. En çok PY (Burak) ile bölüm sorumlusu (Selin).
- Etki: Yüksek. Ölçülen günlük işler 3–6 tıktan 0–1 tıka iniyor; "on dakikası olan" yeni kullanıcı ilk ekranda ne yapacağını görüyor.
- Çaba: L. Yeni ekran, ama veriler var (rozet sayaçları, haftalık rapor durumu, Gecikenler süzgeci, beklentiler). `App.tsx` (açılış görünümü), `components/modern/ModernSidebar.tsx`, yeni `components/modern/ModernToday.tsx`, rol bilgisi `roleView`.
- İlgili bulgular: UI-AKS-08 (PY'nin listesinde başka PY'nin projeleri), Selin kısa notu (varsayılan "Tüm birimler"), UI-AKS-15
- Kabul ölçütü: 1) Burak "bugün geciken görevlerim" sorusunu 0 tıkla (açılış ekranında), Selin onay bekleyen raporu 1 tıkla (İncele) açar. 2) "Bugün" ekranındaki her sayı, tıklanınca açılan ekrandaki sayıyla aynıdır. 3) PY'nin Bugün ekranında yalnız kendi projeleri vardır, başka proje çıkarsa "başka PY'nin projesi" etiketi taşır.
- Bağımlılık / risk: CR-AKS-01 (müdür kartı tek sağlık tanımı ister). Yeni bir ekran, bilgi kalabalığı riski taşıyor: rol başına en çok 4 kart.

### CR-AKS-03 · Kaydetme ve geri bildirim sözleşmesi: her yazma işi görünür onay verir, hiçbir taslak sessizce kaybolmaz
- Sorun / fırsat: Geri bildirim ekrandan ekrana değişiyor. Haftalık rapor örnek alınacak düzeyde ("Kaydedildi." `role=status`, gönderince yeşil şerit ve satırda aşama). Buna karşılık görev ekleyince hiçbir şey çıkmıyor: Burak görevi bulmak için Liste'ye gidip kaydırıyor (+2 tık). Görüşme gönderince boş "Yaklaşan" sekmesine düşülüyor (+2 tık, 2 geri dönüş). Pencere kapanınca odak sayfa başına düşüyor: klavyeyle ikinci görevi güncellemek için 64 Tab baştan. En ağır sonuç telefonda: kaydedilmemiş rapor, alt gezinmeyle ayrılınca uyarısız siliniyor. Editörün kendi "Kaydedilmemiş değişiklikler" onayı yalnız editörün Geri düğmesinde. Kanıt: `ekran/modern-burak-gorev-03-kaydet-hemen.png`, `ekran/modern-burak-gorusme-04-gonder.png`, `ekran/t2-375-burak-gonder-03-geri-telefon-orta.png`, `ekran/modern-burak-haftalik-07-gonder-sonra.png` (iyi örnek).
- Öneri: Uygulama genelinde üç kuraldan oluşan bir sözleşme:
  1. Her oluşturma/kaydetme/gönderme ortak bir bildirim bileşeni (`role=status`) ile sonucu yazar ve bir eylem sunar: "NHR-74 eklendi · Göster · Geri al", "Görüşme onaya gönderildi · Geçmiş'te aç".
  2. Pencere kapanınca odak ve kaydırma, pencereyi açan öğeye (görev satırına ya da düğmeye) döner.
  3. Uygulama düzeyinde bir "kirli taslak" koruması olur. Kaydedilmemiş bir editör varken kenar çubuğu, alt gezinme, palet ya da proje değiştirme önce "Kaydet / Atma / Vazgeç" sorar. Haftalık rapor ve görüşme formu ayrıca taslağı birkaç saniyede bir yerel olarak kendiliğinden saklar.
- Kim kazanır: PY (görev, görüşme, rapor) en çok; klavye ve telefon kullanıcısı.
- Etki: Yüksek. "Kaydedildi mi?" sorusunu her ekranda tek ve aynı biçimde yanıtlıyor; telefondaki K1 veri kaybının sınıfını (yalnız o düğmeyi değil) kapatıyor.
- Çaba: M. Bildirim bileşeni ve gezinme koruması ortak katmanda. `components/modern/ui.tsx` (`Sheet` odağı geri verme), `components/modern/TaskFormSheet.tsx`, `components/modern/ModernMeetings.tsx`, `components/modern/weekly/ReportEditor.tsx` (`dirty` durumu yukarıya bildirilir), `App.tsx` (görünüm değiştirme noktası), `components/modern/MobileDock.tsx`.
- İlgili bulgular: UI-AKS-11, UI-ERS-06, UI-AKS-07, UI-AKS-16, UI-KRC-12, UI-ERS-01, UI-ERS-07
- Kabul ölçütü: 1) Görev ekle, görüşme gönder, rapor kaydet/gönder ve beklenti ilet işlerinin her biri 1 sn içinde `role=status` iletisi üretir ve iletide kayda giden bir bağlantı vardır (doğrulama tıkı +2 → 0). 2) Kaydedilmemiş raporla kenar çubuğuna, alt gezinmeye ya da palete basınca her seferinde onay çıkar (veri kaybı 0/10 deneme). 3) Görev ayrıntısı kapanınca odak görevin satırına döner. Ardışık iki görev güncellemesi klavyeyle 86 + 86 tuştan 86 + ~20 tuşa iner.
- Bağımlılık / risk: Uygulamanın neredeyse her ekranına dokunuyor. Fazla bildirim de gürültüdür: yalnız yazma işlerinde, 4 sn'lik ve üst üste binmeyen bildirimler.

### CR-AKS-04 · Telefon için role göre alt gezinme ve eylem çubuğu yuvası ("saha kipi")
- Sorun / fırsat: Telefonda dört rolün alt gezinmesi aynı: "Portföy | Tahsis | Takvim | Menü". Haftalık raporu her hafta yazan PY'nin bu çubukta raporu yok (Menü → Haftalık rapor, 2 dokunuş), ama hiç kullanmadığı "Tahsis" var. Yapışkan eylem çubuğu alt gezinmenin arkasında kalıyor, düğmeye dokununca Tahsis açılıyor. Proje açılınca sayfa listenin ortasından başlıyor. Çekmecedeki "Projeler" bölümü boş görünüyor. Kanıt: `ekran/t2-375-burak-gonder-01-once-telefon-orta.png`, `ekran/t2-375-burak-durum-04-proje.png`, `ekran/t2-375-burak-durum-02-cekmece.png`, betik `cr/r01` (dört rolde aynı çubuk).
- Öneri:
  1. Alt gezinme role göre dolsun: PY "Bugün | Görevlerim | Rapor | Menü", bölüm sorumlusu "Bugün | Onaylar | Doluluk | Menü", müdür "Bugün | Portföy | Riskler | Menü". Proje içindeyken bugünkü proje bölümleri (Görevler / Sprint) kalsın.
  2. Sayfaya eylem çubuğu koyan her ekran (rapor, görev formu, görüşme) bunu alt gezinmenin üstünde ayrılmış ortak bir "eylem yuvası"na koysun. Yuva doluyken alt gezinme gizlensin ya da yuvaya yer açsın. Birincil eylem (Gönder) her zaman tam görünür olsun.
  3. Projeye ve yeni bir ekrana geçince sayfa en üstten açılsın.
  4. Çekmecede projeler kendi kaydırma alanında dursun ve "n proje" sayısını göstersin.
- Kim kazanır: Sahadan telefonla çalışan PY (Burak) ve onayları telefondan veren bölüm sorumlusu (Selin).
- Etki: Yüksek. Telefonda haftalık rapor bugün sayfanın ortasından gönderilemiyor (11 dokunuş, sonuç: kayıp); öneriyle rapora 1 dokunuşla ulaşılıyor ve gönderim her kaydırma konumunda yapılabiliyor.
- Çaba: M. `components/modern/MobileDock.tsx` (rol bazlı öğeler), `styles/glass.css` (`.m-mobile-dock`, yuva için `--dock-h` değişkeni), `components/modern/weekly/ReportEditor.tsx:921` (yapışkan çubuk yuvaya taşınır), `App.tsx` (görünüm değişiminde en üste kaydırma), `components/modern/ModernSidebar.tsx`.
- İlgili bulgular: UI-AKS-16, UI-ERS-09, UI-ERS-10, UI-ERS-11, UI-AKS-09
- Kabul ölçütü: 1) 360, 375 ve 414 px'te raporun Gönder düğmesinin ortasında elementFromPoint her kaydırma konumunda Gönder'i verir. 2) PY telefonda haftalık rapora açılıştan 1 dokunuşla ulaşır (bugün 2). 3) Proje ya da ekran değişince `scrollY` 0 olur.
- Bağımlılık / risk: CR-AKS-02 ("Bugün" hedefi). Alt gezinmenin role göre değişmesi, birden fazla rolü olan kullanıcıda kafa karıştırabilir: çubuk, geçerli rolün adını kısaca göstermeli.

### CR-AKS-05 · Haftalık ritüel tek akışta: "Haftayı bitir"i görünür kıl, Jira yokken de çalışsın
- Sorun / fırsat: PY'nin cuma işi (haftanın gerçekleşenini kapat, sürümü/RC'yi işaretle, raporu çıkar) dağınık. "Haftayı bitir" 9 tıkta bulunamadı. Kodla bulunan yol ≥14 tık: Zaman çizelgesi → Planı düzenle → sprint menüsü → yeniden adlandır "RCn" → Planlama → RC planı → Haftayı bitir. Jira yoksa pencere çıkmaza giriyor: "Raporu çıkar" pasif, mesaj "Kararlar Jira'dan önerildi" diyor. "Jira'dan güncelle" yalnız hatayı söylüyor, ne yapılacağını söylemiyor. Haftalık rapor ise ayrı bir ekranda, bu işin çıktısını kendiliğinden almıyor. Kanıt: `ekran/modern-burak-takvim-05-hafta-ozeti.png`, `ekran/modern-burak-jira-02-guncelle-sonra.png`, `cem/isler.md` iş 5 ve 7.
- Öneri: Proje başlığına (ve CR-AKS-02'deki Bugün ekranına) cuma günleri öne çıkan bir **"Haftayı bitir"** düğmesi gelsin. Düğme üç adımlı bir sihirbaz açsın:
  1. Bu haftanın işleri: biten, kayan ve yeni giren görevler. Kaynak Jira ya da uygulamanın kendi kayıtları.
  2. Sürüm / RC kararı: sprintin RC olup olmadığı burada tek seçimle işaretlenir, sprint adını değiştirmek gerekmez.
  3. Haftalık rapor taslağı: 1. ve 2. adımın özeti raporun "gelişmeler" ve "plan" maddelerine taslak olarak düşer, PY düzeltip gönderir.

  Jira bağlı değilse her adım uygulamanın kendi verisiyle çalışsın. "Jira'dan güncelle" düğmeleri bu durumda "Jira bağlı değil · Bağlantıyı kur (yöneticiye sor)" diyen bilgi düğmesine dönüşsün.
- Kim kazanır: PY (Burak). Dolaylı olarak bölüm sorumlusu (daha dolu ve tutarlı raporlar).
- Etki: Yüksek. Bugün yapılamayan bir iş ≤3 adıma iniyor, rapor yazma süresi kısalıyor (taslak hazır geliyor).
- Çaba: L. Var olan parçalar birleşiyor: `components/modern/planning/RcWeekFinishSheet.tsx`, `RcPlanView.tsx`, `ProjectCalendarSheet.tsx`, `components/modern/weekly/ReportEditor.tsx` (taslak girişi), `components/modern/JiraUpdateButton.tsx` (Jira yok durumu).
- İlgili bulgular: UI-AKS-03, UI-AKS-04, UI-AKS-05, UI-AKS-06, UI-AKS-13
- Kabul ölçütü: 1) Yeni bir PY, kılavuz okumadan "haftayı bitir" işine 1 tıkla başlar (bugün ≥14 tık, 9 tıkta bulunamadı). 2) Jira bağlı olmayan pilot veride sihirbaz sonuna kadar gider ve bir rapor taslağı üretir. 3) Taslaktaki maddeler raporda düzenlenebilir olarak açılır.
- Bağımlılık / risk: CR-AKS-03 (taslak koruması). RC kararının sprint adından ayrı bir alana taşınması veri modeline dokunur, eski "RCn" adlı sprintler göç edilmeli.

### CR-AKS-06 · Terim sözlüğü ve durum kovaları tek kaynaktan: bir kavram, bir ad
- Sorun / fırsat: Aynı kavrama birden çok ad veriliyor:
  - Açık işler üç adla anılıyor ve iki farklı sayı veriyor: "Süreçte 6" (Dashboard), "Geliştirmede 5" (liste), "Devam ediyor 5" (Pano). Yeniden açılan görev Dashboard'da süreçte, Pano'da yapılacak sayılıyor.
  - Görevin sahibi üç adla geçiyor: Sorumlu / Atanan / Atanan Kişi.
  - Bitiş tarihi iki adla geçiyor: Termin / Bitiş.
  - Jira'dan almanın beş fiili var: güncelle / çek / aktar / yenile / yeniden oku.
  - Ondalık ayraç tutarsız: "0.8" ile "63,13" aynı ekranda.
  - SPI, CPI, AA, RC, PYB ve İG hiçbir yerde açıklanmıyor.
  - Dil karışık: "Dashboard", "Whiteboard", klasikte "Medium/HİGH".

  Kanıt: `cem/terimler.md`, `ekran/t2-modern-burak-anahtar-pano.png`, `ekran/t2-klavye-burak-diger-menu.png`, `ekran/t2-klasik-burak-tahsis.png`.
- Öneri:
  1. Tek bir sözlük modülü (`utils/terms.ts`) olsun: durum kovaları (Yapılacak / Süreçte / Tamamlandı ve her Jira durumunun hangi kovaya düştüğü), alan adları ve fiiller orada tanımlansın. Dashboard, Pano, Liste ve klasik arayüz kovayı ve adı bu modülden alsın.
  2. Kısaltmalar ortak bir `<Terim kisa="SPI">` bileşeniyle gösterilsin: ilk görünüşte açılımı ipucu olarak (dokunmatikte dokununca) verir. Haftalık rapordaki "Kısaltmalar" bölümü de bu sözlükten önerilsin.
  3. Bütün sayılar tek bir `sayiBicim()` ile tr-TR biçiminde yazılsın, girişte hem virgül hem nokta kabul edilsin.
  4. Sekme adları Türkçeleştirilsin: "Dashboard" → "Özet", "Whiteboard" → "Beyaz tahta" (ya da ürün adı olarak kalacaksa sözlükte açıklansın).
- Kim kazanır: Dört rol. En çok yeni kullanıcılar ve raporları birbirine bağlayan PYB destek (Mert).
- Etki: Orta. Tek tek küçük gibi görünen ama her ekranda "aynı şey mi?" sorusunu doğuran sürtünmeyi kalıcı olarak kaldırıyor ve sayı uyuşmazlıklarını (Süreçte 6 ↔ Devam ediyor 5) bitiriyor.
- Çaba: M. Metinlerin toplanması mekanik ama yaygın: `components/modern/dashboard/DashboardWidgets.tsx`, `components/modern/ProjectBoard.tsx`, liste görünümü, `components/TaskCard.tsx`, `components/TaskFormModal.tsx`, Yönetim kartları.
- İlgili bulgular: UI-AKS-17, UI-AKS-15, UI-AKS-10, UI-AKS-19, UI-KRC-05 (ayraç), Deniz devir C-5
- Kabul ölçütü: 1) Pilot NEHİR'de "işte olan" kovasının adı ve sayısı Dashboard, Pano, Liste ve klasikte aynıdır (bugün 3 ad / 2 sayı → 1 ad / 1 sayı). 2) Ekranda görünen her kısaltmanın (SPI, CPI, AA, RC, PYB, İG) erişilebilir bir açılımı vardır (bugün 0/6 → 6/6). 3) Jira'dan veri alan düğmelerde en çok iki fiil kullanılır (bugün 5).
- Bağımlılık / risk: Pilot kullanıcıları bazı adlara alışmış olabilir: ad değişiklikleri sürüm notunda listelenmeli. Kova eşlemesi Jira iş akışlarıyla birlikte tasarlanmalı.

### CR-AKS-07 · Kaldığın yerde kal: her görünümün adresi olsun (proje, sekme, açık görev)
- Sorun / fırsat: Sayfayı yenileyince iki arayüzde de Portföy'e dönülüyor, işe dönmek 2–3 tık sürüyor. Arayüz değiştirince ya da tarayıcının Geri düğmesine basınca bağlam kayboluyor. Bir görevi ya da raporu meslektaşa "şuna bak" diye gönderecek bir bağlantı yok. Jira'da her kaydın bir adresi var, uygulamada yok. Kanıt: b04 çıktısı (UI-AKS-12), `ekran/klasik-burak-gorev-06-yenile.png`, `ekran/t2-375-burak-durum-04-proje.png`.
- Öneri: Görünüm durumu adres çubuğuna yazılsın, ör. `#/proje/prj-nehir/liste?gorev=NHR-17`, `#/haftalik/2026-50/PSL-2402`. Yenileme, Geri/İleri ve arayüz değiştirme bu adresten aynı yere dönsün. Görev ayrıntısında ve haftalık raporda "Bağlantıyı kopyala" olsun. Bildirimlerdeki "Göster" eylemleri (CR-AKS-03) de bu adresleri kullansın.
- Kim kazanır: PY (yenileme ve paylaşım), bölüm sorumlusu (onay bağlantısıyla doğrudan rapora gelme), müdür (portföyden derin bağlantı).
- Etki: Orta. Kaybolan bağlam her seferinde 2–3 tık ve bir "neredeydim?" anı; paylaşılabilir bağlantı, Bugün ekranının ve bildirimlerin de temeli.
- Çaba: M. `App.tsx` görünüm durumunu (`currentView`, `activeProjectId`, sekme) adresle eşleyen küçük bir yönlendirici. Klasik ve modern kabuk ortak.
- İlgili bulgular: UI-AKS-12, UI-ERS-09
- Kabul ölçütü: 1) NEHİR › Liste'de NHR-17 açıkken yenileyince aynı ekran ve aynı pencere açılır (bugün Portföy). 2) Tarayıcının Geri düğmesi bir önceki uygulama ekranına döner. 3) Kopyalanan görev bağlantısı başka bir oturumda (aynı veriyle) aynı görevi açar.
- Bağımlılık / risk: Rol yetkisi adresle aşılmamalı: müdür, Günlük ya da Müşteri istekleri adresini elle yazınca "yetkiniz yok" görmeli.

### CR-AKS-08 · Ayarlar penceresini sadeleştir: "hemen uygulanır" ile "uygula" ayrı olsun, veriyi silen ayarlar ayrı ve açık olsun
- Sorun / fırsat: Uygulama Ayarları'nda üç tür ayar aynı pencerede, aynı görünümle duruyor:
  - Hemen uygulananlar (arayüz, Gece/Gündüz, modern stil). "Vazgeç" bunları geri almıyor.
  - "Değişiklikleri Uygula" bekleyenler (klasik renk teması, planlama parametreleri).
  - Veriyi silebilenler ("Yerel Kayıt", "VERİLERİ SIFIRLA"). Yerel Kayıt'ın açıklaması ("Projeleri çevrimdışı açmak için tarayıcıda sakla.") kapatmanın sonucunu söylemiyor.

  Ayrıca "Gece" görünümü ile "Gece Moru" teması yan yana duruyor. Klavyeyle pencereye ulaşmak için 58 Tab gerekiyor. Kanıt: `ekran/t2-klasik-burak-ayarlar-secim.png`, `ekran/t2-modern-burak-vazgec-sonra-yenile.png`, `ekran/t2-klavye-burak-gece-01-ayarlar.png`.
- Öneri: Pencere üç bölüme ayrılsın:
  1. **Görünüm:** arayüz, Gece/Gündüz, tema. Hemen uygulanır, bölüm başında bunu söyler, "Vazgeç" pencere açıldığındaki hâle döndürür.
  2. **Planlama:** sprint süresi, başlangıç tarihi. "Uygula" ister, kirli alanı işaretler.
  3. **Veri:** yerel kayıt, dışa aktar/yedek, sıfırla. Her ayar sonucunu tek cümleyle yazar ("Kapatırsanız bu tarayıcıdaki 5 proje silinir"), yazarak onay ister ve önce yedek almayı önerir.

  Renk temasının adı görünüm adlarıyla çakışmasın (ör. "Gece Moru" → "Mor").
- Kim kazanır: Dört rol; veri kaybı riski en çok PY'de (yerel projeler).
- Etki: Orta. Sık kullanılan bir ekran değil, ama yanlış bir tıkın sonucu bütün projelerin kaybı. Ayar davranışını tahmin edilebilir kılıyor.
- Çaba: S. Tek bileşen: `components/SettingsModal.tsx` (bölümleme, taslak/geri alma, onay), metinler.
- İlgili bulgular: UI-AKS-18, UI-GRS-03, UI-KRC-01, UI-ERS-02, Deniz devir C-2
- Kabul ölçütü: 1) Görünüm bölümünde değişiklik yapıp "Vazgeç"e basınca, yenilemeden sonra da açılıştaki görünüm geri gelir (bugün Gece ve Aurora kalıcı). 2) Veri bölümündeki her ayarda sonucu söyleyen bir cümle ve onay adımı vardır. Onaysız veri silme yolu 0'dır. 3) Pencere açılınca odak pencereye geçer, Esc kapatır.
- Bağımlılık / risk: UI-KRC-01 düzeltmesi (veri silinmesi) bu CR'dan önce gelmeli. CR yalnız sunumu ve onayı ele alıyor.

---

## Özet

| CR | Etki | Çaba |
|---|---|---|
| CR-AKS-01 Tek sağlık tanımı | Yüksek | M |
| CR-AKS-02 Rol bazlı "Bugün" | Yüksek | L |
| CR-AKS-03 Kaydetme / geri bildirim sözleşmesi | Yüksek | M |
| CR-AKS-04 Telefon saha kipi | Yüksek | M |
| CR-AKS-05 Haftalık ritüel tek akış | Yüksek | L |
| CR-AKS-06 Terim sözlüğü ve durum kovaları | Orta | M |
| CR-AKS-07 Görünüm adresleri | Orta | M |
| CR-AKS-08 Ayarlar penceresi | Orta | S |

Önerilen sıra: CR-AKS-03 ve CR-AKS-04 (veri kaybının sınıfını kapatır), CR-AKS-01, CR-AKS-06 (tek doğruluk kaynakları), CR-AKS-02 ve CR-AKS-05 (yeni akışlar bunların üstüne kurulur), CR-AKS-07, CR-AKS-08.
