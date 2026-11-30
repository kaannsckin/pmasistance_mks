# PlanAsistan geliştirme notları

## Arayüz kuralları

- **Görev kodu düğmesi:** Görev listelenen her ekranda görevin kodu (Jira anahtarı) `components/modern/TaskKeyButton.tsx` ile düğme olarak gösterilir; tıklanınca görev ayrıntısı açılır. Görev adı düz metin kalır. Jira anahtarı olmayan görevde düğme "Görev" yazar. Projede karşılığı olmayan bir Jira anahtarı (ör. başka projenin worklog'u) düğme değil, `components/modern/JiraKeyLink.tsx` ile Jira kaydına giden bağlantılı etiket olarak gösterilir.
- **Jira bağlantısı:** Jira kayıtları Jira'daki sayfasına bağlıdır (`https://jira.bilgem.tubitak.gov.tr/browse/MPS-6567`). Adres `utils/jiraLink.ts` içindeki `jiraIssueUrl` ile üretilir (kök `VITE_JIRA_BROWSE_URL` ile değiştirilebilir); başka yerde adres elle yazılmaz. `TaskKeyButton` Jira anahtarlı görevde yanına kaydı yeni sekmede açan ikonu (`JiraOpenLink`) kendisi koyar; görev kodu düğme içinde gösteriliyorsa (ör. liste satırı, pano kartı) `JiraOpenLink` düğmenin dışına, yanına konur.
