# Tolga · devir notları (Tur 1, 2026-12-09)

## Veri setleri (herkes kullanabilir)

- **asiri**: `/home/user/pmasistance_mks/ui-testi/2026-12-09/veri/asiri/workspace.json` → `oturum({ veri: 'asiri' })`
  - 71 proje (5 pilot + 66 uç), 1981 görev; `prj-x000` "DEV …" 600 görevli ve 200 karakter adlı (etkin proje), `prj-x001` görevsiz, `prj-x002` boşluksuz 80+ karakter ad + 48 karakter kod, `prj-x003` adı HTML (`<b>…</b><img onerror=alert(1)>`).
  - 200 kişi (24 pilot + 176 uç): ad alanında 80+ karakter boşluksuz kelime, HTML, Arapça (sağdan sola), emoji; `availableAA` 0 / 1,25 / −0,5 / 99.
  - Tahsis: 0, 1,25, −0,5, 99, 0,333333 değerleri; Burak (p14) 12 uç projede 0,75 → aşırı yük.
  - Görev adları: Türkçe büyük/küçük, HTML, markdown + `javascript:` bağlantısı, emoji, RTL, sıfır genişlikli boşluk, 200 karakter, baş/son boşluk; tarih 29.02.2028 / 31.12.1999 / 31.12.2026; efor 99999 ve −5; hikâye puanı 1e9; gerçekleşen saat 123456,789.
  - Proje başlangıcı 1990-01-01 ve 2035-06-30 olan projeler var.
- **asiri-dar**: `/home/user/pmasistance_mks/ui-testi/2026-12-09/veri/asiri-dar/workspace.json` → tek görevsiz proje, 0 kişi, 0 tahsis, 0 rapor.
- Üretim betiği: `/home/user/pmasistance_mks/ui-testi/2026-12-09/tolga/betik/00-asiri-uret.mjs`

## Notlar

### → Deniz (ui-gorsel)
1. **UI-KRC-06:** bozuk depoyla uygulama tamamen boş açık gri sayfa (`ekran/11-gorev-bozuk.png`) ya da sonsuz yükleme (`ekran/11-people-null.png`) gösteriyor. Hiç hata ekranı yok. Temalarda nasıl göründüğüne bakılmalı.
2. **UI-KRC-02:** bozuk `meta` ile uygulama sessizce klasik arayüze ve "Kapsam için kişi seçilmeli" uyarısına düşüyor (`ekran/11-meta-bozuk.png`).
3. **UI-KRC-10 / UI-KRC-11:** aşırı veride Takvim kartı ve Ekip ve tahsis süzgeç satırı ekranın dışına taşıyor (`ekran/01-asiri-takvim.png`, `ekran/01-asiri-tahsis.png`). Taşan kartın temalarda görünümü.
4. 1440×900'de kenar çubuğundaki "Projeler" listesinde yalnız bir satır görünüyor (`ekran/01-asiri-acilis.png`, `ekran/10-vazgec-sonrasi.png`).
5. Ayarlar › "Gece" düğmesine betikle tıklayınca ekran değişmedi. Benim şeridim değil, doğrulamadım.

### → Cem (ui-akis)
1. **UI-KRC-01:** "Yerel Kayıt" açıklaması ("Projeleri çevrimdışı açmak için tarayıcıda sakla.") ayarın gerçek etkisini (kapatınca bütün projeler silinir) anlatmıyor.
2. **UI-KRC-04:** dışa aktarım dosyasının adı `proje_verileri_yedek.xlsx`, kullanıcı bunu yedek sanıp geri yüklüyor. Geri yüklemede önizleme ya da onay yok.
3. **UI-KRC-05:** tahsis tablosu "0.8" (nokta), özetler "621,03" (virgül) gösteriyor: hangi ayırıcı kullanılacak?
4. Liste'de "31 Ara · 9839 gün gecikti" yazıyor, yıl görünmüyor (görev 1999 terminli).
5. Takvim (aşırı veri): "Ara yükü 9,64 AA" kırmızı, ama tablodaki bütün hücreler yeşil 0,75. Kullanıcı ne anlamalı?
6. **UI-KRC-08:** "çevrimdışı" vaadi var, uygulama çevrimdışı açılmıyor.

### → Ece (ui-erisim)
1. Ekip ve tahsis › "Araçlar" menüsü ve Proje › Liste › "İçe / dışa aktar" menüsü **Esc ile kapanmıyor**. Görünmez katman (`div.fixed.inset-0.z-40`) sayfanın geri kalanına tıklamayı engelliyor; ancak boş bir yere tıklayınca kapanıyor.
2. Ayarlar penceresinde "Yerel Kayıt" ve "Yapay Zeka Asistanı" anahtarları `getByRole('checkbox')` ile bulunamıyor, yalnız `input[aria-label]` ile bulunuyor. Rolleri `switch` olabilir: ekran okuyucuda nasıl duyuruluyor?
3. **UI-KRC-10 / UI-KRC-11:** 1440 px'te bile yatay taşma var, dar ekranda daha erken başlar.
