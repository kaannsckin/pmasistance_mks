# Tolga · denenen saldırılar (Tur 1, 2026-12-09)

Biçim: betik · saldırı · sonuç · bulgu

| # | Betik | Saldırı | Sonuç | Bulgu |
|---|---|---|---|---|
| 1 | 00-asiri-uret | `asiri` (71 proje, 1981 görev, 200 kişi) ve `asiri-dar` veri setlerini üret | üretildi | — |
| 2 | 01-asiri-gezinti | Uç veride Portföy, Takvim, Wrapped, Ekip ve tahsis, Haftalık rapor: çökme, taşma, `alert` | Takvim ve tahsis taştı, gerisi dayandı | KRC-10, KRC-11 |
| 3 | 02-proje-kesif | 600 görevli proje ekranı ve Liste | dayandı (3 s, konsol temiz) | — |
| 4 | 03-gorev-formu-kesif | Görev formu alanları | keşif | — |
| 5 | 04-gorev-formu-hoyrat | Kaydet'e çift tık, üçlü tık, 4 kez Enter; boş ve boşluk ad; sayı alanlarına "1,5", "-3", "1e9", "250" | tıklamalar ve boş ad dayandı; sayılar bozuldu | KRC-07 |
| 6 | 05-ondalik-kesif | Türkçe tarayıcıda efor "1,5", "1.5", "0,25" | bozuldu (1, 1, 5) | KRC-07 |
| 7 | 06/07-tahsis-* | Tahsis düzenleme yolu; Araçlar menüsünde Esc | menü Esc ile kapanmıyor | kısa not (Ece) |
| 8 | 08-tahsis-ondalik | Tahsis tablosu: "0,5", "1,25", boş, "-1", "99", "0,333", "1.5"; yenileme (tr ve varsayılan tarayıcı) | bozuldu (99 kabul; varsayılanda 0,5 → 5) | KRC-05 |
| 9 | 09-ayarlar-kesif | Ayarlar alanları | keşif | — |
| 10 | 10-yerel-kayit | Gece + Vazgeç; Yerel Kayıt kapat → Uygula → yenile → aç → yenile | bozuldu (5 proje silindi) | KRC-01 |
| 11 | 23-yerel-kayit-asiri | Aynısı, aşırı veride | bozuldu (71 proje silindi) | KRC-01 |
| 12 | 11-bozuk-idb | `meta` bozuk / `meta` yok / proje kaydı eksik / allocations metin / tasks null / görev dizisinde `null` | meta: veri kaybı; null görev: beyaz ekran; allocations: sonsuz yükleme; tasks null: dayandı; eksik proje: sessiz | KRC-02, KRC-06 |
| 13 | 12-iki-sekme | İki sekmede aynı projeye ve farklı projelere görev ekle, ikisini de yenile | aynı proje bozuldu; farklı proje dayandı | KRC-03 |
| 14 | 13-cevrimdisi | Çevrimiçi aç → servis çalışanını bekle → çevrimdışı yenile; çevrimdışı yazma | bozuldu (çevrimdışı hiç açılmıyor; yazma denenemedi) | KRC-08 |
| 15 | 14/15-excel-* | Liste › Excel dışa aktar → Excel dosyasından geri yükle | bozuldu (72 → 144) | KRC-04 |
| 16 | 16/17/18-haftalik-* | Madde yaz → yenile; uygulama içi geri; Kaydet ve Gönder'e çift tık | yenileme bozuldu; geri, Kaydet ve Gönder dayandı | KRC-09 |
| 17 | 19-geri-al-ve-hizli | Proje sil → araya değişiklik → Geri al | denenemedi (silme yolu bulunamadı) | — |
| 18 | 20-hizli-gezinme | Uç veride 100 ms aralıkla 20 geçiş; 9 ekranda XSS taraması | dayandı | — |
| 19 | 21-tekrar-uretim | İkinci üretimler: iki sekme (PUSULA, tamamla + ekle), Excel (PUSULA), tahsis "0,5"; pilot ile aşırı veride taşma karşılaştırması | iki sekme, Excel ve taşma yeniden üretildi; tahsis ikinci üretimi yanlış hücre seçildiği için sonuçsuz; rapor yenileme betiği takıldı | KRC-03, KRC-04, KRC-10, KRC-11 |
| 20 | 22-kapasite-alani | Veri havuzu › Kullanılabilir AA: "0,5", "99", boş (tr ve varsayılan) | dayandı (aralık doğrulaması var) | kısa not |

Denenmedi (bütçe / yol): yavaş ağ, saat dilimi ve yıl sınırı, localStorage erişimini engelleme, işlem ortasında pencere boyutu değiştirme, açılır pencere üstüne açılır pencere, tarayıcı geri tuşu (`goBack`) ile form yarıda bırakma (4. betikte form doğrulaması takıldığı için çalışmadı), çevrimdışıyken yazma.
