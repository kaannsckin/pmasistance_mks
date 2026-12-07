# GİB Aralık planı — PM Asistanı aktarım paketi (01.12.2026)

## İçerik
| Dosya | Supabase'de karşılığı | Satır |
|---|---|---|
| tasks.csv | görevler (Jira işleri, RC, tarih, efor, durum, kapsam bayrakları) | 202 |
| resources.csv | kaynaklar (kişi, takım, rol, haftalık kapasite, hafta bazlı müsaitlik) | 20 |
| workload.csv | kişi × hafta yükü (geliştirme, test, aktivite, faz grupları) | 178 |
| tests.csv | Destek test atamaları (test haftası, test edilen RC, test sorumlusu) | 157 |
| activities.csv | kapasite tamamlama aktiviteleri (koordinasyon, PR kontrolü, bug fix) | 20 |
| rc_calendar.csv | RC takvimi (geliştirme, Cuma–Pazar yayın, Pazartesi test) | 7 |
| poc_items.csv | 238 PoC test kalemi (ağırlık, PoC sonucu, bağlı Jira) | 238 |
| rules.json | PoC skoru kuralları, hedef %87,2, faz dağılımları | – |
| sablon_GIB-Aralik-plani.xlsx | Uygulamanın üreteceği Excel çıktısının şablonu | – |
| generator_*.py | Şablonu üreten mevcut mantık (referans uygulama) | – |

Tarihler ISO (YYYY-MM-DD), efor gün cinsinden. Dosyalar UTF-8 (BOM'lu); doğrudan Supabase tablo içe aktarımına uygundur.

## Excel çıktısı şablonu (uygulama bu yapıyı üretmeli)
Sayfa sırası: Özet · İlerleme · Kapsam · Plan · Haftalık takvim · Test · Kişi yükü · Kontrol · PoC kalemleri · Görevler · Yük · Kaynaklar · RC takvimi

Temel kurallar:
1. **Plan**: WBS, Jira, İş, Tür, Takım, Sorumlu, Grup, RC, Başlangıç, Bitiş, Süre (NETWORKDAYS), Efor, Kalan, %, Durum + günlük Gantt (16 Kas–3 Oca). Çubuklar koşullu biçimle Başlangıç/Bitiş'ten çizilir; RC yayınları Cuma–Pazar ◆. Takım → board grubu → iş hiyerarşisi (gruplanabilir satırlar). Sarı Jira hücresi = %87,2 kapsamı dışı; açık kırmızı satır = backlog.
2. **Haftalık takvim**: kişi × hafta; hücrede ■ grup başlığı, • iş, ✓ biten, ▶ test, ◆ aktivite. Çok haftalık gruplar başladığı haftada ayrıntılı, sonra faz özeti. Renk = yük/kapasite (<%95 yeşil, ≤%100 sarı, ≤%150 turuncu, >%150 kırmızı).
3. **Kişi yükü**: Yük = SUMIFS(Yük), Kapasite = haftalık kapasite × RC katsayısı × müsaitlik.
4. **PoC skoru (güncel)**: kapatıldı/mutabık %100 · testte %50 · geliştirmede (içinde bulunulan RC dahil) %25 · başlanmadı 0; puan = MAX(PoC puanı, karşılanma). Oranlar girdi hücresi.
5. **Kapsam**: %87,2 hedef listesi ile plan karşılaştırması; ek kapsam; Shared mailbox iş gücü (mevcut → plan → düşen).
6. **Görevler / Yük / Kaynaklar / RC takvimi**: düz tablolar — Supabase tablolarıyla birebir.

## Hafta geçişi (uygulamada)
Planlama › RC planı › **Haftayı geçir** geçen haftanın planını Jira'dan okur ve takvimi bu haftaya geçirir
(hesap `utils/planning/rcWeekTransition.ts`, ekran `components/modern/planning/RcWeekTransitionSheet.tsx`).

| Jira'da | Anlamı | Plana etkisi |
|---|---|---|
| RC3 duruyor, yanına RC4 eklendi | RC3'te başladı, RC4'e sarktı | pencere RC3–RC4, kalan efor RC4'e |
| RC3 duruyor, yanına başka bir etiket eklendi | bu haftaya sarktı | pencere RC3–bu hafta (Jira'ya RC eklenene dek varsayım) |
| RC3 yerine RC4 yazıldı | planlama değişti | pencere yalnız RC4 |
| Yalnız RC3, kayıt açık | etiket güncellenmedi | bu haftaya devreder |
| RC etiketi yok | plandan çıktı | Havuz |
| Testing | test sürüyor | geliştirme yükü silinir; takvimde "✓ · testte" |
| Closed | tamamlandı | geliştirme yükü silinir |
| Resolved | geliştirme bitti, test bekliyor | geliştirme yükü silinir |

Testler ve yeni kayıtlar Proje ayarları › Jira › "RC planı · hafta geçişi" filtresinden (gib_test_aralık) okunur.
Plan Excel'leri kişi adı içerdiği için depoya eklenmez; uygulamaya içe aktarılır.
