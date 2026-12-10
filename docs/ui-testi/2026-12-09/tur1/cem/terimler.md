# Cem · terim sözlüğü ve tutarsızlıklar · 2026-12-09

Kaynak: ekranlarda görünen düğme, sekme, başlık ve etiket adları (`getByRole` adları ve görünür metin), pilot verisi, 1440×900.

## Eş anlamlı / çakışan çiftler

| Kavram | Modern | Klasik | Başka ekran | Not |
|---|---|---|---|---|
| Ekip/tahsis ekranı | "Ekip ve tahsis" (kenar çubuğu, başlık), içinde sekme "Tahsis" | "Tahsis" | | Sekme adı ile sayfa adı farklı düzeyde aynı sözcük |
| Görevin sahibi | form "Sorumlu", Liste sütunu "Atanan" | "Atanan Kişi (havuzdan)", filtre "Kaynak Adı" | | Üç ad |
| Bitiş tarihi | form "Termin", Liste sütunu "Bitiş" | yok (formda alan yok) | Takvim "Terminler" | |
| Öncelik değerleri | Engelleyici / Yüksek / Orta / Düşük | Medium / High / Low, kartta "MEDİUM / HİGH" | | Klasikte İngilizce, büyük İ ile |
| Süreçteki iş | Pano lejantı "Süreçte", liste "Geliştirmede", form "Durum: Yapılacak" + açıklamada "Bekleyen / Yapılacak / Süreçte / Tamamlandı" | kart açılır listesi "Süreçte" | | Aynı sayı iki adla yan yana |
| Sprint | "Sprint 14", "Havuz" | kartta "v14", filtre "Tüm Sprintler" | Sürüm "PSL v1.14"; Proje takvimi "H1 · Sprint 14" | "v" hem sprint hem sürüm; "H" hafta ama sprint 3 hafta |
| Sağlık durumu | Portföy: Yolunda / Riskli / Kritik | Yolunda / Riskli / Kritik | Yönetim: Sağlıklı / İzlemede / Sorunlu (+ skor) | İki ayrı ölçek, aynı projeye farklı sonuç (UI-AKS-01) |
| Proje durumu | Portföy süzgeci: Devam eden / Beklemede / Tamamlanan (teklif → Beklemede) | Devam Eden / Teklif Aşaması / Beklemede / Tamamlandı | Yönetim: "teklif", "beklemede", "bitti" | UI-AKS-14 |
| Kayıt / görev | "İlerleme (kayıt)", "Geciken kayıt", "açık kaydın tahmini yok" | "Görev" | Liste, Yeni görev | Panoda "kayıt", her yerde "görev" |
| Jira'dan alma | "Jira'dan güncelle", "Jira'dan geçmiş", "Jira'dan çek (PSL)", "Jira'dan yenile" (Wrapped), "Jira'dan yeniden oku" (Haftayı bitir) | "Jira'dan Aktar" | Ayarlar: "eşitleme" | Beş fiil |
| Takvim | kenar çubuğu "Takvim" (kişisel/ekip yük tablosu), Planlama "Takvime aktar" → "Proje takvimi" penceresi, içinde "Takvim (.ics)" | "Takvim" | | "aktar" dışa aktarma çağrıştırıyor ama pencere açıyor |
| Ayarlar | kenar çubuğu "Ayarlar" (uygulama), proje › Diğer › "Ayarlar (Jira, sürüm, bileşen)" → başlık "Proje ayarları" | "Ayarlar" | ipucu metinleri "Proje ayarları › sprint adları" (öyle bir alan yok) | UI-AKS-03 |
| Görüşme | "Görüşmeler" (kenar), başlık "Müşteri görüşmeleri", form "Yeni müşteri görüşmesi" | "Görüşmeler" | Haftalık rapor "Bu hafta yapılan görüşmeler" | Tutarlı |
| Beklenti | "Beklentiler", başlık "Yönetimden beklentiler", düğme "Yönetime ilet" | "Beklentiler" | | "Beklenti" tek başına müşteri beklentisi sanılabilir |

## Karışık dil (Türkçe/İngilizce)
- Proje sekmeleri: **Dashboard**, **Whiteboard** (yanında Genel bakış, Pano, Liste).
- Wrapped (ürün adı, kabul edilebilir), Milestone (RC), PoC, Worklog, Epic'ler, Excel/CSV.
- Klasik öncelik: Medium/High/Low.
- Yönetim: "Raporlar", "Ayrıntılı analiz" Türkçe; kartlarda SPI, CPI.

## Açıklanmamış kısaltmalar
| Kısaltma | Nerede | Açıklama var mı |
|---|---|---|
| SPI, CPI | Yönetim kartı, Dikkat isteyen projeler | Hayır |
| AA (adam/ay) | Yönetim özet cümlesi, Takvim ("0,64 AA") | Ekip ve tahsis başlığında "Adam/ay planı" yazıyor; Yönetim'de yok |
| RC | Planlama › RC planı, Proje takvimi "Milestone (RC)" | Hayır |
| İG | Görüşme formu "Projeye bağlı değil (bölüm / İG)", haftalık rapor madde türü "(İG / müşteri)" | Hayır |
| PYB | Haftalık rapor akışı "PYB desteğe gönder" | Hayır (rehberde "PYB destek" geçiyor, açılımı yok) |
| BS / PY | yok (rozetlerde tam ad yazıyor) | — |
| U310, U320… | Birim kodları her yerde | Yönetim'de birim adlarıyla eşleşiyor ("Yazılım Geliştirme"), başka ekranda kod |

## Yazım
- "Örnek Ürün'da" → "Örnek Ürün'de" (haftalık rapor rehberi).
- Ondalık ayraç: Yönetim özet cümlesi "176.8 AA" (nokta), kartlar "0,73" (virgül).
- Büyük harf: klasik "MEDİUM", "HİGH" (CSS uppercase + Türkçe yerel ayar).
