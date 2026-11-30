# GİB Aralık planı — veri alanlarının uygulamadaki yorumu

01.12.2026'da `workspace_projects` v79 (GİB, `prj-mwna8dkx-341ym1`) ve `workspaces` v7 (gib) kayıtlarına doğrudan
SQL ile yazılan plan, uygulamanın kendi yükleyicisiyle (`normalizeWorkspace`) açılarak doğrulandı
(`utils/planning/gibV79.test.ts`, fixture: `tests/fixtures/gib/`).

## Yükleme ve şema

- Çalışma alanı `schemaVersion` 3 (güncel); `normalizeWorkspace` hata vermiyor, 226 görev ve RC1–RC6 takvimi geliyor.
- Proje takvimi (Gantt), sürüm panosu (`buildPlanBoard`) ve ekip takvimi hesapları v79 ile hatasız çalışıyor.

## Alanlar

| Alan | Uygulamadaki anlamı | v79 ile ilişkisi |
|---|---|---|
| `settings.sprintNames` | Sprint numarası → ad (1=RC1 … 6=RC6); `rcWeeksOf` hafta, yayın (Cuma–Pazar) ve test (sonraki Pazartesi) pencerelerini buradan kurar | Değişmedi |
| `labels` (RCn) | **Bu sürümle** bitiş RC'si etiketten okunur (`utils/planning/rcPlan.ts`) | v79'un esas aldığı alan |
| `version` | Başlangıç sprinti (takvim, kapasite, pano bunu okur) | **Çelişki:** v79'da güncellenmemişti (ör. RC6 etiketli 10 iş `version=1`). Eşleme düzeltildi: yüklemede `version = RC − sprintSpan + 1` |
| `sprintSpan` | Ardışık sprint sayısı; uygulamada `version`'dan **ileri** sayılır | v79'da bitiş RC'sinden **geriye** hafta sayısı olarak yazıldı; eşleme bunu tutarlı kılar (MPS-6686: RC6 + 4 → RC3–RC6) |
| `includeInSprints` | false ise sprint planına/yüküne girmez | backlog işleri `false` — doğru |
| `outlineParentId` | Uygulama içi özet görev (MS Project summary task), Jira'ya gitmez | v79'da kullanılmıyor |
| `progressModel` | Durum yüzdeleri (`TESTING` %75, `IN PROGRESS` %50); `progressPct` varsa o esas | v79 `progressPct` yazdı — doğru |
| `settings.planRules` | `testRatio` 0,25, `personMaxLoad` (EMS %150), `fixers` (EMS → Osman), `testUnit` Destek, `targetDate` 2026-12-31 | Değişmedi; Excel faz kuralları `reference.json`'da |
| `core.planLocks` | **Yıllık tahsis planının onay kilidi** (proje × yıl); görev alanlarıyla ilgisi yok | Jira plan kilidi için uygun değil → görevde yeni `planLock` alanı |
| `resources[].participation` | Katılım yüzdesi; Excel haftalık kapasite = 5 g × katılım | 60 / 75 / 80 — doğru |
| `resources[].monthlyPlan` | **0 tabanlı ay** (Ocak=0, Aralık=11) — `resourcePlan.ts`, `exporter.ts` | **Çelişki:** v79'da `monthlyPlan["12"]` yazıldı; uygulama Aralık'ı `"11"`'den okur, `"12"` yok sayılır. Düzeltme önerisi: `set_resource_capacity(month=12)` (anahtar `"11"`'e yazar) |
| `core.leaves` | Aylık AA kaybı; Excel, gerekçede RC adı geçerse o haftanın müsaitliğini düşürür (İlker BALTACI RC4 = %0) | Doğru |
| `jiraStatus` | Jira durum adı; EMS panosundan gelen işlerde pano kolonu ("İncelemede", "Devam Ediyor") | Uygulamadaki Jira durumları 30.11 18:17 dışa aktarımından eski / eksik; Excel son durum değişikliği referans anından eskiyse referanstaki durumu kullanır |

## Jira eşitlemesi

`settings.useJiraRemainingEstimate=true` ve Jira etiket/sorumlu eşitlemesi bir sonraki senkronda v79'daki RC etiketlerini,
sorumluları ve eforları geri getirebilirdi. Görevde `planLock` alanı eklendi (`utils/planning/planLock.ts`); kilitli
alanlar `applyJiraSync`'te yereldeki değere döner, Jira'nın farklı değeri `jiraPlanDiff`'e yazılır.
v79'daki 151 + 13 görevin kilitlenmesi, MCP `apply_plan_patch` ile `import:gib-plan:20261201` yamasını yeniden
uygulayarak yapılır (dryRun: alan farkı yok, yalnız kilit ve `version` hizalaması; 13 yeni görev zaten var).
