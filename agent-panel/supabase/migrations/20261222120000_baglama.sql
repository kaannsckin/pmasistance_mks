-- Ajan Paneli şeması 4: gözlemleri yazma ve kayıtları bağlama (AP-1.8). Tasarım: docs/AJAN_PANELI.md › Kayıtları bağlama.
--
-- Bir inbox kaydının bütün gözlemleri `apply_observations` ile tek işlemde yazılır. Olaylar sırasız ve tekrar
-- gelebilir: eski gözlem yeniyi ezmez, işlenmiş kayıt yeniden yazılmaz, bağlar saklanan bilgilerden (aday kimlikler,
-- ilişkili kayıtlar, dal) her seferinde yeniden hesaplanır. Fonksiyonlar yalnız sunucuya açıktır.

-- ── İşin kaynakları ─────────────────────────────────────────────────────────

-- Aynı iş hem issue'da hem panoda olabilir. Her kaynağın son söylediği ayrı durur: iş, son değişen kaynağın durumunu
-- alır; kaynakların uyuşmazlığı (source_mismatch) ve dosyadan kalkan işin arşivlenmesi buradan bulunur.
create table if not exists public.work_item_sources (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null,
    work_item_id uuid not null,
    origin text not null check (origin in ('github', 'file')),
    ref text not null default '' check (char_length(ref) <= 400),
    title text not null default '' check (char_length(title) <= 500),
    state text,
    source_state text check (char_length(source_state) <= 100),
    observed_at timestamptz not null,
    removed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint work_item_sources_state_check check (state in (
        'backlog', 'ready', 'claimed', 'in_progress', 'in_review', 'changes_requested', 'accepted', 'done',
        'blocked', 'canceled')),
    foreign key (workspace_id, work_item_id) references public.work_items (workspace_id, id) on delete cascade,
    unique (work_item_id, origin, ref)
);
comment on column public.work_item_sources.ref is 'Dosyada sahip/ad:yol; GitHub issue''sunda boş.';
comment on column public.work_item_sources.removed_at is 'İş bu kaynaktan kalktı (ör. pano satırı silindi).';
create index if not exists work_item_sources_ref_idx on public.work_item_sources (workspace_id, ref) where origin = 'file';
create index if not exists work_items_key_idx on public.work_items (project_id, lower(key));

-- ── Çıktı bilgileri ─────────────────────────────────────────────────────────

alter table public.artifacts
    add column if not exists title text check (char_length(title) <= 500),
    add column if not exists author text check (char_length(author) <= 200),
    add column if not exists author_type text check (author_type in ('human', 'agent', 'bot')),
    add column if not exists author_runtime text check (author_runtime ~ '^[a-z][a-z0-9_]*$'),
    add column if not exists co_authors text[] not null default '{}',
    add column if not exists occurred_at timestamptz,
    add column if not exists branch text check (char_length(branch) <= 400),
    add column if not exists candidate_keys text[] not null default '{}',
    add column if not exists related text[] not null default '{}',
    add column if not exists profile_version integer;
comment on column public.artifacts.occurred_at is 'Kaynağın son gözlenen zamanı; daha eski gözlem bilgileri ezmez.';
comment on column public.artifacts.branch is 'Dalın dış kimliği (sahip/ad:dal).';
comment on column public.artifacts.candidate_keys is 'Metinlerde bulunan iş kimlikleri; işi henüz olmayanlar da durur, iş gelince bağlanır.';
comment on column public.artifacts.profile_version is 'Aday kimlikleri bulan profil sürümü; profil değişince adaylar birleşmez, yenilenir.';
comment on column public.artifacts.related is 'Kontrolün ya da oturum bağlantısının ait olduğu PR, commit ya da iş.';
create index if not exists artifacts_external_idx on public.artifacts (project_id, external_id);
create index if not exists artifacts_branch_idx on public.artifacts (project_id, branch) where branch is not null;
create index if not exists artifacts_related_idx on public.artifacts using gin (related);
create index if not exists artifacts_sha_idx on public.artifacts (project_id, sha) where sha is not null;

alter table public.decisions add column if not exists occurred_at timestamptz;

-- ── Bağlama ─────────────────────────────────────────────────────────────────

-- Bir çıktının iş bağlarını verilen kümeye eşitler: her iş bir satır, iş yoksa tek bağsız satır. Çıktının koşusu
-- (varsa) her satırda aynıdır; iş bağı yokken güven koşu bağınındır (oturum kimliği birebir: kesin).
create or replace function private.set_artifact_links(p_project uuid, p_kind text, p_external text, p_items uuid[], p_levels text[], p_run uuid)
returns void language plpgsql set search_path = '' as $$
declare
    ornek public.artifacts;
begin
    select * into ornek from public.artifacts a
        where a.project_id = p_project and a.kind = p_kind and a.external_id = p_external
        order by a.created_at, a.id limit 1;
    if not found then return; end if;

    if coalesce(cardinality(p_items), 0) = 0 then
        delete from public.artifacts a
            where a.project_id = p_project and a.kind = p_kind and a.external_id = p_external and a.id <> ornek.id;
        update public.artifacts a set work_item_id = null, run_id = p_run, link_confidence = case when p_run is not null then 'kesin' end
            where a.id = ornek.id
              and (a.work_item_id, a.run_id, a.link_confidence) is distinct from (null::uuid, p_run, case when p_run is not null then 'kesin' end);
        return;
    end if;

    insert into public.artifacts (workspace_id, project_id, work_item_id, run_id, kind, external_id, url, sha, status, link_confidence,
            title, author, author_type, author_runtime, co_authors, occurred_at, branch, candidate_keys, related, profile_version, created_at)
        select ornek.workspace_id, ornek.project_id, h.item, p_run, ornek.kind, ornek.external_id, ornek.url, ornek.sha, ornek.status, h.level,
            ornek.title, ornek.author, ornek.author_type, ornek.author_runtime, ornek.co_authors, ornek.occurred_at, ornek.branch,
            ornek.candidate_keys, ornek.related, ornek.profile_version, ornek.created_at
        from unnest(p_items, p_levels) as h(item, level)
    on conflict (project_id, kind, external_id, work_item_id) do update
        set run_id = excluded.run_id, link_confidence = excluded.link_confidence
        where (artifacts.run_id, artifacts.link_confidence) is distinct from (excluded.run_id, excluded.link_confidence);
    delete from public.artifacts a
        where a.project_id = p_project and a.kind = p_kind and a.external_id = p_external
          and (a.work_item_id is null or a.work_item_id <> all (p_items));
end $$;

-- Verilen çıktıların, aday kimliği yeni açılan bir işe uyan çıktıların ve bunlara bağlı olanların bağlarını hesaplar:
--   1. Dal, commit ve PR: metnindeki aday kimlikler (desen).
--   2. Adayı işe uymayan dal ve commit: aynı dalın PR'ından; PR: aynı dalın commit'lerinden (tahmin). PR kapandıktan
--      sonraki commit sayılmaz.
--   3. Kontrol ve oturum bağlantısı: ait olduğu PR ya da commit'in bağları, aynı güvenle; doğrudan işe yazılmış oturum
--      bağlantısı kesin.
create or replace function private.link_artifacts(p_project uuid, p_external text[], p_new_keys text[])
returns void language plpgsql set search_path = '' as $$
declare
    temel text[];   -- dal, commit, PR (dış kimlik)
    tum text[];
    c record;
begin
    select coalesce(array_agg(distinct a.external_id), '{}') into tum from public.artifacts a
        where a.project_id = p_project and (a.external_id = any (p_external)
            or cardinality(p_new_keys) > 0 and exists (select 1 from unnest(a.candidate_keys) k where lower(k) = any (p_new_keys)));
    -- Oturum bağlantısı değişen PR ve commit'lerin koşusu da değişebilir
    select tum || coalesce(array_agg(distinct r), '{}') into tum from public.artifacts a, unnest(a.related) r
        where a.project_id = p_project and a.kind = 'session_link' and a.external_id = any (tum);
    -- Aynı dalın öteki ucu: commit ya da dal değişince PR'lar, PR değişince dal ve commit'ler
    select coalesce(array_agg(distinct x.external_id), '{}') into temel from (
        select a.external_id from public.artifacts a
            where a.project_id = p_project and a.external_id = any (tum) and a.kind in ('branch', 'commit', 'pull_request')
        union all
        select b.external_id from public.artifacts a join public.artifacts b on b.project_id = a.project_id and b.branch = a.branch
            where a.project_id = p_project and a.external_id = any (tum)
              and ((a.kind = 'pull_request' and b.kind in ('branch', 'commit')) or (a.kind in ('branch', 'commit') and b.kind = 'pull_request'))
    ) x;

    for c in
        select a.kind, a.external_id, o.run_id, i.items from
            (select distinct a.kind, a.external_id, a.candidate_keys from public.artifacts a
                where a.project_id = p_project and a.external_id = any (temel) and a.kind in ('branch', 'commit', 'pull_request')) a
        cross join lateral (
            -- Birden fazla oturum varsa çıktı tek koşuya bağlanmaz
            select case when count(distinct s.run_id) = 1 then min(s.run_id::text)::uuid end as run_id from public.artifacts s
                where s.project_id = p_project and s.kind = 'session_link' and s.related @> array[a.external_id]
        ) o
        cross join lateral (
            -- Yalnız harf büyüklüğü farklı iki iş varsa birebir eşleşen geçerlidir
            select array_agg(distinct e.id) as items from unnest(a.candidate_keys) k
            cross join lateral (select w.id from public.work_items w where w.project_id = p_project and lower(w.key) = lower(k)
                order by (w.key = k) desc, w.created_at limit 1) e
        ) i
    loop
        perform private.set_artifact_links(p_project, c.kind, c.external_id, c.items,
            array_fill('desen'::text, array[coalesce(cardinality(c.items), 0)]), c.run_id);
    end loop;

    for c in
        select a.kind, a.external_id, a.run_id, t.items from public.artifacts a
        cross join lateral (
            select array_agg(distinct b.work_item_id) as items from public.artifacts b
                where b.project_id = p_project and b.branch = a.branch and b.link_confidence = 'desen' and b.work_item_id is not null
                  and case when a.kind = 'pull_request'
                        then b.kind = 'commit' and (a.status in ('open', 'draft') or b.occurred_at <= a.occurred_at)
                        else b.kind = 'pull_request' and (a.kind = 'branch' or b.status in ('open', 'draft') or a.occurred_at <= b.occurred_at)
                      end
        ) t
        where a.project_id = p_project and a.external_id = any (temel) and a.kind in ('branch', 'commit', 'pull_request')
          and a.branch is not null and a.work_item_id is null and t.items is not null
    loop
        perform private.set_artifact_links(p_project, c.kind, c.external_id, c.items,
            array_fill('tahmin'::text, array[cardinality(c.items)]), c.run_id);
    end loop;

    for c in
        select a.kind, a.external_id, a.run_id, h.items, h.levels from
            (select distinct on (a.kind, a.external_id) a.* from public.artifacts a
                where a.project_id = p_project and a.kind in ('check', 'session_link')
                  and (a.external_id = any (tum) or a.related && temel or a.sha = any (temel))
                order by a.kind, a.external_id, a.id) a
        cross join lateral (
            select array_agg(y.item order by y.item) as items, array_agg(y.level order by y.item) as levels from (
                select x.item, (array['kesin', 'desen', 'tahmin'])[min(x.sira)] as level from (
                    select u.work_item_id as item, array_position(array['kesin', 'desen', 'tahmin'], u.link_confidence) as sira
                        from public.artifacts u
                        where u.project_id = p_project and u.work_item_id is not null and u.kind in ('commit', 'pull_request')
                          and (u.external_id = any (a.related) or a.kind = 'check' and u.external_id = a.sha)
                    union all
                    select w.id, 1 from public.work_items w
                        where a.kind = 'session_link' and w.project_id = p_project and w.key = any (a.related)
                ) x group by x.item
            ) y
        ) h
    loop
        perform private.set_artifact_links(p_project, c.kind, c.external_id, c.items, c.levels, c.run_id);
    end loop;

    -- Koşunun işi: oturumun bağlandığı tek iş. Birden fazlaysa boş kalır, tahmin koşuya yazılmaz.
    update public.runs r set work_item_id = h.item from (
        select a.run_id, case when count(distinct a.work_item_id) = 1 then min(a.work_item_id::text)::uuid end as item
            from (select b.run_id, case when b.link_confidence <> 'tahmin' then b.work_item_id end as work_item_id
                from public.artifacts b where b.kind = 'session_link') a
            where a.run_id in (select s.run_id from public.artifacts s where s.project_id = p_project and s.kind = 'session_link'
                  and (s.external_id = any (tum) or s.related && temel))
            group by a.run_id
    ) h where r.id = h.run_id and r.work_item_id is distinct from h.item;
end $$;

-- ── Yazma ───────────────────────────────────────────────────────────────────

-- p_data: _shared/core/yazim.ts › Yazim. Aynı kayıt ikinci kez gelirse hiçbir şey yazmaz. `profile_version` gözlemleri
-- çıkaran profilin sürümüdür: profil bu arada değiştiyse yazılmaz, kayıt yeni profille işlenmek üzere bekler.
create or replace function public.apply_observations(p_inbox_id bigint, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
    ws uuid;
    proje uuid;
    kaynak uuid;
    surum integer;
    geldi timestamptz;
    islendi timestamptz;
    g record;
    w public.work_items;
    k public.work_item_sources;
    e public.artifacts;
    kvar boolean;
    degisti boolean;
    durum text;
    kosu uuid;
    ajan uuid;
    yeni_isler text[] := '{}';
    ciktilar text[] := '{}';
begin
    select i.workspace_id, s.project_id, s.id, i.received_at, i.processed_at into ws, proje, kaynak, geldi, islendi
        from public.inbox i join public.sources s on s.id = i.source_id where i.id = p_inbox_id for update of i;
    if not found then raise exception 'inbox kaydı yok: %', p_inbox_id using errcode = 'P0002'; end if;
    if islendi is not null then return; end if;
    select p.profile_version into surum from public.projects p where p.id = proje;
    if (p_data ->> 'profile_version')::integer <> surum then return; end if;
    -- Aynı alanın kayıtları sırayla yazılır: iki olay aynı işi ya da oturumu aynı anda açamaz
    perform pg_advisory_xact_lock(hashtextextended('ajan-paneli:' || ws, 0));

    -- İşler
    for g in select * from jsonb_to_recordset(p_data -> 'work_items') as x(origin text, ref text, key text, title text, state text,
        source_state text, labels text[], milestone text, url text, occurred_at timestamptz, actor text, actor_type text)
    loop
        g.occurred_at := coalesce(g.occurred_at, geldi);
        insert into public.work_items (workspace_id, project_id, key, title, state, source_state, labels, milestone, url)
            values (ws, proje, g.key, g.title, coalesce(g.state, 'backlog'), g.source_state, g.labels, g.milestone, g.url)
            on conflict (project_id, key) do nothing returning * into w;
        if found then
            yeni_isler := yeni_isler || lower(g.key);
            insert into public.work_item_sources (workspace_id, work_item_id, origin, ref, title, state, source_state, observed_at)
                values (ws, w.id, g.origin, g.ref, g.title, g.state, g.source_state, g.occurred_at);
            insert into public.work_item_events (workspace_id, work_item_id, kind, to_value, actor, actor_type, occurred_at, inbox_id)
                values (ws, w.id, 'state', w.state, g.actor, g.actor_type, g.occurred_at, p_inbox_id);
            continue;
        end if;

        select * into w from public.work_items i where i.project_id = proje and i.key = g.key;
        select * into k from public.work_item_sources s where s.work_item_id = w.id and s.origin = g.origin and s.ref = g.ref;
        kvar := found;
        continue when kvar and greatest(k.observed_at, k.removed_at) > g.occurred_at;
        -- Son değişen kaynak geçerlidir. Yeni katılan kaynak işin durumunu yalnız başka kaynak söylemediyse belirler.
        degisti := case when kvar then g.state is distinct from k.state
            else not exists (select 1 from public.work_item_sources s where s.work_item_id = w.id and s.state is not null) end
            and g.state is not null;
        durum := case when degisti then g.state else w.state end;

        insert into public.work_item_sources (workspace_id, work_item_id, origin, ref, title, state, source_state, observed_at)
            values (ws, w.id, g.origin, g.ref, g.title, g.state, g.source_state, g.occurred_at)
            on conflict (work_item_id, origin, ref) do update set title = excluded.title, state = coalesce(excluded.state, k.state),
                source_state = excluded.source_state, observed_at = excluded.observed_at, removed_at = null, updated_at = now();
        if durum <> w.state then
            insert into public.work_item_events (workspace_id, work_item_id, kind, from_value, to_value, transition, actor, actor_type, occurred_at, inbox_id)
                values (ws, w.id, 'state', w.state, durum, p_data -> 'transitions' -> w.state ->> durum, g.actor, g.actor_type, g.occurred_at, p_inbox_id);
        end if;
        if w.archived_at is not null then
            insert into public.work_item_events (workspace_id, work_item_id, kind, actor_type, occurred_at, inbox_id)
                values (ws, w.id, 'unarchived', 'system', g.occurred_at, p_inbox_id);
        end if;
        update public.work_items i set
                state = durum,
                source_state = case when degisti or (kvar and w.source_state is not distinct from k.source_state) then g.source_state else i.source_state end,
                title = case when i.title = '' or (kvar and g.title <> k.title) then g.title else i.title end,
                labels = case when g.origin = 'github' then g.labels else i.labels end,
                milestone = case when g.origin = 'github' then g.milestone else i.milestone end,
                url = case when g.origin = 'github' then coalesce(g.url, i.url) else coalesce(i.url, g.url) end,
                archived_at = null
            where i.id = w.id;
    end loop;

    -- Dosyadan kalkan işler: o kaynak kapanır; başka kaynağı kalmayan iş arşivlenir
    for g in select * from jsonb_to_recordset(p_data -> 'files') as x(ref text, occurred_at timestamptz, complete boolean, keys text[])
        where x.complete
    loop
        with kalkan as (
            update public.work_item_sources s set removed_at = g.occurred_at, updated_at = now() from public.work_items i
                where i.id = s.work_item_id and i.project_id = proje and s.origin = 'file' and s.ref = g.ref and s.removed_at is null
                  and s.observed_at <= g.occurred_at and i.key <> all (g.keys)
                returning s.id, s.work_item_id
        ), arsiv as (
            update public.work_items i set archived_at = g.occurred_at
                where i.archived_at is null and i.id in (select x.work_item_id from kalkan x)
                  and not exists (select 1 from public.work_item_sources s
                      where s.work_item_id = i.id and s.removed_at is null and s.id not in (select x.id from kalkan x))
                returning i.id
        )
        insert into public.work_item_events (workspace_id, work_item_id, kind, actor_type, occurred_at, inbox_id)
            select ws, a.id, 'archived', 'system', g.occurred_at, p_inbox_id from arsiv a;
    end loop;

    -- İş olayları; işi henüz panelde olmayan olay atlanır (geçmiş, içe aktarmayla tamamlanır)
    insert into public.work_item_events (workspace_id, work_item_id, kind, from_value, to_value, actor, actor_type, occurred_at, inbox_id)
        select ws, i.id, x.kind, x.from_value, x.to_value, x.actor, x.actor_type, coalesce(x.occurred_at, geldi), p_inbox_id
        from jsonb_to_recordset(p_data -> 'events') as x(key text, kind text, from_value text, to_value text, actor text, actor_type text, occurred_at timestamptz)
        join public.work_items i on i.project_id = proje and i.key = x.key
        -- Yeniden işlenen kayıt aynı olayı ikinci kez yazmaz
        where not exists (select 1 from public.work_item_events o where o.inbox_id = p_inbox_id and o.work_item_id = i.id
            and o.kind = x.kind and (o.from_value, o.to_value) is not distinct from (x.from_value, x.to_value));

    -- Çıktılar
    for g in select * from jsonb_to_recordset(p_data -> 'artifacts') as x(kind text, external_id text, title text, url text, sha text, status text,
        author text, author_type text, author_runtime text, co_authors text[], occurred_at timestamptz, branch text, candidate_keys text[],
        related text[], session_ref text)
    loop
        g.occurred_at := coalesce(g.occurred_at, geldi);
        ciktilar := ciktilar || g.external_id;
        -- PR'ını yazmayan kontrol (fork) commit'iyle eşleşen PR'a bağlanır; PR ilerleyince bağ kaybolmasın diye saklanır
        if g.kind = 'check' and cardinality(g.related) = 0 and g.sha is not null then
            select coalesce(array_agg(distinct a.external_id), '{}') into g.related from public.artifacts a
                where a.project_id = proje and a.kind = 'pull_request' and a.sha = g.sha;
        end if;
        select * into e from public.artifacts a where a.project_id = proje and a.kind = g.kind and a.external_id = g.external_id limit 1;
        if not found then
            insert into public.artifacts (workspace_id, project_id, kind, external_id, url, sha, status, title, author, author_type, author_runtime,
                    co_authors, occurred_at, branch, candidate_keys, related, profile_version)
                values (ws, proje, g.kind, g.external_id, g.url, g.sha, g.status, g.title, g.author, g.author_type, g.author_runtime,
                    g.co_authors, g.occurred_at, g.branch, g.candidate_keys, g.related, surum);
        else
            degisti := e.occurred_at is null or g.occurred_at >= e.occurred_at;
            update public.artifacts a set
                    url = case when degisti then coalesce(g.url, a.url) else a.url end,
                    sha = case when degisti then coalesce(g.sha, a.sha) else a.sha end,
                    status = case when degisti then coalesce(g.status, a.status) else a.status end,
                    title = case when degisti then coalesce(g.title, a.title) else a.title end,
                    author = coalesce(a.author, g.author), author_type = coalesce(a.author_type, g.author_type),
                    author_runtime = coalesce(a.author_runtime, g.author_runtime),
                    occurred_at = greatest(a.occurred_at, g.occurred_at),
                    -- Commit önce kendi dalında, sonra ana dalda görülür: ilk dal ve oradan bulunan kimlik korunur
                    branch = coalesce(a.branch, g.branch),
                    candidate_keys = case
                        when a.profile_version is distinct from surum then g.candidate_keys
                        when g.kind = 'commit' then array(select distinct unnest(a.candidate_keys || g.candidate_keys))
                        when degisti then g.candidate_keys else a.candidate_keys end,
                    related = array(select distinct unnest(a.related || g.related)),
                    profile_version = surum
                where a.project_id = proje and a.kind = g.kind and a.external_id = g.external_id;
        end if;

        continue when g.session_ref is null;
        -- Oturum → koşu. Çalışma ortamı sonradan öğrenilebilir: `unknown` koşu bilinenle birleşir.
        g.author_runtime := coalesce(g.author_runtime, 'unknown');
        select r.id into kosu from public.runs r
            where r.workspace_id = ws and r.session_ref = g.session_ref and (r.runtime = g.author_runtime or 'unknown' in (r.runtime, g.author_runtime))
            order by (r.runtime = g.author_runtime) desc, (r.runtime <> 'unknown') desc, r.created_at limit 1;
        if not found then
            -- GitHub izi oturumun bir turunun bittiğini gösterir; canlı olup olmadığını telemetri söyler (AP-2.7)
            insert into public.runs (workspace_id, project_id, runtime, session_ref, state, started_at, last_signal_at)
                values (ws, proje, g.author_runtime, g.session_ref, 'awaiting_followup', g.occurred_at, g.occurred_at) returning id into kosu;
        else
            update public.runs r set runtime = case when r.runtime = 'unknown' then g.author_runtime else r.runtime end,
                    project_id = coalesce(r.project_id, proje), started_at = least(r.started_at, g.occurred_at),
                    last_signal_at = greatest(r.last_signal_at, g.occurred_at)
                where r.id = kosu;
        end if;
        -- Çalışma ortamında tek etkin ajan varsa koşu onundur; projenin ajanı alan genelindekinden önce gelir
        select case when count(*) = 1 then min(x.id::text)::uuid end into ajan from (
            select a.id, rank() over (order by a.project_id nulls last) as sira from public.agents a join public.runs r on r.id = kosu
                where a.workspace_id = ws and a.active and a.runtime = r.runtime and (a.project_id is null or a.project_id = proje)
        ) x where x.sira = 1;
        update public.runs r set agent_id = ajan where r.id = kosu and r.agent_id is null and ajan is not null;
        update public.artifacts a set run_id = kosu, link_confidence = coalesce(a.link_confidence, 'kesin')
            where a.project_id = proje and a.kind = 'session_link' and a.external_id = g.external_id and a.run_id is distinct from kosu;
    end loop;

    -- Review'lar; geri çevrilen review sonradan gelen eski olayla onaya dönmez
    insert into public.reviews (workspace_id, project_id, pull_request, external_id, reviewer, reviewer_type, reviewer_runtime, independent, decision, submitted_at)
        select ws, proje, x.pull_request, x.external_id, x.reviewer, x.reviewer_type, x.reviewer_runtime, x.independent, x.decision, coalesce(x.submitted_at, geldi)
        from jsonb_to_recordset(p_data -> 'reviews') as x(pull_request text, external_id text, reviewer text, reviewer_type text,
            reviewer_runtime text, independent boolean, decision text, submitted_at timestamptz)
    on conflict (project_id, external_id) do update set independent = excluded.independent, reviewer_type = excluded.reviewer_type,
        reviewer_runtime = excluded.reviewer_runtime,
        decision = case when reviews.decision = 'dismissed' then reviews.decision else excluded.decision end;

    -- Kararlar
    insert into public.decisions (workspace_id, project_id, key, title, state, requested_by, requested_at, decided_by, decided_at, url, occurred_at)
        select ws, proje, x.key, x.title, x.state, x.requested_by, x.requested_at, x.decided_by,
            case when x.state = 'decided' then coalesce(x.decided_at, geldi) end, x.url, coalesce(x.occurred_at, geldi)
        from jsonb_to_recordset(p_data -> 'decisions') as x(key text, title text, state text, requested_by text, requested_at timestamptz,
            decided_by text, decided_at timestamptz, url text, occurred_at timestamptz)
    on conflict (project_id, key) do update set title = excluded.title, state = excluded.state, requested_by = excluded.requested_by,
            requested_at = excluded.requested_at, decided_at = excluded.decided_at, url = excluded.url, occurred_at = excluded.occurred_at,
            -- Karar verildikten sonraki düzenleme (ör. etiket) kararı vereni değiştirmez
            decided_by = case when excluded.state = 'decided' and decisions.state = 'decided' then decisions.decided_by else excluded.decided_by end
        where decisions.occurred_at is null or excluded.occurred_at >= decisions.occurred_at;

    if cardinality(ciktilar) > 0 or cardinality(yeni_isler) > 0 then
        perform private.link_artifacts(proje, ciktilar, yeni_isler);
    end if;
    if p_data ? 'source_error' then
        update public.sources s set last_error = p_data ->> 'source_error' where s.id = kaynak;
    end if;
    update public.inbox i set processed_at = now(), attempts = i.attempts + 1, error = null where i.id = p_inbox_id;
end $$;

-- ── Yetkiler ve satır kuralları ─────────────────────────────────────────────

revoke all on function private.set_artifact_links(uuid, text, text, uuid[], text[], uuid),
    private.link_artifacts(uuid, text[], text[]), public.apply_observations(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.apply_observations(bigint, jsonb) to service_role;

revoke all on public.work_item_sources from anon, authenticated;
grant select on public.work_item_sources to authenticated;
alter table public.work_item_sources enable row level security;
drop policy if exists aal2_zorunlu on public.work_item_sources;
create policy aal2_zorunlu on public.work_item_sources as restrictive for all to public
    using ((select private.aal2())) with check ((select private.aal2()));
drop policy if exists okuma on public.work_item_sources;
create policy okuma on public.work_item_sources for select to authenticated using (private.is_member(workspace_id));

select private.set_schema_version(4);
