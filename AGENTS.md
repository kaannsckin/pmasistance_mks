# PlanAsistan geliştirme notları

## Arayüz kuralları

- **Görev kodu düğmesi:** Görev listelenen her ekranda görevin kodu (Jira anahtarı) `components/modern/TaskKeyButton.tsx` ile düğme olarak gösterilir; tıklanınca görev ayrıntısı açılır. Görev adı düz metin kalır. Jira anahtarı olmayan görevde düğme "Görev" yazar. Projede karşılığı olmayan bir Jira anahtarı (ör. başka projenin worklog'u) düğme değil, `components/modern/JiraKeyLink.tsx` ile Jira kaydına giden bağlantılı etiket olarak gösterilir.
- **Jira bağlantısı:** Kayıt adresi `utils/jiraLink.ts` içinde üretilir. Kurumsal kök adres, çalışma zamanı entegrasyon ayarından yetkili oturuma gelir. Halka açık adresler için `VITE_JIRA_BROWSE_URL` kullanılabilir.
- **Jira ayarları tek yerde:** Projenin bütün Jira ayarları (Jira projesi, alanlara göre kaynak / kayıtlı filtre — planlama ve eşitleme, testler, kayıt geçmişi —, eşitleme kipi, alan yönleri) Proje › Diğer › Ayarlar › **Jira** sekmesindedir (`components/modern/JiraSettingsPanel.tsx`, model `utils/planning/jiraProjectSettings.ts`). Diğer ekranlar ayar alanı taşımaz; yalnız "Jira'dan güncelle" düğmesi (`components/modern/JiraUpdateButton.tsx`) ve gerekirse ayarlara giden kısayol bulunur. Yeni bir ekran farklı bir Jira filtresine ihtiyaç duyarsa filtre bu sekmeye alan olarak eklenir.

## Ajan Paneli

Tasarım `docs/AJAN_PANELI.md`, yol haritası `docs/AJAN_PANELI_PLANI.md`, kurulum `docs/AJAN_PANELI_KURULUM.md`.

- **Depoda proje bilgisi yok:** İzlenen projelerin adı, deposu, dosya yolu, etiket öneki, kişisi ya da ölçüm değeri depoya (kod, test, belge, commit mesajı) yazılmaz; projeye özgü her şey panelin veritabanındadır. Yayın taraması bu adları depo gizli değişkenindeki özetlerle arar (`scripts/private-terms.mjs`); terim listesi ve özetler depoya yazılmaz.
- **Fikstürler sentetik:** `ornek-kurum/ornek-uygulama`, `@example.org`, `ornekpanel.supabase.co` gibi uydurma değerler kullanılır.
- **Ayarlar tek yerde:** Ajan Paneli'nin bütün ayarları (projeler, kaynaklar, ajanlar, saklama, oturum ve bağlantı) "Kaynaklar ve ayarlar" bölümündedir (`components/agentPanel/AgentPanelShell.tsx`). Başka bölüm ayar alanı taşımaz.
- **İş kimliği düğmesi:** İş listelenen her yerde iş kimliği düğmedir ve iş ayrıntısını açar; GitHub'a giden bağlantı ayrıntı ekranındadır.
- **Yalnız modern arayüz:** Ajan Paneli klasik arayüze giriş eklemez.
- **Ayrı parça:** Ana paket Ajan Paneli'ne yalnız `components/agentPanel/AgentPanelEntry.tsx` üzerinden ulaşır; Supabase istemcisi (`utils/agentPanel/client.ts`) yalnız `agentPanel/` klasörlerinden içe alınır (`scripts/check-agent-panel-build.mjs` ve `utils/agentPanel/connection.test.ts` denetler).
- **Veri isteği:** İstemci veriyi yalnız iki aşamalı doğrulanmış (`aal2`) oturumla ve şema uyumu denetlendikten sonra ister (`utils/agentPanel/auth.ts`).
- **Şema:** Migration'lar yalnız ekler ve `private.set_schema_version(<sıra no>)` ile biter. `meta.min_client_schema` yalnız eski uygulamayı bozacak bir değişiklikte yükselir (`docs/AJAN_PANELI_PLANI.md` › Sürümleme).
- **Çekirdek:** Bağdaştırıcı, durum makinesi ve kural mantığı `agent-panel/supabase/functions/_shared/core` altında tek kopyadır; yalnız kendi içinden, `.ts` uzantılı göreli yolla içe alır (`agent-panel/yapi.test.ts`).
- **Commit:** Mesaj görev kimliğiyle biter: `… (AP-1.4)`.
