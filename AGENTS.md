# PlanAsistan geliştirme notları

## Arayüz kuralları

- **Görev kodu düğmesi:** Görev listelenen her ekranda görevin kodu (Jira anahtarı) `components/modern/TaskKeyButton.tsx` ile düğme olarak gösterilir; tıklanınca görev ayrıntısı açılır. Görev adı düz metin kalır. Jira anahtarı olmayan görevde düğme "Görev" yazar. Projede karşılığı olmayan bir Jira anahtarı (ör. başka projenin worklog'u) düğme değil, `components/modern/JiraKeyLink.tsx` ile Jira kaydına giden bağlantılı etiket olarak gösterilir.
- **Jira bağlantısı:** Kayıt adresi `utils/jiraLink.ts` içinde üretilir. Kurumsal kök adres, çalışma zamanı entegrasyon ayarından yetkili oturuma gelir. Halka açık adresler için `VITE_JIRA_BROWSE_URL` kullanılabilir.
- **Jira ayarları tek yerde:** Projenin bütün Jira ayarları (Jira projesi, alanlara göre kaynak / kayıtlı filtre — planlama ve eşitleme, testler, kayıt geçmişi —, eşitleme kipi, alan yönleri) Proje › Diğer › Ayarlar › **Jira** sekmesindedir (`components/modern/JiraSettingsPanel.tsx`, model `utils/planning/jiraProjectSettings.ts`). Diğer ekranlar ayar alanı taşımaz; yalnız "Jira'dan güncelle" düğmesi (`components/modern/JiraUpdateButton.tsx`) ve gerekirse ayarlara giden kısayol bulunur. Yeni bir ekran farklı bir Jira filtresine ihtiyaç duyarsa filtre bu sekmeye alan olarak eklenir.
