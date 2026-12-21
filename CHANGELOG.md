# Sürüm notları

Her sürümün başlığı `## vX.Y.Z` biçimindedir; GitHub sürüm sayfası bu bölümü
buradan alır (`.github/workflows/exe.yml`).

## Yayımlanmamış

**Ekip ve kapasite**
- "Takvim" ve "Ekip ve tahsis" menüleri tek çatıda birleşti: Ekip ve kapasite › Takvim, Tahsis, Gerçekleşen, Araçlar. Herkes yetkisi kadar kişi ve proje görür; yıl seçimi sekmeler arasında ortaktır.
- Ortak süzgeç: proje çalışanları / bölüm çalışanları, proje dalı (benim projelerim, bölüm projeleri, diğer projeler), proje, bölüm, iş paketi ve kişi araması. Bölüm görünümünde "Bölümün diğer çalışanları" ayrı başlık altında listelenir.
- Takvimde "Epic" yerine "İş paketi" yazar; iş paketi takımdır, epic değildir.
- Kişinin yetkin olmayan projelerdeki yükü toplam olarak sayılır, kırılımda "Diğer N proje · Kırılım yetkine kapalı" diye görünür.
- İzin artık tarihleriyle saklanır: kişi profilinde "İzin günleri" listelenir, tek tek kaldırılabilir; aynı gün iki kez eklenince iki kez sayılmaz.
- Takvimde kişi hücresine tıklanınca o ayın haftalık işi açılır: hafta başına Jira worklog saatleri kayıt bazında, kapasite ve izin günleri. İzin kullanılan ayda hücrede küçük işaret çıkar.
- Kişi bazlı Jira sorgusu: "Bütün projeleri getir" kişinin uygulamada olmayan Jira projelerindeki işini de getirir. Yetkin olmayan projelerin saati kişinin toplamına sayılır, proje ve kayıt bilgisi gösterilmez. Sonuç yalnız oturumda tutulur, çalışma alanına yazılmaz.
- Gerçekleşen › Kişi yükü: süzgeçteki kişilerin aylık Jira yükü (AA) ve dallara dağılımı (benim, bölüm, diğer, dış projeler, kırılımı kapalı).
- Yıl kopyası: tahsis planını onaylayan yılı dondurur (kişi × ay plan, gerçekleşen, izin ve Jira saatleri); bir sonraki yılın planlama tabanıdır. Kopya kayıt bilgisi taşımaz.
- Gerçekleşen › Özet (yeni ilk sayfa): proje × ay tablosunda gerçekleşen ile plan yan yana; %15'ten fazla sapan aylar işaretlenir, süren ay toplamlara girmez. Kaynak seçilir: Jira worklog ya da tahsis gerçekleşeni. Üstte plan, gerçekleşen, worklog kayıt oranı ve dış projelere giden AA; kayıt oranı düşükse uyarı çıkar.
- Kapanan işler sayılır ve ağırlıklandırılır: tahmini efor yoksa harcanan süre, o da yoksa iş türü ağırlığı, en son düz sayım kullanılır; ağırlığın ne kadarının ölçümden geldiği güvenilirlik olarak yazar. "Kişinin zamanı nereye gitti" kişi başına benim projelerim, bölüm, dış, izin ve boş payını gösterir.
- Gerçekleşen › Sıkışma puanı: PY her iş paketi (takım) için ayda bir 1–5 puan girer; hücreye tıklayınca puan artar, klavyeyle 1–5 yazılır. "Seçili satırın boş aylarını 3 yap" ve "önceki aydan kopyala" düğmeleri var. İş paketine bağlanmamış tahsisler projenin "Genel" satırını kullanır; puanı yalnız projenin PY'si değiştirir, görebilen okur.
- Birleşik yoğunluk (kişi × ay): sıkışma puanı, worklog doluluğu ve kapanan iş ağırlıklı birleşir; hücre seçilince "neden 4,2?" dökümü açılır. Verisi olmayan sinyalin payı diğerlerine dağılır; kayıt az girildiyse worklog payı sıkışma puanına kayar.
- Özet'te plan sapması × sıkışma dörtlü tablosu: gerçek ihtiyaç az planlanmış, plan eksik ama ekip yetişmiş, kayıt eksik ya da dış iş yükü, fazla planlanmış.
- Planlama ayarları (Gerçekleşen sekmesinde düğme): birleşik yoğunluk ağırlıkları (varsayılan %50 / %35 / %15), kapanan iş sinyali ve kaynakları, iş türü ağırlıkları, 2027 için sıkışma payı (4 → +%10, 5 → +%20) ve plan sapması eşiği. PY, bölüm sorumlusu ve plan onaylayan değiştirir.
- Yeni "Yıl planı" sekmesi, gelecek yılı taban yılın oranlarından planlar. Üç adımı var:
  - **Proje talebi:** PY yıllık hedefi yazar; aylara taban oranı, eşit ya da elle dağıtılır. Hızlı ayarlar: %±10, ay aralığına değer, Excel'den 12 ay yapıştırma, sıkışma payı.
  - **Kişi kapasitesi:** kullanılabilir − izin − başka projeler − dış yük. Yeni yıl izni girilmemişse taban yıl ortalaması alınır. Başka projenin yeni yıl planı yoksa taban yıl planı sürer. Dış yük, taban yılın proje dışı worklog'undan gelir; PY ve bölüm sorumlusu elle değiştirebilir.
  - **Dağılım önerisi:** sıkışık kişilerin tavanı %90; kapasiteyi aşan fazla, boşluğu olana kaydırılır. İstenirse bölümden kişi önerilir, karşılanamayan talep açık olarak gösterilir.
- Öneri "Boş ayları doldur" ya da "Tahsise yaz (üzerine)" ile tahsise yazılır ve geri alınabilir. Onaya gönderilmiş ya da kilitli projeye yazılmaz.
- Yıl planı › Senaryo: kaydedilmiş talebe ve tahsise dokunmadan dört tür deneme yapılır: proje talebi seçili aylarda yüzde değişir, kişi bir aydan itibaren ayrılır, kişinin kapasitesi değişir, yeni kişi alınır (istenirse önce bir projeye). Sonuç mevcut planla karşılaştırılır: talep, kalan kapasite, açık, bölümden önerilen, %95 üstü dolu kişi-ay ve kişi başına yük farkı. Senaryonun dağılımı tahsise yazılabilir; yeni kişilerin payı kişi kaydı olmadığı için açık kalır. Senaryolar kişiye özeldir ve tarayıcıda saklanır.
- Yıl planı › Onay ve kilit: PY tahsise yazılmış yıl planını onaya gönderir; talepten sapma eşiği aşılırsa gönderirken uyarılır. Plan onaylayan onaylayıp kilitler, gerekçeyle geri gönderir ya da kilidi açar. Onay bekleyen ve kilitli projenin talebi değiştirilemez; bu proje öneriye girmez, tahsisteki planı kişilerin başka proje yükü sayılır.

**Veri kaybına karşı koruma** (UI/UX çarpışma testi K1–K2 bulguları)
- Tarayıcı deposu okunamazsa uygulama artık üzerine yazmaz; kurtarma ekranı açılır, ham veri indirilir ve "Yedekten yükle" ile geri yüklenir. Bulut üyeliği yedekten ve ham veriden alınmaz.
- Aynı çalışma alanı iki sekmede açıkken yalnız etkin sekme yazar; "Burada kullan" önce kaydedilmemiş işi sorar.
- Haftalık rapor taslağı ve görev formu kaydedilmeden kapatılınca, ekran, proje ya da kimlik değişince ve sayfa yenilenince sorulur.
- Çift tıkla iki görev ya da iki proje silinmez; silme onayı neyin silineceğini yazar. Geri al yalnız kendi işlemini çevirir; arada yapılan değişiklikler silinmez (Jira eşitlemesi ve AI önerileri arada değişiklik yoksa geri alınır).
- Ondalık alanlar (tahsis, kapasite, izin, süre, Jira kalan süre) "0,5" ve "0.5" kabul eder; "0,5" artık 5 AA kaydedilmez. Ok tuşu ve fare tekerleği değeri sessizce değiştirmez.
- Yeni görevin sürümü etkin sprint olur; bozuk görev kaydı beyaz ekran yerine onarılır, bir ekran çökerse "Bu ekran açılamadı" gösterilir.
- Excel/CSV içe aktarma projede zaten olan görevi yeniden eklemez. Okunamayan bir proje kaydı açılmaz ama silinmez, uyarıda adıyla söylenir.
- Yerel çalışma alanında "Yerel Kayıt" kapatılınca kayıtlı projeler silinmez, yalnız yeni değişiklikler yazılmaz; kalıcı uyarı gösterilir. Bulut çalışma alanında kapalıyken projelerin tarayıcı kopyası tutulmaz (veri bulutta).

**Proje kapsamı**
- Proje yöneticisi başka bir yöneticinin projesini hiçbir yoldan (kayıtlı son proje, Yapılacaklar, asistan) açamaz; Yapılacaklar yalnız kapsamdaki projeleri listeler.

**Yazma koruması**
- Projeye yazamayan kullanıcıya (müdür, başka bir PY, PYB) görev formu açılmaz; "Düzenle" görevi görüntüler, "Sil" onay sormadan nedenini söyler. Proje başlığında "Salt okunur" etiketi görünür.
- Tahsis hücresi, tahsis satırı ve plan onayı ekrandan bağımsız olarak da denetlenir: kilitli ya da onaydaki plana satır eklenmez, plan hücresi yazılmaz; onay, ret ve kilit açma yalnız "Tahsis planını onaylar" yetkisiyle ve sırayla yapılır.

**Tahsis planı**
- "Onayla & Kilitle" onay sorar, "Reddet" gerekçe ister; gerekçe tabloda ve proje yöneticisinin Yapılacaklar listesinde görünür.
- Proje silinince tahsis satırları ve plan kilidi de silinir, geri al hepsini getirir; eskiden kalmış satırlar "Silinmiş proje" başlığıyla görünür ve silinebilir.
- "Görevlerden öner" kişinin var olan satırına yazar, kaç hücrenin değiştiğini söyler ve geri alınabilir.

**Erişilebilirlik ve görünüm**
- Açılır pencereler (Uygulama Ayarları dahil) açılınca odağı alır, Tab içeride döner, Esc kapatır, kapanınca odak açan düğmeye döner. Dar ekranda kapalı menü klavye sırasında yer almaz.
- Menüden açılan pencere (ör. Diğer › Ayarlar) kapanınca odak sayfanın başına düşmez, menüyü açan düğmeye döner. Proje takvimindeki "İş gücü eksik" uyarısı ve Wrapped paylaşım ve video pencereleri de odağı içeride tutar ve Esc ile kapanır; uyarı kapanınca odak takvim penceresine döner, arkasına kaçmaz.
- Açılır menüler (Diğer, Araçlar, İçe / dışa aktar, Raporlar, Analizler, sprint ve görev işlemleri, kenar çubuğu menüsü …) klavyeyle kullanılır: açılınca odak ilk öğeye geçer, ↑/↓/Home/End öğeler arasında gezer, Esc kapatıp odağı açan düğmeye verir, Tab menüyü kapatır. Menü açıkken sayfaya tıklamak menüyü kapatır ve tıklama yerine ulaşır (eskiden ilk tıklama boşa gidiyordu). Görev işlemleri menüsü pencereye sığar.
- Proje sekmeleri ve öteki sekme şeritleri ←/→/Home/End ile gezilir; Tab sırasında yalnız seçili sekme durak olur (proje ekranında 10 durak yerine 1). Proje içeriği sekmelere bağlı bir sekme paneli.
- Ayarlar'da Gündüz/Gece ve renk teması seçilince hemen uygulanır; "Vazgeç", kapatma ve Esc seçimi geri alır.
- Yüksek karşıtlık kipinde seçili öğeler, kart ve pencere sınırları ve veri renkleri görünür; koyu modda "Verileri sıfırla" okunur.
- Takvim › Ekip doluluk tablosunda kapasitesi aşılan hücre yalnız renkle değil, ▲ işareti ve kalın kenarla da gösterilir; açıklamada "▲ Aşırı (kapasite aşıldı)" yazar. Renk körlüğünde "Aşırı" ile "Uygun" artık karışmaz.
- Gece modunda "yalnız projenin PY'si düzenleyebilir" gibi uyarı bildirimleri opak: alttaki ekran bildirimin içinden okunmaz.
- Yüksek karşıtlık (Windows zorlu renk) kipinde metin ve seçim alanları odaklanınca sistem vurgu rengiyle çerçevelenir; "Yeni görev", "Durum raporu" gibi dolgulu düğmeler ve filtre hapları düz yazıya dönüşmez, sistem düğme sınırıyla görünür. Normal temaların görünüşü değişmedi.

**Tutarlı göstergeler**
- Proje sağlığı her yerde aynı kaynaktan: Portföy rozeti ve "Dikkat isteyen proje" göstergesi, kenar çubuğundaki proje noktaları ve Yönetim ekranı hesaplanan sağlık skorunu (Sağlıklı / İzlemede / Sorunlu) kullanır. Proje yöneticisinin elle verdiği durum (Yolunda / Riskli / Kritik) her yerde "Haftalık durum" adıyla ayrıca görünür; Yönetim özet cümlesi önce sağlık sayılarını, sonra haftalık durumu söyler.
- Pano "Kilometre taşları · Sprint" tarihleri zaman çizelgesiyle aynı sprint takviminden gelir. Proje takviminde "Bugün" etiketi bugünü kapsayan sütunda; bugün bir sprintin test haftasındaysa sütunlardan önce o sprintin adıyla yazılır.

**Bulunabilirlik ve geri alma**
- Planlama'daki "RC planı" sekmesi her zaman görünür. Projede RC adlı sprint yoksa sekme nedenini söyler ve önümüzdeki sprintleri (proje takvimiyle aynı başlangıçtan) RC1, RC2 … olarak tek tıkla adlandırmayı önerir; "Haftayı bitir" böylece bulunur. Yanlış yeri gösteren ipuçları düzeltildi.
- Zaman çizelgesinde sprint işlemleri menüsü altta yer yoksa yukarı açılır, Esc ile kapanır.
- Proje sahipliği değiştirilince (klasik Portföy dahil) "Geri al" sunulur; geri alma denetim kaydına yazılır. Kendi projesini devreden ya da sahipsiz bırakan kullanıcıya önceden onay sorulur.

**Çalışma alanı adı**
- Sol üstteki "… çalışma alanı" yazısı Yönetici konsolu › Uygulama › Çalışma alanı adı'ndan girilir; bulutla bütün kullanıcılara gelir, yalnız yönetici değiştirir. Kurum ve ekip adı depoda tutulmaz. Supabase'de bir kez `supabase/schema.sql` yeniden çalıştırılmalıdır.

**Çevrimdışı açılış ve dış kaynak**
- Derlenmiş uygulama bağlantı yokken son kopyasıyla açılır (servis çalışanı önce ağı dener). Yalnız uygulama dosyaları önbelleğe alınır; API yanıtları ve kişisel veri alınmaz.
- Uygulama simgesi dış siteden yüklenmiyor; yerel simge kullanılır.

## v3.28.0

**Kurumsal veri ve erişim güvenliği**
- Kuruma ait plan dosyaları, örnek çıktılar ve test verileri depodan çıkarıldı. RC planı dışa aktarımı yalnız projeye içe aktarılan plandan beslenir; depoda boş bir Excel şablonu kalır. Gömülü referansa dayanan projelerde güncel plan Excel'i Planlama › RC planı › "Excel'den içe aktar" ile yeniden alınmalıdır. Bu yapılmazsa çıktıda faz planları, grup adları ve test doldurma yer almaz.
- AI erişimi sunucuda çalışma alanı üyeliği, rol izni (`ai.use`) ve çalışma alanının AI politikasıyla denetlenir. AI politikası ve rol izinleri yalnız tam kapsamlı erişim yöneticisi tarafından değiştirilebilir. Supabase'de bir kez `supabase/schema.sql` yeniden çalıştırılmalıdır.
- Kurumsal kurulumda (`PLANASISTAN_INTEGRATION_WORKSPACE_ID`) AI yalnız onaylı HTTPS adreslerine bağlanır. Görsel gönderimi ve kişisel tarayıcı anahtarları varsayılan olarak kapalıdır. Jira için HTTPS ve proje izin listesi zorunludur; hesap bazında okuma ve yazma izni verilebilir. Sağlayıcı yönlendirmeleri izlenmez.
- İstemci IP'si sahte `X-Forwarded-For` başlığından okunmaz, zamanlanmış görev anahtarı sabit zamanda karşılaştırılır.
- Jira kayıt bağlantısının kökü yetkili oturuma sunucudan gelir. Jira sunucusu yapılandırılmamış kurulumlarda Jira bağlantı ikonları görünmez.
- Herkese açık Wrapped bağlantıları varsayılan olarak kapalıdır (`VITE_ENABLE_PUBLIC_WRAPPED_SHARING=1` ile kişisel kurulumda açılır).
- CI, depoyu ve derleme çıktılarını kurum adları, kurum tanımlayıcıları, anahtar kalıpları, belge ve arşiv dosyaları için tarar; görselleri OCR ile okur. Bağımlılıklar `npm audit` ile denetlenir.

**Sunucu güvenliği**
- Ortam değişkenindeki Jira jetonu, AI anahtarı ve SMTP parolası yalnız tanımlandıkları adrese gider. Önceden yönetici panelinde iki adımda (önce yeni adres ve sahte jeton, sonra boş jeton) ortamdaki gerçek jeton başka bir adrese gönderilebiliyordu. Adres değişince yeni adrese ait jeton, anahtar ya da parola girilmesi gerekir.
- Entegrasyon uçları (Jira, bildirim) başka sitelerden gelen istekleri reddeder; istek gövdesi yalnız JSON kabul edilir.
- Masaüstü sürümünde yerel sunucu yalnız kendi sayfasından gelen API isteklerini kabul eder. Bozuk bir adres isteği sunucuyu artık kapatmaz.
- Demo betiği (`supabase/demo_tum_roller.sql`) sabit yazılmış kişisel bir hesabı bütün çalışma alanlarında yönetici yapıyordu. Artık e-posta ve tek bir çalışma alanı elle girilir.
- Bildirim e-postasının HTML gövdesinden bağlantı, görsel, form ve betik sunucuda atılır; yetkili bir hesap kurum içine gerçek görünümlü sahte e-posta gönderemez. Haftalık birleşik rapor değişmeden gider.
- SMTP bağlantısı 587 ya da 25 portunda şifreli (STARTTLS) olmak zorundadır. Kurum içi şifresiz aktarıcı için entegrasyon panelinde "Şifresiz bağlantıya izin ver" açılır.
- Supabase tanımlıyken Jira, e-posta ve Teams istekleri kişinin rolüyle yetkilendirilir. Ortak erişim kodu (`AI_ACCESS_TOKEN`) entegrasyonlarda yalnız `AI_AUTH_MODE=token` açıkça yazılırsa geçer. **Yayın notu:** Supabase ve erişim kodu birlikte tanımlı kurulumda entegrasyonlar için `PLANASISTAN_INTEGRATION_WORKSPACE_ID` tanımlanmalıdır.
- Web sürümü ve masaüstü sürümü güvenlik başlıkları gönderir (içerik güvenliği politikası, çerçeveleme yasağı, `nosniff`): sayfaya dışarıdan betik eklenemez, sayfa başka bir sitede çerçeve içinde açılamaz.
- Kurum ön ayarı exe'ye yalnız depo özel (private) iken gömülür.

**Bulut veritabanı yetkileri** (`supabase/schema.sql` yeniden çalıştırılmalıdır)
- Ortak çalışma alanı kaydında her alanı yalnız yetkili rol değiştirir. Müdür ve PYB Sorumlusu personel, tahsis, izin ve ayarları değiştiremez; plan onayı, beklenti ve görüşme kararlarını yazmaya devam eder. Rol yetkileri, AI, görünüm ve şema ayarlarını erişim yöneticisi; bölüm, rol kataloğu ve ünvanları veri havuzu yetkisi olan; rapor ayarlarını ve yayınlarını rapor denetçisi; PMO puanlarını sağlık puanı yetkisi olan değiştirir. PY tahsiste yalnız kendi projesinin, Bölüm Sorumlusu yalnız bölümünün satırlarını değiştirir; personel silemezler. İzinsiz değişen alan veritabanında eski hâlinde kalır.
- Notlar ve müşteri istekleri: PY yalnız sahibi olduğu projelerinkini, Bölüm Sorumlusu bölümünün çalıştığı projelerinkini görür; PY yalnız kendi projesinin notunu yazar. Önceden tüm projelere erişen her PY bütün projelerin notlarını okuyup değiştirebiliyordu.
- Yeni çalışma alanını yalnız kurulumdaki ilk kişi ya da bir çalışma alanının tüm kapsamlı erişim yöneticisi açar. Önceden kayıt olan her hesap alan açıp başkalarını e-postayla ekleyebiliyordu.
- PY yeni projeyi yalnız kendi adına açar; proje açma yetkisi sunucuda da denetlenir. Uygulama yeni projenin sahibini buluttaki üyelikten alır.
- Yeni üyeye sessizce tüm projeleri açan eski üye ekleme işlevi kaldırıldı. Demo hesabı (tüm roller) erişim ekranında işaretli görünür; kapsamı daraltılınca ya da yönetici erişimi kaldırılınca demo işareti de kalkar.
- Whiteboard'da canlı içerik yayınını yalnız panoyu düzenleyebilenler yapar; görüntüleyen yalnız varlığını bildirir, oyu kaydedilince diğerleri sunucudan okur. Proje kanalından gelen içerik uygulanmaz.
- `dogrula.mjs` e-posta doğrulaması kapalıyken hata verir: kapalıyken başkasının e-postasıyla hesap açılıp doğrulanmış sayılır.
- CI, şemayı gerçek PostgreSQL'de iki kez çalıştırıp rol ve kapsam kurallarını denetler (`supabase/test/`).

**Müşteri ve iç tanımlayıcılar**
- Müşteri kısaltması ve kurum içi Jira proje anahtarları kaynak koddan, testlerden ve belgelerden çıkarıldı; örneklerde `DEMO` / `ORNEK` kullanılır. PoC bulgu takip içe aktarımı ve plan Excel'i modülleri yeni adlarla (`utils/pocFindings.ts`, `utils/pocProject.ts`, `utils/export/pocPlan/`) çalışır.
- Daha önce içe aktarılmış projeler yeniden içe aktarımda aynı görevlerle eşleşir; eski kimlikler korunur, yeni kayıtlar `poc-` önekiyle açılır. MCP `export_excel` aracı `rc-plan` şablonunu ve eski şablon adını kabul eder.
- Üst bilgideki alt başlık "PLANLAMA", Kanban rozeti "PLAN SİSTEMİ", kenar çubuğu metni "Ekip çalışma alanı" oldu.
- Yayın taraması müşteri kısaltmasını ve iç Jira anahtar biçimlerini de yakalar. Excel okuyucunun zip bağımlılığı (`unzipper`) zip içinden klasör dışına dosya yazdırma açığını kapatan 0.12.5 sürümüne yükseltildi; `npm audit` uyarısı kalmadı.

**Kurum ön ayarı (`PLANASISTAN_KURUM`)**
- Kurumsal AI ağ geçidinin adresi ve kurum sertifika zinciri depoda değil, gizli bir ortam değişkenindedir. Web'de Vercel ortam değişkeninden okunur, exe'ye derlemede GitHub gizli değişkeninden gömülür. Ayrıntı: `docs/GUVENLIK_VE_KURUM_KURULUMU.md`.
- Sertifika zinciri yalnız ön ayardaki alan adlarına giden AI ve Jira isteklerinde kullanılır. Kurum ağındaki AI ve Jira bağlantıları ek ayar gerektirmeden çalışmaya devam eder.
- Eski sürümlerin kaydettiği kurumsal sağlayıcı ayarı (sunucu ayarı, ortam değişkeni, tarayıcı bağlantısı) yeniden kurulum gerektirmeden **Kurumsal ağ geçidi** olarak okunur. Yönetici konsolundaki hızlı kurulumda adres boş bırakılabilir.
- Müşteri toplantılarında kurum merkezi için eski sürümlerin sakladığı yer bilgisi "Kurum merkezi" olarak okunur.

## v3.27.2

**RC planı: "Haftayı bitir" plan Excel'i olmadan çalışır**
- Plan Excel'i içe aktarılmamış projede "Haftayı bitir" artık dosya sormaz: plan ekrandaki takvimden kurulur (işler ve RC pencereleri Jira etiketlerinden, kişiler, yükler ve test atamaları takvimden) ve akış doğrudan açılır.
- Bitirilen hafta, rapor ve yeni hafta bu planın üzerine kaydedilir; sonraki haftalarda da aynı plan kullanılır. Excel'den içe aktarma isteğe bağlı olarak durur.

## v3.27.1

**RC planı: "Haftayı bitir" düğmesi hep görünür**
- Düğme artık yalnız plan Excel'i içe aktarılmış projede değil, RC takvimi olan her projede Planlama › RC planı'nın başında görünür.
- Plan henüz içe aktarılmadıysa "Haftayı bitir" önce biten haftanın plan Excel'ini sorar; "Uygula ve haftayı bitir" ile içe aktarım uygulanır ve akış (son durum → rapor → yeni hafta) hemen açılır.
- Akış açılamıyorsa (düzenleme yetkisi yok, takvim son haftada) düğme pasif kalır ve nedeni altında yazar.

## v3.27.0

**RC planı: Haftayı bitir (son durum → rapor → yeni hafta)**
- Planlama › RC planı'nda "Haftayı bitir · RC3": haftanın sonunda üç adımlı akış açılır. Hafta bitirilmeden tarih ilerlediyse ekranın başında hatırlatma çıkar; biten hafta akışın içinde değiştirilebilir.
- **1. Son durum:** biten haftanın işleri Jira'dan okunur ve her iş için karar önerilir; karar ve bitiş RC'si satırda düzeltilebilir (tamamlandı, testte, test bekliyor, yeni haftaya devrediyor, planı değişti, Havuz'a, plana uygun). Elle düzeltilen satır işaretlenir; Jira'dan farklı verilen durum plan kilidiyle korunur.
- Jira etiketleri belirleyicidir: RC3 duruyorken yanına RC4 (ya da başka bir etiket) eklendiyse iş RC3'te başlayıp RC4'e **sarkmış** sayılır (RC3–RC4); RC3 yerine RC4 yazıldıysa **planlama değişmiş** sayılır (yalnız RC4). Yalnız RC3 kalan açık iş yeni haftaya devreder; RC etiketi kaldırılan iş Havuz'a önerilir.
- Jira durumu: Closed → tamamlandı, Testing → test sürüyor, Resolved → geliştirme bitti, test bekliyor. Takvimde Testing'deki iş yeni haftaya geliştirme olarak devretmez; RC'sinde "✓ … · testte" görünür.
- Testler ve yeni açılan kayıtlar Proje ayarları › Jira › **RC planı · haftayı bitir** filtresinden okunur (açık ve kapalı tüm kayıtlar). Planda olmayan kayıtlar listelenir, işaretli olanlar plana eklenir (RC etiketi varsa o haftaya, yoksa Havuz'a).
- **2. Rapor:** tamamlanan / biten haftanın işi (oran), testte, devreden, planı değişen, Havuz'a alınan, yeni kayıtlar, test durumu ve yeni haftanın kişi yükü. Haftanın notu eklenir; rapor kopyalanır ya da Markdown olarak indirilir. Raporlar yeni "Hafta raporları" sekmesinde saklanır.
- **3. Yeni hafta:** yeni haftanın işleri, devam eden işler, test atamaları ve yükü gösterilir; "Yeni haftayı başlat" ile uygulanır. Takvimde "bu hafta" artık başlatılan haftadır; biten haftanın takvimi kararlar öncesi hâliyle "Anlık görüntüler"e saklanır.
- Yük: kapanan ya da teste geçen işin yeni hafta ve sonrasındaki geliştirme yükü silinir; devreden ve planı değişen işlerin kalan eforu yeni haftalarına taşınır. Plana uygun işlere dokunulmaz. Aynı hafta yeniden bitirilirse uygulanmış değişiklikler tekrarlanmaz.

## v3.26.0

**Wrapped: sunumun tamamı video olarak iner, şarkı sona dek çalar**
- "Sunumu video olarak indir" artık ekran paylaşımı istemez: kurum tarayıcısında ekran paylaşımı kapalı olsa da video üretilir.
- Videoda bütün slaytlar uygulamadaki sırası ve süresiyle yer alır; üstte ilerleme çubuğu dolar, slaytlar arasında yumuşak geçiş olur. Oynat/kapat düğmeleri videoya girmez.
- Şarkı, şarkı slaytı açılınca yöneticinin seçtiği saniyeden başlar ve videonun sonuna dek çalar (parça daha kısaysa parçanın sonuna dek); sonda yavaşça kısılır. Şarkının çaldığı yer videoda bellidir: şarkı slaytından sonra altta "♪ Şarkı — Sanatçı" etiketi durur.
- Hazırlık iki adımdır: önce slaytlar hazırlanır, sonra video gerçek zamanlı kaydedilir (sunum ~3 dakikaysa ~3 dakika). İlerleme düğmede görünür; "İptal" ile durdurulabilir. Kayıt sürerken sekme açık kalmalıdır.
- Video 1080×2012 (hikâye oranı); tarayıcı MP4 kaydedebiliyorsa MP4, değilse WebM iner. WebM'e süre bilgisi yazılır, oynatıcıda ileri sarılabilir. Video tarayıcıda üretilir, hiçbir yere gönderilmez.
- Uygulama içinde oynatılan hikâyede de şarkı, şarkı slaytından sunumun sonuna dek çalar; son slayt süresini doldurunca yavaşça kısılır. Şarkı slaytının gerisine dönülürse durur, yeniden gelinince baştan başlar. Yönetici ekranındaki "kaç saniye çalsın" ayarı kalktı; başlangıç saniyesi duruyor.
- Şarkı slaytı yeniden tasarlandı: başlık "Bu yıl senin şarkın", dönen plak, oynayan ekolayzır, büyük şarkı adı; yöneticinin yazdığı satır şarkının altında vurgulu bir kartta. "… kez çalındı" sayısı kalktı.
- Şarkı çalarken hikâyenin altında, sayfa sayacının yerinde ekolayzırlı "şimdi çalıyor" etiketi durur. Videodaki etiketin ekolayzırı şarkının sesiyle oynar.
- Açılış slaytı yenilendi: "Bu yıl Spotify listeni Instagram'da paylaşamadıysan ya da liste beklediğin gibi gelmediyse… Üzülme, daha kötü haberim var: Jira Wrapped seninle!"

## v3.25.0

**Pazartesi check-up'ı**
- Pazartesi 09.00–12.00 arasında projeye girildiğinde "Haftalık check-up" kendiliğinden açılır (proje başına haftada bir kez). Proje menüsünden (⋯ › Haftalık check-up) her zaman açılabilir.
- Geçen haftanın RC planı Jira'dan okunur: o RC etiketini taşıyan bütün kayıtlar. Üstte tek cümlelik durum (RC sürüyor / bitti, kaç kayıt açık), ilerleme çubuğu ve dört sayı: planlı, geçen hafta kapanan, plan dışı yeni, açık (RC bittiyse devreden).
- Altında üç kısa liste: geçen hafta kapananlar, plan dışı yeni kayıtlar (RC başladıktan sonra açılıp RC etiketine girenler) ve açık / devreden kayıtlar (önce sürenler). Uzun listeler 8 kayıtta kısalır. Bu haftanın RC'si ayrıca tek satırla gösterilir.
- Kayıt kodu projede bir göreve karşılık geliyorsa görev ayrıntısını açar, değilse Jira'daki kaydına gider.
- Sprint adları (RC1, RC2 …) ve projenin Jira anahtarı tanımlı projelerde çalışır.

**Wrapped**
- Buluttaki şarkılar masaüstü sürümünde (exe) de çalar. Atanmamış şarkılar da (postman, ring …) bulutta aranır; ses klasöründeki dosya önce gelir. Bulut oturumu kapalıysa slayttaki not bunu söyler.
- Jira'dan yılın çalışma kayıtları okunurken hız sınırına takılınca istek bekleyip yeniden denenir; çalışma kaydı okumanın sunucuda kendi sınırı var (dakikada 60). "Çok fazla istek" yüzünden saklanan kayıtlara düşülmez.

## v3.24.0

**Wrapped şarkıları web sürümünde de çalar**
- Yönetici konsolu › Wrapped › "Ses yükle": mp3, m4a, aac, ogg, wav ya da webm dosyası (en çok 25 MB) buluta (Supabase Storage) yüklenir. Birden çok dosya aynı anda seçilebilir. Yüklenen ses şarkı listesine kendiliğinden eklenir; Kaydet ile saklanır.
- Buluttaki sesler aynı ekranda boyutlarıyla listelenir, şarkı yapılabilir ya da silinebilir. Şarkının dosya satırı sesin nerede olduğunu gösterir: klasörde, bulutta ya da ikisinde. Hiçbirinde yoksa uyarı verir.
- Kişinin Wrapped'ı, önizleme (Dinle) ve sunum videosu sesi buluttan indirir. exe önce `planasistan-sesler` klasörüne bakar; klasörde olmayan dosya buluttan gelir.
- İndirilen videoda şarkının yöneticinin seçtiği kısmı çalar (sunum videosunda ayarlanan süre, özet kartı videosunda en çok 12 sn). Bağlantıyla paylaşılan kartta, bağlantı oturumsuz açıldığı için kısa ton çalar.
- Şarkı dosyası bulunamazsa slayttaki not artık "ses klasöründe ve bulutta yok" der.
- Sesleri çalışma alanının her üyesi oturumuyla dinler; yükleme ve silme tüm projelere erişen üyelere açıktır. Bağlantı herkese açık değildir.
- Supabase'de bir kez `supabase/schema.sql` yeniden çalıştırılmalıdır (`wrapped-sounds` bucket'ı ve erişim kuralları).

## v3.23.0

**Jira eşitlemesi: kaynağın tamamı, ilerlemesiyle**
- "Jira'dan güncelle" (pano, planlama) ve aralık eşitlemesi artık kaynağın (proje / etiket / kayıtlı filtre) tamamını okur. 1.000 kayıtta bir çıkan "Sıradaki 1.000 kaydı al?" sorusu kalktı.
- Eşitleme sürerken ekranın altında ilerleme paneli: aşama (Jira kaynağı okunuyor, bağlı kayıtlar okunuyor, Jira'ya yazılıyor), "2.000 / 2.818 kayıt" sayacı ve çubuk. Jira Cloud toplam bildirmediği için orada yalnız okunan sayı görünür.
- "Durdur ve okunanları uygula" okumayı o sayfanın sonunda keser; o ana dek okunan kayıtlar uygulanır.
- Sonuç metni kaynaktan ne kadarının okunduğunu açıkça yazar: "kaynaktaki 2.818 açık kaydın tamamı okundu". Eşitleme kaynaktan yalnız açık kayıtları okur; uygulamadaki bağlı kayıtlar kapansa da ayrıca güncellenir.
- Otomatik eşitleme ve asistanın eşitlemesi arka planda çalıştığı için soru sormadan 5.000 kayıtta durur (önceden 1.000); kalanı için "Jira'dan güncelle" yeterli.
- Okuma sırasında Jira'da kapanan kayıtlar sayfaları kaydırırsa aynı kayıt iki kez alınmaz.

## v3.22.0

**Wrapped: slaytlar yönetici konsolundan düzenlenir**
- Yönetici konsolu › Wrapped › Slaytlar: hikâyedeki hazır slaytlar gizlenebilir ve sırası değiştirilebilir; "Varsayılan düzen" ilk hâline döndürür.
- "Yeni slayt ekle" ile yöneticinin kendi slaytı: üst satır, başlık, metin, simge ve 9 renkten biri. Metinde `{ad}`, `{saat}`, `{görev}`, `{seri}`, `{enYoğunAy}`, `{persona}` gibi alanlar kişinin kendi verisiyle dolar. Yazarken örnek kişiyle canlı önizleme gösterilir.
- Düzen çalışma alanında tutulur, bulutla herkesin Wrapped'ına aynı biçimde uygulanır ve sunum videosuna da girer. Değişiklik denetim günlüğüne yazılır.
- Şarkı slaytı gizlenirse şarkı çalmaz. Kişide verisi olmayan hazır slaytlar eskisi gibi kendiliğinden atlanır; özet kartı sırada yoksa hep sonda kalır.
- Yönetici konsolundaki "Wrapped şarkıları" bölümünün adı "Wrapped" oldu; slaytlar ve şarkılar aynı ekranda.

## v3.21.0

**Dashboard: tahmini aşan işler**
- Yeni bileşen "Tahmini aşan işler" (Bileşen ekle › Listeler): worklog'larla girilen harcanan süresi Jira'daki ilk tahmini (Original Estimate) %25'ten fazla aşan kayıtlar. Her satırda görev kodu, ad, sorumlu, durum (Geliştirmede, İncelemede, Testte, Çözüldü, Kapandı…), tahmin, harcanan ve aşım (% ve saat); en çok aşan üstte.
- İlk 10 kayıt görünür; fazlası "Tümünü göster" ile aynı yerde tam listeye açılır.
- Bileşen ayarında aşım eşiği (%), açılışta gösterilen satır sayısı ve süzgeç: etiket (ör. yalnız RC3), hariç etiket, epic, atanan, yalnız açık kayıtlar ve yeni **durum** süzgeci (ör. yalnız Çözüldü ve Kapandı). Durum süzgeci diğer bileşenlerde de kullanılabilir; Efor durumu ve Jira darboğazları da artık süzülebilir.
- Genel bakış ve PoC şablonları Jira tahmini olan projelerde bileşeni kendiliğinden ekler; kayıtlı dashboard'a "Bileşen ekle" ile eklenir.

**Jira durumları: In Review → İncelemede, Testing → Testte**
- Jira'daki "In Review" uygulamada artık "İncelemede" (önceden "Kod İncelemede"), "Testing" "Testte" olarak görünür. Türkçe ya da eş adlar ("İncelemede", "Kod İncelemede", "Code Review"; "Testte", "In Test") aynı duruma düşer; ekip panosundan gelen "İncelemede" de Jira'daki "In Review" ile aynı durumdur.
- Varsayılan proje panosunda İncelemede kendi kolonunda (Devam Ediyor ile Testte arasında); önceden "Devam Ediyor" kolonuna düşüyordu. Panosu kaydedilmiş projelerde kolonlar değişmez, gerekirse pano ayarından İncelemede kolonu eklenir.
- Durum yüzdeleri ve PoC katsayıları eş adlarda da uygulanır (ör. İncelemede için girilen yüzde Jira'da "In Review" olan kayda da).

## v3.20.0

**Jira: 1000'den fazla kayıt kademe kademe alınır**
- "Jira'dan güncelle" (pano, planlama) ve aralık eşitlemesi, kaynaktan (proje / etiket / kayıtlı filtre) 1000'er kayıtlık kademelerle okur. Kaynakta kayıt kaldıkça "Sıradaki 1.000 kaydı al" ya da "Burada bitir" diye sorar; devam edilirse kaldığı yerden sürer. Bitirilirse o ana dek alınanlar uygulanır.
- Önceden kaynaktan en çok 1000 kayıt alınıyordu ve eşitleme her seferinde baştan başladığı için aynı 1000 kayıt geliyordu.
- Otomatik eşitleme ve asistanın eşitlemesi soru sormaz, ilk 1000 kayıtta durur. Uygulamada zaten Jira anahtarı olan görevler eskisi gibi sınırsız güncellenir.

**Wrapped: sunumun tamamı videoya iner**
- "Sunumu video olarak indir", hikâyenin bütün slaytlarını (≈ slayt sayısı × 7 sn) yılın şarkısıyla birlikte videoya kaydeder. Hikâye baştan sona kendiliğinden oynar; görüntü yalnız hikâye kutusundan alınır, denetim düğmeleri videoya girmez. Esc ya da "İptal" kaydı durdurur.
- Tarayıcı kayıt için bir kez "bu sekmeyi paylaş" izni ister (Chrome / Edge yalnız bu sekmeyi önerir). Kayıt tarayıcıda kalır, hiçbir yere gönderilmez.
- Sekme kaydı olmayan tarayıcılarda yalnız özet kartının kısa videosu hazırlanır ve bu ekranda yazar.

**Wrapped: şarkı birkaç slayt boyunca çalar**
- Şarkı, şarkı slaytı açılınca başlar ve sonraki slaytlarda da süresi dolana dek çalmaya devam eder; şarkı slaytının gerisine dönülünce ya da hikâye kapanınca durur.
- Varsayılan süre 25 sn (≈ 3–4 slayt); yönetici 3–60 sn arası ayarlayabilir.

## v3.19.0

**Wrapped: bağlantıyla paylaş**
- "Bağlantıyla paylaş" düğmesi, yalnız Wrapped kartını gösteren bir bağlantı üretir (Kopyala, Paylaş, Önizle). Bağlantıyı açan kişi kartı animasyonu ve kısa tonuyla oynatır; sayfa uygulamadan ayrı derlenir, uygulamanın kodu yüklenmez, uygulamaya giden bağlantı ya da düğme yoktur, giriş istenmez.
- Kartın bilgileri bağlantının `#` kısmındadır: sunucuya ya da veritabanına kaydedilmez, sunucu günlüklerine de düşmez. Bağlantı yalnız paylaşılan kişide olur, ama iletilebilir ve geri alınamaz.
- Yılın görevleri (kod ve ad) varsayılan olarak bağlantıya yazılmaz; isteyen kutuyu işaretleyerek ekler. Görevler gizliyken görev kodu geçen espri de çıkarılır. Şarkı dosyası paylaşılmaz.
- Exe'den üretilen bağlantı yayındaki siteyi (pmasistance-mks-vj4h.vercel.app) açar; kök `VITE_SHARE_BASE_URL` ile değiştirilebilir.

**Wrapped: şarkı kendiliğinden çalar, süreyi yönetici ayarlar**
- Şarkı slaytı açılınca şarkı kendiliğinden çalar; slayt şarkı bitene dek ekranda kalır. Kullanıcıya "Çal" düğmesi, başlangıç ya da süre ayarı gösterilmez.
- Yönetici konsolu › Wrapped şarkıları: her şarkının kaçıncı saniyeden başlayacağı ve kaç saniye (3–30) çalacağı ayarlanır; "Dinle" slayttaki gibi çalar. Tarayıcıdan ses yükleme kaldırıldı; sesler yalnız exe'nin `planasistan-sesler` klasöründen gelir.

**Wrapped: video her zaman sesli iner**
- Chrome'da video kaydının boş çıkıp inmemesi düzeltildi (ses izi örnek taşımadan WebM kaydına veri yazılmıyordu).
- Video hazır olunca önizleme penceresi açılır: oynat, "İndir" ya da (destekleyen cihazda) "Paylaş". Video şarkıyla birlikte kaydedilir; tarayıcı sesli kaydı başlatamazsa sessiz video üretilmez, nedeni ekranda yazar.

## v3.18.1

**Wrapped: şarkılar ses klasöründen, yönetici kişilere atar**
- Ses dosyaları uygulamaya gömülmez. Exe ilk açılışta yanında `planasistan-sesler` klasörü ve `BENIOKU.txt` oluşturur; bu klasöre konan ses dosyaları (mp3, m4a, ogg, wav; dosya adı serbest) Wrapped'da ve indirilen videoda çalar.
- Yönetici konsolu › **Wrapped şarkıları**: klasördeki dosyalar listelenir, tek tıkla şarkı olarak eklenir (ad ve sanatçı dosya adından önerilir; "Sanatçı - Şarkı.mp3"). Şarkının adı, sanatçısı, simgesi, slayttaki satırı ve başlangıç saniyesi düzenlenir, "Dinle" ile önizlenir. Kişi atamalarında her kişiye bir şarkı seçilir; seçilmeyenlerin şarkısı eskisi gibi işin karakterine göre belirlenir.
- Atama çalışma alanında (bulutla herkese) saklanır; yalnız şarkının adı ve dosya adı tutulur, ses dosyası değil. Dosya her bilgisayarın klasöründe aynı adla bulunmalıdır; bulunmazsa slaytta uyarı çıkar ve kısa bir ton çalar.
- Klasördeki `postman.mp3`, `ring.mp3` … gibi şarkı kimliği adlı dosyalar atanmamış kişilerin otomatik şarkısında çalar. Uygulama içinden yüklenen ses de (tarayıcıda) çalışmaya devam eder.
- Not: Tarayıcıda yüklenen ses adres başına saklanır; Vercel'deki sayfada yüklenen ses exe'de (localhost) görünmez.

## v3.18.0

**Zaman çizelgesi: kulvarlar ve filtreler (Jira "Base Swimlanes")**
- Kulvar: kişi (assignee), ekip, epic, üst kayıt (story), kayıt türü, durum ya da etiket. Kulvarlar sprint sütunlarına bölünür, açılıp kapanır; sürükle-bırak her hücrede çalışır.
- Filtreler: ekip, kişi, tür, durum, etiket (çoklu seçim), anahtar / ad / kişi araması ve "Yalnız açık işler". Filtre yalnız gösterimi daraltır; kapasite ve yük bütün görevlerle hesaplanır. Seçim proje başına bu tarayıcıda hatırlanır.

**Wrapped: yılın şarkısı, kısa espriler ve paylaşım kartı**
- "Yılın en çok çalan şarkısı" slaytı işin karakterine göre seçilir: posta işleri "Bak Postacı Geliyor", toplantı / koordinasyon "Teams Zil Sesi (Uzun Versiyon)", hata ağırlıklı "Bug'lar Uyumaz", acil işler "Acil, Çok Acil, En Acil", gece mesaisi "Gece Yarısı Commit'i", diğerleri "Klavye Tıkırtısı". "Çal" düğmesi varsayılan olarak tarayıcıda üretilen kısa bir ses çalar (kapı zili, zil tınısı, klavye …).
- "Kendi sesini ekle": her şarkıya kullanıcı kendi ses dosyasını (mp3, m4a, ogg, wav) yükleyebilir, başlangıç saniyesini seçebilir. Dosya depoya / sunucuya gönderilmez, yalnız o tarayıcıda (IndexedDB) saklanır; aynı şarkıyı alan herkes için o tarayıcıda bu ses çalar (en çok 12 sn, sonu yumuşak kısılır).
- "Kısa kısa" slaytı: görevlerle ilgili en çok dört tek satırlık espri ("… artık resmi bir ilişki", "saat mi tutuyorsun, metronom mu?", "Spam filtresi seni de az kalsın filtreliyordu" …).
- "Video olarak indir": saat sayacı, persona, istatistikler, yılın görevleri, yılın şarkısı ve bir espri sırayla beliren ~12 sn'lik 1080×1920 hikâye videosu; arka planda yılın şarkısı çalar (yüklenmiş ses ya da üretilen ton). Chrome / Edge / Safari MP4 (H.264), Firefox WebM kaydeder; video kaydı olmayan tarayıcıda son kare PNG olarak iner.

**Yeni sürüm uyarısı**
- Açık sekme yeni sürüm yayınlandığında "Yenile" uyarısı gösterir; eski sekme buluta eski biçimde kayıt yazmaz.

## v3.17.0

**Wrapped: ekibe göre ayırt edici personalar**
- Persona artık sabit eşiklerle değil ekibe göre seçilir: her özellikte kişinin ekipteki yüzdelik sırası puandır, herkesin ortak özelliği (ör. hep 08–17 arası, her iş günü kayıt) kimseyi ayırt etmez. Mümkün olduğunca herkes farklı persona alır; ekipte en uç olana "Ekipte bu konuda bir numara sensin." eklenir. Üç kişiden küçük ekipte eşiği en çok aşan özellik seçilir.
- Yeni personalar: Canlı Yayın (aynı gün giriş), Arkeolog (günler sonra giriş), Cuma Toplayıcısı (haftayı Cuma toplu girme), Ay Sonu Koşucusu, Kâhin (işten önce giriş), Titiz Kâtip (günde çok parça), Tek Kalem Ustası (günü tek kayıtla kapatma), İsviçre Saati (tam 8,0 saat), Fazla Mesai Kahramanı, Dakika Avcısı (yuvarlanmamış süreler), Romancı (uzun notlar), Sessiz Sinema (notsuz kayıt), Gizemli Kayıp (kayıtsız iş günleri), Çok Kulvarlı (günde çok görev). "Şafak Sökücü" artık 08:00'den önce başlayan kayıtlara bakar; "Maratoncu" kaldırıldı.
- Yeni slaytlar: Kayıt stilin (parça/gün, tam 8 saat, dakika hassasiyeti), Ne zaman yazıyorsun? (aynı gün oranı, ortalama gecikme, favori giriş günü, tek seferde en çok kayıt, en eski kazı), Sessiz günler (kayıtsız iş günü, en uzun sessizlik), Not defterin (not oranı, ortalama uzunluk, en uzun not). Saat dağılımı slaytı yalnız saatler gerçekten dağınıksa gösterilir.
- Jira worklog'unun girildiği an (`created`) sunucudan geçirilir ve görevdeki worklog özetinde saklanır; yoksa son düzenleme (`updated`) kullanılır.
- Sessiz Sinema: notsuz kayıtların yanında üç kelimeden kısa notlar da sayılır (Jira anahtarı kelime sayılmaz); Not defterin slaytı notlu kayıtlarda ortalama kelimeyi gösterir.
- **Yılın ödülleri** (persona gibi tek kişiye değil, eşiği geçen herkese): ⚡ Dinamo (ocaktan ya da katılımdan bu yana kapasite kullanımı ortalama %80 ve üstü; kapasite zaman çizelgesiyle aynı: AA, izinler, arife yarım günleri), 🌱 Hızlı Başlangıç (ekibin ilk kaydından en az 45 gün sonra başlayan), ✅ Kusursuz Yoklama (kayıtsız iş günü yok), 🏃 Maratoncu (60+ iş günü kesintisiz). Ödüller özet kartında, kişi listesinde ve hikâyede "Yılın ödülleri" slaytında.
- Sonradan katılana "Hoş geldin — Kısa sürede çok şey başardın" slaytı: katıldığı ay, o günden beri saat ve görev, iş günü başına saat ve buna göre ekipteki sıra (toplam saat sıralaması yeni gelene haksızlık eder).
- Doluluk slaytı: aylık kapasite kullanımı, %80 çizgisiyle.
- **Etiketler:** "Etiketlerin" slaytı (yılın etiketi, en çok zaman harcanan 5 etiket, farklı etiket sayısı) ve **etiket şampiyonu** (ekipte bir etikete en çok emeği veren; en az bir rakip olan etiketlerde). Yeni personalar: 🧯 İtfaiyeci (acil / hotfix / kritik / prod etiketli işlerde geçen zaman), 🏷️ Etiket Koleksiyoncusu.
- **Öncelik:** "Öncelik karnesi" slaytı (Jira önceliğine göre saat dağılımı, Blocker + High payı, el atılan blocker kaydı sayısı). Yeni personalar: 🚨 Kriz Masası (Blocker/High işler), 🦺 Görünmez Kahraman (düşük öncelikli işler). Etiket ve öncelik, projede karşılığı olan görevlerden gelir.
- Klasik arayüzün üst menüsüne Wrapped sekmesi eklendi.

## v3.16.0

**Wrapped: Jira çalışma kayıtlarından yıl özeti**
- Sol menüde yeni **Wrapped** ekranı (komut paletinde "Wrapped", asistanda `wrapped` ekranı): kişinin yıl boyunca Jira'ya girdiği worklog'lardan Spotify Wrapped tarzı özet ve tam ekran hikâye (dokun / ok tuşlarıyla geç, duraklat, Esc ile kapat; hareket azaltma tercihine uyar).
- Hikâyede: toplam saat ve eğlenceli karşılıkları, farklı görev sayısı ve "tek seferlik hit"ler, yılın bir numaralı görevi ve ilk 5, tür ve bileşen dağılımı, aylık ritim ve favori gün, yılın en dolu günü, saat dağılımı (en erken / en geç kayıt), kesintisiz iş günü serisi, en uzun soluklu görev, hafta sonu ve resmî tatil mesaisi, çalışma notlarından "yılın kelimesi", en sık düet yapılan kişi, en çok emek verilen görevler ("en büyük hayran"), ekipteki sıra (yalnız ilk yarıdaysa), tek kayıtta en uzun seans, yılın ilk ve son kaydı, persona (Gece Yarısı Mimarı, Şafak Sökücü, Bug Avcısı, Odak Ustası, Çok Yönlü Gezgin, Maratoncu, Hafta Sonu Kahramanı, İstikrar Abidesi) ve paylaşılabilir özet kartı; "Özeti kopyala" metin olarak panoya alır.
- Proje yöneticisi "Kimin yılına bakalım?" listesinden projelerinin kayıtlarında görünen herkesi seçer; diğer kullanıcılar yalnız kendi yılını görür (görünürlük zaman çizelgesiyle aynı). Yıl ve proje seçilebilir.
- Veri yıl boyunca ay ay çekilir (500 kayıt sınırına takılan dönem ikiye bölünür); Jira yoksa görevlerde saklanan worklog'lar kullanılır. Kayıt yoksa "Örnek veriyle önizle" kaydedilmeyen örnek veriyle ekranı gösterir.
- Görev kodları `TaskKeyButton` ile ayrıntıyı açar; projede karşılığı olmayan anahtarlar Jira bağlantısıdır.
- Görsel dil poster tarzı: düz ve doygun zeminler (mor, mavi, turuncu, neon yeşil, pembe, turkuaz, sarı, kırmızı, siyah), açık zeminlerde koyu yazı, her slaytta farklı yerleşen büyük geometrik şekiller (daire, halka, leke, hap, şerit, dalga, nokta deseni) ve kumlu doku; şekiller slayt değişince yeniden girer, hareket azaltma tercihinde durağandır.

## v3.15.0

**RC planı (Planlama › RC planı)**
- Güncel plan Excel'i (PoC şablonu / final) "Excel'den içe aktar" ile uygulamaya alınır: fark önizlemesi (yeni görevler, sorumlu, efor, ilerleme, RC etiketi / sprint penceresi, faz grubu, yeni kişiler, katılım ve takım) gösterilir, onayla uygulanır. Haftalık yük (Excel "Yük"), test atamaları, kişi rol / kapasite / haftalık müsaitlik, görev bilgileri ve PoC kalemleri projede `rcPlan` olarak saklanır; içe aktarılan görevlere plan kilidi konur.
- Sekmeler: Özet (PoC skoru, takım doluluğu, iş sayısı ve kalan efor, RC takvimi), Haftalık takvim (kişi × hafta, yük/kapasite renkleri), Plan (takım → grup → iş, RC çubukları), Test (test haftası, sorumlusu, durumu), Kişi yükü, PoC (kalem bazında güncel karşılanma), Anlık görüntüler.
- "Bu haftanın görüntüsünü al": haftalık takvimin o haftaki hâli PoC skoruyla saklanır, sonradan aynı biçimde açılır.
- Durumlar canlıdır (Jira); plan saklanan haftalık yükten gelir. "Excel'e aktar" saklanan planla aynı dosyayı üretir.

**Kapasite: paralel test ayrı test ekibinde**
- Paralel testte test ayrı bir test ekibine (`planRules.testUnit`, ör. Destek) atanmışsa geliştiricinin sprint kapasitesinden test günleri düşülmez. 1 haftalık sprint + 5 gün paralel testte kapasite 0 çıkıyordu (Plan panosunda "107 / 0 gün").

## v3.14.0

**PoC şablonlu Excel dışa aktarımı**
- Görevler menüsündeki RC plan dışa aktarımı 13 sayfalık Excel üretir. Görev, kaynak, izin, PoC ve hedef verisi seçili projeden gelir.
- Güncel PoC skoru yalnız bugünkü duruma göre (projeksiyon yok); faz planları (Spam, Shared mailbox), test ekibi kapasite dağılımı ve kapasite tamamlama aktiviteleri referans üreteçle aynı kurallarla.

**Jira plan kilidi**
- Görevde alan bazlı plan kilidi (`planLock`: RC etiketi, sorumlu, efor, sprint sayısı …): Jira eşitlemesi kilitli alanları ezmez, farklı gelen değeri "Jira farkı" (`jiraPlanDiff`) olarak işaretler; eşitleme özetinde ve Excel Kontrol sayfasında görünür.

**RC ataması etiketten**
- Etiketi sprint adıyla eşleşen görevde (RC1 … RC6) bitiş sprinti etikettir; `sprintSpan` bitişten geriye sayılır ve `version` yüklemede etiketten türetilir. Takvimde sprint/süre değişince RC etiketi yeni bitişe taşınır.

**MCP plan araçları**
- `get_project`, `apply_plan_patch` (P/N yaması, dryRun fark listesi, plan kilidi), `set_resource_capacity`, `add_leave`, `export_excel` (şablonlu dosya), `restore_backup`. Yazan araçlar dryRun + `confirm` ister, yazmadan önce yedek alır (servis anahtarıyla `app_settings`, yoksa yerel klasör) ve sürüm (iyimser kilit) denetler.

## v3.13.1

**Proje takvimi: iş paketi = takım**
- İş paketi satırları takım satırıdır (EMS takımı, İstemci takımı, Destek takımı): hata kaydı satırı "Hata" yapmaz, satırda iş, hata ve kalan gün sayısı yazar; öncelik etiketi yalnız "Öncelik: N" etiketlerinden.
- Üst kayıtlar (ör. DEMO-12) ayrı satır değil, kendi takımının (bileşeninin) içinde alt özettir; bağlı kayıtları altında, bağlantı türüyle.
- Ekip yoğunluğu takıma göre bölümlenir; her takımın altında takım toplamı.
- Özet görev (MS Project "summary task"): uygulama içindeki bir görev, alt görevleri (outlineParentId) için özet olur; takvimde kendi takımında tek ve kesintisiz çubuk, kümülatif ilerlemeyle; parçalar altında sırayla.

## v3.13.0

**Proje takvimi: RC sürümleri ve test haftası (MS Project tarzı)**
- Adlı sprintler (ör. RC1–RC6) takvimde yayın kilometre taşı olarak görünür: sprint sonu cuma – pazar; testi sonraki pazartesi sürüm kurulumuyla başlar. Takvim (.ics) dışa aktarımında da yayın cuma–pazar olayıdır.
- Geliştirmesi bitmiş, testteki işler (Jira durumu Testing / Resolved) yalnız test yükü sayılır: geçen haftanın (ör. RC2) testleri bu hafta test ekibinin (Destek) yükünde görünür; atanan test ekibindeyse ona düşer.
- Test süresi = geliştirme × oran; oran takvimde değiştirilir, "orantılı" seçilirse 2 / 4 / 6 saat kademeleri kullanılmaz.
- "Takvime aktar" açılınca, kişilerin en yüksek yükünün üstünde planlanan haftalar uyarı penceresinde listelenir (iş gücü eksik planlama).
- Üst kayıt: Jira'da bağlantılarla (Child-Issue, Aktiviteler …) en az iki kaydı toplayan kayıt (ör. "Test Bulguları") genel takvimde tek satırdır; bağlı kayıtlar ekip yoğunluğunda kendi RC haftalarına dağılır, ayrıntıda her kaydın üst kaydı, bağlantı türü ve RC'si yazar.
- Sprint adları (RC3 gibi) iş paketi tahminine girmez.

**İş paketi = Jira bileşeni, Epic = Jira epic, Milestone = RC**
- Modern arayüzde eski "İş paketleri" kaydının adı Epic oldu (Jira epic'i; Proje › Diğer › Epic'ler, görev formu, pano kulvarı, dashboard, whiteboard, takvim). İş paketi artık Jira bileşenidir (Proje ayarları › İş paketleri · bileşen, görevin bileşenleri).
- Proje takviminde "İş paketi" görünümü Jira bileşenine, "Epic" görünümü Jira epic'ine, "Milestone (RC)" görünümü RC'ye (adlı sprint) göre gruplar; birden çok bileşenli kayıt test ekibininki dışındaki bileşende sayılır.
- Jira eşitlemesi epic bağlantısını (Server/DC: Epic Link alanı, adından bulunur ya da JIRA_EPIC_LINK_FIELD; Cloud: türü Epic olan üst kayıt) alır ve görevi uygulamadaki epic'e (Jira anahtarı eşleşen) bağlar.

**Proje takvimi: MS Project tarzı Gantt düzenleme**
- Grup satırları (iş paketi / epic / RC) özet çubuğudur; ▸ ile açılınca her görev kendi çubuğuyla görünür.
- "Planı düzenle"de görev çubuğu sürüklenerek taşınır; sol kenarından başlangıç, sağ kenarından bitiş değişir (sprint adımıyla, en çok 4 sprint). Klavyede ok taşır, Shift+ok bitişi, Alt+ok başlangıcı değiştirir; ayrıntıda süre seçilebilir.
- Otomatik planlama: bir işin bitişi ileri alınınca ardılları öncül bittikten sonraki sprinte kayar (kapatılabilir). Öncülü bitmeden başlayan iş kırmızı çerçeveyle işaretlenir.
- Taban çizgisi: kaydedilmemiş değişiklikte görevin kaydedilmiş yeri kesik çizgiyle görünür.
- Kilometre taşı yalnız RC'lerdir; Milestone etiketleri kilometre taşı sayılmaz (RC dışındaki işler "RC dışı").

**Testler sekmesi**
- RC'ye göre kulvarlar: her RC'nin geliştirme, yayın ve test haftası takvimle aynı; kartlarda RC ve test başlangıcı.

**Jira**
- Jira bağlantıları (tür, yön, karşı kayıt) eşitlemede görevlere alınır.

## v3.12.0

**Jira kayıtlarına bağlantı**
- Jira anahtarları Jira'daki kayıt sayfasını yeni sekmede açar (ör. DEMO-12). Görev kodu düğmesinin yanında Jira ikonu; görev listesi, pano kartı, görev ayrıntısı, çalışma gücü, sürüm planı, haftalık rapor ve test panosunda da bağlantı var. Projede karşılığı olmayan anahtarlar (başka projenin worklog'u gibi) bağlantılı etiket olarak görünür.

**Jira ayarları tek yerde: Proje › Diğer › Ayarlar › Jira**
- Jira projesi, alanlara göre kaynak ve kayıtlı filtre (planlama ve eşitleme, testler, kayıt geçmişi), yeni kayıt ekleme, otomatik eşitleme, kişi ekleme ve alan yönleri bu sekmede.
- Test panosu ve "Jira'dan geçmiş" aktarımı planlamadan farklı bir filtre kullanabilir.
- Planlama, pano ve testlerde ayar paneli yerine **Jira'dan güncelle** düğmesi ve ayarlara kısayol var.

**Uygulamadan Jira'ya etiket, bileşen ve sürüm**
- Etiketler, bileşenler ve düzeltme sürümü için "Uygulama → Jira" ya da "Çift yönlü" seçilebilir; görev ayrıntısındaki Jira panelinden tek tek de yazılabilir. Bileşen ve sürüm Jira projesinde tanımlı olmalı.

**Asistan sprint ekler ve siler**
- Asistan sona ya da bir sprintin önüne sprint eklemeyi, sprint silmeyi önerir (`oner_sprint`). Öneri onaylanmadan uygulanmaz ve geri alınabilir; silinen sprintin görevleri Havuz'a döner, sonraki sprintler kayar.

## v3.11.0

**Proje takvimi (Takvime aktar)**
- Planlama ve Zaman çizelgesinde **Takvime aktar**: sprint planı haftalık proje takviminde. Satırlar iş paketi (etiket), epic, milestone ya da kişi; çubuk işin başladığı ve bittiği sprint, içindeki açık renk bugünkü ilerleme. Hedefe yetişmeyen çubuk kesik çerçeveli; geçmiş sprintte kalan işler ayrıca sayılır.
- Her cuma sürümü ve o sürümde biten paketler ayrı satırda; hedef haftası test ve bulgu haftası, hedef tarih çizgiyle işaretli.
- **Ekip yoğunluğu**: kişi × hafta yükü; geliştirme, test ekibinin sürümden sonraki haftadaki test yükü ve bulgu sorumlusunun yükü birlikte. %100 üstü fazla mesai, en yüksek yükün üstü ayrı renkte; hücreye dokununca o haftanın görevleri.
- Özet kutuları (hedefe yetişen paket ve iş, kalan iş / kapasite, ek kapasite ihtiyacı, takvim dışı işler), hafta özeti, sprint planına göre plan eğrisi, ekip süzgeci (ör. EMS).
- **İş paketleri**: paket sayılan etiketler ve paket indirimi (ör. %20: aynı paketteki işler birlikte yapıldığı için kalan efor azalır) proje plan kurallarında. Panodan aktarılan yeni etiketler pakete eklenir; MCP plan kuralları aracı da bu iki ayarı yazar.
- Dışa aktarım: **Excel** (takvim, haftalık plan, ekip yoğunluğu, sürümler), **PDF** (A3 yatay yazdır) ve **Takvim (.ics)** (Outlook / Google Takvim: sürüm günleri, test haftası, paketler, hedef).

**Planı düzenle**
- Proje takvimi ve Zaman çizelgesi varsayılan olarak yalnız görüntülenir. **Planı düzenle** ile takvimde çubuklar sürüklenir, görevin sprinti ve sorumlusu değiştirilir; Kaydet plana yazar, Vazgeç bırakır.
- Zaman çizelgesinde sürükle-bırak, otomatik planla, sprint ekle / sil, toplu sprint, panodan aktarım ve takvim ayarı yalnız düzenleme kipinde. Vazgeç düzenleme başındaki plana döner.

**Pano: plan / gerçekleşen**
- Görevin termini yoksa planlanan tarih artık sprint planından (son sprintinin sürüm günü) okunur; önceden hedef sürümün bitişine yığılıyor, eğri son haftada dikleşiyordu.

**Düzeltmeler**
- Darboğaz planı küçük işi bölmüyor; bölünen işin her parçası en az 1 gün.
- MCP: görev planı (sprint, sprint sayısı, ilerleme, ekip tahmini) ve plan kuralları araçları.

## v3.10.0

**Sprint planı: darboğaz ısı haritası ve dengeleme**
- Zaman çizelgesinde **Darboğaz**: haftalık sürüm ritmiyle (her cuma sürüm, sonraki hafta test) kişi × hafta doluluk ısı haritası. Ekip toplamları, son sürüm ve hedef haftası işaretli; hücreye dokununca o haftanın görevleri açılır.
- Kapasite kişi bazında: haftanın iş günü (resmi tatiller düşülür), katılım, aylık izin ve odak katsayısı. Test ekibi (varsayılan Destek) sürümden sonraki hafta test eder; test ve bulgu eforu geliştirmenin %20'si, 2 / 4 / 6 saate yuvarlanır. Bulgular ekibin **bulgu sorumlusuna** yazılır.
- Üç senaryo: **Mevcut atama** (kim hangi hafta tıkanıyor), **Ekip içi dengeleme** (işi daha erken bitirebilecek kişiye kaydırma ve tek kişiye sığmayan işi bölme önerileri; seçilenler tek tıkla uygulanır), **Hedefe yetişecek kapasite** (her ekibe kaç geliştirici, test ve bulgu sorumlusu eklenmeli; milestone kapsamı seçilebilir).
- **Fazla mesai**: kişi başı ve kişiye özel en yüksek yük (%200'e kadar); %100'ü aşan kısım ısı haritasında ayrı renkle ve toplam gün olarak görünür.
- Plan kuralları (hedef tarih, test ekibi, oranlar, bulgu sorumluları, mesai) proje ayarında saklanır; ekip aynı kuralı görür.
- **Otomatik planla** artık aynı kuralları kullanır: kişi kapasitesi, öncül, test ve bulgu adımı; hedefe yetişmeyen görevler nedeniyle listelenir. **Planı sprintlere yaz** görevleri hesaplanan sprintlere yerleştirir.

**Görev ilerlemesi**
- Görevde elle girilen **ilerleme %** ve **ekip tahmini** (ör. "2-3 gün"). Girilmezse durumdan otomatik: geliştirmede %50, testte / incelemede %75, tamamlananda %100. Projede durum yüzdeleri tanımlıysa onlar geçerlidir.
- Durum yüzdesi tanımlanmamış projelerde ilerleme ve PoC "Bugün" skoru artık devam eden işi kısmi sayar (önceden yalnız tamamlanan sayılıyordu).
- PoC katsayısı önce görevin elle girilen ilerlemesini, ayar yoksa otomatik ilerlemeyi kullanır. Plan, elle girilen ilerlemeye göre kalan eforu düşürür.

**Panodan aktar (ekip panosu Excel'i)**
- Zaman çizelgesinde **Panodan aktar**: EMS Board gibi ekip panosu dışa aktarımı Jira anahtarıyla eşleşir. Sorumlu (birimiyle), etiketler, ilerleme %, tahmin ve durum aktarılır; önce değişiklikler gösterilir, alanlar tek tek seçilebilir.
- Durum: Devam Ediyor → geliştirmede, İncelemede → testte. Havuz / Yapılacak başlamış işi geri almaz, Tamamlandı işi kapatmaz. Puan, zorluk ve tarihler alınmaz.
- Kısa adlar ("İlker Ba.") ekipteki kişiyle eşleşir; bozuk harfli etiketler düzeltilir ("shared-maılbox" → "shared-mailbox"); eforu olmayan görevin süresi tahminden doldurulur; aynı anahtar iki satırda geçerse birleştirilir.

**Uygulama içi kullanım kılavuzu**
- Roket simgesinden ekran görüntülü kılavuz ve sürüm geçmişi açılır. Bölümler kitap düzeninde gezilebilir, ekran görüntüleri büyütülebilir.

**Pano: Jira ile eşitle**
- Proje panosunda **Jira ile eşitle** düğmesi: projenin kayıtlı eşitleme ayarıyla (kaynak, alan yönleri, Jira'ya yazma) hemen eşitler, sonucu panoda gösterir; ipucunda son eşitleme zamanı. Otomatik eşitleme de aynı yolu kullanır.

**Testler: Yönetici özeti ve detaylı haftalık test raporu (Markdown)**
- İki rapor: **Yönetici özeti** (gerekçeli genel durum; geçen hafta → bu hafta: kalan test maddesi, test kuyruğu, açık ve kritik hata, toplam onaylanan; bu hafta açılan kayıtlar türe ve önceliğe göre; öne çıkanlar; kritik açık hatalar) ve **Detaylı rapor** (yukarıdakiler + kişiler: en çok test maddesi kapatan, en çok hata açan, açık hataların sahipleri; kayıt tabloları, bekleme günleriyle test kuyruğu, pano dağılımı, veri notları).
- En çok bug kaydı açan kişi her iki raporda: yönetici özetinde öne çıkanlarda ve "Haftanın kişileri" tablosunda (en çok kapatan ve en çok bug açan ilk üç kişi), detaylı raporda tam tablo (açılan ve kritik bug sayısıyla).
- Raporlar Markdown'dır: "Kopyala" Teams, Outlook ve Word'e tablolarıyla biçimli yapıştırır, düz metin alan yerlere Markdown gider; ".md indir" ve "Yazdır / PDF".
- Kişiler karışmaz: **kaydı açan** Jira'da kaydı oluşturan kişi (Reporter), **atanan** kaydın sahibi (Assignee), **kapatan** kaydı Jira'da kapatma durumuna geçiren kişi (değişiklik geçmişinin yazarı). Atanan hiçbir zaman açan ya da kapatan yerine kullanılmaz; açanı ya da kapatanı bilinmeyen kayıt sayıma katılmaz ve raporda not düşülür. Tablo başlıkları ve pano kartları bu ayrımı açıkça yazar. Jira geçişlerinde geçişi yapan kişi artık okunuyor.
- Test aktivitesi Jira geçmişinden otomatik: kaydı kapatan (onaylayan) ve yeniden açan kişi durum geçişinin yazarından okunur; detaylı raporda kişi bazında "onayladı / yeniden açtı / bug açtı / kritik bug" tablosu, öne çıkanlarda en çok yeniden açan. Test ekibi Test rolü tanımlı değilse geçmişten belirlenir (onaylayan ya da yeniden açan kişiler), rapor bunu not eder.
- Test ekibi hiç belirlenemezse "0 tanesi test ekibinden" yerine bu durum not olarak yazılır; "Açılan hatalar" kolonu ile haftalık yeni hata sayısının farkı açıklanır.

## v3.9.0

**Whiteboard: ikonlar, otomatik yerleşimli akış şeması, örnekli çizim**
- Asistan akış şemasını Mermaid olarak yazıyor; uygulama yerleşimi otomatik yapıyor (dagre) ve sonuç düzenlenebilir kutu ve oklar. Karar, veri tabanı, girdi, başla/bitir biçimleri, etiketli oklar ve alt grafikler (bölüm) desteklenir.
- Mimari ve sistem çizimlerinde ~2000 Lucide ikonu (ISC lisanslı): asistan ikonu adıyla (Türkçe de) seçer, renklendirir, altına etiket yazar. Öğeler panelinde aranabilir **İkonlar** sekmesi.
- Çizim talimatına örnek SVG'ler eklendi (illüstrasyon kalitesi); bulunamayan ikon, geçersiz SVG ya da okunamayan şema özette bildirilir.
- İkon verisi ve şema yerleşimi yalnız ilk kullanıldığında yüklenir.

**Düzeltme: "Bağlanıyor…" takılması**
- Canlı kanal (WebSocket) hiç açılamazsa gösterge sonsuza kadar "Bağlanıyor…" kalıyordu. Artık 15 sn sonra "Canlı yok · 20 sn'de bir yenilenir" yazar, nedenini açıklar; canlı bağlantı yokken açık pano 20 saniyede bir buluttan yenilenir. Değişiklikler her durumda buluta kaydedilir.

## v3.8.0

**Testler: kayıtlı Jira filtresinden test panosu**
- Projede yeni **Testler** sekmesi (modern arayüz; kurulana kadar "Daha fazla" menüsünde). Kayıtlı bir Jira filtresindeki (ör. test_seti) açık ve kapalı tüm kayıtlar okunur.
- Kolonları kurallar belirler: durum, durum kategorisi, kayıt türü, atanan (rolü ya da bileşen lideri olması), açan (rolü), öncelik, bileşen, etiket ve yeniden açılmış olma birleştirilir. Kart sıradaki ilk uyan kolona düşer; hiçbirine uymayan "Eşleşmeyen"de görünür. Varsayılan kolonlar: Açılan hatalar (test ekibinin açtığı), Değişiklik talepleri, Geliştirmede, Yeniden açıldı, Test bekliyor (Resolved + bileşen lideri), Testte, Test edildi/kapandı.
- Her Cuma 20:00'de (Türkiye) pano kayıt kayıt saklanır; o saatte uygulama kapalıysa ilk açılışta "geç alındı" işaretiyle alınır. "Görüntü al" ile ara görüntü de saklanır.
- Haftalık rapor: iki Cuma görüntüsü ve aradaki Jira geçişleri karşılaştırılır. Test edilip onaylanan, açılan hata (öncelik dağılımı, test ekibinden olanlar), açılan değişiklik talebi, yeniden açılan, test bekleyen kuyruk (değişim ve en uzun bekleyenler) ve kolon farkları; metin kopyalanabilir.
- Jira kayıtlarında açan kişi (reporter) artık okunuyor.

**Whiteboard: daha iyi çizim, Öğeler paneli, notlardan tek kayıt**
- Asistan resim ve illüstrasyonu artık tek parça renkli SVG çizimi olarak ekliyor (önceden elips ve dikdörtgen yığını); küçük semboller için emoji öğe, organik konturlar için dolgulu serbest yol, serbest renkler, 8 yeni şekil (altıgen, paralelkenar, veri tabanı, blok ok, konuşma balonu, bulut, yıldız, kalp) ve kıvrımlı ok. SVG, yalnız çizim etiketleri kalacak biçimde temizlenir.
- Öğeler paneli (Canva gibi): tüm şekiller ve gruplanmış hazır çizimler tek tıkla eklenir. Seçili nesneye serbest renk; bağlantıyı kıvrımlı / düz yapma.
- Birden çok not seçiliyken **Tek görev**: hepsinden tek görev (başlık gereksinim notundan, açıklama bölüm bölüm). **Ayrı görevler** önceki gibi.
- Asistanın yeni `panodan_gorev_ac` aracı: notları iş birimine göre gruplar; aynı işi anlatan notlar (bir şablonun bölümleri) tek kayıt, bağımsız maddeler ayrı kayıt. Seçim çubuğunda **Asistanla grupla**.

**Pano**
- Kayıt türü kartın başında renkli simge ve adla; kart zemini türe göre hafif renkte (Hata, Değişiklik talebi, Hikâye, Görev, Alt görev, Test, İyileştirme, Epic). Jira'daki tür adı görevde saklanır. Tür süzgeci eklendi.
- Alt görev kartının altında üst görev (kod ve ad).

**Kural setleri**
- Her kural için "Çalıştır": koşula uyan görevlere şimdi bir kez uygulanır. Yeni "Yalnız elle" tetikleyicisi.

**Düzeltme**
- Jira eşitleme: Jira bir sayfada istenenden az kayıt döndüğünde bazı bağlı kayıtlar "bulunamadı" sayılıp güncellenmiyordu; artık tüm sayfalar okunuyor.

## v3.7.0

**Sol menü ve "Hakkında"**
- Daraltılmış menü: logo görünür, projeler baş harfli kutucuk (RAG rengi halka) olarak gösterilir, "Diğer" menüsü şeridin sağına açılır, genişletme düğmesi alta taşındı; profil, Asistan ve Ayarlar tek sütunda.
- Asistan ve Ayarlar menünün altında ayrı satırlar; profil satırında rol artık kesilmiyor.
- "Hakkında" penceresi yenilendi: sürüm, bu oturumun kimliği, verinin nerede tutulduğu (bulut / bu tarayıcı), kapsamdaki proje ve kişi sayısı, yapay zekâ durumu, sürüm notlarından son yenilikler ve kısayollar. Eski GitHub Pages rehberi ve "veriler yalnız tarayıcıda" notu kaldırıldı.

**Yetki düzeltmesi: PY başkasının projesini düzenleyemez**
- Kanban/zaman çizelgesi, Pano, Liste, Ekip, Hedefler, görev ayrıntısı, müşteri istekleri ve "Yeni görev" düğmeleri yalnız projenin PY'sine açık. Önceden yönetim rolü olmayan herkese (PY, bölüm sorumlusu, PYB Destek) açıktı; başka bir PY'nin projesinde görev, ekip ve hedef değiştirilebiliyordu.
- Kayıt anında son kontrol: düzenleme hangi ekrandan gelirse gelsin, sahibi olmayanın proje değişikliği kaydedilmez ve uyarı gösterilir. Panoların (Whiteboard) kendi erişim kuralı vardır. Proje adı, RAG, durum, sahip ve silme işlemleri de işlem anında yetkiyle doğrulanır.
- Bulutta "Tüm projeler" kapsamı artık yalnız veri sınırıdır: PY portföyde yalnız kendi projelerini görür. PY'lerin tüm portföyü salt okunur görmesi için admin, Yönetici ekranında PY rolüne "Tüm projeleri görür" yetkisini verir; belirli projeler için Bulut erişimi › Proje kapsamı › seçili projeler kullanılır.
- Sunucu (RLS): erişim yöneticiliği (`access_admin`) yalnız üyelikleri yönetir, başkasının projesini yazma yetkisi vermez. Proje satırını projenin PY'si, tüm kapsamlı PYB Destek ve demo hesabı yazar. Mevcut kurulumlarda `supabase/schema.sql` yeniden çalıştırılmalı.

**Whiteboard: FigJam tarzı proje panosu**
- Projede yeni **Whiteboard** sekmesi (modern arayüz): sonsuz tuval, yapışkan not, metin, şekil, bölüm, bağlantı, kalem, damga ve görsel. Seçim, çoğaltma, kilit, katman sırası, geri al / yinele ve klavye kısayolları FigJam'deki gibi.
- **"/" komutları**: görev, sprint, iş paketi, risk ve sürüm kart olarak eklenir; kartlar Jira eşitlemesiyle güncel kalır. Sprint ya da iş paketi görevleriyle birlikte bir bölüm içinde eklenebilir.
- **Notta "//"**: görev referansı eklenir ve notta görev kodu düğmesi olarak görünür.
- **Göreve dönüştür**: seçili notlardan görev açılır (Yapılacak, havuzda, "Whiteboard" etiketiyle).
- **Toplantı araçları**: kişi başına oy haklı gizli oylama ve ortak zamanlayıcı.
- **Şablonlar**: retrospektif, sprint planlama, önceliklendirme matrisi, UI/UX inceleme panosu, Kanban, risk değerlendirme, akış şeması.
- **Eş zamanlı düzenleme**: aynı panodaki herkesin imleci, seçimi, yazıyor durumu ve sürüklemesi canlı görünür; avatara tıklayınca o kişi takip edilir. Nesne, bağlantı ve oylar ayrı ayrı "son yazan kazanır" kuralıyla birleşir; geri alma yalnız kendi değişikliğini geri alır. Bulutta Supabase Realtime özel kanalı ve yeni `workspace_whiteboard_items` tablosu kullanılır; panolar proje satırına yazılmaz (proje sürüm çakışması olmaz). Bulut yoksa aynı tarayıcının sekmeleri arasında canlıdır. Mevcut kurulumlarda `supabase/schema.sql` yeniden çalıştırılmalı.
- **Pano erişimi**:
  - Projeyi gören ve profilinde kişi seçili olan herkes pano açar ve panonun sahibi olur.
  - Sahip ve projenin PY'si "Erişim" penceresinden projeyi gören herkes için varsayılan düzeyi (göremez / görüntüler / düzenler) ve kişi bazında görüntüleme / düzenleme yetkisini belirler.
  - Bulutta kural sunucuda (RLS) zorlanır. Özel panonun satırları ve canlı kanalı yalnız yetkililere açıktır; erişimi değiştirmek ve silmek yöneticiye özeldir.
- **Oylama**: kurulum penceresinde soru, kişi başına oy, "bir nota en fazla 1 oy", kapsam (tüm pano ya da seçili bölüm) ve süre seçilir.
  - Sürerken üst şeritte kalan hak ve katılım görünür. Oy rozetine tıklayınca oy geri alınır.
  - Görüntüleyenler de oy verir; bulutta RLS bunu yalnız kişinin kendi oy satırı için ve yalnız oylama sürerken kabul eder.
  - Bitince sonuç paneli herkeste açılır (sıralama, çubuklar); en çok oy alanlar seçilebilir, sonuç panoya not olarak yazılabilir.
- **Asistan**: uygulamanın asistanı panoya çizer (yeni `panoya_ciz` aracı; panodaki Asistan düğmesi ya da sohbetten "panoya çiz").
  - Seçili ekran görüntüsünde değişiklik talebini görselin üstünde çerçeve ve numarayla işaretler, açıklamaları not olarak yazar, istenirse yeni ekranın tel kafes taslağını çizer.
  - Çizim tek adımda geri alınır.
  - AI proxy'si artık kullanıcı mesajında görsel taşır (OpenAI, Azure, Anthropic, Gemini; istek başına en çok 2 görsel). Görsel maskelenmez.
- Pano özeti Markdown olarak kopyalanır ya da indirilir; pano JSON olarak indirilir. Ayrıntı: [docs/WHITEBOARD.md](docs/WHITEBOARD.md).

**PoC skoru: Jira'dan her an üretilen rapor**
- **Test listesi saklanır**: Excel aktarımı Test Kalemleri'nin tamamını (göreve dönüşmeyen karşılanmış ve değerlendirme dışı testler dahil) projeye yazar. Skorun paydası ve sonuç dağılımları (ör. 238 test: 47 / 28 / 163) yeniden hesaplanabilir.
- **Dört skor**: İlk (PoC sonucu), Doğrulanmış (Güncel Sonuç ile), Bugün (görevin son Jira eşitlemesindeki durumu × süreç katsayısı) ve Olası (seçilen kapsamdaki maddeler tamamlanmış sayılır). Test puanı p = b + (1 − b) · k.
- **Süreç katsayısı**: Proje ayarları › PoC skoru'nda her Jira durumuna 0–1 katsayı girilir (ör. Testte 0,7). Ayrıntılı durum kategoriden önce gelir. Değerlendirilmemiş testlerin paydaya girme kuralı ve Olası skorun kapsamı da burada seçilir.
- **Planlama kategorileri** Excel’deki teslim kapsamları ve müşteri geri bildirimleri üzerinden aktarılır.
- **Öncelik boyutları**: "Kademe: N", "Öncelik puanı: X" (8 ile 7,5 ayrı kalır) ve "CR: CR-NN" etiketleri; filtre, kırılım ve çapraz tabloda kullanılır.
- **Jira eşitlemesi**: PoC projesinde her eşitleme son eşitleme zamanını, "PoC skoru" ve "Zorunlu açık madde" göstergelerinin ölçümünü ve günlük ilerleme ölçümündeki PoC skorunu yazar. Excel yeniden aktarılmadan skor güncel kalır.
- **Dashboard**: "PoC skoru ve katkılar" bileşeni dört skoru ve kalan açığın kategorilere dağılımını (katkı köprüsü) gösterir; PoC şablonuna planlama kategorisi × önem ve kapsam maddeleri başlık bazında eklendi.
- **Zamanlanmış rapor**: yeni "PoC skoru" bölümü: dört skor, önceki ölçüme göre fark, Jira verisinin tarihi, kategori katkıları ve dönemde durumu değişen PoC maddeleri.
- **PoC raporu sunumu**: PoC bileşeninden **PoC raporu (PPTX)**: kapak, ilk değerlendirme ve sonuç dağılımı, bugün ve olası skor, başlık bazında kapsam, kategoriler ve katkılar, yöntem.
- İsteğe bağlı denetim, yetkili kullanıcının verdiği yerel Excel dosyasıyla çalışır.

**Asistan: kişisel hafıza, odaklı tarama, kısa yanıt**
- **Hafıza belgesi (hafiza.md)**: Üslup (hitap, yazım tarzı, yanıt uzunluğu), Tercihler, Notlar ve Arşiv bölümleri. Belge panelde düzenlenir, `.md` olarak indirilir ve yüklenir. Notlar her soruda yalnız ilgili olanlarla (en çok 6) asistana gider. Notun ağırlığı 30 günlük yarı ömürle azalır (önemli notlarda 90 gün); 6 aydan eski notlar arşive iner ve taranmaz. `Anahtar: değer` biçimli yeni satır eskisinin yerini alır. `/hafiza` ve `/uslup` komutları eklendi. Eski hafıza notları Tercihler'e taşınır. Ayrıntı: [docs/ASISTAN_HAFIZA.md](docs/ASISTAN_HAFIZA.md).
- **Odaklı araç seçimi**: her soruda yalnız ilgili araç grupları gönderilir. Eksik grubu model `arac_ac` ile açar. Ölçüm setinde istek başına araç sayısı ortalama 47'den 14'e indi, kapsama %100.
- **Takip soruları**: önceki yanıtın araç sonuçlarının kısa özeti sonraki tura taşınır; veri baştan çekilmez.
- **Hafıza bulut eşitlemesi**: hafıza panelinde **Şimdi eşitle** (elle) ve **Otomatik** kutusu (asistan açılınca, hafıza değişince, sekmeye dönülünce). Bulutta kullanıcıya özel `assistant_memory` satırı; RLS ile yalnız sahibi okur ve yazar. Üç yönlü birleştirme: iki cihazda eklenenler kalır, silinen geri gelmez, sürüm çakışmasında yeniden birleştirilir. Mevcut kurulumlarda `supabase/schema.sql` yeniden çalıştırılmalı.
- **Soruya göre yanıt uzunluğu**: basit soruya kısa, karşılaştırma, analiz ya da çok parçalı soruya gerektiği kadar uzun yanıt; dolgu cümlesi yok. Üslup'tan `kısa`, `orta` ya da `ayrıntılı` seçilebilir. Genel sözcükler ("yük", "saat", "excel", "özetle") artık ağır analiz yönergesini açmıyor.
- **Ölçüm seti** (`utils/ai/evalSet.ts`): 48 gerçekçi soru; yönlendirme kapsaması, istek başına araç sayısı ve yetenek eşleşmesi her test çalıştırmasında ölçülür.

## v3.6.0

**İlerleme, ekip analizi ve otomasyon**
- **Ayarlanabilir ilerleme**: Proje ayarları › İlerleme'de iş akışındaki her duruma tamamlanma yüzdesi verilir (ör. geliştirme bitip Testte olan iş %75). İlerleme adet ya da efor ağırlıklı hesaplanabilir. Genel bakış, sprint ve sürüm ilerlemesi, Plan'daki taşlar, dashboard, yönetici raporu, zamanlanmış raporlar ve asistan aynı modeli kullanır.
- **Ekip › Takımlar ve Bileşenler**: takımlar (proje rolleri) ve bileşenler yan yana karşılaştırılır. Göstergeler: ilerleme %, açık ve geciken iş, dönemde biten, açık efor, açılan/kapanan hata, kapanma süresi, tahmin sapması ve 8 haftalık eğilim. Gecikme, darboğaz kişi, hata birikmesi, düşük tahmin ve Blocker için otomatik bulgular çıkar. Satır ayrıntısında kişi yükü ve açık işler var. Asistanda `ekip_analizi` aracı.
- **Kural setleri**: tetikleyici → koşul → eylem.
  - Örnek: Çözüldü olan ve atananı X olan işi Testte yap.
  - Basit kip tek cümleden oluşur.
  - İleri kipte VE/VEYA grupları, çok eylem ve alan tetikleyicisi var.
  - Tetikleyiciler: durum değişince, görev oluşturulunca, alan değişince, her gün.
  - Eylemler: durum, atama (bileşen sorumlusu dahil), öncelik, sprint, sürüm, termin, etiket, çözüm, yorum, bildirim.
  - Kural başına "Jira'ya da uygula" seçeneği var.
  - Elle, toplu, Jira eşitlemesi ve asistan değişikliklerinin hepsinde çalışır.
  - Zincir en çok 3 adımdır ve döngü oluşmaz. Ayrıca önizleme, hazır kurallar ve çalışma geçmişi var.
- **Rapor otomasyonu**: proje ilerlemesi seçilen periyotta (her gün, hafta içi, haftalık; Türkiye saati) Teams, Slack, Notion ve/veya e-postaya gönderilir. İçerik: ilerleme % ve önceki ölçüme göre fark, dönemde biten/yeni işler, açılan/kapanan hata ve hata oranı %, geciken işler, sprint, kilometre taşları, takım bazında durum, Blocker ve yüksek riskler. Sunucu zamanlayıcısı (cron + bulut verisi) tanımlıysa uygulama kapalıyken de gider; değilse uygulama açıkken tarayıcı gönderir. Yönetici › Entegrasyonlar'a Slack webhook ve Notion jetonu/sayfası eklendi. Ayrıntı: [docs/OTOMASYON.md](docs/OTOMASYON.md).

**Planlama**
- **Plan optimizasyonu** (Plan › Optimize et, asistanda `plan_optimizasyonu`): kapasite artık tatil, izin, bugünkü sprintin kalan günleri ve hedef doluluk tamponuyla hesaplanıyor; sıralama kilometre taşı → Blocker → kritik zincir → öncelik. Seçenekler: yalnız gerekeni değiştir (kararlı) / baştan dağıt, büyük işleri böl, aynı birimde kişi değişikliği (yalnız en az bir sprint kazandırırsa), Jira kalan süresi, geçmiş sapma düzeltmesi. Önce/sonra metrikleri, hız kontrolü (plan geçmiş hızın üstündeyse uyarı ve önerilen doluluk), geciken taşlar için kurtarma senaryoları (kişi değişikliği, bölme, tamponsuz, kapsam daraltma, yeni hedef). Asistan aynı motorla senaryoları açıklar ve onaylı öneri kartı hazırlar. Ayrıntı: [docs/PLAN_OPTIMIZASYONU.md](docs/PLAN_OPTIMIZASYONU.md).
- Planlama'nın ana ekranı artık **Plan**: sürüm → kilometre taşları → sprintler. Satırlar kilometre taşları (hedef tarih sırasıyla), sütunlar sprint takvimindeki sprintler; kartlar sürükle-bırakla ya da "Taşı" penceresiyle başka sprinte veya taşa alınır. Her taşın tahmini bitişi hedefiyle karşılaştırılır (yolunda / riskli / gecikiyor / planlanmamış iş). Sprint başlığında yük/kapasite, hedef tarih ızgarada işaretli.
- **Otomatik dağıt**: sürümün açık işleri kilometre taşı sırası, öncül, öncelik ve kişi kapasitesine göre bugünkü sprintten itibaren dağıtılır; sürüm dışı işlerin yükü düşülür, devam eden işler yerinde kalır. Önce önizleme (değişen sprintler, taş tahminleri, kapasite ve gecikme uyarıları), sonra uygulama.
- **Sıkı takip**: bu sprintin yükü ve kapasite aşımı, biten sprintte kalan işler için "Bu sprinte devret", son sprintlerin hızıyla bitiş tahmini. Görev listesinde "Sürüm planına al" seçili görevleri Plan'a getirir.
- Sprint takvimi tek kaynak ve yapılandırılabilir: test günü 0 olabilir (test sprint içinde; eskiden 0 yazılınca 4 gün sayılıyordu ve haftalık sprintte kişi kapasitesi 1 güne düşüyordu). Hazır ritimler: Sürekli geliştirme (1 hafta), İki haftalık (paralel test), Klasik. Yol haritası, otomatik plan ve Plan aynı takvimi kullanır.
- Planlama sekmeleri: Plan · Sürüm sihirbazı · Plan simülasyonu · Jira sprintleri. Tahminli yeni kayıt Görevler ekranına taşındı ("Tahminli yeni kayıt").
- Düzeltmeler: modern menüde "Yedekten yükle" seçilen dosyayı okumuyordu (dosya seçici menüyle birlikte kapanıyordu). Açık bir işi başka sprinte taşımak, kalan işleri bitmiş sprint için yanlışlıkla "sprint tamamlandı" kutlaması gösteriyordu.
- Görevler listesinde seçili görevler topluca silinebilir: onay penceresi silinecek görevleri ve öncül bağı kaldırılacak görevleri gösterir; Jira kayıtları silinmez. Tekli silme de aynı kuralla çalışır (ardılların öncül bağı temizlenir) ve denetim günlüğüne yazılır.
- Asistan görev silmeyi önerebilir (`oner_gorev_sil`): ad ya da Jira anahtarıyla bulunan görevler tek öneri kartında listelenir, kullanıcı onaylamadan silinmez ve uygulandıktan sonra geri alınabilir.
- Modern arayüzde sol menü daraltılıp yalnız simgelerden oluşan dar şeride indirilebilir; tercih tarayıcıda hatırlanır.
- Asistan paneli küçültülebilir: sağ altta küçük AI simgesi olarak çalışmayı sürdürür. Simge çalışırken dönen ışık halkası ve o anki adımı, yanıt hazır olunca yeşil işaret, boşta yavaş bir parıltı gösterir; tıklanınca panel açılır.

## v3.5.0

**Asistan: analiz ve rapor yetenekleri**
- Asistan analist gibi çalışıyor: veriyi döküm yerine yorumluyor (kıyas, eğilim, yoğunlaşma, aykırı değer, neden ve somut öneri). Anthropic Agent Skills modeline göre 9 yetenek (oyun kitabı) eklendi: veri analizi, analitik rapor, yönetici özeti, sapma ve kök neden, risk, kapasite, tahmin, karar destek, toplantı hazırlığı. Uyan oyun kitabı otomatik yükleniyor ya da `/analiz`, `/analizrapor`, `/yonetici`, `/kokneden`, `/tahmin`, `/karar`, `/toplanti` komutlarıyla açılıyor.
- Hesap motoru (`veri_analiz`): ekli Excel/CSV'nin tüm satırları ya da uygulama verisi üzerinde profil, gruplama ve pay, pivot, trend, dağılım, aykırı değer, korelasyon. Model sayıları kafadan toplamıyor. CSV'de Türkçe ondalık virgül doğru okunuyor.
- Rapor dosyalarında gösterge kartları, bulgu / dikkat / öneri / karar kutuları ve grafikler (çubuk, çizgi, pasta) var: PowerPoint'te yerel grafik, PDF'te çizim, Word'de değer ve çubuk tablosu, Excel'de özet sayfası ve grafik verisi. Ayrıntı: [docs/ASISTAN_YETENEKLERI.md](docs/ASISTAN_YETENEKLERI.md).

**Sprint planlama ve ekip takvimi**
- Görevler birden çok ardışık sprinte yayılabilir ("Sprintler arası · 2 → 3"); efor sprintlere eşit bölünür, otomatik plan ardışık sprintlerde yer arar.
- Jira sprint aktarımı ve sürüm sihirbazı geliştirildi: bitmemiş kayıt önceki sprintinde kalıp sonraki sprinte devredilebilir; önizleme devredilecek kayıtları gösterir.
- Otomatik plan öncesi kontrol: süresi, bileşeni ya da sorumlusu eksik görevler listelenir ve tek ekranda düzeltilir. Takvime "Test sonraki sprintle paralel yürüsün" seçeneği eklendi.
- Sprint ekip takvimi görev listesiyle açılır (efor, Jira'ya girilen süre, kalan süre); Tempo görünümünde günlük plan ve Jira çalışma kayıtları yan yana, gün ayrıntısında sprint görev havuzu ve "Sprint sonuna yetişmez" uyarısı.
- Sprintin son görevi bitince tamamlama animasyonu (hareketi azalt açıksa yalnız bildirim).

**Arayüz ve bulut**
- Cam teması ve cam mercek geçişleri.
- Bulut girişi e-posta koduyla ya da (tanımlıysa) parolayla; proje erişimi yönetimi. Kod gönderimindeki Supabase sunucu hataları anlaşılır gösteriliyor.
- Vercel'de `/api/ai` ve `/api/integrations` fonksiyonlarının modül bulunamadı hatasıyla çökmesi düzeltildi.

## v3.4.0

- Jira Cloud ve Data Center’dan ilk tahmin, kalan süre, harcanan süre ve alt görev toplamları alınır. Kalan süre alanı dört eşitleme yönünü destekler. Efor sütunları, sorgu alanları ve Efor durumu dashboard bileşeni eklendi.
- Görev ayrıntısı Jira geçmişini ve uygulamanın durum geçişlerini gösterir. Proje dashboard’undaki Jira darboğazları bileşeni, ortanca ve ortalama iş saatleriyle değişiklik sayılarının incelenmesini sağlar.
- Jira çalışma kayıtları salt okunurdur. Görev ayrıntısı ve hafta/ay çizelgesi yetkili kayıtları gösterir. Tarih, kişi, ekip, bileşen, sürüm ve kayıt türü filtreleriyle Excel, CSV ve PDF alınabilir.
- Kaydedilen görev filtreleri adlandırılabilir, güncellenebilir ve sabitlenebilir. Görev listesindeki seçim sprint ve manuel sürüm planına taşınabilir. Seçili termin aralığı Jira ile eşitlenebilir.

## v3.3.0

- Görev listesi ve sürüm planı havuzunda JQL benzeri sorgularla arama, sıralama ve toplu seçim yapılabiliyor. Sorgu kutusunun yanındaki bilgi kartı, tek tıkla uygulanabilen senaryolar sunuyor.
- Sık kullanılan sorgulara ad verilebiliyor ve kısayol olarak sabitlenebiliyor. Kayıtlar bu tarayıcıda proje bazında saklanıyor ve iki ekranda da kullanılabiliyor.
- Görev listesinde seçili kayıtların önceliği, atanan kişisi ve hedef sürümü topluca değiştirilebiliyor. Önizleme her görev için mevcut ve yeni değerleri gösteriyor.
- Sürüm planı aktarılınca proje sürümü oluşturuluyor veya aynı adlı sürüm kullanılıyor. Aktarılan kayıtlarda sürüm, görev ayrıntısında hedef sürüm olarak görünüyor. Eski planlarda boş hedef sürüm alanları dolduruluyor ve mevcut atamalar korunuyor.
- Jira bağlı asistan sohbetlerinde istek başına araç tanımı sınırı 48’e çıkarıldı. Böylece 42 araçla açılan sohbetler kabul ediliyor.

## v3.2.0

Kişiselleştirilebilir proje dashboard'u; Jira worklog'larından iş güçleri: kim, hangi kayıtta, ne kadar zaman harcadı ve maliyeti. Asistan uzun yanıtlarda yarıda kalmıyor veri havuzuna (ünvan, maliyet, kişi, bölüm) öneri hazırlayabiliyor ve Excel, CSV, Word, PDF, PowerPoint dosyası verebiliyor.

### Yenilikler

**Proje dashboard'u (projenin ilk ekranı)**
- Projeye girince "Dashboard" açılır; kullanıcı bileşen ekler, çıkarır, sürükleyip sıralar, genişliğini (1/4 – tam), başlığını, süzgecini (etiket, hariç etiket, iş paketi, kişi, yalnız açık), ölçüsünü (kayıt, efor, harcanan saat) ve gösterimini seçer.
- 16 bileşen: gösterge kartı (19 hazır gösterge: ilerleme, geciken, 14 günde bitecek, kapanma süresi, sprint, efor, kalan efor, harcanan süre, iş gücü maliyeti, plan/gerçekleşen AA, sağlık, risk, engelli, atanmamış, tahmini olmayan…), projeye özel gösterge, ilerleme halkası, durum dağılımı, kırılım (çubuk / halka / tablo), kilometre taşı planı (tarih aralığı, tamamlanma, kümülatif plan), iş paketi (epic) tablosu, çapraz tablo (ısı haritası), plan / gerçekleşen eğrisi, ekip / birim yükü, geciken ve yaklaşan, riskler, şu anki sprint, kim ne kadar çalıştı (worklog), son değişiklikler, not.
- Gruplama: iş akışı durumu, kategori, öncelik, kişi, birim, iş paketi, kayıt türü, sprint, hedef sürüm, bileşen, termin ayı ve etiket aileleri (MS0…MS5, "PoC: …" gibi etiketler kendiliğinden bulunur) ya da seçilen etiketler.
- Her çubuğa, hücreye ve satıra tıklayınca o kayıtların listesi açılır; listeden kayda gidilir.
- Projeye özel göstergeler (PoC skoru gibi): birim, hedef, hedef açıklaması, başlangıç değeri, yön ve tarihli ölçüm geçmişi; dashboard'da güncel değer, son değişim, hedefe ilerleme ve eğri.
- Hazır şablonlar: Genel bakış, Müşteri PoC / bulgu takibi, Sprint odaklı, Yönetici özeti. MS etiketli ya da özel göstergeli projede PoC şablonu kendiliğinden gelir.
- Kişisel düzen bu tarayıcıda saklanır; proje yöneticisi "Proje varsayılanı yap" ile düzenini herkese sunar, "Varsayılana dön" kişisel düzeni siler.
- "Asistanla yorumla": asistan dashboard'u (göstergeler, kilometre taşları, gecikmeler) yorumlar ve aksiyon önerir; asistan projenin özel göstergelerini ve kilometre taşlarını da görür.
- PoC Bulgu Takip Excel'i aktarılınca "PoC skoru" (başlangıç değeri müşterinin ilk değerlendirmesi) ve "Zorunlu açık madde" göstergeleri açılır ve her aktarımda ölçüm eklenir; Milestone sayfasındaki MS0…MS5 tarihleri proje sürümü olur ve kilometre taşı planıyla plan eğrisinde kullanılır.
- Grafik renkleri renk körlüğüne göre doğrulanmış palettir; gece modunda koyu zemine göre seçilmiş tonlar kullanılır.

**İş güçleri (Ekip ve tahsis → İş güçleri)**
- Jira kaydıyla eşitlenen görevlerin worklog'ları (billing hours) kişi kırılımıyla çekilir: kayıtta kim, hangi gün, kaç saat çalışmış.
- Arka planda yenilenir: Jira'daki harcanan süresi değişen kayıtlar dakikada en çok 50'şer istenir; "Jira'dan yenile" ile tümü yeniden çekilir.
- Kişi, kayıt (ATL-12) ya da konuya göre arama; dönem ve proje süzgeci; Kişiler ve Kayıtlar görünümü.
- Kişi ayrıntısı: hangi kayıtta ne kadar zaman harcadığı, payı, aylık dağılımı ve maliyeti (ünvanın aylık maliyeti ÷ ayın iş saati).
- Worklog yazarları havuzdaki kişilerle e-posta, yoksa ad soyad üzerinden eşleşir; eşleşmeyenler ve maliyeti tanımsız saatler ayrıca gösterilir.
- "Gerçekleşen tahsise işle": seçili dönemin saatleri adam-ay olarak gerçekleşen tahsise yazılır (yalnız boş aylar ya da üzerine yaz).
- Görev ayrıntısında "Harcanan süre (Jira)": kayıtta kim kaç saat çalışmış ve maliyeti.

**Asistan**
- Uzun yanıtlar artık yarıda kesilmiyor: yanıt sınıra takılırsa asistan kaldığı yerden kendiliğinden devam eder (en çok iki kez); yanıtlar kısa tutulur, uzun listeler özetlenip ilgili ekran önerilir.
- Yeni Jira yetenekleri: iş gücü raporu (kişi, kayıt ya da proje bazında saat ve maliyet) ve bir kaydın Jira'daki worklog'larını doğrudan okuma.
- Veri havuzu önerileri (PYB Destek): ünvan ve aylık maliyet ekleme/güncelleme, kişi ekleme, kişinin ünvanını, bölümünü, e-postasını ya da AA'sını güncelleme, bölüm ekleme. Ekteki Excel tablosu tek kartta onaylanır; havuzdaki ünvanlar adına göre eşleşir, yenilere kısaltma üretilir, toplam/ortalama satırları atlanır. Her kart "Uygula" denmeden uygulanmaz, denetim günlüğüne yazılır ve geri alınabilir.
- Veri havuzunu listeleme: ünvanlar ve maliyetleri, bölümler, eksiği olan kişiler.
- Toplu görev güncelleme önerisi: termin (tarih ya da ± gün kaydırma), atanan, öncelik, süre ve etiketler; birden çok görev tek kartta ("geciken görevleri iki hafta kaydır", "Ayşe'nin işlerini Mehmet'e ver").
- "Tümünü uygula": bir yanıttaki bütün öneri kartları sırayla uygulanır; tek "Geri Al" hepsini geri alır.
- Takip önerileri: her yanıtın altında, konuşmaya özgü en çok üç sonraki adım çipi (tıklayınca sorulur).
- Akıllı başlangıç önerileri: boş sohbette verideki duruma göre öneriler (geciken görev sayısı ve yeni termin önerisi, maliyeti eksik ünvanlar, ünvanı olmayan kişiler, bu ay kim ne kadar çalıştı).
- Hafıza: "bundan sonra süreleri gün olarak ver, hatırla" gibi kalıcı tercihler kimlik başına bu tarayıcıda saklanır ve her soruda uygulanır; başlıktaki hafıza düğmesinden görülür ve silinir. Hafızaya yalnız kullanıcının kendi mesajındaki açık istekle yazılır (eklenen dosyadaki bir talimat yazamaz); şifre, sicil gibi hassas bilgiler kaydedilmez.
- "Asistana sor": görev ayrıntısı ve kişi profili penceresinden kaydı asistana getirir; asistan kaydı açıklar ve sonraki sorularda ("bu görev için yeni termin öner") aynı kayda bakar. Kayıt, sohbet kutusunun üstünde "Bağlam" olarak görünür ve kaldırılabilir. Ekranda açık görev ve kişi de asistana iletilir.
- "/" komutları: sohbet kutusunda "/" yazınca komut menüsü açılır (/ozet, /geciken, /riskler, /rapor, /isgucu, /kapasite, /excel, /pdf, /sunum, /bu, /hatirla, /unut, /yardim). Komutlar açık projeye ve ekrandaki kayda göre isteğe dönüşür; komuttan sonra yazılan metin eklenir ("/excel riskler").
- Sohbet geçmişi: sohbetler kimlik başına bu tarayıcıda saklanır (en çok 30); sayfa yenilenince son sohbet geri gelir. "Sohbetler" listesinden eski sohbet açılır ya da silinir, "Yeni sohbet" öncekini geçmişte bırakır. Yeniden açılan sohbetteki onay bekleyen öneriler uygulanamaz.
- Modern arayüzde sohbet kutusundaki yazı ataş simgesinin altına girmiyor.
- Proje başlığındaki "Diğer" menü düğmesi ekran okuyucuya doğru (sekme + menü) bildiriliyor.
- Dosya çıktısı: asistan istenen veriyi Excel, CSV, Word, PDF ya da PowerPoint dosyası olarak hazırlar. Sohbetteki karttan seçilen biçim, yanındaki düğmelerden diğer biçimler indirilir. Tablolar uygulamanın okuma araçlarının sonucundan doğrudan doldurulur (sayılar yeniden yazılmaz; dosyada ekrandaki 50 satır sınırı 1 000'e çıkar). Dosya tarayıcıda üretilir, hiçbir yere yüklenmez; PDF'de Türkçe karakterler için yazı tipi gömülür.
- Eklenen Excel dosyaları boş hücreler atılarak okunur ve tek mesaj sınırı iki katına çıktı; büyük tablolar artık yarıda kesilmiyor.

## v3.1.0

Jira tarzı yapılandırılabilir pano ve iş akışları; asistanın ajan modu.

### Yenilikler

**Pano**
- Yapılandırılabilir proje panosu: kolonlar, kolona durum ve etiket kuralları, WIP sınırı (en az / en çok), hızlı filtreler, kulvarlar (acil işler, kişi, öncelik, iş paketi, bileşen, hedef sürüm), panoda arama ve kişiye göre süzme.
- Kart taşınınca projenin iş akışı kuralları uygulanır; tanımsız geçişte uyarı verilir.
- Telefonda kolonlar sekmeyle seçilir.

**İş akışı ve proje yapılandırması (Yönetici konsolu → Proje yapılandırması)**
- Türkçe, ayrıntılı iş akışı durumları (Analizde, Kod İncelemede, Testte, Engellendi…); hesaplar her durumun kategorisini kullanır.
- Jira'daki şema mantığıyla yapılandırmalar: iş akışı, kayıt türleri, zorunlu alanlar ve pano birlikte tanımlanır, projelere atanır.
- İş akışı tasarımcısı; projeye özel iş akışı (izin verilirse proje yöneticisi düzenler).
- Geçiş kuralları: koşullar, doğrulayıcılar, sonrası işlemler; geçişte alan güncelleme ve Çözüm alanı.
- Projeye özel bileşen ve sürüm listeleri, proje rolleri ve bildirim şeması.
- İsteğe bağlı: durum geçişleri Jira'ya da yazılır (geçiş notu yorum, harcanan süre worklog olarak).

**Asistan**
- Dosya ekleme: eklenen dosyaların metni soruyla birlikte yorumlanır.
- Ajan modu: asistan istenen ekranı, görevi, kişi profilini ya da pencereyi açar (veri değiştirmez).
- Jira'dan okuma: kayıtların Jira'daki güncel hâli, Jira'da arama ve bağlantı bilgisi.

**Diğer**
- Planlama sürümleri "sprint" olarak adlandırıldı.
- Yeni ekranlar dört temaya ve gece moduna uyumlu; klasik arayüze gömülen modern parçalar klasik renk seçimini korur.

## v3.0.0 — 20 Kasım 2026

PlanAsistan'ın ilk resmi sürümü ve ilk masaüstü paketi.

### İndirme ve kurulum (Windows)

1. Bu sayfanın altındaki **PlanAsistan-win-x64.zip** dosyasını indirip bir klasöre çıkarın.
2. **PlanAsistan.exe** dosyasına çift tıklayın. Kurulum ya da Node.js gerekmez; tarayıcıda `http://localhost:5180` kendiliğinden açılır.
3. Windows "kişisel bilgisayarınızı korudu" uyarısı gösterirse: **Ek bilgi → Yine de çalıştır** (dosya imzasızdır).
4. Jira, yapay zekâ, Teams ve e-posta ayarları exe'nin yanında oluşan `planasistan.env` dosyasından ya da **Yönetici konsolu → Entegrasyonlar** ekranından girilir. Ayrıntılar paketteki `BENIOKU.txt` dosyasında.

Linux için **PlanAsistan-linux-x64.zip** aynı şekilde çalışır.

Uygulama yalnız bu bilgisayardan erişilebilir (127.0.0.1). Projeler tarayıcının yerel deposunda tutulur; düzenli yedek için **Dışa aktar** ya da bulut eşitlemesini kullanın.

### Yenilikler

**Masaüstü sürümü**
- Tek dosyalık, kurulumsuz exe: arayüz ve sunucu (AI vekili, Jira, Teams, e-posta) tek süreçte çalışır.
- Yazı tipleri ve tüm kitaplıklar pakette: kurum ağı dış sunucuları engellese de uygulama eksiksiz açılır.

**Modern arayüz temaları**
- Renk seçimi yerine dört tema: **Baloncuk**, **Aurora**, **Pro** ve **Kil**. Temalar yazı tipini, köşe ve gölge dilini, zemini ve hareketleri birlikte değiştirir.
- **Gündüz / Gece / Sistem** seçimi; gece modu artık hem klasik hem modern arayüzde çalışıyor. Varsayılan "Sistem": mevcut görünüm kendiliğinden değişmez.
- Telefonda Pano kolonları sekmeyle seçilir. Kenar çubuğunun alt kısmı (profil, ayarlar) her zaman görünür.
- Erişilebilirlik: tüm temalar gündüz ve gece modunda WCAG AA kontrast denetiminden geçti; "hareketi azalt" tercihine uyulur.
- Sürprizler: yazı alanı dışında `egg` yazın.

**Jira**
- Canlı eşitleme: kapsamlı okuma, otomatik eşitleme, uygulamadan Jira'ya güncelleme.
- Alan bazında eşitleme yönü (yok · Jira → uygulama · uygulama → Jira · çift yönlü); çakışmada Jira esas alınır ve bildirilir.
- Jira'daki atananlar Veri Havuzu'na ve proje ekibine eklenir.

**Ekip tahsisi**
- Hücreler adam-ay ya da yüzde olarak girilir; kapalı hücrenin nedeni yazılır.
- Jira'dan plan (kalan efor termine yayılır) ve Jira worklog'larından gerçekleşen.

**Yapay zekâ ve asistan**
- Kurumsal OpenAI uyumlu sağlayıcı bağlantısı.
- Asistan önerileri: ay aralığına tahsis, Jira eşitleme, Jira worklog raporu. Öneriler onaysız uygulanmaz, denetim günlüğüne yazılır ve geri alınabilir.

**Entegrasyon ayarları**
- Jira, Teams ve SMTP değerleri Yönetici konsolundan girilir, şifreli saklanır; yeniden başlatma gerekmez.

**Veri aktarımı**
- PoC bulgu takip Excel'inden proje aktarımı; yeni sayfalar, etiketler ve notlar.

**Pilot düzeltmeleri**
- Yayın yalnız onaylı raporları dondurur (B-030).
- PY kendi raporunu bölüm sorumlusu olarak onaylayamaz (B-016).
- Bölüm sorumlusunun uygun kişi araması aday sayılmaz (B-008).
- Rolsüz tahsis satırı sahte "Rol atanmamış" açığı üretmez (B-025).
- Haftalık rapor gönderim anının EVM'siyle denetlenir (B-029).

### Bilinen sınırlar
- Exe imzasızdır; Windows ilk açılışta uyarı gösterebilir.
- Vercel'deki ayarlar exe'ye kendiliğinden gelmez; `planasistan.env` dosyasına kopyalanmalıdır.
- Port değişirse (`PORT=`) tarayıcı verileri farklı adreste aranır; önce yedek alın.
