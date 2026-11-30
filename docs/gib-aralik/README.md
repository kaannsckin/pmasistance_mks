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
