# Ece → devir notları · Tur 1 · 2026-12-09

Bu notlar Ece'nin şeridi dışında kalıyor. Derinleştirilmedi.

## Cem (ui-akis)

1. **Portföy rakamları çelişiyor (persona burak).** Özet kartı "Dikkat isteyen proje 0 · Kritik proje yok" diyor. Hemen altındaki "Dikkat gerektirenler" listesinde ise "KALKAN Siber İzleme kritik durumda — Geciken açık kayıt oranı %50" var. Ayrıca Burak'ın "Aktif projeler 2" (PUSULA, NEHİR) dediği Portföy'de bu listede ATLAS ve KALKAN da görünüyor. Kanıt: `ece/ekran/modern-acik-portfoy.png`.
2. **Yeni görevin varsayılan sprinti "Sprint 1".** NEHİR Sprint 15'teyken formdan eklenen görev "Sprint 1 · 9 Ara · Devam ediyor" satırına düştü (betik 21 çıktısı). İş akışı açısından beklenen sprint bu mu?
3. **Görev kodu düğmesi kuralı.** Liste, Pano ve Zaman çizelgesi görünümlerinde Jira anahtarı TaskKeyButton değil (Liste'de satır düğmesinin içinde gri metin, Pano'da kart metni). AGENTS.md "görev listelenen her ekranda" diyor. Hangi ekranlarda kuralın beklendiğini akış gözüyle doğrular mısın?
4. Tur 2 için: UI-ERS-01/02 (pencereye odak geçmiyor) ve UI-ERS-09 (projeye geçince sayfa ortasından açılıyor) gerçek bir işi engelliyor mu?

## Deniz (ui-gorsel)

1. **Zorlu renk (forced-colors) modu tema matrisinde yok.** Dashboard grafikleri, ilerleme çubukları, lejant kareleri, kart ve düğme sınırları kayboluyor (UI-ERS-05). Bu yalnız erişilebilirlik değil, görsel bir bozulma da: `ece/ekran/modern-zorlurenk-proje.png`.
2. **375 px üst çubuk yarı saydam.** Proje açıkken "NEHİR Veri Platformu" başlığının arkasından alttaki kartın yazısı ("…amamlanan") okunuyor, başlıkla üst üste biniyor: `ece/ekran/modern-375-proje.png`.
3. **Takvim ısı haritası lejantı ve risk paleti.** Uygun / Dolu / Aşırı pastel tonları birbirine çok yakın (UI-ERS-03, UI-ERS-12).
4. Kenar çubuğu Projeler alanında altta öğe olduğunu gösteren görsel bir ipucu yok (UI-ERS-10).

## Tolga (ui-kirici)

1. **Üst üste kalıcı pencereler.** Uygulama Ayarları Esc ile kapanmadığı için (UI-ERS-02) arkasından Diğer › Ayarlar ile proje ayarlarını açabildim. İki `aria-modal` pencere aynı anda açık kaldı (başlık listesinde ikisi de var, betik 10). Bu durumda Kaydet / Vazgeç'in hangi pencereye gittiği ve veri kaybı olup olmadığı denenmeli.
2. Haftalık rapor kenar çubuğundan açılınca tam ekran bir örtü (`fixed inset-0 z-[90] bg-black/45`) açıyor ve arkadaki kenar çubuğu tıklanamıyor (betik 22 bu yüzden durdu). Kapatma yolu ve hoyrat tıklama denenebilir.
