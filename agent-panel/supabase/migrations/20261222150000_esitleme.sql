-- Ajan Paneli şeması 5: eşitleme, yeniden işleme ve zamanlama (AP-1.9). Tasarım: docs/AJAN_PANELI.md › Eşitleme.
--
-- pg_cron her dakika `private.tick()`i çağırır; bekleyen inbox kaydı ya da eşitleme varsa `github-sync` fonksiyonu
-- pg_net ile uyandırılır. Fonksiyonun adresi ve çağrı anahtarı private.worker'dadır: anahtarı veritabanı üretir,
-- kimse girmez ve kopyalamaz; adres kurulumda yazılır (docs/AJAN_PANELI_KURULUM.md), depoda durmaz.

-- ── Eşitleme durumu ─────────────────────────────────────────────────────────

alter table public.sources
    add column if not exists last_synced_at timestamptz,
    add column if not exists sync_finished_at timestamptz,
    add column if not exists sync_state jsonb check (jsonb_typeof(sync_state) = 'object'),
    add column if not exists sync_seq integer not null default 0,
    add column if not exists sync_error text;
comment on column public.sources.last_synced_at is 'Sorunsuz biten son eşitlemenin başladığı an; sonraki eşitleme buradan sürer. Boşsa geçmiş baştan okunur.';
comment on column public.sources.sync_finished_at is 'Son eşitlemenin (sorunlu da olsa) bittiği an; boşaltılınca kaynak hemen eşitlenir.';
comment on column public.sources.sync_state is 'Yarım kalan eşitlemenin kaldığı yer (_shared/core/esitleme.ts › EsitlemeDurumu).';

alter table public.inbox add column if not exists next_attempt_at timestamptz;
comment on column public.inbox.next_attempt_at is 'Başarısız kaydın yeniden deneneceği an.';

-- ── Profil değişimi ─────────────────────────────────────────────────────────

-- Profil değişince projenin olayları inbox'tan yeniden işlenir ve geçmiş baştan eşitlenir (değişmeyen kayıt ikinci kez
-- yazılmaz). Süren işleme eski profille yazamaz: apply_observations profil sürümünü denetler.
create or replace function private.reprocess_on_profile_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    update public.inbox i set processed_at = null, attempts = 0, error = null, next_attempt_at = null
        from public.sources s where s.id = i.source_id and s.project_id = new.id;
    update public.sources s set last_synced_at = null, sync_finished_at = null, sync_state = null, sync_seq = s.sync_seq + 1
        where s.project_id = new.id;
    return null;
end $$;
drop trigger if exists reprocess_on_profile_change on public.projects;
create trigger reprocess_on_profile_change after update on public.projects
    for each row when (old.profile_version is distinct from new.profile_version)
    execute function private.reprocess_on_profile_change();

-- ── Eşitleme ────────────────────────────────────────────────────────────────

-- Eşitleme bekleyen kaynaklar: hiç bitmemiş ya da son gece saatinden (00.15 UTC) önce bitmiş olanlar.
create or replace function private.due_sources() returns setof public.sources
language sql stable set search_path = '' as $$
    select s.* from public.sources s
        where s.kind = 'github' and s.enabled
          and (s.sync_finished_at is null or s.sync_finished_at
              < (date_trunc('day', now() at time zone 'utc' - interval '15 minutes') + interval '15 minutes') at time zone 'utc')
          and coalesce((s.sync_state ->> 'bekle')::timestamptz <= now(), true)
        order by s.sync_finished_at nulls first, s.created_at
$$;

create or replace function public.due_syncs() returns table (id uuid, workspace_id uuid, project_id uuid, config jsonb, profil jsonb,
    profil_surumu integer, last_synced_at timestamptz, durum jsonb, sira integer)
language sql stable security definer set search_path = '' as $$
    select s.id, s.workspace_id, s.project_id, s.config, p.profile, p.profile_version, s.last_synced_at, s.sync_state, s.sync_seq
        from private.due_sources() s join public.projects p on p.id = s.project_id
$$;

-- Profilde artık yazılı olmayan dosyalardan gelen işler: o kaynak kapanır, başka kaynağı kalmayan iş arşivlenir.
create or replace function public.retire_files(p_project uuid, p_refs text[]) returns void
language sql security definer set search_path = '' as $$
    with kalkan as (
        update public.work_item_sources s set removed_at = now(), updated_at = now() from public.work_items i
            where i.id = s.work_item_id and i.project_id = p_project and s.origin = 'file' and s.removed_at is null and s.ref <> all (p_refs)
            returning s.id, s.work_item_id
    ), arsiv as (
        update public.work_items i set archived_at = now()
            where i.archived_at is null and i.id in (select x.work_item_id from kalkan x)
              and not exists (select 1 from public.work_item_sources s
                  where s.work_item_id = i.id and s.removed_at is null and s.id not in (select x.id from kalkan x))
            returning i.id, i.workspace_id
    )
    insert into public.work_item_events (workspace_id, work_item_id, kind, actor_type, occurred_at)
        select a.workspace_id, a.id, 'archived', 'system', now() from arsiv a
$$;

-- ── Zamanlama ───────────────────────────────────────────────────────────────

create table if not exists private.worker (
    id boolean primary key default true check (id),
    url text check (url ~ '^https?://'),
    token text not null default (gen_random_uuid()::text || gen_random_uuid()::text),
    lease_until timestamptz
);
revoke all on private.worker from public, anon, authenticated, service_role;
insert into private.worker (id) values (true) on conflict do nothing;

-- Çağrıyı doğrular ve işi üstlenir. Süre, Edge Function'ın en uzun ömründen (150 sn) uzundur: iki işleyici aynı anda
-- çalışmaz, yarıda kesilen işleyicinin yerini en geç üç dakikada yenisi alır.
create or replace function public.begin_work(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare
    w private.worker;
begin
    select * into w from private.worker for update;
    if p_token is null or sha256(convert_to(p_token, 'UTF8')) <> sha256(convert_to(w.token, 'UTF8')) then return 'unauthorized'; end if;
    if w.lease_until > now() then return 'busy'; end if;
    update private.worker set lease_until = now() + interval '3 minutes' where id;
    return 'started';
end $$;

create or replace function public.end_work() returns void
language sql security definer set search_path = '' as $$
    update private.worker set lease_until = null where id
$$;

create or replace function private.tick() returns void
language plpgsql set search_path = '' as $$
declare
    w private.worker;
begin
    select * into w from private.worker;
    if w.url is null or w.lease_until > now() then return; end if;
    -- 5: _shared/core/inboxIsle.ts › EN_COK_DENEME
    if exists (select 1 from public.inbox i where i.processed_at is null and i.attempts < 5 and coalesce(i.next_attempt_at <= now(), true))
        or exists (select 1 from private.due_sources())
    then
        perform net.http_post(url := w.url, body := '{}'::jsonb,
            headers := jsonb_build_object('Content-Type', 'application/json', 'X-Worker-Token', w.token));
    end if;
end $$;

-- Uzantılar yalnız Supabase'te bulunur; Docker'sız yerel denemede zamanlama kurulmaz.
do $$ begin
    if (select count(*) from pg_available_extensions where name in ('pg_cron', 'pg_net')) = 2 then
        create extension if not exists pg_cron with schema pg_catalog;
        create extension if not exists pg_net with schema extensions;
        perform cron.schedule('ajan-paneli-isci', '* * * * *', 'select private.tick()');
        perform cron.schedule('ajan-paneli-cron-gunlugu', '40 0 * * *',
            'delete from cron.job_run_details where start_time < now() - interval ''3 days''');
    end if;
end $$;

-- ── Yetkiler ────────────────────────────────────────────────────────────────

revoke all on function private.reprocess_on_profile_change(), private.due_sources(), private.tick(), public.due_syncs(),
    public.retire_files(uuid, text[]), public.begin_work(text), public.end_work() from public, anon, authenticated;
grant execute on function public.due_syncs(), public.retire_files(uuid, text[]), public.begin_work(text), public.end_work() to service_role;

select private.set_schema_version(5);
