# Kurum bağlantılarını yapılandırma

Bulut kurulumunda işletim sorumlusu `PLANASISTAN_INTEGRATION_WORKSPACE_ID` değerini ilgili Supabase çalışma alanının UUID’sine ayarlar. Supabase oturumuyla korunan AI ve Jira bağlantıları bu çalışma alanının doğrulanmış üyelerine açıktır. Sunucudaki şifreli ayar deposu için `AI_CONFIG_SECRET` ve Supabase sunucu kimliği kullanılır.

## Uygulama içindeki ayarlar

- **Yönetici konsolu → Entegrasyonlar.** Jira adresini, jetonunu ve genel proje izin listesini kaydedin. Kurumsal Jira için HTTPS adresi ve açık proje listesi zorunludur. Sunucu yönlendirme yanıtını izlemez. Proje kapsamı sınırlı bir kullanıcının okuyacağı ve proje yöneticisinin yazacağı Jira projelerini **Hesap bazında Jira yetkileri** alanına girin. Yazma izni ayrıca seçili projenin yöneticisi olmayı ve ilgili sunucu anahtarının etkin olmasını gerektirir. Jira kayıt bağlantısının kökü yetkili oturuma sunucudan gelir.
- **Yönetici konsolu → Yapay zekâ.** Onaylı ağ geçidinin adresini, modelini ve anahtarını girip bağlantıyı sınayın. Sohbet ve anlamsal arama sağlayıcılarının HTTPS kökenlerini sunucudaki `AI_ALLOWED_UPSTREAM_ORIGINS` listesine ekleyin. Örneğin sağlayıcı adresi `https://ai.example.org/v1` ise listeye `https://ai.example.org` yazın. Özel güven zinciri gerekiyorsa sunucuda `AI_CA_CERTS` ve `AI_CA_HOSTS` ayarlarını kullanın.
- **AI politikası ve rol izinleri.** Tam kapsamlı **Erişim yöneticisi** bu alanları değiştirebilir. Sunucu, doğrulanmış üyenin rolünü ve çalışma alanı politikasını her istekte kontrol eder. Sohbet ve ekran içi AI ortak metin üretim ucunu kullanır. Kurumsal kurulumda bu uç için iki ayarın da açık olması gerekir. Kurumsal bağlantıda görsel aktarımı ve kişisel tarayıcı anahtarları varsayılan olarak kapalıdır. `AI_ALLOW_IMAGES=1` ve `AI_ALLOW_BROWSER_KEY=1` ayarları ayrı onayla açılabilir. Tarayıcıdaki ad maskelemesi istemci özelliğidir. Sağlayıcı sözleşmesi ve metin veri sınıflandırması kurumun paylaşım kurallarına göre değerlendirilir.
- **RC planı ve haftalık rapor.** Proje yöneticisi Planlama ekranından yetkili olduğu projeye gerçek plan Excel’ini aktarır. Önceki sürümde gömülü referansa dayanan projelerde geçerli Excel’i yayın öncesinde içe aktarın. Kuruma özel rapor kılavuzunu ve kurum adını yönetici konsolundaki rapor ayarlarına girin.
- **Wrapped.** Web ve masaüstü derlemelerinde herkese açık bağlantılar varsayılan olarak kapalıdır. Kişisel bir kurulumda `VITE_ENABLE_PUBLIC_WRAPPED_SHARING=1` ile açılabilir. Masaüstünde paylaşım sayfasının HTTPS adresi `VITE_SHARE_BASE_URL` ile girilir. Çalışma alanı buluta bağlandığında uygulama bağlantı üretmez. Önceki sürümlerin bağlantılarında içerik URL’nin içinde bulunduğu için paylaşılmış kopyaların içeriği yeni dağıtımla geri alınamaz.

Hesap izinleri örneği sentetik bir kullanıcı UUID’si kullanır. Kurulumda ilgili kullanıcının UUID’sini girin.

```json
{"11111111-1111-4111-8111-111111111111":{"read":["DEMO"],"write":["DEMO"]}}
```

## Yayın sırası

1. Yetkili depoya bir çalışma alanı yedeği alın. Deneme ortamında [Supabase şemasını](../supabase/schema.sql) uygulayın. Şema mevcut kayıtları koruyarak tekrar uygulanabilir. Yeni AI sunucusu şemadaki politika sorgusuna ihtiyaç duyduğu için canlı geçişte önce şemayı, sonra uygulamayı güncelleyin.
2. Çalışma alanı UUID’sini ve sağlayıcı kökenlerini sunucuda yapılandırın. Jira proje listesini ve hesap izinlerini yönetici konsolunda doğrulayın. Yetkili deneme hesaplarıyla tam kapsamlı yönetici, tam kapsamlı üye, sınırlı üye ve başka çalışma alanı üyesi için AI/Jira okuma, yazma ve yönetim erişimlerini sınayın. Jira eşitlemesi ve RC Excel aktarımı için iş akışı denemesi yapın.
3. CI, kaynak ve paket girdilerini belge ve arşiv biçimleri, bilinen kurumsal tanımlayıcılar, anahtar kalıpları ve görsellerde OCR ile tarar. Depodaki [Excel şablonu](../tests/fixtures/rc-plan/template.xlsx) gözden geçirilmiş boş sürüme sabitlenmiştir. Şablon yapısı değişirse çalışma kitabını ve iç meta verisini doğrulayıp taramadaki özetini güncelleyin.
4. Doğrulanan web ve masaüstü sürümünü dağıtın. Masaüstü için yeni bir sürüm etiketi kullanın ve temiz indirme bağlantısını sınayın.
5. Depo sahibinin bakım penceresinde eski dal ve etiket geçmişini, PR farklarını, yayın varlıklarını, GitHub Actions artefaktlarını ve eski dağıtımları temizleyin. Gerekirse GitHub’dan erişilebilir eski nesne ve önbelleklerin kaldırılmasını isteyin. Temiz geçmiş yayımlandığında ana dalda birleşme öncesi CI ve dal korumasını etkinleştirin. Eski bağlantıların erişimini dışarıdan doğrulayın.
