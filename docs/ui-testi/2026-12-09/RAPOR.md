# UI/UX çarpışma testi raporu · üçüncü koşu · 2026-12-09

**Sonuç:** Bugünkü main kullanıcıya verilmeye hazır değil. 6 doğrulanmış engelleyici (K1) bulgunun altısı da veri kaybı ya da sessiz veri bozulması. Altısı da Kasım'daki iki koşuda bulunmuştu ve `claude/zealous-tesla-hidbc9` dalında düzeltilmişti, ama o dal main'e hiç alınmadı.

- Ayarlar'da "Yerel Kayıt" kapatılınca bütün projeler sorulmadan siliniyor (5 → 0).
- Bozuk bir `meta` kaydında ikinci açılışta gerçek projeler kalıcı olarak siliniyor.
- Aynı proje iki sekmede açıksa son kaydeden ötekinin değişikliğini sessizce siliyor.
- Uygulamanın kendi Excel dışa aktarımı geri yüklenince bütün görevler çift oluyor (72 → 144).
- Tahsis tablosu 99 AA'yı kabul ediyor; "0,5" yazınca 5 kaydediliyor.
- Depodaki tek bozuk görev kaydı uygulamayı kalıcı beyaz ekrana düşürüyor.

72 bulgunun 41'i Kasım'da da vardı (37'si aynı, 4'ü benzer). 31'i yeni; yeni bulguların çoğu Kasım'dan sonra eklenen ekranlarda: Haftayı bitir / RC planı, Jira ayarları ve düğmeleri, Takvim, Görüşmeler, Beklentiler, Wrapped. Tek yeni K1 adayı telefonda haftalık rapor gönderimi (UI-AKS-16).

| | |
|---|---|
| Kod | `main` @ `26d7b1c` (çalışma dalı `claude/busy-albattani-sr8me4`; uygulama kodu main ile aynı) |
| Veri | `pilot` (5 proje, 24 kişi), `bos`, `asiri` (71 proje, 1981 görev, 200 kişi; Tolga üretti) |
| Ajanlar | Deniz (görsel), Cem (akış), Tolga (kırıcı), Ece (erişilebilirlik) · Tur 1 paralel, Tur 2 halka |
| Betik | Tur 1: 21 + 32 + 33 + 24 · Tur 2: 10 + 19 + 14 + 10 |

## Özet

| Önem | Doğrulandı | Aday | Toplam |
|---|---|---|---|
| K1 Engelleyici | 6 | 1 | 7 |
| K2 Ciddi | 15 | 4 | 19 |
| K3 Orta | 25 | 16 | 41 |
| K4 Kozmetik | 3 | 2 | 5 |
| **Toplam** | **49** | **23** | **72** |

Uzlaşmadan sonra: UI-ERS-01 K2 → K3, UI-ERS-11 K3 → K4 (Cem'in iş etkisi görüşü). Tablo Tur 3 öncesi önemleri gösterir; ayrıntı `tablo.md`.

| Ajan | Tur 1 bulgu | Tur 2 yeni | Tur 2'de doğruladığı | Doğrulama sonucu |
|---|---|---|---|---|
| Deniz | 12 | 6 | Tolga'nın 11'i | 11 doğrulandı |
| Cem | 15 | 4 | Ece'nin 14'ü | 12 doğrulandı, 2 önem değişmeli |
| Tolga | 11 | 5 | Cem'in 14'ü | 14 doğrulandı |
| Ece | 14 | 5 | Deniz'in 10'u | 10 doğrulandı |

Çapraz doğrulamada 50 karardan 0 ret, 0 üretilemedi. Tur 2'de çıkan 20 yeni bulgu tek ajanın gözlemi olduğu için "aday".

## Engelleyici bulgular (K1)

| Bulgu | Kasım karşılığı | Kasım düzeltmesi (`claude/zealous-tesla-hidbc9`) |
|---|---|---|
| UI-KRC-01 Yerel Kayıt kapatılınca projeler siliniyor | 2. koşu UI-AKS-31 | `2540ccc` |
| UI-KRC-02 bozuk `meta` kaydı, ikinci açılışta veri siliniyor | 1. koşu UI-KRC-01, 2. koşu UI-KRC-21 | `6ea3630`, `2540ccc` |
| UI-KRC-03 iki sekmede son yazan kazanıyor | 1. koşu UI-KRC-02, UI-KRC-13 | `0da1439` |
| UI-KRC-04 Excel geri yüklemesi görevleri çiftliyor | 2. koşu UI-KRC-18 | `2540ccc` |
| UI-KRC-05 tahsiste 99 AA ve "0,5" → 5 | 2. koşu UI-AKS-20 (+ UI-ERS-22) | `c20fefe` |
| UI-KRC-06 tek bozuk görev kaydı beyaz ekran | 1. koşu UI-KRC-06, UI-KRC-08 · 2. koşu UI-KRC-22 | `81204cd`, `2540ccc` |
| UI-AKS-16 (aday) telefonda "Bölüm sorumlusuna gönder" alt gezinmenin altında; dokununca Ekip ve tahsis açılıyor, rapor siliniyor | yeni (Kasım'da benzeri: UI-ERS-17 yapışkan alt şerit) | — |

UI-AKS-16'yı yalnız Cem üretti (375, 360 ve 414 px'te, her birinde). Kök neden UI-KRC-12 ile ortak: haftalık rapor ekranından ayrılırken kaydedilmemiş iş korunmuyor. Bu yüzden düzeltmesi aynı.

## Ciddi bulgular (K2)

| Bulgu | Durum | Kasım | Olası kök neden |
|---|---|---|---|
| UI-AKS-01 proje sağlığı Portföy'de "Yolunda", Yönetim'de "Sorunlu" | doğrulandı | yeni | Portföy elle girilen durumu, Yönetim hesaplanan skoru kullanıyor (`ModernPortfolio.tsx:172-173,293`) |
| UI-AKS-02 yeni görev geçmiş "Sprint 1"e düşüyor | doğrulandı | 1. koşu UI-AKS-01, `7c98907` | `TaskFormSheet.tsx:47`, `TaskFormModal.tsx:32,93` |
| UI-AKS-03 "Haftayı bitir" bulunamıyor; ipucu olmayan bir ayarı gösteriyor | doğrulandı | yeni | RC planı yalnız sprint adları RC1, RC2… ise çıkıyor |
| UI-AKS-13 aynı sprint Pano'da "42 gün geçti", Zaman çizelgesinde "14 Ara'da başlıyor" | doğrulandı | yeni | iki ekran farklı tarih kaynağı |
| UI-ERS-02 Uygulama Ayarları 58 Tab uzakta, Esc kapatmıyor | doğrulandı | 1. koşu UI-ERS-01, `eeb79ae` | `SettingsModal.tsx:166` |
| UI-ERS-03 Takvim › Ekip doluluk yalnız renkle; döteranopide Aşırı = Uygun | doğrulandı | benzer: 1. koşu UI-GRS-08 (tahsis ısı haritası) | yeni ekran, aynı kalıp |
| UI-ERS-04 zorlu renkte alanlarda odak görünmüyor | doğrulandı | 1. koşu UI-ERS-04, `eeb79ae` | `.m-input` |
| UI-ERS-05 zorlu renkte grafik, ilerleme çubuğu, sınırlar kayboluyor | doğrulandı | 1. koşu UI-ERS-04, `eeb79ae` | |
| UI-ERS-15 (aday) klasikte 768 px altında gezinme yok | aday | 2. koşu UI-ERS-27, `5cfb08c` | `Header.tsx:301` (`hidden md:flex`) |
| UI-GRS-01 klasik üst çubuk 1280–1440 px'e sığmıyor | doğrulandı | 1. koşu UI-KRC-11, 2. koşu UI-GRS-22 = UI-AKS-24, `5cfb08c` | `Header.tsx:301,314` |
| UI-GRS-02 klasik Gece'de vurgu yazıları 1,8–2,9:1 | doğrulandı | 2. koşu UI-GRS-19, `5cfb08c` | `index.html:58` `.text-primary` |
| UI-GRS-08 klasik Portföy kartında tarih ve "Yolunda" okunmuyor | doğrulandı | 2. koşu UI-GRS-29, `5cfb08c` | |
| UI-GRS-09 klasik tahsiste kilitli plan değerleri okunmuyor / Gece'de kilit görünmüyor | doğrulandı | yeni | |
| UI-GRS-13 (aday) Gece'de "yalnız PY düzenleyebilir" bildirimi %84 saydam | aday | yeni | |
| UI-KRC-07 görev formunda süre ondalık kabul etmiyor ("1,5" → 1) | doğrulandı | 1. koşu UI-KRC-05, `7c98907` | |
| UI-KRC-08 çevrimdışı açılış yok; `sw.js` ve `manifest.json` derlemede yok | doğrulandı | 1. koşu UI-KRC-07, `81204cd` | |
| UI-KRC-12 (aday) haftalık rapor taslağı kenar çubuğuyla gezinince siliniyor | aday | 1. koşu UI-KRC-04, `81204cd` | kodda `beforeunload` ya da gezinme koruması yok |
| UI-KRC-13 (aday) klasik Portföy'de PY projesini onaysız devrediyor ve geri dönemiyor | aday | 1. koşu "sahiplik devri onayı" (2.2), `81204cd` | |

## Orta ve kozmetik bulgular (K3, K4), kök nedene göre

| Grup | Bulgular | Kasım |
|---|---|---|
| Kaydedilmemiş iş | UI-KRC-09 (yenileme), UI-KRC-14 (Esc, Geri tuşu) — UI-KRC-12 ve UI-AKS-16 ile tek düzeltme | 1. koşu UI-KRC-04, UI-KRC-09 (`81204cd`); 2. koşu UI-KRC-24 |
| Haftayı bitir / RC planı | UI-AKS-04 yanlış gerekçe, UI-AKS-05 Jira yokken çıkmaz, UI-KRC-15 yinelenen RC adları | yeni |
| Jira yokken | UI-AKS-06 "Jira'dan güncelle" yalnız hata söylüyor, öteki Jira düğmeleri açık | yeni |
| Rakamlar ekrandan ekrana | UI-AKS-08 "Kritik proje yok" ↔ "kritik durumda", UI-AKS-14 teklif projesi, UI-AKS-17 açık işler üç adla iki sayı | UI-AKS-08 ≈ 1. koşu UI-AKS-03 (`8c947fb`, müdür tarafı açık kalmıştı) |
| Geri bildirim | UI-AKS-11 = UI-ERS-06 görev eklenince iz yok, UI-AKS-07 görüşme sonrası boş sekme, UI-GRS-17 soluk "Kaydedilmedi" | 1. koşu UI-AKS-05, UI-ERS-09 (`8c90f9b`) |
| Konum | UI-AKS-12 yenileyince Portföy'e dönülüyor, UI-ERS-09 projeye geçince sayfa üste kaymıyor | UI-AKS-12 = 1. koşu UI-AKS-13 (`8c90f9b`) |
| Kenar çubuğu Projeler listesi | UI-AKS-09 = UI-GRS-05 = UI-ERS-10 | yeni |
| Ayarlar "Vazgeç" | UI-GRS-03 = UI-AKS-18 Gece/Gündüz geri alınmıyor | 2. koşu UI-GRS-28 (`1b96e96`) |
| Klavye ve menüler | UI-ERS-01 (K3) pencereye odak geçmiyor, UI-ERS-07 komut paleti, UI-ERS-08 proje sekmeleri, UI-ERS-11 (K4) telefon çekmecesi, UI-ERS-14 "İçeriğe atla" yok, UI-ERS-16 klasik tahsis kip seçici, UI-ERS-17 menüler Esc ile kapanmıyor, UI-ERS-18 görüşme formu | 1. koşu UI-ERS-06/07/08/10/14, 2. koşu UI-ERS-20/21/28 (`eeb79ae`, `955cb06`, `8d35de1`) |
| Renk ve kontrast | UI-ERS-12 risk matrisi renk körlüğü, UI-GRS-06 takvim lejantı ve matris, UI-GRS-07 Gün Batımı "Normal" turuncu, UI-ERS-19 "VERİLERİ SIFIRLA" 2,92:1, UI-GRS-11 (K4) koyu menüler | 1. koşu UI-ERS-05, UI-GRS-06, UI-GRS-09 (`955cb06`, `a7add43`, `434829a`) |
| Klasik ↔ modern | UI-AKS-10 klasik formda Termin yok, UI-GRS-04 klasiğe gömülü modern ekranlar, UI-GRS-14 açılışta klasik üst çubuk | 1. koşu UI-AKS-06, UI-GRS-07, UI-GRS-12 (`9a87299`, `1268d3e`, `ef9ecb6`) |
| Taşma ve katman | UI-KRC-10 Takvim, UI-KRC-11 tahsis seçicisi, UI-GRS-15 taşan takvimde zemin, UI-GRS-16 yarı saydam pencere, UI-GRS-18 (K4) telefonda saydam çubuklar, UI-GRS-10 Wrapped süsleri | benzer: 1. koşu UI-KRC-10, -12 (`a7add43`); ekranlar yeni |
| Yakınlaştırma | UI-ERS-13 yalnız yazı büyütme | 1. koşu UI-ERS-13 (`955cb06`) |
| Dil | UI-AKS-15 (K4) SPI, CPI, AA açıklanmıyor, UI-AKS-19 (K4) ham markdown, UI-GRS-12 (K4) Ayarlar'da gündüz parçaları | UI-AKS-15 = 1. koşu UI-AKS-14 (`ef9ecb6`) |
| Beklenti | UI-KRC-16 geçmiş tarih kabul ediliyor, "9840 gün gecikti" | yeni |

## Kasım düzeltmeleri ve main

`claude/zealous-tesla-hidbc9` dalında 39 commit main'de yok; aralarında iki koşunun bütün K1 ve K2 düzeltmeleri var. Dalın main ile ortak atası 13 Kasım (`d3c6feb`); main o günden bu yana 208 commit ilerledi. Deneme birleştirmesi 26 dosyada çakışıyor (`App.tsx`, `types.ts`, `utils/workspace.ts`, `utils/rbac.ts`, `components/SettingsModal.tsx`, `components/AllocationView.tsx`, modern bileşenlerin çoğu).

Bu koşu, o düzeltmelerin 37 bulgu için hâlâ gerekli olduğunu gösteriyor. Önerilen sıra:

1. **K1 veri düzeltmeleri önce:** `6ea3630`, `0da1439`, `81204cd`, `c20fefe`, `2540ccc`, `7c98907`. Hepsi depo, içe aktarma ve form katmanında; main'in yeni ekranlarından görece bağımsız.
2. Sonra erişilebilirlik ve tema (`eeb79ae`, `955cb06`, `1268d3e`, `5cfb08c`).
3. Bu koşunun yeni bulguları (Haftayı bitir, Jira'sız durum, rakam tutarsızlıkları) ayrı iş.

Bir sonraki koşu, birleştirmeden sonra yalnız bu 41 bulguyu yeniden sınamalı (ikinci koşudaki "regresyon" biçimi).

## Test ortamı notları

- **Pilot komut satırı main'de çalışmıyor.** `npm run build:pilot` derleniyor ama `dist-pilot/pilot.mjs` açılışta `@aws-sdk/client-s3` arıyor (`unzipper` üzerinden pakete giriyor) ve paket kurulu değil. Hazırlık için yalnız bu kapsayıcıda `node_modules/@aws-sdk/client-s3` boş taslağı kondu; kod değişmedi. Pilot rutinleri ve `npm run pilot` bu hâliyle kırık.
- **Ortak betikte iki hata düzeltildi** (çalışma dalında): Gece/Gündüz koşulu `settings.colorScheme`'e yazılıyordu, main `colorMode` okuyor (Deniz, Tur 1); `tikla()` radyo, anahtar ve onay kutusu rollerini bulmuyordu (Deniz, Tur 2). Tur 1'deki `gece` koşulları Tur 2'de yeniden koşuldu; sonuç değişmedi.
- Dış simge sunucuları (flaticon, gvt1) vekilde engelli; bulgu sayılmadı.

## Uzlaşma gerektirenler

- **UI-ERS-19** "VERİLERİ SIFIRLA" 2,92:1: ölçek 3:1'in altını K2 sayıyor, Ece tek kalın etiket olduğu için K3 önerdi. Raporda K3.
- **UI-AKS-16** tek ajanın K1 adayı; düzeltmeden önce ikinci bir üretim önerilir.

## Ajanların değerlendirmesi

- Tolga'nın veri yolu saldırıları bu koşuda da en ağır bulguları verdi; altısı Kasım'dakilerle aynı çıktı.
- Cem'in "rakamlar ekrandan ekrana tutmuyor" şeridi (UI-AKS-01, -08, -13, -14, -17) yeni ve öteki ajanların hiçbirinin görmediği bir alan; müdür ve PY için en görünür sorunlar burada.
- Deniz, ortak betiğin Gece/Gündüz hatasını yakaladı; bu yakalanmasa tema matrisinin yarısı geçersiz kalacaktı.
- Ece'nin zorlu renk ve klavye bulguları Cem'in gerçek iş denemesinde K3'e indi (UI-ERS-01); telefonda gerçek iş denemesi ise yeni bir K1 çıkardı (UI-AKS-16).
- Bir sonraki koşu için odak: Kasım düzeltmeleri main'e alınınca regresyon; telefon genişliğinde form ve editörler; Jira bağlıyken Haftayı bitir akışı.

## Kalıcı kopya

`docs/ui-testi/2026-12-09/`: bu rapor, `tablo.md`, ajanların Tur 1 dosyaları (`tur1/<ajan>/`) ve Tur 2 çıktıları (`tur2/<ajan>.md`). Seçilmiş kanıtlar `kanit/`:

| Dosya | Bulgu |
|---|---|
| `krc01-yerel-kayit-kapali.jpg` | UI-KRC-01: Yerel Kayıt kapatılıp yenilenince projeler yok |
| `krc03-iki-sekme.jpg` | UI-KRC-03: iki sekme |
| `krc04-excel-144-gorev.jpg` | UI-KRC-04: "72 görev içe aktarıldı", liste 144 |
| `krc06-bozuk-gorev-beyaz-ekran.jpg` | UI-KRC-06: beyaz ekran |
| `aks16-telefon-gonder-once.jpg`, `aks16-telefon-gonder-sonra.jpg` | UI-AKS-16: "Gönder"e dokununca Tahsis açılıyor |
| `aks01-portfoy-yolunda.jpg`, `aks01-yonetim-sorunlu.jpg` | UI-AKS-01: aynı projeler iki ekranda iki durumda |
| `grs01-klasik-ust-cubuk-1440.jpg` | UI-GRS-01: klasik üst çubuk 1440 px |
| `grs02-klasik-gece-tahsis.jpg` | UI-GRS-02: klasik Gece kontrastı |
| `ers03-doteranopi-takvim-ekip.jpg` | UI-ERS-03: döteranopide doluluk |

Tam ekran görüntüleri (yaklaşık 200 MB) ve betikler bulut kapsayıcısındaki `ui-testi/2026-12-09/` altında; kapsayıcı kapanınca silinir.

UI/UX iyileştirme değişiklik talepleri (Deniz, Cem, Ece): [`CR.md`](./CR.md).

## Karar: klasik arayüz atıl (10 Aralık)

Klasik arayüze yatırım yapılmayacak. Yalnız klasikte görülen 9 bulgu kapsam dışı: UI-ERS-15, UI-GRS-01, UI-GRS-02, UI-GRS-04, UI-GRS-07, UI-GRS-08, UI-GRS-09, UI-ERS-16, UI-AKS-10. UI-KRC-13 (klasik Portföy'de onaysız proje devri) veri bütünlüğü sorunu olduğu için kapsamda kalır. Kapsamdaki bulgu sayısı: 72 − 9 = 63 (K1 7, K2 14, K3 37, K4 5).

## Düzeltme durumu (10 Aralık)

Kasım'daki altı K1 düzeltmesi ve kurtarma ekranını tamamlayan `8a1a457` main'in güncel koduna uyarlanarak `claude/busy-albattani-sr8me4` dalına alındı. Her biri `cherry-pick -x` ile kaynağını taşır; main'e uyarlama notları commit iletilerinde.

| Bulgu | Düzeltme | Tarayıcıda doğrulama (düzeltilmiş derleme, pilot verisi) |
|---|---|---|
| UI-KRC-01 Yerel Kayıt kapatılınca projeler siliniyor | `2540ccc` | Kapatıp yenileyince 5 proje kaydı yerinde, ekranda NEHİR var; kalıcı uyarı ve "Kaydı aç". Bulut çalışma alanında main'in davranışı korundu (tarayıcı kopyası tutulmaz). |
| UI-KRC-02 bozuk `meta` | `6ea3630`, `2540ccc` | Bozuk ve eksik meta: kurtarma ekranı, iki açılışta da 5 proje kaydı korunuyor. Tek bozuk liste alanı (ör. tahsisler metin) artık uygulamayı açıyor, uyarı ve ham veri indirme. |
| UI-KRC-03 iki sekme | `0da1439`, `8a1a457` | İkinci sekme "PlanAsistan başka bir sekmede açık" gösteriyor; birinci sekmenin eklediği görev (72 → 73) ikinci sekmeden sonra da yerinde. |
| UI-KRC-04 Excel geri yüklemesi çiftliyor | `2540ccc` | Dışa aktarılan dosya geri yüklenince 72 → 72: "Yeni görev yok: dosyadaki 72 görev bu projede zaten var; değiştirilmedi." |
| UI-KRC-05 tahsiste "0,5" → 5 | `c20fefe` | "0,5" yazınca 0,5, "1,25" yapıştırınca 1,25 kaydedildi, yenilemeden sonra da; "99" geçersiz işaretlendi ve bırakınca 0,5'e döndü. |
| UI-KRC-06 bozuk görev beyaz ekran | `81204cd`, `2540ccc` | Bozuk görevli proje listesi açılıyor, çökme ve konsol hatası yok. |
| UI-KRC-12 / UI-AKS-16 haftalık rapor taslağı | `81204cd` | Yazılmış madde varken kenar çubuğuna basınca "kaydedilmemiş değişiklikler var" sorusu; vazgeçince taslak yerinde. Telefonda yerleşim (UI-AKS-16'nın ikinci yarısı) ayrıca ele alınacak. |

Kasım'ın kapsam düzeltmesi `8c947fb` (UI-AKS-02, UI-AKS-03) da uyarlandı: main yazma tarafını kendisi daha sıkı çözmüştü, okuma tarafı eklendi. Kayıtlı açık proje kapsam dışıysa açılmıyor, Yapılacaklar kapsamla sınırlı. Doğrulama: Burak'ın kenar çubuğunda yalnız PUSULA ve NEHİR; kayıtlı açık proje ATLAS iken ATLAS görevleri görünmüyor; müdür ekleme düğmesi görmüyor; Burak kendi projesine görev ekliyor.

Taşıma sırasında ek olarak: servis çalışanı yalnız uygulama dosyalarını önbelleğe alıyor (güncelleme denetimi önbelleği büyütmüyor, API yanıtı önbelleğe girmiyor); simge ve manifest dış siteden yüklenmiyor; yedekten ve ham veriden geri yüklemede bulut üyeliği dosyadan alınmıyor; main'de sonradan eklenen "Jira kalan süre" alanı da ondalık virgül kabul ediyor.

Sol üstteki "… çalışma alanı" yazısı Yönetici konsolu › Uygulama › Çalışma alanı adı'ndan girilir (bulutta yalnız yönetici değiştirir; Supabase'de `supabase/schema.sql` bir kez yeniden çalıştırılmalı). Kurum ve ekip adı depoya yazılmaz.

Doğrulama: `tsc` temiz, 210 dosyada 1653 birim testi, Supabase yetki testleri (yeni: PY çalışma alanı adını değiştiremez), dört derleme ve OCR dahil yayın taraması geçti.

### Yazma koruması ve K2 (10 Aralık, ikinci dal)

`claude/yazma-korumasi-k2-179688614510583` dalı (PR #112'nin üstünde):

| Konu | Düzeltme | Tarayıcıda doğrulama |
|---|---|---|
| Yazma koruması: görev formu | yeni (main'in merkezi korumasını tamamlar) | Müdür ATLAS'ta "Salt okunur" görüyor, "Yeni görev" ve panoda "+ Görev" yok; Burak NEHİR'de formu açıyor. |
| Yazma koruması: tahsis ve plan kilidi | yeni, `rbac` kuralları ve birim testleri | Kurallar birim testlerinde; arayüz akışları aşağıda. |
| UI-ERS-02 Ayarlar Esc, odak (ve Sheet'ler) | `eeb79ae` uyarlandı | Açılınca odak içeride, 40 Tab boyunca dışarı çıkmıyor; Esc kapatıyor, odak "Ayarlar"a dönüyor. 1023 px'te kapalı çekmece ilk 6 Tab'da yok. |
| UI-ERS-04, UI-ERS-05 zorlu renk | `eeb79ae` uyarlandı | CSS kuralları; elle sınanmadı. |
| UI-GRS-03 = UI-AKS-18 Vazgeç | `1b96e96`'nın amacı main'e göre yeniden yazıldı | Gece seçilince koyu, Vazgeç'te açık ve kayıtta Gündüz; Gece + Uygula kalıcı. |
| UI-ERS-19 "VERİLERİ SIFIRLA" | yeni | Koyu modda eşik altı metin 1 → 0. |
| UI-AKS-21 ret gerekçesi | `a97eb80` | Gerekçe ve reddeden kayıtta, tabloda ve Burak'ın Yapılacaklar'ında; gerekçesiz ret yapılmıyor. |
| UI-KRC-28 kilitli plana satır | `a97eb80` + veri katmanı | Onaydaki PUSULA "Yeni Satır" listesinde yok, NEHİR var. |
| UI-KRC-29 silinen projenin tahsisi | `a97eb80` | ATLAS silinince 9 satır ve kilit gidiyor; Geri Al proje, 9 satır ve kilidi getiriyor. |
| UI-AKS-22, UI-AKS-23 salt okunur | `ddbe7dd`'nin modern kısmı | Yukarıdaki müdür doğrulaması. |

`1268d3e` (tema ve kontrast) taşınmadı: main Gece/Gündüz'ü kendi yoluyla çözmüş; modern arayüzde Portföy, Yönetim, Tahsis, Takvim, Riskler ve Ayarlar koyu ve açık modda ölçüldü, kalan tek gerçek sorun UI-ERS-19'du. Klasik arayüz parçaları kararla kapsam dışı.

Doğrulama: `tsc` temiz, 210 dosyada 1661 birim testi, dört derleme ve OCR dahil yayın taraması geçti; K1 tarayıcı doğrulamaları yeniden 6/6.

### Sağlık ve sprint tarihleri (10 Aralık, üçüncü dal)

`claude/saglik-sprint-tarih-179689327327196` dalı (yazma koruması dalının üstünde):

| Konu | Düzeltme | Tarayıcıda doğrulama |
|---|---|---|
| UI-AKS-01 Portföy ↔ Yönetim sağlığı | Yönetim tablosundaki ayrım (Sağlık = hesaplanan skor, Haftalık durum = PY'nin elle verdiği) Portföy'e, kenar çubuğuna, proje başlığına ve özet cümlesine taşındı. "Dikkat isteyen" ölçütü tek işlevde (`needsAttention`). | Müdür: Portföy'de 4 "Sorunlu" rozeti (34, 36, 38, 26) ve "4 proje sorunlu"; Yönetim'de "4 sorunlu proje". Özet: "Portföy sağlığı %34 (4 sorunlu). Haftalık durum: 1 kritik, 1 riskli, 3 yolunda." Satırlarda ve PUSULA başlığında "Haftalık durum: Yolunda". |
| UI-AKS-13 pano ↔ zaman çizelgesi ↔ takvim | Pano kilometre taşları sprint takviminden (`buildSprintWindows`); takvimde "Bugün" kendi sütununda, test haftasındaysa sütunlardan önce. | PUSULA panosu: Sprint 13 "17 Kas – 7 Ara", Sprint 14 "14 Ara – 1 Oca" (önce "21 Ağu – 14 Eki"); zaman çizelgesiyle aynı. Takvim: "Bugün 10 Ara · Sprint 13 testi" sütunlardan önce, H1 (Sprint 14) sütununda "Bugün" yok. |

Not: Pano Sprint 13'ü "Gecikti" (geliştirme 7 Ara'da bitti, 8 açık kayıt) gösterirken zaman çizelgesi aynı sprinti test haftası nedeniyle "Şimdi" diye işaretliyor; ikisi de doğru ama farklı soruyu yanıtlıyor; eşitlenmesi istenirse ayrı bir karar gerekir.

### Bulunabilirlik ve sahiplik (10 Aralık, dördüncü dal)

`claude/devir-haftayi-bitir-179689894112731` dalı (main üstünde):

| Konu | Düzeltme | Tarayıcıda doğrulama |
|---|---|---|
| UI-AKS-03 "Haftayı bitir" bulunamıyor | "RC planı" sekmesi her zaman görünür; RC takvimi yoksa neden, önerilen adlar (proje takvimiyle aynı başlangıç) ve tek tık adlandırma. RC planı ve check-up ipuçları gerçek yolu söylüyor. Sprint işlemleri menüsü altta yer yoksa yukarı açılıyor, Esc kapatıyor. | Burak: Planlama'da "RC planı" var; öneri "Sprint 14 → RC1 · 14 Ara – 1 Oca", RC2, RC3; tek tıkla adlar kayda geçti, RC planı ve "Haftayı bitir" açıldı (eskiden 14+ tık). Müdür adlandıramıyor, nedeni yazıyor. Zaman çizelgesinde 15 sprint menüsünün hepsi, düğme pencerenin altındayken (y 826) yukarı açılıyor (684–816); Esc kapatıp odağı düğmeye döndürüyor. |
| UI-KRC-13 klasik Portföy'de onaysız devir | Onay main'de vardı (`4010061`, #112). Eksik olan geri alma eklendi; denetim kaydına yazılıyor. | Burak PUSULA'yı Elif'e devrederken "devretmek üzeresiniz" onayı; kabul edince kart gidiyor ve "Geri al" çıkıyor; geri alınca proje Burak'a ve portföye dönüyor; günlükte devir ve geri alma ayrı satır. |

PY'nin kendi projesini devredebilmesi (rol tasarımı) değiştirilmedi; onay ve geri alma ile güvenceye alındı.

### Doluluk ve bildirim (10 Aralık, beşinci dal)

`claude/doluluk-bildirim-17969051558795` dalı (main üstünde):

| Konu | Düzeltme | Tarayıcıda doğrulama |
|---|---|---|
| UI-ERS-03 Takvim › Ekip doluluk yalnız renkle | Kapasitesi aşılan hücrede ▲ ve 2 px kırmızı kenar (`.m-cell-over`); açıklamadaki "Aşırı" örneği aynı işareti taşıyor ve "Aşırı (kapasite aşıldı)" yazıyor. Hücrenin erişilebilir adı zaten "kapasite aşıldı" diyordu; işaret ekran okuyucudan gizli. | Müdür, Takvim › Ekip: 288 hücreden 37'si "kapasite aşıldı"; 37'sinin hepsinde ▲ ve 2 px kenar, başka hücrede ▲ yok; konsol temiz. Döteranopi süzgecinde Aşırı hücreler işaret ve kenarla Uygun'dan ayrılıyor. |
| UI-GRS-13 Gece'de uyarı bildirimi %84 saydam | Bildirim yeni `.m-notice-bad` sınıfıyla çiziliyor: kırmızı ton opak yüzeyin ve zeminin üstüne bindiriliyor; renk, kenar ve gölge aynı. Klasik ve modern aynı bildirimi kullanıyor. | Klasik (Gece ve Gündüz), Mert: Görevler › "Sil" onay sormadan "yalnız projenin PY'si düzenleyebilir" bildirimini gösteriyor; arkaya yeşil/mor desen konunca bildirimin pikselleri değişmiyor. Modern'de salt okunur kullanıcıya yazma düğmesi gösterilmediği için bildirim bu yoldan tetiklenemiyor; aynı işaretleme `.ui-modern` köküne konup gerçek CSS ile ölçüldü (Gece, varsayılan ve cam tema): opak. Eski sınıflarla (`m-tone-bad m-pop`) aynı ölçüm saydam çıkıyor, yani ölçüm farkı yakalıyor. |

Bu daldan sonra açık K2: UI-ERS-01 (görev ayrıntısı ve proje ayarları penceresinde odak içeri taşınmıyor; K3'e indirildi), UI-ERS-04 ve UI-ERS-05 (zorlu renk kipinde elle sınanmadı).

### Zorlu renk (10 Aralık, altıncı dal)

`claude/zorlu-renk-17969055` dalı (main üstünde). Ölçüm Chromium'un zorlu renk öykünmesiyle yapıldı (`forcedColors: 'active'`, açık ve koyu sistem); gerçek Windows yüksek karşıtlık temalarında elle denenmedi.

| Konu | Main'deki durum | Düzeltme | Doğrulama |
|---|---|---|---|
| UI-ERS-04 alanlarda odak görünmüyor | Açık kaldı: `.m-input:focus` odağı yalnız kenar rengi ve gölgeyle veriyordu, zorlu renkte ikisi de siliniyor. Görev formunda metin alanı 30/1348, seçim kutusu 11/1348 piksel (ZAYIF). | Zorlu renkte alan odağı ve beyaz tahta tuvali 2 px `Highlight` çerçeve alır. | Görev formu, açık ve koyu: metin 2710/1348, seçim 2691/1348 (GÖRÜNÜR). Aurora, Pro, Kil × açık/koyu: 6/6 görünür. |
| UI-ERS-05 grafik, çubuk, sınırlar kayboluyor | Büyük bölümü `eeb79ae` ile gelmişti: kartlar, grafik çizgileri, durum ve ilerleme çubukları, takvim ve tahsis ısı haritaları görünüyor. Kalan: dolgulu düğmeler ("Yeni görev", "Durum raporu", "Düzenle", "Araçlar") ve filtre hapları ("2026", "Tüm projeler") sınırsız düz yazıya dönüşüyordu. | Zorlu renkte `.m-btn-primary`, `.m-btn-gray` ve `.m-pill` 1 px `ButtonText` sınır alır, birincil düğme 2 px. Yazı düğmeleri tasarım gereği sınırsız kaldı. | Pano 4/4, Ekip ve tahsis 7/7 dolgulu düğme ve hap sınırlı (açık ve koyu); diğer üç temada 4/4. Zorlu renk kapalıyken sınır 0/4 ve alan odağı eskisi gibi gölgeyle: normal görünüş değişmedi. Konsol hatası yok. |

Bu daldan sonra K2'de yalnız UI-ERS-01 kalıyor (K3'e indirildi). Klasik arayüzdeki zorlu renk sorunları kapsam dışı (klasik atıl).

### Pencere odağı (10 Aralık, yedinci dal)

`claude/odak-pencere-17969060` dalı (main üstünde). Bulgudaki adımlarla klavyeyle ölçüldü (Burak, NEHİR, 1440×900). "D" pencere dışı, "İ" içi.

| Yol | Main | Dal |
|---|---|---|
| Görev kodu (NHR-17) › görev ayrıntısı | Düzelmişti (`useModalFocus`, #113): açılışta odak pencerede, 40 Tab'ın 40'ı içeride, Esc ve Tamam odağı NHR-17'ye döndürüyor | Aynı (bozulmadı) |
| Diğer › Ayarlar › proje ayarları | Açılış ve Tab doğru (40/40 içeride); **kapanınca odak `body`'ye düşüyordu**, çünkü açan menü satırı menüyle birlikte sayfadan kalkıyor | Kapanınca odak "Diğer" düğmesine dönüyor |
| Planlama › Takvime aktar › "İş gücü eksik" uyarısı | **Kancasızdı:** odak uyarının dışında (12 Tab'ın 12'si dışarıda), Esc kapatınca odak açık takvim penceresinin arkasındaki "Takvime aktar"a düşüyor, sonra takvimde 20 Tab'ın 20'si dışarıda | Uyarıda 12/12 içeride; Esc yalnız uyarıyı kapatıyor, odak takvim penceresine geçiyor, takvimde 20/20 içeride; takvim kapanınca odak "Takvime aktar"a dönüyor |

Kök neden ve düzeltme (`components/useModalFocus.ts`): Açan öğe bir menünün içindeyse menüyü açan düğme yedek dönüş yeri olarak tutulur. Pencere kapanınca altta açık bir kalıcı pencere varsa odak onun arkasına değil, ona döner. Kancayı kullanmayan üç kalıcı pencere kancaya bağlandı: takvim uyarısı, Wrapped "Bağlantıyla paylaş" ve "Video hazır". Wrapped pencereleri tarayıcıda açılmadı (kişisel çalışma alanı ve paylaşım ya da video dışa aktarma gerekiyor); yalnız kodla ve tür denetimiyle doğrulandı.

Kapsam dışı kalan, ayrı konu: proje sekmelerindeki Diğer menüsü Enter ile açılınca odak düğmede kalıyor. Satırlara Tab ile ulaşılıyor ("Ayarlar" 10. Tab), ama aşağı ok menüye girmiyor; menü klavye gezinmesi K3 menü bulgularıyla (UI-ERS-17) birlikte ele alınmalı.

Bu daldan sonra modern arayüzde açık K1 ya da K2 bulgu kalmadı; klasik arayüzdeki bulgular kapsam dışı (klasik atıl).

### Menü ve sekme klavyesi (10 Aralık, sekizinci dal)

`claude/menu-klavye-17969070` dalı (main üstünde). UI-ERS-17 ve UI-ERS-08 (K3).

Kök neden: her menü kendi `useState`'iyle açılıyor, tıklamayı yutan bir `fixed inset-0` örtüyle kapanıyordu; Esc, ok tuşu, açılışta odak ve odağı geri verme yoktu. Sekme şeritleri `role="tablist"` taşıyor ama ok tuşu yalnız radyo grubunda işleniyordu.

Düzeltme:
- **Menüler:** Ortak `useMenuKeys` kancası (`components/modern/useMenuKeys.ts`). 13 modern menüye bağlandı: proje Diğer, Ekip ve tahsis Araçlar, Liste İçe / dışa aktar, Yönetim Raporlar, Riskler Analizler, sprint işlemleri, görev işlemleri, kenar çubuğu Diğer araçlar, not, istek, haftalık rapor "Madde ekle", beyaz tahta. Örtüler kaldırıldı.
- **Sekmeler:** `useTablistKeys`, `SelectionStrip` (proje sekmeleri) ve altı sekme şeridine bağlandı: Ekip ve tahsis, RC planı, pano ayarları, proje şemaları, otomasyon kuralları, beyaz tahta çizim grupları. Proje sekmeleri `aria-controls` ile `m-project-panel` sekme paneline bağlı.
- **Görev işlemleri menüsü:** Konum gerçek yüksekliğe göre hesaplanıyor. Eskiden tahmin edilen 286 px'e göre aşağı açılıp pencerenin altına taşıyordu; "Düzenle" ve "Sil" fareyle erişilemiyordu.

Tarayıcıda (Burak NEHİR, Ahmet; 1440×900) yalnız klavye ve fare, main ile karşılaştırmalı:

| Kontrol | Main | Dal |
|---|---|---|
| Proje sekmelerinde Tab durağı | 10 | 1 (seçili sekme) |
| Sekmede → / ← / Home / End | Odak ve seçim kıpırdamıyor | Gezer ve seçer; "Diğer" yalnız odak alır |
| Sekme paneli | Yok | `tabpanel`, seçili sekmeye bağlı |
| Menü açılınca odak (Diğer, İçe / dışa aktar, Diğer araçlar, Sprint işlemleri, Araçlar) | Düğmede kalıyor | İlk öğede |
| ↓ / ↑ / Home / End | Etkisiz | Öğeler arasında dönüyor |
| Esc | Menü açık kalıyor (sprint menüsü hariç) | Kapanıyor, odak düğmede |
| Tab | Menünün içinden ya da arkasından devam ediyor | Menü kapanıyor, odak düğmeden sonrakine |
| Diğer › Hedefler seçilince odak | `body` | "Diğer" sekmesi |
| Araçlar açıkken "Gerçekleşen"e tek tık | Yalnız menü kapanıyor, seçim değişmiyor | Menü kapanıyor ve "Gerçekleşen" seçiliyor |
| Görev işlemleri menüsü (17 öğe) | Pencerenin altına taşıyor | 8–498 px, "Düzenle" fareyle seçiliyor |

Betikler: 41/41 (menü ve sekme), 17/17 (Raporlar, Analizler, görev işlemleri ve Ekip ve tahsis sekmeleri fare ve klavyeyle); main'de aynı ilk betikte 25 kontrol kaldı. Pencere odağı gerilemesi (önceki dal) yeniden geçti. Konsol hatası yok.

Tarayıcıda açılmayanlar: beyaz tahta menüleri (pilot veride pano yok), not ve istek menüleri, haftalık rapor "Madde ekle", ve RC planı, pano ayarları, proje şemaları, otomasyon kuralları, çizim grupları sekmeleri. Aynı kancaları kullanıyorlar; tür denetimiyle doğrulandı.
