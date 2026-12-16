-- Ajan Paneli şeması 2: istemci uyumu (AP-0.8). Kural: docs/AJAN_PANELI_PLANI.md › Sürümleme.
--
-- meta.min_client_schema: bu sunucuyla çalışabilen en eski uygulamanın şema sürümü (AJAN_PANELI_SEMA_SURUMU).
-- Eklemeli migration'lar onu değiştirmez; eski uygulamaları bozan migration (kaldırma, yeniden adlandırma) artırır.
-- Uygulama, sunucu şeması kendi en düşük gereğinin (AJAN_PANELI_SEMA_MIN) altındaysa ya da kendi şeması bu değerin
-- altındaysa veri istemez. Böylece eski masaüstü sürümleri eklemeli bir migration'dan sonra çalışmayı sürdürür.

alter table public.meta add column if not exists min_client_schema integer not null default 1;
alter table public.meta drop constraint if exists meta_min_client_schema_check;
alter table public.meta add constraint meta_min_client_schema_check check (min_client_schema between 1 and schema_version);
comment on column public.meta.min_client_schema is
    'Bu sunucuyla çalışabilen en eski uygulama şeması. Yalnız eski uygulamaları bozan migration artırır.';

select private.set_schema_version(2);
