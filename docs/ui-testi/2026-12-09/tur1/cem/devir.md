# Cem · devir notları · 2026-12-09

## Tolga (ui-kirici)
1. **Görevi ekle iki kez** (UI-AKS-11): kayıt sonrası bildirim olmadığı için kullanıcı tekrar basabilir; iki görev mi oluşuyor?
2. **Sprint 1 varsayılanı** (UI-AKS-02): bu görev RC planında "geçmiş sprintte kalan", plan simülasyonu ve Proje takvimi "Takvim dışı / gecikmiş" sayılarını nasıl etkiliyor?
3. **Sprint yeniden adlandırma** (UI-AKS-03/-04): Zaman çizelgesi › Planı düzenle › Yeniden adlandır'da adı boşaltıp alanı terk etme (onBlur boş adı kaydediyor olabilir), RC sırasını ters verme (RC2, RC1), aynı adı iki sprinte verme.
4. **Görüşme** (UI-AKS-07): "Onaya gönder"e iki kez basma; geçmiş tarihli görüşmeyi gönderip sonra "Düzenle" ile ileri tarihe alma; onay bekleyen görüşmeyi iptal etme.
5. **Rol**: PY Portföy › Dikkat gerektirenler'den başka PY'nin projesine girebiliyor (UI-AKS-08); salt okunur görünüyor ama Riskler, Ekip, Diğer sekmelerinde düzenleme yapabiliyor mu? Klasik portföy kartında PY "Proje Yön." listesiyle yöneticiyi değiştirebiliyor ve "Projeyi sil" çöp kutusu görünüyor (kısa not 12).
6. **Jira düğmeleri** (UI-AKS-06): "Jira'dan geçmiş" ve "Jira'ya gönder" bağlantı yokken açık; basınca ne oluyor, art arda basınca?

## Deniz (ui-gorsel)
1. **Kenar çubuğu projeler** (UI-AKS-09): Burak'ta NEHİR satırının yeri boş görünüyor (y=679, kaydırma alanı içinde); bir solma/örtü öğeyi gizliyor mu? Gece modunda da bak.
2. **Jira'dan güncelle hatası** (UI-AKS-06): kırmızı satır çıkınca "Jira'ya gönder" alt satıra, "Jira'dan geçmiş" sağa kayıyor (`ekran/modern-burak-jira-02-guncelle-sonra.png`).
3. **Klasik görev penceresi** (UI-AKS-10): başlıksız, üst kenarı sabit çubuğun altında (`ekran/klasik-burak-gorev-03-form.png`).
4. Klasik üst çubuk 1440 genişlikte sağda kesik ("Proje Yöneti…") (`ekran/klasik-burak-giris-01.png`).
5. Modern haftalık rapor tam sayfa görüntüsünde zemin 900 px'de bitiyor, alt şerit içeriğin üstüne biniyor (`ekran/modern-burak-haftalik-02b-rapor-tam.png`); gerçek kaydırmada doğrulanmalı.
6. Proje takvimi açılınca üst üste iki pencere (`ekran/modern-burak-takvim-04-takvime-aktar.png`).

## Ece (ui-erisim)
1. **Diğer menüsü Escape ile kapanmıyor** (proje başlığı › Diğer): Escape sonrası 10 menü öğesi açık kaldı; arka plandaki örtü tıklamayı yutuyor.
2. **Sprint işlemleri menüsü ekran dışına açılıyor** (Zaman çizelgesi › Planı düzenle › "Sprint N işlemleri"): "Yeniden adlandır" y=910 (pencere 900). Klavyeyle ulaşılıyor mu, %200'de ne oluyor?
3. **Kenar çubuğu proje listesi** (UI-AKS-09) dar ekranda ve %200'de.
4. Planlama'daki "Jira ayarları" kısayolu yalnız simge; adı yalnız ipucunda (ekran okuyucu adı var mı, görünür etiket yok).
5. Görüşme formunda zorunlu alanlar işaretsiz, "Onaya gönder" pasif ama nedeni yalnız altta küçük yazıda (kısa not 11): ekran okuyucu bunu söylüyor mu?
