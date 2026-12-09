# Tolga (ui-kirici) · Tur 1 bulguları · 2026-12-09

Kod: `claude/busy-albattani-sr8me4@26d7b1c` · port 4183 · 33 betik çalıştırması · Chromium (playwright-core), 1440×900, tr-TR yerel ayarı.
Ondalık testlerinde iki tarayıcı kullanıldı: **varsayılan** (ortak.mjs; tarayıcı arayüz dili İngilizce, `type=date` alanı `mm/dd/yyyy` gösteriyor) ve **tr** (`--lang=tr-TR`, `LANG=tr_TR.UTF-8`; sayı alanı virgülü ondalık ayırıcı olarak kabul ediyor).

## Koşu özeti: saldırı × sonuç

| Saldırı | Sonuç |
|---|---|
| Ayarlar › Yerel Kayıt kapat → Uygula → yenile | **bozuldu** (bütün projeler kalıcı olarak silindi, UI-KRC-01) |
| IndexedDB `meta` bozuk / yok | **bozuldu** (örnek proje açılıyor, 2. açılışta veri siliniyor, UI-KRC-02) |
| Aynı çalışma alanı iki sekmede, aynı proje | **bozuldu** (son yazan kazanıyor, UI-KRC-03) |
| Excel dışa aktar → aynı dosyayı geri yükle | **bozuldu** (her görev çift, UI-KRC-04) |
| Tahsis tablosu: "0,5", "1,25", 99, −1, boş | **bozuldu** (99 AA kaydoluyor; Türkçe olmayan tarayıcıda 0,5 → 5, UI-KRC-05) |
| IndexedDB'de tek bozuk görev / bozuk alan türü | **bozuldu** (beyaz ekran / sonsuz yükleme, UI-KRC-06) |
| Görev formu efor alanı: "1,5", "0,25" | **bozuldu** (ondalık hiç girilemiyor, UI-KRC-07) |
| Çevrimdışı açılış (PWA) | **bozuldu** (servis çalışanı yok, UI-KRC-08) |
| Haftalık rapor taslağı yazarken yenileme | **bozuldu** (uyarı yok, taslak kayboluyor, UI-KRC-09) |
| Uç veride Takvim / Ekip ve tahsis taşması | **bozuldu** (sayfa yatayda 1905 / 1868 px, UI-KRC-10, UI-KRC-11) |
| Görev formu: çift tık, üçlü tık, 4 kez Enter | dayandı (her seferinde 1 görev) |
| Görev formu: boş ad, yalnız boşluk | dayandı ("Görev adı gerekli.") |
| Haftalık rapor: Kaydet ve Gönder'e çift tık | dayandı (1 rapor, aşama `bs_review`) |
| Haftalık rapor: uygulama içi "Haftalık raporlar" ile geri dönmek | dayandı (onay soruyor) |
| Veri havuzu › Kullanılabilir AA: 99, "0,5" | dayandı ("0 ile 1,5 arasında olmalı", Kaydet kapalı) |
| Uç veride HTML / markdown / `javascript:` bağlantısı (9 ekran) | dayandı (metin olarak görünüyor, `alert` açılmadı) |
| 600 görevli proje, 71 proje, 200 kişi | dayandı (açılış yaklaşık 2–3 s, konsol temiz) |
| Uç veride 100 ms aralıkla 20 ekran geçişi | dayandı (çökme yok, konsol temiz) |
| Portföy, Wrapped, proje ekranı (uç veri) | dayandı (uzun metin üç noktayla kesiliyor ya da alt satıra geçiyor) |

Koordinatör notu (colorScheme/colorMode düzeltmesi): hiçbir betikte `oturum({ gece | gorunum })` kullanılmadı, bulgular etkilenmez. Hepsi varsayılan görünümle ve işletim sistemi teması açıkken alındı.

Ortam kısıtı: `cdn-icons-png.flaticon.com` yüklenemiyor (sekme simgesi). Bulgu değil.

---

### UI-KRC-01 · "Yerel Kayıt" kapatılınca bütün projeler sorulmadan ve geri dönüşsüz siliniyor
- Önem: K1
- Ekran: Ayarlar (Uygulama Ayarları) › Özellikler & Veri › Yerel Kayıt          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=classic
         ekran=1440×900 · rol=pyb_destek (mert) · veri=pilot, aşırı
- Adımlar: 1. Ayarlar'ı aç. 2. "Yerel Kayıt" anahtarını kapat. 3. "Değişiklikleri Uygula"ya bas. 4. Sayfayı yenile. 5. Yerel Kayıt'ı yeniden aç ve yenile.
- Beklenen: Açıklama "Projeleri çevrimdışı açmak için tarayıcıda sakla." diyor. Kullanıcı bunun bir önbellek ayarı olduğunu sanır. Kapatınca en azından "tarayıcıdaki projeleriniz silinecek, önce dışa aktarın" diye onay istenmeli. Yeniden açınca veri geri gelmeli.
- Gözlenen (insan dili): 3. adımda hiçbir uyarı gelmiyor ve IndexedDB'deki proje kayıtlarının hepsi o anda siliniyor (pilot 5 → 0, aşırı 71 → 0). Ekran yenilenene kadar projeleri göstermeye devam ettiği için kullanıcı bir şey olduğunu fark etmiyor. Yenileyince Portföy "Henüz proje yok" diyor. Ayarı geri açmak hiçbir şeyi geri getirmiyor. Yetim kalan veri de var: Portföy hâlâ "10 haftalık rapor format denetiminizi bekliyor" ve "34 aşırı tahsis" gösteriyor (raporlar ve tahsisler duruyor, projeleri yok). 2/2 denemede üretildi (pilot ve aşırı). Konsol temiz.
- Kanıt: `ekran/10-yerel-kayit-kapali-form.png`, `ekran/10-yerel-kayit-kapali-yenileme.png`, `ekran/10b-asiri-yerel-kayit-kapali-yenileme.png` · ölçüm: depo `{meta: 5, kayit: 5}` → Uygula → `{meta: 0, kayit: 0}`; aşırı veride 71 → 0
- Olası kök neden: `App.tsx:579-581`: kalıcılık kapalıyken `{ ...workspace, projects: [] }` yazılıyor. `utils/workspaceStore.ts:49-55` (`storageDiff`) bu durumda bütün `project:*` kayıtlarını silme listesine koyuyor. `App.tsx:1955-1962` (`handleSaveSettings`) hiçbir onay sormuyor.
- Kapsam: tüm arayüzler (ayar ortak)
- Doğrulama: aday
- Devir: Cem → açıklama metni ("çevrimdışı açmak için") kullanıcıya ayarın ne yaptığını yanlış anlatıyor.

### UI-KRC-02 · Bozuk ya da eksik `meta` kaydı: uygulama örnek projeyle açılıyor, ikinci açılışta gerçek projeler kalıcı olarak siliniyor
- Önem: K1
- Ekran: açılış / Portföy          Arayüz: modern (açılışta klasiğe düşüyor)
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=classic · ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Pilot veriyle aç. 2. IndexedDB `planasistan/workspace` içinde `meta` kaydını sil ya da `projectIds`'i dizi olmayan bir değere çevir (yarıda kesilmiş yazım, eklenti ya da elle temizlik böyle bırakabilir). 3. Yenile. 4. Bir kez daha yenile.
- Beklenen: "Tarayıcı deposu okunamadı" gibi bir uyarı. Proje kayıtları yerinde durmalı ya da kurtarma yolu sunulmalı. Hiçbir şey kendiliğinden silinmemeli.
- Gözlenen (insan dili): 3. adımda uygulama hiçbir uyarı vermeden ayarları sıfırlanmış hâlde (klasik arayüz, "Kapsam için kişi seçilmeli") açılıyor ve tek bir örnek proje yazıyor. Eski 5 proje kaydı depoda hâlâ duruyor. 4. adımda bu kayıtlar "yetim" sayılıp siliniyor: depoda yalnız örnek proje kalıyor. Kullanıcı ilk açılışta "bir tuhaflık var" deyip sayfayı yenilediği anda verisi gidiyor. 2/2 varyantta (meta bozuk, meta yok) aynı. Konsol temiz.
  İlgili: tek bir `project:<id>` kaydı eksikse (`proje-eksik`) proje sessizce listeden düşüyor. Uyarı çıkmıyor, raporları ve tahsisleri yetim kalıyor.
- Kanıt: `ekran/11-meta-bozuk.png`, `ekran/11-meta-yok.png`, `ekran/11-proje-eksik.png`, `konsol/11-*.json` · ölçüm: 1. açılış `projeKayit: [atlas, kalkan, nehir, pusula, yildiz, prj-mxft…]`, 2. açılış `projeKayit: [prj-mxft…]`
- Olası kök neden: `utils/workspaceStore.ts:38` (`joinStored` `null` döndürüyor), `App.tsx:374-377` (örnek proje), `App.tsx:382-388` (`saved=null`). Sonraki açılışta `utils/workspaceStore.ts:42` yetimleri hesaplıyor, `App.tsx:388` ile ilk yazımda siliniyor.
- Kapsam: tüm arayüzler
- Doğrulama: aday
- Devir: Deniz → bozuk depoyla açılan ekranda klasik arayüze düşme ve "kişi seçilmedi" uyarısı nasıl görünüyor.

### UI-KRC-03 · Aynı proje iki sekmede açıkken birinin değişikliği öteki tarafından sessizce siliniyor
- Önem: K1
- Ekran: Proje › Liste (görev ekleme / tamamlama)          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Uygulamayı iki sekmede aç, ikisinde de NEHİR › Liste. 2. A sekmesinde "Yeni görev" ile "SEKME A" ekle. 3. B sekmesinde "SEKME B" ekle. 4. İki sekmeyi de yenile.
- Beklenen: İki görev de kalmalı ya da B sekmesi "başka bir sekmede değişiklik var, yenileyin" demeli.
- Gözlenen (insan dili): A'nın görevi 2. adımdan sonra depoda var. B kaydettiği anda A'nın görevi depodan siliniyor ve yenileyince yalnız "SEKME B" kalıyor. A sekmesi görevi kaydedilmiş gibi göstermişti. İkinci üretim (PUSULA): A'da görevi "Tamamlandı" işaretledim, B'de yeni görev ekledim. Yenileyince A'nın tamamlaması geri alınmış (`Done` → `InProgress`). Farklı projelerde çalışınca kayıp olmuyor. 2/2. Konsol temiz.
- Kanıt: `ekran/12-iki-sekme-ayni-proje.png`, `konsol/12-iki-sekme-*.json` · ölçüm: A ekledi → depo `['SEKME A']`; B ekledi → depo `['SEKME B']`
- Olası kök neden: Sekmeler arası eşitleme yok (`storage` / `BroadcastChannel` dinleyicisi yalnız bulut erişimi için var: `App.tsx:434`). `utils/workspaceStore.ts:50` projeyi bütün olarak yazıyor (son yazan kazanır).
- Kapsam: tüm arayüzler
- Doğrulama: aday
- Devir: —

### UI-KRC-04 · Excel'e dışa aktarılan "yedek" geri yüklenince bütün görevler çift oluyor
- Önem: K1
- Ekran: Proje › Liste › İçe / dışa aktar › "Excel" ve "Excel dosyasından"          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×1000 · rol=py (burak) · veri=pilot
- Adımlar: 1. NEHİR › Liste › İçe / dışa aktar › Excel (`proje_verileri_yedek.xlsx` iniyor). 2. İçe / dışa aktar › Excel dosyasından → aynı dosyayı seç.
- Beklenen: Dosya adı "yedek" dediğine göre geri yükleme aynı görevleri güncellemeli. En azından önizleme ya da "72 görev zaten var (aynı Jira anahtarı)" uyarısı çıkmalı, ayrıca geri alma olmalı.
- Gözlenen (insan dili): Dosya seçildiği anda, önizleme ve onay olmadan "72 görev içe aktarıldı." çıkıyor ve proje 72 → 144 görev oluyor. Aynı Jira anahtarı (NHR-1 …) iki kez var. Geri alma düğmesi yok. İkinci üretim (PUSULA): 69 → 138, 69 çift Jira anahtarı. 2/2. Konsol temiz.
- Kanıt: `ekran/15-excel-geri-yukle-onizleme.png` ("Filtreye uyan görevleri seç (144)") · ölçüm: görev sayısı 72 → 144, yenilemeden sonra da 144
- Olası kök neden: `components/modern/ModernTaskList.tsx:168-178`: `onDataImport(result.tasks, …)` doğrudan ekliyor, ne eşleştirme ne önizleme var. Dosya adı `utils/exporter.ts:59`.
- Kapsam: tek ekran (Liste içe aktarımı)
- Doğrulama: aday
- Devir: Cem → "yedek" adlı dışa aktarımın geri yükleme sanılması (akış ve dil).

### UI-KRC-05 · Tahsis tablosu sınır dışı ve yanlış ölçekli değerleri uyarısız kaydediyor (99 AA; Türkçe olmayan tarayıcıda "0,5" → 5)
- Önem: K1
- Ekran: Ekip ve tahsis › Görünüm: Tahsis tablosu › hücre "… plan (AA)"          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×900 · rol=py (elif, ATLAS) · veri=pilot (plan kilitleri kaldırılmış) · tarayıcı: tr ve varsayılan (İngilizce arayüz)
- Adımlar: 1. Ekip ve tahsis › "Tahsis tablosu". 2. Cem Bulut › Oca hücresine `0,5`, Şub hücresine `1,25`, May hücresine `99` yaz, Tab'a bas. 3. Yenile.
- Beklenen: Alan `max=1.5` taşıyor. 1,5 üstü reddedilmeli ya da kırpılmalı. Virgüllü değer her tarayıcıda 0,5 olarak okunmalı. Veri havuzundaki kapasite alanı gibi "0 ile 1,5 arasında olmalı" uyarısı çıkmalı.
- Gözlenen (insan dili): Türkçe tarayıcıda 0,5 ve 1,25 doğru kaydoluyor, ama **99 olduğu gibi kaydediliyor**. İngilizce arayüzlü Chrome'da (kurumda yaygın) virgül sessizce yutuluyor: `0,5` → **5**, `1,25` → **125**, `0,333` → **333**. Kişinin yıllık toplamı 567,34 AA, projenin planı Σ 621,03 AA oluyor. Hücre yalnız kırmızıya boyanıyor, hata metni yok, değer yenilemeden sonra da kalıyor. tr 1/1, varsayılan 1/1 (99 iki tarayıcıda da üretildi). Konsol temiz.
- Kanıt: `ekran/08-tahsis-ondalik-en.png`, `ekran/08-tahsis-ondalik-tr.png` · ölçüm: depo `plan = {1: 5, 2: 125, 5: 99, 6: 333}` (varsayılan), `{1: 0.5, 2: 1.25, 5: 99}` (tr)
- Olası kök neden: `components/AllocationView.tsx:250-260`: `onChange` değeri kırpmıyor (`max` yalnız tarayıcı ipucu). `replace(',', '.')` `type=number` alanında hiç çalışmıyor (tarayıcı virgülü değere hiç koymuyor). Karşılaştırma: `components/modern/ModernDataPool.tsx:88` aynı aralığı doğruluyor.
- Kapsam: tek ekran (tahsis tablosu; klasik ve modern aynı bileşeni kullanıyor)
- Doğrulama: aday
- Devir: Cem → tabloda sayılar "0.8" (nokta), özetlerde "621,03" (virgül): kullanıcı hangi ayırıcıyı kullanacağını bilemiyor.

### UI-KRC-06 · Depoda tek bozuk görev kaydı bütün uygulamayı kalıcı beyaz ekrana düşürüyor; kurtarma yolu yok
- Önem: K1 (tetik nadir: bozuk depo / bozuk içe aktarım. Sonuç kalıcı: uygulama hiç açılmıyor, dışa aktarım bile yapılamıyor)
- Ekran: açılış          Arayüz: modern ve klasik
- Koşul: sistem teması=açık · ekran=1440×900 · rol=py (burak) · veri=pilot + bozulmuş kayıt
- Adımlar: 1. Pilot veriyle aç. 2. `project:prj-nehir` kaydında `tasks` dizisinin başına `null` ekle. 3. Yenile. 4. Tekrar yenile.
- Beklenen: Bozuk görev atlanmalı ya da "1 kayıt okunamadı" uyarısıyla uygulama açılmalı. En kötü durumda hata ekranında "verileri dışa aktar / sıfırla" seçeneği olmalı.
- Gözlenen (insan dili): Tamamen boş, açık gri bir sayfa: gezinme yok, metin yok (görünür metin uzunluğu 0). İki yenilemede de aynı. Konsolda `Cannot read properties of null (reading 'resourceName')`. Benzer biçimde `meta.workspace.allocations` dizi değil de metin olursa üst menü görünüyor ama içerik sonsuz dönen yükleme simgesinde kalıyor (`(e.allocations || []).map is not a function`). 2/2 açılışta.
- Kanıt: `ekran/11-gorev-bozuk.png`, `ekran/11-people-null.png`, `konsol/11-gorev-bozuk.json`, `konsol/11-people-null.json`
- Olası kök neden: Projede hiçbir React hata sınırı (ErrorBoundary / componentDidCatch) yok. `App.tsx:340` `normalizeWorkspace` görev dizisini ve alan türlerini temizlemiyor.
- Kapsam: tüm arayüzler
- Doğrulama: aday
- Devir: Deniz → beyaz ekran ve sonsuz yükleme hâlinin temalarda görünümü (şu an hiç hata mesajı yok).

### UI-KRC-07 · Görev formunda süre tahmini ondalık kabul etmiyor: "1,5" → 1 (Türkçe) ya da 15 (İngilizce tarayıcı), "0,25" → 5
- Önem: K2
- Ekran: Proje › Yeni görev › Süre tahmini (gün): En iyi / Olası / En kötü          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×900 · rol=py (burak) · veri=pilot · tarayıcı: tr ve varsayılan
- Adımlar: 1. NEHİR › Liste › Yeni görev. 2. "En iyi" alanına `1,5` yaz. 3. Alanı temizleyip `0,25` yaz.
- Beklenen: 1,5 gün girilebilmeli. Yarım gün, tahminde olağan bir değer.
- Gözlenen (insan dili): Türkçe tarayıcıda `1,5` → **1**, `1.5` → **1**, `0,25` → **5** (0 yazılınca alan boşalıyor, ardından gelen rakamlar tamsayı olarak okunuyor). İngilizce arayüzlü tarayıcıda `1,5` → **15** (10 kat). `-3` sessizce boşalıyor, `1e9` → 1. Kullanıcı yazarken rakamın değiştiğini ancak kutuya bakarsa görüyor. "En iyi ≤ olası ≤ en kötü" uyarısı yanlış değerle tetiklenebiliyor. 2/2 tarayıcıda.
- Kanıt: `ekran/04-sayilar-form.png` (En iyi 15, En kötü 1), `ekran/05-tr-form-ondalik.png`
- Olası kök neden: `components/modern/TaskFormSheet.tsx:156-157`: `parseInt(e.target.value, 10)` ve `value={d.time[key] || ''}` (0 boş gösteriliyor, alan kontrollü olduğu için yazım bozuluyor).
- Kapsam: tek ekran (modern görev formu)
- Doğrulama: aday
- Devir: —

### UI-KRC-08 · Çevrimdışı açılış çalışmıyor: servis çalışanı hiç kaydedilmiyor, `sw.js` ve `manifest.json` derlemede yok
- Önem: K2
- Ekran: açılış (PWA)          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Uygulamayı çevrimiçi aç ve yenile (servis çalışanı devralsın). 2. Ağı kes (`context.setOffline(true)`). 3. Yenile.
- Beklenen: Ayarlar'daki "Projeleri çevrimdışı açmak için tarayıcıda sakla." açıklamasına ve `index.html` içindeki manifest bağlantısına göre uygulama çevrimdışı açılmalı.
- Gözlenen (insan dili): Tarayıcının "ERR_INTERNET_DISCONNECTED / Press space to play" sayfası geliyor. `navigator.serviceWorker.ready` 8 s içinde çözülmüyor, `controller` yok, Cache Storage boş. 1/1. Depoda veri olduğu hâlde açılamıyor.
- Kanıt: `ekran/13-cevrimdisi-acilis.png`, `konsol/13-cevrimdisi.json` · ölçüm: `serviceWorker.ready` zaman aşımı, `caches.keys()` = `[]`; `dist/` içinde yalnız `assets/` ve `index.html` var
- Olası kök neden: Kaynakta `navigator.serviceWorker.register` çağrısı yok. Kökteki `sw.js` ve `manifest.json` `public/` altında olmadığı için derlemeye girmiyor (`index.html:11` var olmayan `/manifest.json`'a bağlanıyor). `sw.js:2-6` ayrıca artık kullanılmayan CDN adreslerini önbelleğe almaya çalışıyor.
- Kapsam: tüm arayüzler
- Doğrulama: aday
- Devir: Cem → "çevrimdışı" vaadi ile gerçek davranış arasındaki fark (dil).

### UI-KRC-09 · Haftalık rapor taslağı tarayıcı yenileme ya da sekme kapatmada uyarısız kayboluyor
- Önem: K3
- Ekran: Haftalık rapor › proje raporu (Bu hafta gelişmeler)          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Haftalık rapor › NEHİR. 2. "Madde ekle" → tür seç → bir cümle yaz (sağ üstte "Kaydedilmedi" görünüyor). 3. F5 / yenile.
- Beklenen: Uygulama içi "Haftalık raporlar" bağlantısında olduğu gibi "Kaydedilmemiş değişiklikler var" uyarısı (`beforeunload`).
- Gözlenen (insan dili): Uyarı yok. Yenileyince madde gitmiş, depoda iz yok. Aynı ekranda uygulama içi geri bağlantısı onay soruyor (dayandı). Yani kullanıcıyı yalnız uygulamanın kendi düğmesi koruyor, tarayıcı düğmeleri korumuyor. 1/1 yenilemede üretildi. Kodda hiç `beforeunload` dinleyicisi yok.
- Kanıt: `ekran/17-madde-yazildi.png` (yenilemeden önce, "Kaydedilmedi" rozeti), `konsol/17-haftalik-hoyrat.json` (diyaloglar: yalnız uygulama içi `confirm`)
- Olası kök neden: `components/modern/weekly/ReportEditor.tsx:510`: kirli durum yalnız uygulama içi çıkışta denetleniyor. `window.onbeforeunload` yok.
- Kapsam: tek ekran (aynı durum görev formu için de geçerli: yarıda kalan form yenilemede uyarısız kapanıyor)
- Doğrulama: aday
- Devir: —

### UI-KRC-10 · Takvim: boşluksuz uzun proje adı ay tablosunu kartın ve ekranın dışına itiyor
- Önem: K3
- Ekran: Takvim › Takvimim › proje × ay tablosu          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×900 · rol=py (burak) · veri=aşırı
- Adımlar: 1. Aşırı veriyle aç (80+ karakter boşluksuz kelime içeren proje adları). 2. Takvim'e geç.
- Beklenen: Proje adı sütunu sınırlı genişlikte kalmalı (kırpma/üç nokta ya da satır kırma). Tablonun kendi yatay kaydırması kartın içinde kalmalı.
- Gözlenen (insan dili): Proje adı sütunu yaklaşık 800 px genişliyor. Ocak–Mayıs dışındaki aylar ekranın dışına taşıyor. Kart sağdan kesik görünüyor ve **bütün sayfa** yatay kaydırma çubuğu açıyor (sayfa 1905 px / pencere 1440 px). Pilot veride aynı ekran taşmıyor (1440/1440). 2/2.
- Kanıt: `ekran/01-asiri-takvim.png`, `ekran/21-tasma-asiri-takvim.png`, `ekran/21-tasma-pilot-takvim.png` · ölçüm: `section.m-surface` sağ kenarı 1905 px, `table.min-w-[820px]` 1889 px
- Olası kök neden: `components/modern/ModernCalendar.tsx:164`: tablo `w-full min-w-[820px]`, proje adı hücresinde `break-words`/`truncate`/`max-width` yok. Kapsayıcı `section`'da `min-w-0` eksik (sarmalayıcı `overflow-x-auto` taşmayı tutmuyor).
- Kapsam: tek ekran
- Doğrulama: aday
- Devir: Deniz → taşan kartın görünümü. Ece → 1440'tan dar ekranda bu daha erken başlar.

### UI-KRC-11 · Ekip ve tahsis: uzun proje adı "Tüm projeler" seçicisini ekranın dışına uzatıyor
- Önem: K3
- Ekran: Ekip ve tahsis › süzgeç satırı (Proje seçicisi)          Arayüz: modern
- Koşul: sistem teması=açık · ekran=1440×900 · rol=py (burak) · veri=aşırı
- Adımlar: 1. Aşırı veriyle Ekip ve tahsis'e geç.
- Beklenen: Seçici dar kalmalı. Uzun seçenek açılır listede kesilmeli.
- Gözlenen (insan dili): "Tüm projeler" kutusu tek başına bir satırı kaplıyor ve sağ kenardan taşıyor. "Tüm birimler" alt satıra düşüyor, sayfa yatayda kayıyor (1868 px / 1440 px). Pilot veride sorun yok. 2/2.
- Kanıt: `ekran/01-asiri-tahsis.png`, `ekran/21-tasma-asiri-tahsis.png` · ölçüm: `scrollWidth` 1868
- Olası kök neden: `components/modern/ModernAllocation.tsx:276-278` civarı: proje `<select>`'inde `max-width` / `min-w-0` yok, genişliği en uzun seçeneğe göre belirleniyor. Aynı desen proje listesi süzgecinde ("Herkes" kutusu, `ekran/02-proje-dev-gorevler.png`) ve Wrapped'deki proje seçicisinde de var.
- Kapsam: arayüzün tamamı (uzun seçenekli `select`'ler)
- Doğrulama: aday
- Devir: Deniz

---

## Kısa notlar

- Görev formu: çift tık, üçlü tık, 4 kez Enter → her biri 1 görev; yenilemeden sonra da aynı (dayandı).
- Görev formu boş ve yalnız boşluk adı reddediliyor (dayandı).
- Haftalık rapor Kaydet'e çift tık → 1 rapor, Kaydet kayıttan sonra kapanıyor. Gönder'e çift tık → tek geçiş, `bs_review` (dayandı).
- Veri havuzu › Kullanılabilir AA: 99 ve "0,5" (İngilizce tarayıcıda 5) reddediliyor (dayandı). Alanı temizleyince 0 geri geliyor, yazınca "099" görünüyor (K4).
- Uç veride HTML, `<img onerror>`, markdown ve `javascript:` bağlantısı 9 ekranda metin olarak kaldı. `alert` yok, DOM'da `a[href^=javascript:]` 0 (dayandı).
- 600 görevli proje yaklaşık 3 s'de açılıyor, 71 projeli Portföy yaklaşık 2 s (dayandı). 100 ms aralıkla 20 geçiş çökme yok (dayandı).
- Proje listesinde 1999-12-31 terminli görev "31 Ara · 9839 gün gecikti" diye görünüyor: yıl yazmıyor (K4, Cem).
- Görev formunda Termin alanı İngilizce arayüzlü tarayıcıda `mm/dd/yyyy` gösteriyor (tarayıcı yerel ayarı; ortam, bulgu değil).
- Ekip ve tahsis › Araçlar menüsü ve Liste › İçe / dışa aktar menüsü Esc ile kapanmıyor. Görünmez katman (`fixed inset-0 z-40`) tıklamaları yutmaya devam ediyor (Ece).
- 1440×900'de kenar çubuğundaki "Projeler" listesinde yalnız bir proje satırı görünüyor (Deniz/Ece).
- Ayarlar › Görünüm'deki "Gece" düğmesine betikle yapılan tıklama ekranı değiştirmedi. Doğrulamadım, şeridim dışında (Deniz).
- Takvim (aşırı veri): "Ara yükü 9,64 AA" kırmızı, ama hücrelerin hepsi yeşil 0,75 (anlam; Cem).
- Proje silme + "Geri al" arasına giren değişikliğin kaybı denenmek istendi. Modern arayüzde proje silme yolu ekranda bulunamadı (denenmedi).
- Wrapped aşırı veride "çalışma kaydı yok" boş durumunu gösteriyor (dayandı; görevlerde worklog yok).
