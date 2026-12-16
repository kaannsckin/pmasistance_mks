-- Ajan Paneli şeması 1: meta ve ayar tabloları (AP-0.3). Tasarım: docs/AJAN_PANELI.md › Güvenlik, Veri modeli.
--
-- Kurallar (agent-panel/supabase/tests/rls_test.sql denetler):
--   * public şemasındaki her tabloda RLS açıktır ve iki aşamalı doğrulama (aal2) isteyen kısıtlayıcı politika vardır.
--   * anon rolünün hiçbir tabloda ve fonksiyonda yetkisi yoktur.
--   * Okuma çalışma alanı üyeliği, yazma sahiplik ister; viewer yalnız okur.
--   * Her migration yeniden çalıştırılabilir ve sonunda private.set_schema_version(<sıra no>) çağırır.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ── Yardımcılar ─────────────────────────────────────────────────────────────

create or replace function private.aal2() returns boolean
language sql stable set search_path = '' as $$
    select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
$$;

create table if not exists public.meta (
    id boolean primary key default true check (id),
    schema_version integer not null check (schema_version > 0),
    updated_at timestamptz not null default now()
);
comment on table public.meta is 'Tek satır: veritabanı şema sürümü. Uygulama desteklediği aralığın dışında veri istemez.';

create or replace function private.set_schema_version(v integer) returns void
language sql set search_path = '' as $$
    insert into public.meta (id, schema_version) values (true, v)
    on conflict (id) do update
        set schema_version = greatest(public.meta.schema_version, excluded.schema_version),
            updated_at = case when excluded.schema_version > public.meta.schema_version then now()
                              else public.meta.updated_at end
$$;

-- ── Çalışma alanı ve üyelik ─────────────────────────────────────────────────

create table if not exists public.workspaces (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(btrim(name)) between 1 and 100),
    created_by uuid references auth.users (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.members (
    workspace_id uuid not null references public.workspaces (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    role text not null check (role in ('owner', 'viewer')),
    created_at timestamptz not null default now(),
    primary key (workspace_id, user_id)
);
create index if not exists members_user_idx on public.members (user_id);

-- Politikalarda kullanılır; members'ın kendi politikasında özyinelemeyi önlemek için security definer.
create or replace function private.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.members m where m.workspace_id = ws and m.user_id = (select auth.uid()))
$$;

create or replace function private.is_owner(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.members m
        where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = 'owner'
    )
$$;

-- ── Proje, kaynak, ajan ─────────────────────────────────────────────────────

create table if not exists public.projects (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references public.workspaces (id) on delete cascade,
    slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 64),
    name text not null check (char_length(btrim(name)) between 1 and 200),
    profile jsonb not null default '{}'::jsonb check (jsonb_typeof(profile) = 'object'),
    profile_version integer not null default 1,
    notes text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (workspace_id, slug),
    unique (workspace_id, id)
);
comment on column public.projects.profile is 'Proje profili: projeye özgü her ayar burada, depoda değil.';
comment on column public.projects.notes is 'Projeye özel notlar ve kabul değerleri (depoya girmez).';

-- Kaynak ve ajan türleri koddaki katalogdan gelir; yeni tür şema değişikliği gerektirmesin diye yalnız biçim denetlenir.
create table if not exists public.sources (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null,
    project_id uuid not null,
    kind text not null check (kind ~ '^[a-z][a-z0-9_-]*$'),
    name text not null default '' check (char_length(name) <= 100),
    config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
    enabled boolean not null default true,
    last_event_at timestamptz,
    last_error text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade
);
create index if not exists sources_project_idx on public.sources (project_id);

create table if not exists public.agents (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references public.workspaces (id) on delete cascade,
    project_id uuid,
    name text not null check (char_length(btrim(name)) between 1 and 100),
    runtime text not null check (runtime ~ '^[a-z][a-z0-9_]*$'),
    model text,
    role text,
    match_rules jsonb not null default '[]'::jsonb check (jsonb_typeof(match_rules) = 'array'),
    budget jsonb not null default '{}'::jsonb check (jsonb_typeof(budget) = 'object'),
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    -- project_id boşsa ajan bütün çalışma alanınındır
    foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade,
    unique nulls not distinct (workspace_id, project_id, name)
);

-- ── Tetikleyiciler ──────────────────────────────────────────────────────────

create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
    new.updated_at := now();
    return new;
end $$;

-- Profil sürümünü istemci yazamaz: profil değişince bir artar (inbox'tan yeniden işleme bunu izler).
create or replace function private.track_profile_version() returns trigger
language plpgsql set search_path = '' as $$
begin
    if tg_op = 'INSERT' then
        new.profile_version := 1;
    elsif new.profile is distinct from old.profile then
        new.profile_version := old.profile_version + 1;
    else
        new.profile_version := old.profile_version;
    end if;
    return new;
end $$;

drop trigger if exists touch_updated_at on public.workspaces;
create trigger touch_updated_at before update on public.workspaces
    for each row execute function private.touch_updated_at();
drop trigger if exists touch_updated_at on public.projects;
create trigger touch_updated_at before update on public.projects
    for each row execute function private.touch_updated_at();
drop trigger if exists track_profile_version on public.projects;
create trigger track_profile_version before insert or update on public.projects
    for each row execute function private.track_profile_version();
drop trigger if exists touch_updated_at on public.sources;
create trigger touch_updated_at before update on public.sources
    for each row execute function private.touch_updated_at();
drop trigger if exists touch_updated_at on public.agents;
create trigger touch_updated_at before update on public.agents
    for each row execute function private.touch_updated_at();

-- ── İlk giriş ───────────────────────────────────────────────────────────────

-- İlk girişte çalışma alanını ve sahipliği oluşturur; kullanıcı zaten bir alanın üyesiyse onu döner.
create or replace function public.bootstrap_workspace(p_name text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    uid uuid := auth.uid();
    ws uuid;
begin
    if uid is null or not private.aal2() then
        raise exception 'Ajan Paneli: iki aşamalı doğrulanmış oturum gerekli' using errcode = '42501';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('bootstrap_workspace:' || uid::text, 0));
    select m.workspace_id into ws from public.members m
        where m.user_id = uid order by (m.role = 'owner') desc, m.created_at limit 1;
    if ws is not null then
        return ws;
    end if;
    insert into public.workspaces (name, created_by)
        values (coalesce(nullif(btrim(p_name), ''), 'Çalışma alanım'), uid) returning id into ws;
    insert into public.members (workspace_id, user_id, role) values (ws, uid, 'owner');
    return ws;
end $$;

-- ── Yetkiler ────────────────────────────────────────────────────────────────

revoke all on public.meta, public.workspaces, public.members, public.projects, public.sources, public.agents
    from anon, authenticated;
grant select on public.meta, public.workspaces, public.members to authenticated;
grant update (name) on public.workspaces to authenticated;
grant select, insert, update, delete on public.projects, public.sources, public.agents to authenticated;

revoke all on function private.aal2(), private.set_schema_version(integer), private.is_member(uuid),
    private.is_owner(uuid), private.touch_updated_at(), private.track_profile_version(),
    public.bootstrap_workspace(text) from public, anon;
grant execute on function private.aal2(), private.is_member(uuid), private.is_owner(uuid),
    public.bootstrap_workspace(text) to authenticated;

-- ── Satır kuralları ─────────────────────────────────────────────────────────

alter table public.meta enable row level security;
alter table public.workspaces enable row level security;
alter table public.members enable row level security;
alter table public.projects enable row level security;
alter table public.sources enable row level security;
alter table public.agents enable row level security;

-- Her tabloda: iki aşamalı doğrulama yoksa hiçbir satır yok (kısıtlayıcı; izin veren politikalarla VE'lenir).
drop policy if exists aal2_zorunlu on public.meta;
create policy aal2_zorunlu on public.meta as restrictive for all to public
    using ((select private.aal2())) with check ((select private.aal2()));
drop policy if exists aal2_zorunlu on public.workspaces;
create policy aal2_zorunlu on public.workspaces as restrictive for all to public
    using ((select private.aal2())) with check ((select private.aal2()));
drop policy if exists aal2_zorunlu on public.members;
create policy aal2_zorunlu on public.members as restrictive for all to public
    using ((select private.aal2())) with check ((select private.aal2()));
drop policy if exists aal2_zorunlu on public.projects;
create policy aal2_zorunlu on public.projects as restrictive for all to public
    using ((select private.aal2())) with check ((select private.aal2()));
drop policy if exists aal2_zorunlu on public.sources;
create policy aal2_zorunlu on public.sources as restrictive for all to public
    using ((select private.aal2())) with check ((select private.aal2()));
drop policy if exists aal2_zorunlu on public.agents;
create policy aal2_zorunlu on public.agents as restrictive for all to public
    using ((select private.aal2())) with check ((select private.aal2()));

drop policy if exists okuma on public.meta;
create policy okuma on public.meta for select to authenticated using (true);

drop policy if exists okuma on public.workspaces;
create policy okuma on public.workspaces for select to authenticated using (private.is_member(id));
drop policy if exists sahip_gunceller on public.workspaces;
create policy sahip_gunceller on public.workspaces for update to authenticated
    using (private.is_owner(id)) with check (private.is_owner(id));

drop policy if exists okuma on public.members;
create policy okuma on public.members for select to authenticated using (private.is_member(workspace_id));

drop policy if exists okuma on public.projects;
create policy okuma on public.projects for select to authenticated using (private.is_member(workspace_id));
drop policy if exists sahip_yazar on public.projects;
create policy sahip_yazar on public.projects for all to authenticated
    using (private.is_owner(workspace_id)) with check (private.is_owner(workspace_id));

drop policy if exists okuma on public.sources;
create policy okuma on public.sources for select to authenticated using (private.is_member(workspace_id));
drop policy if exists sahip_yazar on public.sources;
create policy sahip_yazar on public.sources for all to authenticated
    using (private.is_owner(workspace_id)) with check (private.is_owner(workspace_id));

drop policy if exists okuma on public.agents;
create policy okuma on public.agents for select to authenticated using (private.is_member(workspace_id));
drop policy if exists sahip_yazar on public.agents;
create policy sahip_yazar on public.agents for all to authenticated
    using (private.is_owner(workspace_id)) with check (private.is_owner(workspace_id));

select private.set_schema_version(1);
