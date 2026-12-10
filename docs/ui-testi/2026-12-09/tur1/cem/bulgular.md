# Cem (ui-akis) · Tur 1 bulguları · 2026-12-09

Kod: `claude/busy-albattani-sr8me4@26d7b1c` · port 4182 · veri: pilot · ekran 1440×900 · sistem teması açık · renk teması varsayılan · fare.
Betikler: `ui-testi/2026-12-09/cem/betik/` (32 çalıştırma). Ekran görüntüleri: `ui-testi/2026-12-09/cem/ekran/`.

## Koşu özeti (rol × iş)

| Rol | İş | Modern | Klasik |
|---|---|---|---|
| Burak (PY) | Görev ekleme | tamamlandı, **zorlandı** (sprint varsayılanı yanlış, kayıt bildirimi yok) | **zorlandı** (Termin alanı yok) |
| Burak (PY) | Haftalık rapor yaz ve gönder | tamamlandı (iyi geri bildirim) | tamamlandı (modern ile aynı ekran) |
| Burak (PY) | Görüşme kaydı | **zorlandı** (kayıt sonrası görünmüyor, geçmiş görüşmeye karar yazılamıyor) | denenmedi |
| Burak (PY) | Beklenti açmak | tamamlandı | denenmedi |
| Burak (PY) | Proje takviminde haftayı bitirmek | **yapılamadı** (düğme bulunamadı; kodla bulunan yoldan açıldı, Jira olmadan çıkmaza giriyor) | denenmedi |
| Burak (PY) | Ayarlar › Jira sekmesini bulmak | tamamlandı (3 tık) | denenmedi |
| Burak (PY) | "Jira'dan güncelle" ne yapıyor | **zorlandı** (yalnız hata söylüyor, ne yapılacağını söylemiyor) | denenmedi |
| Burak (PY) | Wrapped | açıldı, boş ("çalışma kaydı yok") | denenmedi |
| Selin (BS) | Doluluk okuma, aşırı tahsis | tamamlandı (varsayılan tüm birimler) | denenmedi |
| Selin (BS) | Rapor onayı | tamamlandı | denenmedi |
| Ahmet (Müdür) | Portföy sağlığı okuma | **zorlandı** (Portföy ile Yönetim çelişiyor) | denenmedi |
| Ahmet (Müdür) | Notları / müşteri isteklerini görmemek | doğrulandı (proje › Diğer menüsünde Günlük ve Müşteri istekleri yok; Burak'ta var) | denenmedi |

Sayım: K1 0 · K2 4 · K3 10 · K4 1 (toplam 15 tam bulgu) + 17 kısa not.

---

### UI-AKS-01 · Proje sağlığı Portföy'de "Yolunda", Yönetim'de "Sorunlu": aynı müdür iki ekranda iki farklı portföy görüyor
- Önem: K2
- Ekran: Portföy (kart ve KPI'lar) ↔ Yönetim (Proje sağlığı)          Arayüz: modern (klasik portföy kartında da aynı rozet)
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=mudur (ahmet) · veri=pilot
- Adımlar: 1. Ahmet olarak aç; Portföy'e bak. 2. Kenar çubuğundan "Yönetim"e geç.
- Beklenen: Bir projenin sağlığı her ekranda aynı ad ve renkle görünsün; "dikkat isteyen" sayısı ile "sorunlu" sayısı aynı ölçüte dayansın.
- Gözlenen (insan dili): Portföy'de PUSULA ve NEHİR yeşil "Yolunda", üst kartta "Dikkat isteyen proje 2 · 1 proje kritik". Bir tık sonra Yönetim'de "Portföy sağlığı 34 / 100 · 4 sorunlu proje", "Sorunlu 4 · İzlemede 0 · Sağlıklı 0"; PUSULA 36, NEHİR 38 puanla "Dikkat isteyen projeler" listesinde. Aynı sayfanın özet cümlesi ise "1 kritik, 1 riskli, 3 yolunda" diyor. Hangisine inanıp karar vereceğimi bilemedim. PUSULA'nın kendi panosu da "Geciken kayıt 20 · açıkların %100'ü" diyor ama rozet "Yolunda"; klasik portföy kartında aynı proje için "Geciken açık kayıt oranı %39" yazıyor (elle yazılmış eski not).
- Kanıt: `ekran/modern-ahmet-portfoy-01-tam.png`, `ekran/modern-ahmet-yonetim-01.png`, `ekran/modern-burak-gorev-01-proje.png`, `ekran/klasik-burak-giris-01.png`
- Olası kök neden: Portföy rozet ve KPI'ları elle girilen `project.rag` alanından: `components/modern/ModernPortfolio.tsx:172-173` (KPI), `:293` (rozet). Yönetim hesaplanan sağlık skorundan: `components/modern/ModernExecutive.tsx:7-10` (`utils/execOverview`, `utils/healthModel` bantları). İki kaynak arasında bağ ya da "elle verilmiş durum" etiketi yok.
- Kapsam: tüm arayüzler
- Doğrulama: aday (iki ayrı oturumda üretildi: b12, b18)
- Devir: yok

### UI-AKS-02 · Yeni görev varsayılan olarak "Sprint 1"e düşüyor (proje Sprint 13'te)
- Önem: K2
- Ekran: Yeni görev formu (modern) · Yeni Görev penceresi (klasik)          Arayüz: modern ve klasik
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. PUSULA'yı aç. 2. "Yeni görev". 3. Yalnız ad ve Termin (18 Ara) yaz, "Görevi ekle". 4. Liste sekmesinde görevi bul.
- Beklenen: Sprint alanı bugünkü sprinti (Zaman çizelgesi "Şimdi": Sprint 13) ya da bir sonrakini önersin; ya da en azından Havuz.
- Gözlenen (insan dili): Sprint kutusu "Sprint 1" ile geliyor, ben fark etmeden kaydettim. Görev listede "Sprint 1 · 18 Ara" olarak duruyor: Ocak'ta biten bir sprintte, Aralık terminli bir iş. Klasik formda da "Sprint: 1" yazıyor, kart "v1" etiketiyle çıkıyor. Planlama ekranları bu görevi geçmiş sprintte kalmış sayacak.
- Kanıt: `ekran/modern-burak-gorev-02-form.png`, `ekran/modern-burak-gorev-05-liste.png` (son satır "Sprint 1"), `ekran/klasik-burak-gorev-03-form.png`, `ekran/klasik-burak-gorev-05-listede.png` ("v1"); depo: `version: 1`
- Olası kök neden: `components/modern/TaskFormSheet.tsx:47` (`version: 1` sabit), `components/TaskFormModal.tsx:32` ve `:93`
- Kapsam: tüm arayüzler
- Doğrulama: aday (modern b04, klasik b30)
- Devir: Tolga: bu görev RC planında "geçmiş sprintte kalan" sayısını ve plan simülasyonunu bozuyor mu?

### UI-AKS-03 · "Haftayı bitir" düğmesi bulunamıyor; ekrandaki tek ipucu var olmayan bir ayara yönlendiriyor
- Önem: K2
- Ekran: Proje › Planlama › (RC planı) · Zaman çizelgesi · Proje takvimi          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. PUSULA'yı aç. 2. "Haftayı bitir"i ara: kenar çubuğu Takvim → proje Diğer menüsü → Planlama → Zaman çizelgesi → Planlama › Takvime aktar → Proje takvimi › H1 hafta özeti → Milestone (RC) → Planı düzenle.
- Beklenen: Proje takviminde ya da Planlama'da "Haftayı bitir" görünsün; görünmüyorsa nedeni ve açma yolu yazsın.
- Gözlenen (insan dili): 9 tıklamada hiçbir yerde "Haftayı bitir" yok, iş yapılamadı. Kodu okuyunca gördüm ki "RC planı" sekmesi yalnız sprint adları RC1, RC2… olan projede çıkıyor; pilotta hiçbir proje böyle değil ve ekranda bunu söyleyen hiçbir şey yok. Uygulamanın kendi ipucu metinleri ("Proje ayarları › sprint adları RC1, RC2 …", Haftalık check-up: "sprint adlarını proje ayarlarında tanımlayın") Proje ayarları penceresini gösteriyor; orada yalnız Sürümler, İş paketleri, Roller, İlerleme, Jira sekmeleri var, sprint adı yok. Gerçek yol: Zaman çizelgesi › Planı düzenle › "Sprint 13 işlemleri" › Yeniden adlandır. Bu menü 1440×900 ekranda pencerenin altına açılıyor ("Yeniden adlandır" y=910); fareyle görmeden tıklanamıyor. Üç sprinti RC1–RC3 yapınca "RC planı" sekmesi ve "Haftayı bitir · RC1" düğmesi çıktı (toplam 14+ tık).
- Kanıt: `ekran/modern-burak-takvim-01.png`, `ekran/modern-burak-takvim-02-diger.png`, `ekran/modern-burak-takvim-03-planlama.png`, `ekran/modern-burak-takvim-05-hafta-ozeti.png`, `ekran/modern-burak-jira-03-ayarlar.png`, `ekran/modern-burak-rc-02-rc-plani.png` · ölçüm: menü öğesi kutusu {y: 910, h: 44}, pencere 900
- Olası kök neden: sekme koşulu `components/modern/ModernPlanning.tsx:133` + `utils/export/pocPlan/download.ts:4-5`; yanlış yönlendiren metinler `components/modern/planning/RcPlanView.tsx:117`, `components/modern/sheets/WeeklyCheckupSheet.tsx:125`; menü konumu `components/modern/ModernTimeline.tsx:397-406` (LaneMenu)
- Kapsam: tek ekran (Planlama), akış birden çok ekrana yayılıyor
- Doğrulama: aday (b19–b26, beş çalıştırmada tekrarlandı)
- Devir: Ece: sprint işlemleri menüsünün ekran dışına açılması klavye ve yakınlaştırmada da sorun mu?

### UI-AKS-04 · "Haftayı bitir" pasif ve gerekçesi yanlış: "takvim son haftada" diyor, oysa ilk haftadayız
- Önem: K3
- Ekran: Proje › Planlama › RC planı          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot (Sprint 13 → RC1, Sprint 14 → RC2 olarak adlandırılmış)
- Adımlar: 1. Bugünkü sprinti (Sprint 13, "Şimdi") RC1, sonrakini RC2 yap. 2. Planlama › RC planı.
- Beklenen: Ya "RC1 haftasını bitir" açık olsun ya da gerçek neden yazsın ("Bitirilecek önceki hafta yok; RC1 bu hafta").
- Gözlenen (insan dili): Başlık "RC planı · RC1 haftası", tabloda RC1 · bu hafta, RC2, Final test sütunları var; ama düğme gri ve altında "Bitirilecek hafta yok: takvim son haftada." yazıyor. İlk haftadayım, son haftada değil. Bu cümle beni yanlış yöne gönderdi (son haftayı uzatmaya çalışacaktım).
- Kanıt: `ekran/modern-burak-rc-02-rc-plani.png` (b25 ilk çalıştırma; ikinci çalıştırmada sprintler bir geri alınınca düğme açıldı)
- Olası kök neden: `utils/planning/rcWeekTransition.ts:176` (plan yoksa bitirilecek hafta = bugünkü haftadan bir önceki; ilk haftada `W[-1]`), mesaj `components/modern/planning/RcPlanView.tsx:126`
- Kapsam: tek ekran
- Doğrulama: aday
- Devir: Tolga: RC adlarını boşaltma, sırayı bozma (RC2 önce RC1 sonra) gibi kötü yollar.

### UI-AKS-05 · Haftayı bitir akışı Jira yokken çıkmaza giriyor ve alt satır "Kararlar Jira'dan önerildi" diyor
- Önem: K3
- Ekran: Haftayı bitir · RC1 penceresi          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot (Sprint 12–14 → RC1–RC3)
- Adımlar: 1. RC planı › "Haftayı bitir · RC1".
- Beklenen: Jira bağlantısı yoksa bunu baştan söylesin, takvimdeki durumla elle devam etme yolu ya da kime başvurulacağı yazsın; alt satır üstteki hatayla çelişmesin.
- Gözlenen (insan dili): Pencere açılınca kırmızı "Jira'dan okunamadı: Jira bağlantısı yapılandırılmadı.", sarı "filtre seçilmedi" uyarısı var; "Raporu çıkar" gri. Hemen altında "Kararlar Jira'dan önerildi; gerekirse düzeltin." yazıyor. Düzeltecek karar listesi de yok. Ne yapacağımı bilmeden "Vazgeç"e bastım. (Plan Excel'i olmadan çalışır diye duyurulmuş akış, Jira olmadan hiç ilerlemiyor.)
- Kanıt: `ekran/modern-burak-rc-03-haftayi-bitir.png`
- Olası kök neden: `components/modern/planning/RcWeekFinishSheet.tsx:184` (alt satır, okuma hatasını hesaba katmıyor)
- Kapsam: tek ekran
- Doğrulama: aday
- Devir: yok

### UI-AKS-06 · "Jira'dan güncelle" yalnız hata söylüyor; Jira yokken düğmeler açık, mesaj ne yapılacağını söylemiyor
- Önem: K3
- Ekran: Proje › Planlama (Planlama asistanı), Proje ayarları › Jira          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. PUSULA › Planlama. 2. "Jira'dan güncelle"ye bas. 3. Diğer › Ayarlar (Jira, sürüm, bileşen) › Jira.
- Beklenen: Uygulama bağlantının olmadığını zaten biliyor (Jira sekmesi söylüyor); düğme bunu basmadan göstersin (haftalık rapordaki "Jira'dan çek" gibi pasif ve açıklamalı) ve kime başvuracağımı yazsın.
- Gözlenen (insan dili): Düğmenin ipucu "Proje ayarları › Jira'daki kaynak ve alan yönleriyle eşitler" (alan yönü nedir?). Basınca düğmenin altında kırmızı "Güncellenemedi: Jira bağlantısı bu sunucuda yapılandırılmamış." çıkıyor ve satırdaki düğmeler yer değiştiriyor ("Jira'ya gönder" alt satıra kayıyor). Ne güncellenecekti, ben ne yapmalıyım, yazmıyor. "Jira'dan geçmiş" ve "Jira'ya gönder" de aynı durumda tıklanabilir duruyor; haftalık rapordaki "Jira'dan çek (PSL)" ise pasif ve açıklamalı: aynı durum iki ekranda iki türlü. Ayarlar › Jira sekmesi bir proje yöneticisine "JIRA_BASE_URL ve JIRA_TOKEN" ortam değişkeni adlarını gösteriyor.
- Kanıt: `ekran/modern-burak-jira-01-guncelle.png`, `ekran/modern-burak-jira-02-guncelle-sonra.png`, `ekran/modern-burak-jira-04-sekme.png`, `ekran/modern-burak-haftalik-02b-rapor-tam.png` (pasif "Jira'dan çek")
- Olası kök neden: `components/modern/JiraUpdateButton.tsx:24` (hata metni olduğu gibi), `components/modern/JiraSettingsPanel.tsx:89` (teknik ileti)
- Kapsam: arayüzün tamamı (Jira düğmeleri olan ekranlar)
- Doğrulama: aday
- Devir: Deniz: hata satırı çıkınca düğme sırasının kayması (yerleşim sıçraması).

### UI-AKS-07 · Görüşme kaydedince ekran boş "Yaklaşan" sekmesine dönüyor; geçmiş görüşmeye karar yazılamıyor
- Önem: K3
- Ekran: Görüşmeler › Yeni görüşme          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Görüşmeler › Yeni görüşme. 2. Dünkü (8 Ara 14:00) kabul toplantısını zorunlu alanlarla doldur. 3. "Onaya gönder".
- Beklenen: "Gönderildi" bildirimi ve kaydın görüneceği sekme; geçmiş tarihli görüşmede "kararları yaz" yolu.
- Gözlenen (insan dili): Pencere kapandı, "Yaklaşan 0 · Bu süzgeçte görüşme yok" yazan boş bir ekran kaldı. Kaydedildi mi anlamadım; sekme sayılarından ("Onay bekleyen 1", "Geçmiş 1") tahmin ettim. Geçmiş sekmesinde görüşme "Onay bekliyor"; ayrıntıda yalnız "İptal et" ve "Düzenle" var, kararları yazacak yer yok. Dün olmuş bir toplantıyı haftalık rapora almak için müdür onayını beklemem gerekiyor. Form ayrıca dün tarihli görüşmeyi "planlıyormuşum" gibi uyarısız kabul ediyor. (4 tık + 7 alan, 2 geri dönüş.)
- Kanıt: `ekran/modern-burak-gorusme-03-dolu.png`, `ekran/modern-burak-gorusme-04-gonder.png`, `ekran/modern-burak-gorusme-06-gecmis.png`, `ekran/modern-burak-gorusme-07-ayrinti.png`
- Olası kök neden: `components/modern/ModernMeetings.tsx:347` (gönderince her durumda `setScope('upcoming')`)
- Kapsam: tek ekran
- Doğrulama: aday (b15, b16)
- Devir: Tolga: aynı görüşmeyi iki kez "Onaya gönder"; geçmiş tarih ile gelecek tarih arasında gidip gelme.

### UI-AKS-08 · PY'nin portföyünde üst kart "Kritik proje yok", hemen altında başka PY'nin projesi "kritik durumda"
- Önem: K3
- Ekran: Portföy › Dikkat gerektirenler          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Burak olarak aç. 2. Üst kartlara ve "Dikkat gerektirenler"e bak. 3. "ATLAS Karar Destek Sistemi — 20 görev terminini aştı"ya tıkla.
- Beklenen: Kartlar ve uyarı listesi aynı kapsamda olsun (PY ise kendi projeleri); başka projeler ayrıca etiketlensin.
- Gözlenen (insan dili): "Aktif projeler 2", "Dikkat isteyen proje 0 · Kritik proje yok", proje listesinde yalnız PUSULA ve NEHİR. Ama "Dikkat gerektirenler"in 5 satırından 3'ü benim olmayan ATLAS ve KALKAN, biri "KALKAN Siber İzleme kritik durumda". Tıklayınca Elif'in ATLAS projesi açıldı. "Kritik yok" mu, "kritik var" mı?
- Kanıt: `ekran/modern-burak-giris-01.png`, `ekran/modern-burak-dikkat-01-atlas.png`
- Olası kök neden: `App.tsx:537` (`buildTodoItems(workspace)` role göre süzülmüyor; portföy projeleri süzülüyor)
- Kapsam: tek ekran
- Doğrulama: aday (b01, b27)
- Devir: Tolga: PY başka projeyi bu yoldan açınca düzenleme yapabiliyor mu (salt okunur görünüyor, "Yeni görev" yok)?

### UI-AKS-09 · Kenar çubuğundaki "Projeler" listesi 1440×900'de yalnız bir-iki projeyi gösteriyor, gerisi iz bırakmadan kesiliyor
- Önem: K3
- Ekran: Kenar çubuğu › Projeler          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py, bolum_sorumlu, mudur · veri=pilot
- Adımlar: 1. Herhangi bir rolle aç. 2. Kenar çubuğunda "Projeler" altına bak.
- Beklenen: Projelerin hepsi ya da "n proje daha" gibi bir işaret.
- Gözlenen (insan dili): Burak'ta yalnız PUSULA görünüyor, NEHİR yok (altında boşluk var); Selin'de 4 projeden 2'si, Ahmet'te 5'ten yalnız ATLAS. Kaydırma çubuğu ya da "daha fazla" işareti yok; NEHİR'in kenar çubuğunda olmadığını düşündüm.
- Kanıt: `ekran/modern-burak-giris-01.png`, `ekran/modern-selin-giris-01.png`, `ekran/modern-ahmet-portfoy-01-tam.png` · ölçüm: kaydırma alanı 535 px, içerik 568 px; NEHİR düğmesi y=679 (Burak)
- Olası kök neden: `components/modern/ModernSidebar.tsx:200` (gezinme ve projeler tek, işaretsiz kaydırma alanında)
- Kapsam: arayüzün tamamı
- Doğrulama: aday (dört oturumda)
- Devir: Deniz: kaydırma alanının alt kenarında öğeyi gizleyen bir solma/örtü var mı; Ece: dar ekranda ve %200'de.

### UI-AKS-10 · Klasik görev formunda Termin yok; aynı alanlar iki arayüzde farklı adlı ve dilde
- Önem: K3
- Ekran: Görevler › Yeni Görev          Arayüz: klasik (modern ile karşılaştırma)
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. Klasik arayüzde PUSULA kartında "Aç". 2. Görevler › Yeni Görev. 3. Formdaki alanları modern "Yeni görev" ile karşılaştır.
- Beklenen: Aynı iş iki arayüzde de aynı bilgilerle yapılabilsin.
- Gözlenen (insan dili): Klasik formda termin (bitiş tarihi) yazacak yer yok; modern formda "Termin" var. Klasikte eklediğim görev terminsiz kaldı. Adlar da farklı: "Atanan Kişi (havuzdan)" ↔ "Sorumlu", Öncelik "Medium" ↔ "Orta", kartlarda "MEDİUM / HİGH / LOW" (İngilizce ve noktalı büyük İ ile). Pencerenin başlığı yok, üstü sabit çubuğun altında kalıyor.
- Kanıt: `ekran/klasik-burak-gorev-03-form.png`, `ekran/klasik-burak-gorev-05-listede.png`, `ekran/modern-burak-gorev-02-form.png`
- Olası kök neden: `components/TaskFormModal.tsx` (`dueDate` alanı hiç yok); öncelik etiketi `components/TaskCard.tsx:34` (CSS `uppercase` + İngilizce değer)
- Kapsam: tüm arayüzler (klasik ↔ modern farkı)
- Doğrulama: aday
- Devir: Deniz: klasik pencerenin üst kenarının sabit çubuğun altında kalması.

### UI-AKS-11 · Görev ekleyince hiçbir onay yok; görev nereye gitti, anlamak için Liste'yi açıp kaydırmak gerekiyor
- Önem: K3
- Ekran: Proje › Yeni görev          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. PUSULA panosunda "Yeni görev". 2. Ad + termin, "Görevi ekle".
- Beklenen: "Görev eklendi" bildirimi ve görevi açma/gösterme kısayolu (haftalık rapordaki "Kaydedildi." gibi).
- Gözlenen (insan dili): Pencere kapandı, pano yerinde kaldı; yalnız birkaç sayı değişti (%76 → %75, 69 → 70). Bildirim ya da canlı bölge yok. Görevi Liste sekmesinde "Yapılacak" grubunun en altında kaydırarak buldum. (3 tık + 2 alan, doğrulamak için +2 tık ve kaydırma.)
- Kanıt: `ekran/modern-burak-gorev-03-kaydet-hemen.png`, `ekran/modern-burak-gorev-05-liste.png` · ölçüm: kayıttan sonra `role=status/alert` öğesi 0
- Olası kök neden: bilinmiyor (`components/modern/TaskFormSheet.tsx` kaydet sonrası bildirim yok)
- Kapsam: tek ekran
- Doğrulama: aday
- Devir: Tolga: "Görevi ekle"ye iki kez basma (bildirim olmadığı için kullanıcı tekrar basabilir).

### UI-AKS-12 · Sayfayı yenileyince açık proje ekranı kayboluyor, Portföy'e dönülüyor (iki arayüzde)
- Önem: K3
- Ekran: Proje ekranı → yenile          Arayüz: modern ve klasik
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. PUSULA'yı aç (modern: Liste; klasik: Görevler). 2. Sayfayı yenile.
- Beklenen: Aynı proje ve aynı sekmede kalayım.
- Gözlenen (insan dili): Modern arayüz Portföy'e döndü. Klasik arayüzde proje seçicide PUSULA seçili kaldı ama ekran yine "Proje Portföyü". İşime kaldığım yerden dönmek için 2-3 tık gerekti.
- Kanıt: b04 çıktısı ("yenileme sonrası ekran metni başı … Portföy"), `ekran/klasik-burak-gorev-06-yenile.png`
- Olası kök neden: bilinmiyor (görünüm adres çubuğunda ya da depoda tutulmuyor)
- Kapsam: tüm arayüzler
- Doğrulama: aday (modern b04, klasik b30)
- Devir: yok

### UI-AKS-13 · Aynı sprint iki ekranda iki farklı tarihte: Pano "Sprint 14 · 42 gün geçti, Gecikti", Zaman çizelgesi "Sprint 14 · 14 Ara'da başlıyor"
- Önem: K2
- Ekran: Proje › Dashboard › Kilometre taşları · Sprint ↔ Zaman çizelgesi ↔ Proje takvimi          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=py (burak) · veri=pilot
- Adımlar: 1. PUSULA › Dashboard, "Kilometre taşları · Sprint" tablosu. 2. Zaman çizelgesi. 3. Planlama › Takvime aktar.
- Beklenen: Bir sprintin başlangıç/bitişi her ekranda aynı olsun.
- Gözlenen (insan dili): Panoda Sprint 13 "21 Ağu – 14 Eki · 56 gün geçti · Gecikti", Sprint 14 "15 Eyl – 28 Eki · 42 gün geçti · Gecikti". Zaman çizelgesinde Sprint 13 "Şimdi · 17 Kas – 7 Ara", Sprint 14 "14 Ara – 1 Oca". Proje takvimi de "H1 · Sprint 14 · 14 Ara – 1 Oca" diyor ve "Bugün 9 Ara" etiketini bu henüz başlamamış sütunun içine koyuyor. Panoya bakan biri sprintlerin aylardır geciktiğini, takvime bakan biri yolunda olduğunu düşünür.
- Kanıt: b24 çıktısı (pano tablosu), b25 çıktısı (zaman çizelgesi), `ekran/modern-burak-takvim-05-hafta-ozeti.png`
- Olası kök neden: pano tablosu tarihleri görev terminlerinden türetiyor olabilir: `components/modern/dashboard/DashboardWidgets.tsx:841` (milestones); zaman çizelgesi sprint takviminden. Doğrulanmadı.
- Kapsam: arayüzün tamamı (proje ekranları)
- Doğrulama: aday
- Devir: yok

### UI-AKS-14 · Teklif aşamasındaki proje Portföy'de "Beklemede" ve "Yolunda", Yönetim'de "teklif · 0 beklemede"
- Önem: K3
- Ekran: Portföy (KPI ve süzgeç) ↔ Yönetim          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=mudur (ahmet) · veri=pilot
- Adımlar: 1. Portföy › "Beklemede" süzgeci. 2. Yönetim › "Aktif proje" kartı.
- Beklenen: Proje durumu her ekranda aynı adla anılsın (klasikte "Teklif Aşaması" diye ayrı bir durum var).
- Gözlenen (insan dili): Portföy "Aktif projeler 4 · 1 proje beklemede"; Beklemede süzgecinde YILDIZ (0 görev, %0) yeşil "Yolunda" rozetiyle. Yönetim aynı proje için "1 teklif · 0 beklemede". Beklemede bir proje neden "Yolunda"? Teklif mi, beklemede mi?
- Kanıt: `ekran/modern-ahmet-portfoy-01-tam.png`, `ekran/modern-ahmet-yonetim-01.png`, b13 çıktısı
- Olası kök neden: `components/modern/ModernPortfolio.tsx:39` (`teklif` "Beklemede" grubuna katılıyor), `:166`
- Kapsam: tek ekran
- Doğrulama: aday
- Devir: yok

### UI-AKS-15 · Yönetim ekranında açıklanmamış kısaltmalar ve dönem: SPI, CPI, AA, "durum ayı Kasım"
- Önem: K4
- Ekran: Yönetim          Arayüz: modern
- Koşul: sistem teması=açık · görünüm ayarı=varsayılan · renk teması=varsayılan
         ekran=1440×900 · rol=mudur (ahmet) · veri=pilot
- Adımlar: 1. Ahmet olarak Yönetim'i aç.
- Beklenen: Kısaltmalar ilk geçtiği yerde açılsın (ipucu ya da tam ad); dönem seçimi açıklansın.
- Gözlenen (insan dili): "SPI 0,73 · CPI 0,74 · bütçe aşımında", "Plan 176.8 AA, gerçekleşen 161.5 AA", "37 aşırı tahsis var" (üst kartta "9 kişi"), başlıkta "2026 · durum ayı Kasım" (bugün 9 Aralık). Sağlık skorunun açıklaması var ama SPI/CPI/AA'nın yok. Özet cümlede ondalık nokta (176.8), kartlarda virgül (0,73).
- Kanıt: `ekran/modern-ahmet-yonetim-01.png`
- Olası kök neden: bilinmiyor
- Kapsam: tek ekran
- Doğrulama: aday
- Devir: yok

---

## Kısa notlar

1. Selin › Ekip ve tahsis varsayılanı "Tüm birimler" (24 kişi), kendi bölümü değil; "Atıl 2" kartı müdür Ahmet'i ve Selin'in kendisini "tahsisi yok" diye sayıyor.
2. Proje › Diğer menüsü Escape ile kapanmıyor (menü öğeleri açık kaldı; arka plan tıklamayı yutuyor) → Ece.
3. Haftalık rapor › Kaynaklar › "Bu haftanın notları" ham Markdown gösteriyor: `**Haftalık koordinasyon — PUSULA…** _Kaynak: …_`.
4. Haftalık rapor rehberinde "Örnek Ürün'da" (ünlü uyumu: Ürün'de).
5. "Takvime aktar" düğmesi takvime aktarmıyor, "Proje takvimi" penceresini açıyor; açılır açılmaz üstüne ikinci bir pencere ("İş gücü eksik planlanmış haftalar") geliyor.
6. Proje takviminde "H1 … H6" ve "hafta özeti", ama sütunlar 3 haftalık sprintler.
7. Pano: lejant "Süreçte 7", hemen altındaki liste "Geliştirmede 7"; sekme adları "Dashboard", "Whiteboard" İngilizce, yanındaki "Genel bakış" Türkçe.
8. Liste sütunları "Atanan", "Bitiş"; form "Sorumlu", "Termin".
9. Klasik kartta sprint "v14", modern "Sprint 14", sürüm "PSL v1.14": "v" iki farklı anlamda.
10. Wrapped: "2026 için görebileceğiniz çalışma kaydı yok"; aynı projenin panosu "Tahmini aşan işler … toplam aşım 414 sa" gösteriyor (görevlerde harcanan saat var, worklog yok). "Jira bağlantısı yapılandırılmadığı için görevlerde saklanan çalışma kayıtları kullanıldı" cümlesi boş sonuçla çelişiyor.
11. Görüşme formunda zorunlu alanlar işaretsiz; "Onaya gönder" sessizce pasif, neden yalnız altta küçük "Zorunlu: …" satırında.
12. Klasik portföy kartında PY "Proje Yön." açılır listesiyle projenin yöneticisini değiştirebilir ve çöp kutusu (projeyi sil) görünüyor; modern portföyde yok → Tolga (yetki).
13. Klasik üst çubuğun sağı kesik ("Proje Yöneti…") 1440 genişlikte → Deniz.
14. Planlama ekranındaki "Eğitime uygun kapanmış kayıt: 217 / 218" bir PY için anlaşılmıyor (makine öğrenmesi terimi).
15. Modern haftalık rapor tam sayfa görüntüsünde zemin 900 px'de bitiyor, alt şerit "Kaynaklar"ın üstüne biniyor (yalnız tam sayfa görüntüde; gerçek kaydırmada denenmedi) → Deniz.
16. Olumlu: Haftalık rapor yazma → gönderme → Selin onayı akışı kısa ve açık ("Kaydedildi.", "Bölüm sorumlusuna gönderildi.", "Onaylandı, PYB desteğe gönderildi." durum iletileri; satırda "Bölüm sorumlusunda" rozeti).
17. Olumlu: Beklenti açma 4 tıkta bitti; kayıt listede hemen "Yanıt bekliyor" olarak görünüyor ve müdürün sayacına düşüyor. Rol görünürlüğü: müdürün proje › Diğer menüsünde Günlük ve Müşteri istekleri yok, PY'de var.

Ortam notu: `cdn-icons-png.flaticon.com` ve `redirector.gvt1.com` vekilde reddedildi (dış simge); bulgu değildir.
