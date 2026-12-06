# Kurum bağlantılarını yapılandırma

Bulut kurulumunda işletim sorumlusu, üretim ortamında `PLANASISTAN_INTEGRATION_WORKSPACE_ID` değerini ilgili Supabase çalışma alanının UUID’sine ayarlar. Ayar girilince AI ile Jira bağlantılarının sunucu uçları yalnız bu çalışma alanının üyelerini kabul eder. Paylaşılan bağlantı ayarlarını çalışma alanındaki **Erişim yöneticisi** değiştirebilir. Sunucudaki şifreli ayar deposu için `AI_CONFIG_SECRET` ve Supabase sunucu kimliği mevcut kurulumdaki gibi kullanılır.

## Uygulama içindeki ayarlar

- **Yönetici konsolu → Entegrasyonlar.** Jira adresini, jetonunu ve genel proje izin listesini kaydedin. Jira kayıt bağlantılarının kökü yetkili oturuma bu ayardan gelir. Proje kapsamı sınırlı bir kullanıcının okuyacağı ve proje yöneticisinin yazacağı Jira projelerini **Hesap bazında Jira yetkileri** alanına girin. Yazma yetkisi ayrıca seçili projenin yöneticisi olmayı ve ilgili yazma anahtarının sunucuda açık olmasını gerektirir.
- **Yönetici konsolu → Yapay zekâ.** Kurumsal ağ geçidi için API adresini, modelini ve anahtarını girip bağlantıyı sınayın. Uç adres değiştiğinde yeni sağlayıcıya ait anahtarı girin. Özel güven zinciri gerekiyorsa sunucuya `AI_CA_CERTS` ve izinli alanlar için `AI_CA_HOSTS` tanımlanır. Tarayıcıya özel kurumsal AI bağlantısı kullanılacaksa sunucuda ayrıca `AI_CORPORATE_BROWSER_BASE_URL` belirtilir.
- **RC planı.** Proje yöneticisi Planlama ekranında yetkili olduğu projeye plan Excel’ini aktarır. Kaynaklar, yükler, test kalemleri, hedef ve plan verileri o proje kaydından okunur. Önceki sürümde gömülü referansa dayanan projelerde üretime geçmeden önce geçerli plan Excel’ini içe aktarın.
- **Haftalık rapor.** Kuruma özel kılavuzu ve kurum adını yönetici konsolundaki rapor ayarlarından girin.

Hesap izinleri alanı örneği. Üretim ayarlarında uygulamadaki gerçek kullanıcı UUID’sini kullanın.

```json
{"11111111-1111-4111-8111-111111111111":{"read":["DEMO"],"write":["DEMO"]}}
```

## Yayın öncesi

1. Değişiklikleri deneme ortamında aynı yetki yapısıyla doğrulayın. Sınırlı üye ve çalışma alanı erişim yöneticisi için Jira okuma, yazma, AI ve yönetim panelini ayrı ayrı sınayın.
2. Eski kurumsal ayarları sunucu ortamına girin. Mevcut proje verilerini uygulamadan içe aktarın. Bir çalışma alanı yedeğini yalnız yetkili depoda tutun.
3. Web, MCP ve masaüstü paketlerini hazırlayın. CI’daki kurumsal içerik denetimini ve bağımlılık taramasını çalıştırın.
4. Daha önce yayımlanmış Git geçmişi, PR farkları, eski indirmeler ve dağıtımlar için depo sahibiyle temizlik penceresi belirleyin. İşlem planında temiz sürümün dağıtımı ve kullanıcıların güncelleme yolu yer alsın.

Repo içindeki `tests/fixtures/rc-plan/template.xlsx` boş şablondur. Test verileri sentetiktir.
