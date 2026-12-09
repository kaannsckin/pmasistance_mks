# Cem · işler, sesli düşünme günlüğü ve ölçümler · 2026-12-09

Ölçüm notu: tık sayıları insan gözüyle yapılması gereken tıklamalardır (betik ayrıca bekleme yaptı). Süre, betiğin ilk tıktan son ölçüme kadar geçen süresidir; insan süresi tahmini parantez içinde.
Kısaltma: Y = yanlış tık, G = geri dönüş.

## Burak (PY)

### 1. Görev ekleme

| | Modern | Klasik |
|---|---|---|
| Yol | Kenar çubuğu PUSULA → "Yeni görev" → ad + Termin → "Görevi ekle" | Portföy kartı "Aç" → Görevler → "Yeni Görev" → ad → "Kaydet" |
| Tık | 3 (+2 alan); doğrulamak için +2 (Liste, kaydırma) | 4 (+1 alan); liste kendiliğinden güncellendi |
| Y / G | 0 / 1 (Liste'ye gidip bakmak) | 0 / 0 |
| Süre | 5,4 sn betik (≈1 dk) | 5,7 sn betik (≈1 dk) |
| Sonuç | tamamlandı, zorlandı (UI-AKS-02, -11) | zorlandı: termin girilemedi (UI-AKS-10) |

Günlük (modern):
- Ne arıyorum: proje içinde "ekle". → Ne buldum: sağ üstte mavi "Yeni görev", 5 saniyede bulundu. → Beklentimle aynı: evet.
- Ne arıyorum: zorunlu alanlar. → 21 alanlık uzun form, üstte yalnız "Görev adı" belirgin. Sprint "Sprint 1" hazır gelmiş. → Beklentim: bugünkü sprint. Hayır.
- Ne arıyorum: kaydedildi mi? → Pencere kapandı, hiçbir ileti yok; pano yüzdesi değişti. → Hayır, görmek istiyorum. Liste'de en alta kaydırıp buldum: "Sprint 1 · 18 Ara".
- Yeniledim → Portföy'e döndüm (UI-AKS-12).

Günlük (klasik):
- Ne arıyorum: görevler. → Önce proje seçmem gerekiyor ("Proje seç" ya da kartta "Aç"). İkinci satırda "Görevler". → Evet.
- Form: başlıksız, üstü çubuğun altında; "Termin" yok, "Medium" İngilizce. → Hayır.
- Kayıt sonrası: "Görev Listesi (70)" sayacı arttı, kart en sonda "v1" ile. Bildirim yok ama sayaç bir ipucu.

### 2. Haftalık rapor yaz ve gönder

| | Modern | Klasik |
|---|---|---|
| Yol | Haftalık rapor → (rehber kapat) → PUSULA satırı → Madde ekle → tür → metin → Plan ekle → metin → puan 7 → Kaydet → Bölüm sorumlusuna gönder | aynı ekran (üst gezinmede "Haftalık Rapor") |
| Tık | 8 (+2 metin) | 8 (+2 metin) |
| Y / G | 0 / 0 | 0 / 0 |
| Süre | 7,9 sn betik (≈4 dk yazmayla) | ≈ aynı |
| Sonuç | tamamlandı | tamamlandı |

Günlük:
- Ne arıyorum: raporu nereye yazacağım. → İlk girişte 7 adımlı rehber açıldı; "Rehberi kapat". Altında iki proje satırı "Yazılmadı". → Evet, açık.
- Gönder düğmesi başta gri; alt şerit "Göndermeden önce: 1 format hatası düzeltilmeli · Proje sağlığı puanı verilmedi" diyor. → İyi, ne yapacağımı söylüyor.
- Kaydet → "Kaydedildi." (role=status). Gönder → listeye döndüm, yeşil "Bölüm sorumlusuna gönderildi.", satırda "Bölüm sorumlusunda". → Tam beklediğim.

### 3. Görüşme kaydı (modern)
- Tık: 4 (+7 alan); kayıt görünmeyince Geçmiş + satır = +2; G 2. Süre ≈ 3 dk. Sonuç: zorlandı (UI-AKS-07).
- Ne arıyorum: dünkü toplantıyı kaydetmek. → "Görüşmeler" var, "Yeni görüşme" belirgin. Form "planlama" diliyle yazılmış ("onaya düşer"). → Kısmen.
- "Onaya gönder" gri; neden? Altta küçük "Zorunlu: konu, müşteri, zaman, gündem, katılımcılarımız." → Alanlar işaretli değil.
- Gönderince boş "Yaklaşan" sekmesi. → Kaydedildi mi? Sayılara bakıp Geçmiş'e geçtim; "Onay bekliyor". Karar yazacak yer yok.

### 4. Beklenti açmak (modern)
- Tık: 4 (Beklentiler → Yeni beklenti → Satın alma → Yönetime ilet) + 4 alan. Y 0, G 0. Süre ≈ 2 dk. Sonuç: tamamlandı.
- Ne arıyorum: yönetimden onay istemek. → "Beklentiler" adı ilk bakışta "müşteri beklentisi" çağrıştırdı; sayfa başlığı "Yönetimden beklentiler" ile netleşti.
- İlettikten sonra bildirim yok ama yeni kayıt listenin başında "bugün açıldı · Termin 16 Ara · Yanıt bekliyor". → Yeterli. Ahmet'in Portföy sayacı 7 → 8 oldu.

### 5. Proje takviminde haftayı bitirmek (modern)
- Tık: 9 tıkta bulunamadı (Takvim, Diğer, Planlama, Zaman çizelgesi, Takvime aktar, Tamam, H1 hafta özeti, Milestone (RC), Planı düzenle). Sonuç: yapılamadı (UI-AKS-03).
- Kodla bulunan yol: Zaman çizelgesi → Planı düzenle → "Sprint N işlemleri" (×3) → Yeniden adlandır (menü ekran dışında) → RCn yaz → Planlama → rehber kapat → RC planı → Haftayı bitir · RC1 → pencere: Jira okunamadı, "Raporu çıkar" pasif (UI-AKS-04, -05). ≥14 tık.
- Günlük: "Proje takvimi" adında bir pencere buldum ("Takvime aktar" düğmesinin arkasında), başlıkta "her cuma sürüm" ve "Milestone (RC)" var; "bitir" kelimesi hiçbir yerde yok. Beklentim: takvim penceresinde hafta sonu düğmesi. Hayır.

### 6. Ayarlar › Jira sekmesini bulmak (modern)
- Tık: 3 (proje › Diğer → "Ayarlar (Jira, sürüm, bileşen)" → Jira). Y 0. Ayrıca Planlama'da "Jira'dan güncelle"nin yanında simge düğme "Jira ayarları" kısayolu var (yalnız simge, adı ipucunda). Sonuç: tamamlandı.
- Sekmede: Jira projesi PSL, alanlara göre filtreler (Planlama ve eşitleme, Testler, Kayıt geçmişi, RC planı · haftayı bitir). En üstte "Jira bağlantısı sunucuda yapılandırılmadı (JIRA_BASE_URL ve JIRA_TOKEN)".

### 7. "Jira'dan güncelle" ne yapıyor (modern)
- Tık: 3 (Planlama → rehber kapat → Jira'dan güncelle). Sonuç: zorlandı (UI-AKS-06).
- Ne arıyorum: neyi günceller? → İpucu: "Proje ayarları › Jira'daki kaynak ve alan yönleriyle eşitler". Anlamadım.
- Bastım → kırmızı "Güncellenemedi: Jira bağlantısı bu sunucuda yapılandırılmamış." Düğmeler kaydı. Ne yapmalıyım? Yazmıyor.

### 8. Wrapped (modern)
- Tık: 1. Sonuç: açıldı, boş. "2026 için görebileceğiniz çalışma kaydı yok" + "Örnek veriyle önizle". Kısa not 10.

## Selin (Bölüm sorumlusu)

### 9. Doluluk okuma
- Tık: 1 (Ekip ve tahsis). Süre ≈ 30 sn. Sonuç: tamamlandı.
- 5 saniye testi: "Kim hangi ay ne kadar dolu, kırmızılar aşırı" → doğru. "Kapasite aşımı 9 kişi" kartı ve kırmızı hücreler açık.
- Ama varsayılan "Tüm birimler": kendi bölümümü süzmek için +1 tık. "Atıl 2" kartında müdür ve ben varız (kısa not 1).

### 10. Rapor onayı
- Tık: 3 (Haftalık rapor → PUSULA satırı → "Onayla, PYB desteğe gönder"). Y 0. Sonuç: tamamlandı.
- Ekran "Onay bekleyen 1" ile açıldı; onaylayınca "Onaylandı, PYB desteğe gönderildi." ve "Onay bekleyen rapor yok". İade et düğmesi de yanında. Beklentimle aynı.

## Ahmet (Müdür)

### 11. Portföy sağlığı
- Tık: 0 (Portföy açılışta) + 1 (Yönetim). Sonuç: zorlandı (UI-AKS-01, -14, -15).
- 5 saniye testi (Portföy): "4 aktif proje, 2'si dikkat istiyor, KALKAN kritik". Yönetim'e geçince "4 sorunlu, portföy sağlığı 34". → İki ekran farklı söylüyor.

### 12. Notları ve müşteri isteklerini görmemek
- Proje › Diğer menüsü (Ahmet): Hedefler, Epic'ler, Asistan (tam ekran). Burak'ta ek olarak Müşteri istekleri, Günlük, Testler, Kural setleri, Haftalık check-up, Rapor otomasyonu, Ayarlar. → Doğrulandı.
- Görüşmeler ve Beklentiler Ahmet'e açık; ikisi de onun onayına gelen işler, doğru.

## Klasik ↔ modern özet
- Görev ekleme: modern 3 tık, klasik 4 tık; klasikte Termin kayıp, öncelik İngilizce.
- Haftalık rapor: iki arayüzde aynı ekran (bileşen ortak), adım sayısı aynı.
- Yenileme: iki arayüz de Portföy'e dönüyor.
