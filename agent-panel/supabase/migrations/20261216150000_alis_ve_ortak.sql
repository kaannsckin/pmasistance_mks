-- Ajan Paneli şeması 3: alış ve ortak tablolar (AP-1.2). Tasarım: docs/AJAN_PANELI.md › Veri modeli.
--
-- Bu tabloları yalnız sunucu (Edge Function'lar, service_role) yazar: panel gözlemcidir. İstemci okur; okuma üyelik
-- ister, ham olaylar (inbox) yalnız sahibe açıktır. Kurallar 0001'deki gibidir (tests/rls_test.sql denetler).
-- Durum listeleri _shared/core/states.ts ile aynıdır (agent-panel/yapi.test.ts denetler).
-- Bir kayıt başka bir kayda aynı alan içinden bağlanır (workspace_id'li bileşik dış anahtar). Bağlı kayıt silinince
-- bağ boşalır, kayıt kalır: `on delete set null (<sütun>)` yalnız bağ sütununu boşaltır.

-- Bileşik dış anahtarların hedefi
do $$ begin
    if not exists (select 1 from pg_constraint where conname = 'sources_workspace_id_id_key') then
        alter table public.sources add constraint sources_workspace_id_id_key unique (workspace_id, id);
    end if;
    if not exists (select 1 from pg_constraint where conname = 'agents_workspace_id_id_key') then
        alter table public.agents add constraint agents_workspace_id_id_key unique (workspace_id, id);
    end if;
end $$;

-- ── Alış ────────────────────────────────────────────────────────────────────

-- Kaynaktan gelen her olay önce buraya yazılır (kırpılmış yük), sonra bağdaştırıcıyla işlenir. Profil değişince
-- olaylar buradan yeniden işlenir.
create table if not exists public.inbox (
    id bigint generated always as identity primary key,
    workspace_id uuid not null,
    source_id uuid not null,
    kind text not null check (kind ~ '^[a-z][a-z0-9_.-]*$' and char_length(kind) <= 100),
    dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    received_at timestamptz not null default now(),
    processed_at timestamptz,
    attempts integer not null default 0 check (attempts >= 0),
    error text,
    foreign key (workspace_id, source_id) references public.sources (workspace_id, id) on delete cascade,
    unique (source_id, dedupe_key)
);
comment on column public.inbox.dedupe_key is 'Kaynağın teslim kimliği (ör. X-GitHub-Delivery); tekrar teslim tek kayıt olur.';
create index if not exists inbox_pending_idx on public.inbox (received_at) where processed_at is null;

-- ── Ortak kayıtlar ──────────────────────────────────────────────────────────

create table if not exists public.work_items (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null,
    project_id uuid not null,
    key text not null check (char_length(btrim(key)) between 1 and 100),
    title text not null default '' check (char_length(title) <= 500),
    state text not null default 'backlog',
    source_state text check (char_length(source_state) <= 100),
    priority text check (char_length(priority) <= 50),
    milestone text check (char_length(milestone) <= 200),
    owner_agent_id uuid,
    labels text[] not null default '{}',
    parent_id uuid,
    url text check (char_length(url) <= 2000),
    archived_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint work_items_state_check check (state in (
        'backlog', 'ready', 'claimed', 'in_progress', 'in_review', 'changes_requested', 'accepted', 'done',
        'blocked', 'canceled')),
    foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade,
    foreign key (workspace_id, owner_agent_id) references public.agents (workspace_id, id) on delete set null (owner_agent_id),
    unique (project_id, key),
    unique (workspace_id, id)
);
comment on column public.work_items.archived_at is 'Kaynaktan kalkan iş silinmez, arşivlenir (ör. pano dosyasından çıkan satır).';
alter table public.work_items drop constraint if exists work_items_parent_fkey;
alter table public.work_items add constraint work_items_parent_fkey foreign key (workspace_id, parent_id)
    references public.work_items (workspace_id, id) on delete set null (parent_id);
create index if not exists work_items_project_state_idx on public.work_items (project_id, state);

create table if not exists public.work_item_events (
    id bigint generated always as identity primary key,
    workspace_id uuid not null,
    work_item_id uuid not null,
    kind text not null check (kind ~ '^[a-z][a-z0-9_]*$' and char_length(kind) <= 50),
    from_value text check (char_length(from_value) <= 500),
    to_value text check (char_length(to_value) <= 500),
    -- Durum değişiminde durum makinesinin sınıfı; `invalid` reddedilmez, sinyal adayıdır.
    transition text check (transition in ('same', 'flow', 'reopen', 'invalid')),
    actor text check (char_length(actor) <= 200),
    actor_type text check (actor_type in ('human', 'agent', 'bot', 'system')),
    occurred_at timestamptz not null,
    inbox_id bigint references public.inbox (id) on delete set null,
    created_at timestamptz not null default now(),
    foreign key (workspace_id, work_item_id) references public.work_items (workspace_id, id) on delete cascade
);
comment on column public.work_item_events.inbox_id is 'Olayın türetildiği ham kayıt; yeniden işlemede eski türetilenler bununla bulunur.';
create index if not exists work_item_events_item_idx on public.work_item_events (work_item_id, occurred_at);
create index if not exists work_item_events_inbox_idx on public.work_item_events (inbox_id) where inbox_id is not null;

create table if not exists public.runs (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references public.workspaces (id) on delete cascade,
    project_id uuid,
    agent_id uuid,
    work_item_id uuid,
    runtime text not null check (runtime ~ '^[a-z][a-z0-9_]*$'),
    session_ref text check (char_length(session_ref) between 1 and 200),
    trigger text check (char_length(trigger) <= 100),
    state text not null default 'queued',
    block_reason text,
    flags text[] not null default '{}',
    model text check (char_length(model) <= 100),
    started_at timestamptz,
    ended_at timestamptz,
    last_signal_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint runs_state_check check (state in (
        'queued', 'working', 'blocked', 'awaiting_followup', 'succeeded', 'failed', 'canceled', 'expired', 'rejected')),
    constraint runs_block_reason_check check (block_reason in ('approval', 'input', 'auth', 'plan', 'budget')),
    -- `blocked` koşunun nedeni zorunlu, başka durumda neden olmaz (states.ts › isValidRunBlock)
    constraint runs_block_reason_state_check check ((state = 'blocked') = (block_reason is not null)),
    constraint runs_flags_check check (flags <@ array['stale', 'retrying']::text[]),
    constraint runs_time_check check (ended_at is null or started_at is null or ended_at >= started_at),
    foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade,
    foreign key (workspace_id, agent_id) references public.agents (workspace_id, id) on delete set null (agent_id),
    foreign key (workspace_id, work_item_id) references public.work_items (workspace_id, id) on delete set null (work_item_id),
    unique (workspace_id, id)
);
comment on column public.runs.session_ref is 'Çalışma ortamının oturum kimliği (trailer, PR bağlantısı ya da telemetri).';
create unique index if not exists runs_session_idx on public.runs (workspace_id, runtime, session_ref) where session_ref is not null;
create index if not exists runs_work_item_idx on public.runs (work_item_id) where work_item_id is not null;
create index if not exists runs_state_idx on public.runs (workspace_id, state);

create table if not exists public.attempts (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null,
    work_item_id uuid not null,
    run_id uuid,
    seq integer not null check (seq > 0),
    kind text not null check (kind in ('implement', 'ci_fix', 'review_fix', 'retry')),
    outcome text check (outcome in ('succeeded', 'failed', 'canceled')),
    started_at timestamptz,
    ended_at timestamptz,
    created_at timestamptz not null default now(),
    foreign key (workspace_id, work_item_id) references public.work_items (workspace_id, id) on delete cascade,
    foreign key (workspace_id, run_id) references public.runs (workspace_id, id) on delete set null (run_id),
    unique (work_item_id, seq)
);
create index if not exists attempts_run_idx on public.attempts (run_id) where run_id is not null;

-- Bir çıktı birden fazla işe bağlanabilir (ör. iki işi kapatan PR): her bağ bir satırdır; bağsız çıktı da kaydedilir.
create table if not exists public.artifacts (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null,
    project_id uuid not null,
    work_item_id uuid,
    run_id uuid,
    kind text not null check (kind in ('branch', 'commit', 'pull_request', 'check', 'session_link', 'document')),
    external_id text not null check (char_length(external_id) between 1 and 300),
    url text check (char_length(url) <= 2000),
    sha text check (sha ~ '^[0-9a-f]{7,64}$'),
    status text check (char_length(status) <= 50),
    link_confidence text check (link_confidence in ('kesin', 'desen', 'tahmin')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    -- Bağ güveni yalnız bir bağ varken
    constraint artifacts_link_check check ((link_confidence is null) = (work_item_id is null and run_id is null)),
    foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade,
    foreign key (workspace_id, work_item_id) references public.work_items (workspace_id, id) on delete cascade,
    foreign key (workspace_id, run_id) references public.runs (workspace_id, id) on delete set null (run_id),
    unique nulls not distinct (project_id, kind, external_id, work_item_id)
);
comment on column public.artifacts.external_id is 'Kaynaktaki kimlik (ör. PR için sahip/ad#12, commit için sha).';
create index if not exists artifacts_work_item_idx on public.artifacts (work_item_id) where work_item_id is not null;
create index if not exists artifacts_run_idx on public.artifacts (run_id) where run_id is not null;

create table if not exists public.reviews (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null,
    project_id uuid not null,
    -- PR çıktısının external_id'si (sahip/ad#12): PR birden fazla işe bağlı olabileceği için satıra değil kimliğe bağlanır.
    pull_request text not null check (char_length(pull_request) between 1 and 300),
    external_id text not null check (char_length(external_id) between 1 and 100),
    reviewer text not null check (char_length(reviewer) between 1 and 200),
    reviewer_type text not null check (reviewer_type in ('human', 'agent', 'bot')),
    reviewer_runtime text check (reviewer_runtime ~ '^[a-z][a-z0-9_]*$'),
    -- Yazardan bağımsız mı: aynı ajan ya da aynı çalışma ortamıysa hayır (self_review sinyali); bilinmiyorsa boş.
    independent boolean,
    decision text not null check (decision in ('approved', 'changes_requested', 'commented', 'dismissed')),
    submitted_at timestamptz not null,
    created_at timestamptz not null default now(),
    foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade,
    unique (project_id, external_id)
);
create index if not exists reviews_pull_request_idx on public.reviews (project_id, pull_request);

create table if not exists public.decisions (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null,
    project_id uuid not null,
    key text not null check (char_length(btrim(key)) between 1 and 100),
    title text not null default '' check (char_length(title) <= 500),
    state text not null default 'pending' check (state in ('pending', 'decided', 'canceled')),
    requested_by text check (char_length(requested_by) <= 200),
    requested_at timestamptz,
    due_at timestamptz,
    decided_by text check (char_length(decided_by) <= 200),
    decided_at timestamptz,
    url text check (char_length(url) <= 2000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint decisions_decided_check check ((state = 'decided') = (decided_at is not null)),
    foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade,
    unique (project_id, key)
);
create index if not exists decisions_pending_idx on public.decisions (project_id, requested_at) where state = 'pending';

-- ── Tetikleyiciler ──────────────────────────────────────────────────────────

drop trigger if exists touch_updated_at on public.work_items;
create trigger touch_updated_at before update on public.work_items
    for each row execute function private.touch_updated_at();
drop trigger if exists touch_updated_at on public.runs;
create trigger touch_updated_at before update on public.runs
    for each row execute function private.touch_updated_at();
drop trigger if exists touch_updated_at on public.artifacts;
create trigger touch_updated_at before update on public.artifacts
    for each row execute function private.touch_updated_at();
drop trigger if exists touch_updated_at on public.decisions;
create trigger touch_updated_at before update on public.decisions
    for each row execute function private.touch_updated_at();

-- ── Yetkiler ve satır kuralları ─────────────────────────────────────────────

do $$
declare
    t text;
begin
    foreach t in array array['inbox', 'work_items', 'work_item_events', 'runs', 'attempts', 'artifacts', 'reviews', 'decisions'] loop
        execute format('revoke all on public.%I from anon, authenticated', t);
        execute format('grant select on public.%I to authenticated', t);
        execute format('alter table public.%I enable row level security', t);
        -- İki aşamalı doğrulama yoksa hiçbir satır yok (kısıtlayıcı; izin veren politikalarla VE'lenir)
        execute format('drop policy if exists aal2_zorunlu on public.%I', t);
        execute format('create policy aal2_zorunlu on public.%I as restrictive for all to public '
            'using ((select private.aal2())) with check ((select private.aal2()))', t);
        execute format('drop policy if exists okuma on public.%I', t);
        execute format('create policy okuma on public.%I for select to authenticated using (%s(workspace_id))', t,
            case when t = 'inbox' then 'private.is_owner' else 'private.is_member' end);
    end loop;
end $$;
-- Kimlik sütunlarının dizileri de anon ve istemciye kapalı
revoke all on sequence public.inbox_id_seq, public.work_item_events_id_seq from anon, authenticated;

select private.set_schema_version(3);
