# Kurum bağlantılarını yapılandırma

Bulut kurulumunda işletim sorumlusu `PLANASISTAN_INTEGRATION_WORKSPACE_ID` değerini ilgili Supabase çalışma alanının UUID’sine ayarlar. Supabase oturumuyla korunan AI ve Jira bağlantıları bu çalışma alanının doğrulanmış üyelerine açıktır. Sunucudaki şifreli ayar deposu için `AI_CONFIG_SECRET` ve Supabase sunucu kimliği kullanılır.

## Kurum ön ayarı (`PLANASISTAN_KURUM`)

Kurumsal AI ağ geçidinin adresi, kurum sertifika zinciri ve eski sürümlerin kaydettiği sağlayıcı adları depoda tutulmaz. Hepsi tek bir gizli değişkende, `PLANASISTAN_KURUM` içinde durur. Değer JSON ya da base64 ile kodlanmış JSON olabilir:

```json
{
  "aiBaseUrl": "https://ai.example.org/v1",
  "caCerts": "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----",
  "caHosts": ["example.org"],
  "legacyProviders": ["eski-ad"]
}
```

- `aiBaseUrl`: **Kurumsal ağ geçidi** (`kurum`) sağlayıcısının varsayılan adresidir, yalnız HTTPS kabul edilir. Bu adres onaylı AI kökenlerine kendiliğinden eklenir. Yönetici konsolundaki hızlı kurulumda adres boş bırakılabilir.
- `caCerts` ve `caHosts`: Sertifika zinciri yalnız bu alan adlarına ve alt alanlarına giden HTTPS isteklerinde (AI ve Jira) Node.js güven listesine ek olarak kullanılır. Doğrulama kapatılmaz. Alan adı listesi boşsa zincir hiçbir isteğe uygulanmaz.
- `legacyProviders`: Eski sürümlerin sunucu ayarında, ortam değişkeninde ya da tarayıcıda sakladığı sağlayıcı adları **Kurumsal ağ geçidi** sayılır. Böylece kayıtlı bağlantılar yeniden kurulmadan çalışır.

Değerin kaynağı:

- **Web (Vercel):** Proje › Settings › Environment Variables › `PLANASISTAN_KURUM`. Yalnız sunucu fonksiyonları okur, tarayıcıya gönderilmez.
- **Masaüstü (exe):** Depo › Settings › Secrets and variables › Actions › `PLANASISTAN_KURUM`. Exe iş akışı main ve sürüm derlemelerinde değeri exe'nin içine gömer. Değer `dist/` ve `dist-local/` dizinlerine yazılmaz. PR derlemeleri ön ayarsız kalır. Gömülü değer exe'nin içinde yer aldığı için exe dosyasına erişebilen herkes onu okuyabilir; sürümler ve Actions artefaktları buna göre paylaşılmalıdır.
- **Kendi sunucunuz ya da yerel çalışma:** `planasistan.env` dosyasına `PLANASISTAN_KURUM=...` satırı eklenir. Dosyadaki değer gömülü değerin önüne geçer.

## Uygulama içindeki ayarlar

- **Yönetici konsolu → Entegrasyonlar.** Jira adresini, jetonunu ve genel proje izin listesini kaydedin. Kurumsal Jira için HTTPS adresi ve açık proje listesi zorunludur. Sunucu yönlendirme yanıtını izlemez. Proje kapsamı sınırlı bir kullanıcının okuyacağı ve proje yöneticisinin yazacağı Jira projelerini **Hesap bazında Jira yetkileri** alanına girin. Yazma izni ayrıca seçili projenin yöneticisi olmayı ve ilgili sunucu anahtarının etkin olmasını gerektirir. Jira kayıt bağlantısının kökü yetkili oturuma sunucudan gelir.
- **Yönetici konsolu → Yapay zekâ.** Onaylı ağ geçidinin adresini, modelini ve anahtarını girip bağlantıyı sınayın. Sohbet ve anlamsal arama sağlayıcılarının HTTPS kökenlerini sunucudaki `AI_ALLOWED_UPSTREAM_ORIGINS` listesine ekleyin. Örneğin sağlayıcı adresi `https://ai.example.org/v1` ise listeye `https://ai.example.org` yazın. Özel güven zinciri gerekiyorsa sunucuda `AI_CA_CERTS` ve `AI_CA_HOSTS` ayarlarını kullanın.
- **AI politikası ve rol izinleri.** Tam kapsamlı **Erişim yöneticisi** bu alanları değiştirebilir. Sunucu, doğrulanmış üyenin rolünü ve çalışma alanı politikasını her istekte kontrol eder. Sohbet ve ekran içi AI ortak metin üretim ucunu kullanır. Kurumsal kurulumda bu uç için iki ayarın da açık olması gerekir. Kurumsal bağlantıda görsel aktarımı ve kişisel tarayıcı anahtarları varsayılan olarak kapalıdır. `AI_ALLOW_IMAGES=1` ve `AI_ALLOW_BROWSER_KEY=1` ayarları ayrı onayla açılabilir. Tarayıcıdaki ad maskelemesi istemci özelliğidir. Sağlayıcı sözleşmesi ve metin veri sınıflandırması kurumun paylaşım kurallarına göre değerlendirilir.
- **Çalışma alanı adı.** Sol üstteki "… çalışma alanı" yazısı Yönetici konsolu › Uygulama › **Çalışma alanı adı** alanından girilir. Ad bulut kaydında tutulur, yalnız tam kapsamlı erişim yöneticisi değiştirir. Kurum ya da ekip adı koda ve depoya yazılmaz; ürün "Ekip" varsayılanıyla gelir.
- **RC planı ve haftalık rapor.** Proje yöneticisi Planlama ekranından yetkili olduğu projeye gerçek plan Excel’ini aktarır. Önceki sürümde gömülü referansa dayanan projelerde geçerli Excel’i yayın öncesinde içe aktarın. Kuruma özel rapor kılavuzunu ve kurum adını yönetici konsolundaki rapor ayarlarına girin.
- **Wrapped.** Web ve masaüstü derlemelerinde herkese açık bağlantılar varsayılan olarak kapalıdır. Kişisel bir kurulumda `VITE_ENABLE_PUBLIC_WRAPPED_SHARING=1` ile açılabilir. Masaüstünde paylaşım sayfasının HTTPS adresi `VITE_SHARE_BASE_URL` ile girilir. Çalışma alanı buluta bağlandığında uygulama bağlantı üretmez. Önceki sürümlerin bağlantılarında içerik URL’nin içinde bulunduğu için paylaşılmış kopyaların içeriği yeni dağıtımla geri alınamaz.

Hesap izinleri örneği sentetik bir kullanıcı UUID’si kullanır. Kurulumda ilgili kullanıcının UUID’sini girin.

```json
{"11111111-1111-4111-8111-111111111111":{"read":["DEMO"],"write":["DEMO"]}}
```

## Sunucu güvenliği varsayılanları

- **Sayfa başlıkları:** Web sürümü ve yerel Windows uygulaması aynı güvenlik başlıklarını gönderir (`server/securityHeaders.ts`, `vercel.json`). Betik yalnız uygulamanın kendi dosyalarından çalışır; sayfa başka bir sitede çerçeve içinde açılamaz. `index.html` içindeki satır içi betik değişirse özeti `server/securityHeaders.ts` ve `vercel.json` içinde güncellenir; test eşleşmeyi denetler.
- **E-posta:** SMTP bağlantısı 587 ya da 25 portunda STARTTLS ile şifrelenmek zorundadır. Kurum içi şifresiz bir aktarıcı kullanılacaksa entegrasyon panelindeki "Şifresiz bağlantıya izin ver" seçeneği ya da `SMTP_ALLOW_PLAIN=true` bilinçli olarak açılır. Bildirim e-postasının HTML gövdesinden bağlantı, görsel, form ve betik sunucuda atılır.
- **Entegrasyon yetkisi:** Supabase tanımlıysa Jira, e-posta ve Teams istekleri oturum açmış kişinin rolüyle yetkilendirilir. Ortak erişim kodu (`AI_ACCESS_TOKEN`) bu durumda entegrasyonlarda geçmez; yalnız `AI_AUTH_MODE=token` açıkça yazılırsa geçer. Kişi bazında yetki için `PLANASISTAN_INTEGRATION_WORKSPACE_ID` tanımlanır.

## Yayın sırası

1. Yetkili depoya bir çalışma alanı yedeği alın. Deneme ortamında [Supabase şemasını](../supabase/schema.sql) uygulayın. Şema mevcut kayıtları koruyarak tekrar uygulanabilir. Yeni AI sunucusu şemadaki politika sorgusuna ihtiyaç duyduğu için canlı geçişte önce şemayı, sonra uygulamayı güncelleyin.
2. Çalışma alanı UUID’sini ve sağlayıcı kökenlerini sunucuda yapılandırın. Jira proje listesini ve hesap izinlerini yönetici konsolunda doğrulayın. Yetkili deneme hesaplarıyla tam kapsamlı yönetici, tam kapsamlı üye, sınırlı üye ve başka çalışma alanı üyesi için AI/Jira okuma, yazma ve yönetim erişimlerini sınayın. Jira eşitlemesi ve RC Excel aktarımı için iş akışı denemesi yapın.
3. CI, kaynak ve paket girdilerini belge ve arşiv biçimleri, bilinen kurumsal tanımlayıcılar, anahtar kalıpları ve görsellerde OCR ile tarar. Depodaki [Excel şablonu](../tests/fixtures/rc-plan/template.xlsx) gözden geçirilmiş boş sürüme sabitlenmiştir. Şablon yapısı değişirse çalışma kitabını ve iç meta verisini doğrulayıp taramadaki özetini güncelleyin.
   Depoda yazılı olmaması gereken sözcükler (ör. Ajan Paneli'nin izlediği projelerin adları) yalnız SHA-256 özetleriyle, `PLANASISTAN_PRIVATE_TERMS_SHA256` depo gizli değişkeninden verilir. Terimleri depo dışında bir dosyada tutun (her satırda bir sözcük, en az 3 karakter) ve listeyi şöyle kurun:

   ```bash
   node scripts/private-terms.mjs < ~/ozel-terimler.txt | gh secret set PLANASISTAN_PRIVATE_TERMS_SHA256
   ```

   PowerShell'de girdi `Get-Content ~\ozel-terimler.txt | node scripts/private-terms.mjs | …` ile verilir. `gh` yoksa çıktıyı GitHub'da depo ayarları › Secrets and variables › Actions altında aynı adla kaydedin.

   Tarama terimi yazmaz, listedeki sırasını yazar (`Özel terim #2: yol:satır`). Üç karakterlik terimler yalnız depoda aranır, derleme çıktısında aranmaz. Özetler de gizlidir: kısa bir sözcüğün özeti kaba kuvvetle çözülür; listeyi depoya ya da kayıtlara yazmayın (tarama depoda bir özet görürse bildirir). Yerelde denemek için değişkeni aynı komutun çıktısıyla verin.
4. Doğrulanan web ve masaüstü sürümünü dağıtın. Masaüstü için yeni bir sürüm etiketi kullanın ve temiz indirme bağlantısını sınayın.
5. Depo sahibinin bakım penceresinde eski dal ve etiket geçmişini, PR farklarını, yayın varlıklarını, GitHub Actions artefaktlarını ve eski dağıtımları temizleyin. Gerekirse GitHub’dan erişilebilir eski nesne ve önbelleklerin kaldırılmasını isteyin. Temiz geçmiş yayımlandığında ana dalda birleşme öncesi CI ve dal korumasını etkinleştirin. Eski bağlantıların erişimini dışarıdan doğrulayın.
