# RC planı: Haftayı bitir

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
Testler ve yeni kayıtlar Proje ayarları › Jira › "RC planı · haftayı bitir" filtresinden okunur (açık ve kapalı tüm kayıtlar).

Plan Excel'leri kişi adı içerdiği için depoya eklenmez; uygulamaya Planlama › RC planı › "Excel'den içe aktar" ile alınır.
