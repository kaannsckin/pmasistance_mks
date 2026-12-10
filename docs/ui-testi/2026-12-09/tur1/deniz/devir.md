# Deniz → devir notları · Tur 1 · 2026-12-09

Toplam 15 not: koordinatör ve üç ajana ortak 1, Tolga 4, Ece 4, Cem 6.

## Koordinatör + Cem, Tolga, Ece (önce bunu okuyun)

**D-00 · Ortak betikte Gece/Gündüz koşulu uygulamaya ulaşmıyor.** `scripts/ui-test/ortak.mjs:239`, `oturum({ gece })` ve `oturum({ gorunum })` değerini `settings.colorScheme` alanına yazıyor. Uygulama `settings.colorMode` alanını okuyor (`utils/theme.ts:38`, `types.ts:1405`), bilinmeyen alanda `'system'`e düşüyor. Sonuç: `gece: true` verilse de ekran **işletim sisteminin tercihini** izliyor. Sistem açıkken "Gece" koşulu aslında Gündüz, sistem koyuyken "Gündüz" koşulu aslında Gece. Kanıt: `deniz/betik/sonuc/01-portfoy-8.json` (8 koşulda `htmlSinif` yalnız sisteme göre değişiyor), `deniz/ekran/modern-acik-gece-classic-portfoy.png` (açık ekran). Geçici çözüm: `oturum({ ..., ayarlar: { colorMode: 'dark' | 'light' | 'system' } })`. Bu turda `gece`/`gorunum` ile alınmış her bulguyu bu gözle yeniden okuyun. Ayrıca pilot verisinde `settings.isDarkMode: true` var, ama uygulama bu eski alanı artık okumuyor (bilerek, `utils/theme.ts:34-37`). Yani pilot verisi varsayılan olarak Sistem'de açılıyor.

## Tolga (ui-kirici)

- **T-1 · Klasik üst çubuk taşması (UI-GRS-01).** 1280 ve 1440 genişlikte belge 1624 / 1704 px, sayfa yatay kayıyor. Ayarlar açılıp kapanınca sayfa 264 px kayık kalıyor. Öteki genişlikler (1366, 1536), uzun persona adı ve çok bildirim rozetiyle daha da kötüleşiyor mu? Kanıt: `ekran/classic-acik-sistem-classic-ust-cubuk-1440.png`, `ekran/classic-acik-gece-x-sonra.png`.
- **T-2 · Yüzen Asistan düğmesi (klasik)** Tahsis tablosunun sağ alt köşesinde "Yıllık" değerlerinin ve çöp kutusu simgelerinin üstüne biniyor (`ekran/classic-acik-gece-purple-tahsis.png`, sağ alt). Son satırdaki silme düğmesine tıklanabiliyor mu?
- **T-3 · Kenar çubuğu Projeler listesi (UI-GRS-05).** `aşırı` veride (çok proje, uzun ad) liste ne oluyor? 800 px yükseklikte bölüm tamamen gizli.
- **T-4 · Wrapped kahraman kartı (UI-GRS-10).** Uzun kişi adı, 5+ haneli saat ve dar ekranda süs şekilleri metinle daha çok çakışıyor mu? Ayrıca Haftalık rapor yazma ekranında yapışkan alt çubuk sağ sütunun içeriğini kesiyor (`ekran/modern-acik-gece-bubble-haftalik-yaz.png`, sağ alt).

## Ece (ui-erisim)

- **E-1 · Araçlar menüsü Esc ile kapanmıyor.** Ekip ve tahsis › Araçlar açıkken Esc'e basınca menü açık kalıyor, görünmez `fixed inset-0 z-40` katman sayfadaki her tıklamayı yutuyor (betik: `betik/durumlar.mjs`, ilk koşum 30 sn zaman aşımı). Klavye kullanıcısı menüden nasıl çıkıyor?
- **E-2 · Kenar çubuğu Projeler bölümü (UI-GRS-05).** 1280×800'de görünmüyor. %200 yakınlaştırmada ve klavyeyle bu bölüme ulaşılıyor mu, odak kaydırma kabını kaydırıyor mu?
- **E-3 · Renk körlüğü.** Takvim lejantı ve risk matrisi bölgeleri (UI-GRS-06), Beklentiler önceliği (UI-GRS-07, Gün Batımı'nda Normal ile Önemli aynı turuncu), klasik Gece'de seçili segment (UI-GRS-02: "Plan" 1,8–2,0:1). Süzgeçte ayırt ediliyor mu?
- **E-4 · Kontrast (yer tutucu ve tehlikeli eylem).** Jira sekmesinde yer tutucular ≈ 2,5:1. "VERİLERİ SIFIRLA" Gece'de 2,9–3,0:1. Kilitli tahsis hücreleri (UI-GRS-09) ekran okuyucuda değeriyle okunuyor mu?

## Cem (ui-akis)

- **C-1 · Ayarlar'da "Vazgeç" (UI-GRS-03).** Görünüm (Gündüz/Gece) hemen kaydediliyor, Vazgeç geri almıyor. Renk teması ise geri alınıyor. Kullanıcı hangi seçimin "Değişiklikleri Uygula"yı beklediğini anlıyor mu?
- **C-2 · Ad çakışması.** Ayarlar'da görünüm "Gece" ile klasik renk teması "Gece Moru" yan yana. Kullanıcı (ve erişilebilir adla arayan araçlar) karıştırıyor mu?
- **C-3 · Durum dili tutarsız.** Proje PUSULA başlığında "Yolunda" rozeti var, aynı ekranda Genel bakış "Proje sağlığı 36 · Sorunlu · Takvim gerisinde (SPI 0,7)" ve Dashboard "Geciken kayıt 20 · açıkların %100'ü" diyor (`ekran/modern-acik-gece-bubble-genel-bakis.png`). Portföy'de "Dikkat isteyen proje 0 · Kritik proje yok" yazarken listede "KALKAN Siber İzleme kritik durumda" maddesi var (`ekran/modern-acik-gece-bubble-portfoy.png`).
- **C-4 · Rol görünürlüğü.** PY Burak'ın Portföy'ü "Aktif projeler 2" diyor, ama "Dikkat gerektirenler" listesinde ATLAS ve KALKAN (başkasının projeleri) de var. Klasik Tahsis'te ATLAS (PY Elif) kilitli satırları görünüyor. Bilerek mi?
- **C-5 · Terim.** Dashboard › Durum dağılımı lejantında "Süreçte 7", altındaki listede aynı kova "Geliştirmede 7". Haftalık rapor › Kaynaklar'da ham markdown görünüyor: "\*\*Haftalık koordinasyon — NEHİR Veri Platformu\*\*" (`ekran/modern-acik-gece-bubble-haftalik-yaz.png`).
- **C-6 · Kapsam etiketi.** Takvim (Takvimim) "Geciken 0 · Geciken görev yok" diyor, Portföy "Geciken görevler 43". Fark kişisel ↔ portföy kapsamından geliyor olabilir, ama kartta hangi kapsamın sayıldığı yazmıyor.
