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

## Haftayı bitir (uygulamada)
Planlama › RC planı › **Haftayı bitir** her hafta sonunda çalışır; üç adımdır
(hesap `utils/planning/rcWeekTransition.ts`, ekran `components/modern/planning/RcWeekFinishSheet.tsx`). Düğme RC takvimi olan
her projede görünür; plan Excel'i içe aktarılmadıysa plan ekrandaki takvimden (Jira etiketlerinden) kurulur:

1. **Son durum** — biten haftanın (ör. RC3) işleri Jira'dan okunur; her iş için karar önerilir ve düzeltilebilir
   (tamamlandı, testte, test bekliyor, yeni haftaya devrediyor → bitiş RC'si, planı değişti → RC, Havuz'a, plana uygun).
   Test filtresindeki yeni kayıtlar listelenir; eklenmeyecekler işaretten çıkarılır.
2. **Rapor** — biten haftanın raporu (not eklenir; kopyalanır ya da Markdown indirilir). "Hafta raporları" sekmesinde saklanır.
3. **Yeni hafta** — yeni haftanın işleri ve yükü; "Yeni haftayı başlat" ile uygulanır. Takvimde "bu hafta" artık
   başlatılan haftadır (`rcPlan.activeWeek`); tarih ilerleyip hafta bitirilmediyse ekran hatırlatır.

Önerilen kararlar Jira'dan:

| Jira'da | Anlamı | Önerilen karar |
|---|---|---|
| RC3 duruyor, yanına RC4 eklendi | RC3'te başladı, RC4'e sarktı | devrediyor, RC3–RC4 |
| RC3 duruyor, yanına başka bir etiket eklendi | yeni haftaya sarktı | devrediyor, RC3–yeni hafta |
| RC3 yerine RC4 yazıldı | planlama değişti | planı değişti, RC4 |
| Yalnız RC3, kayıt açık | etiket güncellenmedi | devrediyor, RC3–yeni hafta |
| RC etiketi yok | plandan çıktı | Havuz'a |
| Testing | test sürüyor | testte (takvimde "✓ · testte") |
| Closed | tamamlandı | tamamlandı |
| Resolved | geliştirme bitti, test bekliyor | test bekliyor |

Kapanan / teste geçen işin yeni hafta ve sonrasındaki geliştirme yükü silinir; devreden ve planı değişen işin kalan eforu
yeni haftalarına taşınır. Jira'dan farklı verilen kararda durum plan kilidiyle korunur.
Testler ve yeni kayıtlar Proje ayarları › Jira › "RC planı · haftayı bitir" filtresinden (gib_test_aralık) okunur.
Plan Excel'leri kişi adı içerdiği için depoya eklenmez; uygulamaya içe aktarılır.
