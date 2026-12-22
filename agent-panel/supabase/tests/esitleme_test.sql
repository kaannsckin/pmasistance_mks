-- Ajan Paneli eşitleme, yeniden işleme ve zamanlama testleri (AP-1.9). Çalıştırma: agent-panel/supabase/tests/calistir.sh
-- Veriler sentetiktir; betik kendi alanını bir işlem içinde kurar ve geri alır.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\pset format unaligned
\o /dev/null
begin;

create function pg_temp.check(ok boolean, name text) returns void language plpgsql as $$
begin
    if ok is distinct from true then raise exception 'DENETİM BAŞARISIZ: %', name; end if;
end $$;

insert into public.workspaces (name) values ('Eşitleme') returning id as ws \gset
insert into public.projects (workspace_id, slug, name) values (:'ws', 'esitleme', 'Eşitleme') returning id as proje \gset
insert into public.projects (workspace_id, slug, name) values (:'ws', 'oteki', 'Öteki') returning id as oteki \gset
insert into public.sources (workspace_id, project_id, kind) values (:'ws', :'proje', 'github') returning id as kaynak \gset
insert into public.sources (workspace_id, project_id, kind) values (:'ws', :'oteki', 'github') returning id as oteki_kaynak \gset

create function pg_temp.bos(ek jsonb default '{}') returns jsonb language sql as $$
    select '{"work_items": [], "events": [], "artifacts": [], "reviews": [], "decisions": [], "files": [], "transitions": {}}'::jsonb || ek
$$;
create function pg_temp.kayit(kaynak uuid) returns bigint language sql as $$
    insert into public.inbox (workspace_id, source_id, kind, dedupe_key, payload)
        select s.workspace_id, s.id, 'ornek', gen_random_uuid()::text, '{}' from public.sources s where s.id = kaynak returning id
$$;
create function pg_temp.bekliyor(kaynak uuid) returns boolean language sql as $$ select exists (select 1 from public.due_syncs() d where d.id = kaynak) $$;
create function pg_temp.commit(adaylar text[], zaman timestamptz default '2026-01-01Z') returns jsonb language sql as $$
    select pg_temp.bos(jsonb_build_object('artifacts', jsonb_build_array(jsonb_build_object('kind', 'commit', 'external_id', 'c1', 'occurred_at', zaman,
        'co_authors', '[]'::jsonb, 'candidate_keys', to_jsonb(adaylar), 'related', '[]'::jsonb))))
$$;
create function pg_temp.is(kaynak text, dosya text, kimlik text) returns jsonb language sql as $$
    select jsonb_build_object('origin', kaynak, 'ref', dosya, 'key', kimlik, 'title', 'İş', 'state', 'ready', 'labels', '[]'::jsonb, 'occurred_at', '2026-01-01Z')
$$;
create function pg_temp.adaylar() returns text[] language sql as $$ select array(select unnest(candidate_keys) order by 1) from public.artifacts where external_id = 'c1' limit 1 $$;

-- ── Ne zaman eşitlenir ──────────────────────────────────────────────────────
select pg_temp.check(pg_temp.bekliyor(:'kaynak') and pg_temp.bekliyor(:'oteki_kaynak'), 'yeni kaynak hemen eşitlenir');
update public.sources set sync_finished_at = now() where id = :'oteki_kaynak';
select pg_temp.check(not pg_temp.bekliyor(:'oteki_kaynak'), 'bu gece biten yeniden başlamaz');
update public.sources set sync_finished_at = now() - interval '24 hours' where id = :'oteki_kaynak';
select pg_temp.check(pg_temp.bekliyor(:'oteki_kaynak'), 'dün biten eşitlenir');
update public.sources set sync_state = jsonb_build_object('bekle', now() + interval '5 minutes') where id = :'oteki_kaynak';
select pg_temp.check(not pg_temp.bekliyor(:'oteki_kaynak'), 'istek sınırı dolunca beklenir');
update public.sources set sync_state = jsonb_build_object('bekle', now() - interval '5 minutes') where id = :'oteki_kaynak';
select pg_temp.check(pg_temp.bekliyor(:'oteki_kaynak'), 'bekleme bitince sürer');
update public.sources set sync_state = '{"bekle": null}' where id = :'oteki_kaynak';
select pg_temp.check(pg_temp.bekliyor(:'oteki_kaynak'), 'yarım kalan sürer');
update public.sources set enabled = false where id = :'oteki_kaynak';
select pg_temp.check(not pg_temp.bekliyor(:'oteki_kaynak'), 'kapalı kaynak eşitlenmez');
update public.sources set enabled = true, sync_state = null, sync_finished_at = now(), last_synced_at = now() where id in (:'oteki_kaynak', :'kaynak');

-- ── Profil değişince yeniden işleme ─────────────────────────────────────────
select pg_temp.kayit(:'kaynak') as k1 \gset
select pg_temp.kayit(:'oteki_kaynak') as k2 \gset
select public.apply_observations(:k1, pg_temp.commit('{ESKI-1}') || '{"profile_version": 1}'
    || jsonb_build_object('work_items', jsonb_build_array(pg_temp.is('github', '', 'ESKI-1'), pg_temp.is('github', '', 'YENI-1')),
        'events', '[{"key": "ESKI-1", "kind": "comment"}, {"key": "ESKI-1", "kind": "label_added", "to_value": "a"}, {"key": "ESKI-1", "kind": "label_added", "to_value": "b"}]'::jsonb));
select public.apply_observations(:k2, pg_temp.bos());
update public.projects set name = 'Yeni ad' where id = :'proje';
select pg_temp.check((select processed_at is not null from public.inbox where id = :k1), 'profil dışındaki değişiklik yeniden işletmez');
update public.inbox set attempts = 5, error = 'x', next_attempt_at = now() where id = :k1;
update public.projects set profile = '{"repos": ["ornek-kurum/ornek-uygulama"]}' where id = :'proje';
select pg_temp.check((select (processed_at, attempts, error, next_attempt_at) is not distinct from (null::timestamptz, 0, null::text, null::timestamptz) from public.inbox where id = :k1),
    'profil değişince projenin kayıtları baştan işlenir');
select pg_temp.check((select processed_at is not null from public.inbox where id = :k2), 'öteki projenin kayıtlarına dokunulmaz');
select pg_temp.check((select (sync_seq, last_synced_at, sync_finished_at) is not distinct from (1, null::timestamptz, null::timestamptz) from public.sources where id = :'kaynak')
    and pg_temp.bekliyor(:'kaynak') and not pg_temp.bekliyor(:'oteki_kaynak'), 'geçmiş baştan eşitlenir');

select public.apply_observations(:k1, pg_temp.commit('{ESKI-1}') || '{"profile_version": 1}');
select pg_temp.check((select processed_at is null from public.inbox where id = :k1), 'eski profille çıkarılan gözlem yazılmaz, kayıt bekler');
select public.apply_observations(:k1, pg_temp.commit('{YENI-1}', '2025-12-01Z') || '{"profile_version": 2}'
    || '{"events": [{"key": "ESKI-1", "kind": "comment"}, {"key": "ESKI-1", "kind": "label_added", "to_value": "a"}, {"key": "ESKI-1", "kind": "label_added", "to_value": "b"}]}');
select pg_temp.check(pg_temp.adaylar() = '{YENI-1}', 'yeni profilin adayları eskilerin yerine geçer');
select pg_temp.check((select array_agg(w.key) from public.artifacts a join public.work_items w on w.id = a.work_item_id where a.external_id = 'c1') = '{YENI-1}', 'eski bağ kalkar, yenisi kurulur');
select pg_temp.check((select count(*) from public.work_item_events where inbox_id = :k1 and kind in ('comment', 'label_added')) = 3, 'yeniden işlenen olay ikinci kez yazılmaz');
update public.inbox set processed_at = null where id = :k1;
select public.apply_observations(:k1, pg_temp.bos('{"events": [{"key": "ESKI-1", "kind": "label_added", "to_value": "c"}, {"key": "ESKI-1", "kind": "label_removed", "from_value": null, "to_value": "a"}]}'));
select pg_temp.check((select count(*) from public.work_item_events where inbox_id = :k1 and kind like 'label%') = 4, 'yeni profilin çıkardığı farklı olay yazılır');
select public.apply_observations(pg_temp.kayit(:'kaynak'), pg_temp.bos('{"events": [{"key": "ESKI-1", "kind": "comment"}]}'));
select pg_temp.check((select count(*) from public.work_item_events e join public.work_items w on w.id = e.work_item_id where w.key = 'ESKI-1' and e.kind = 'comment') = 2, 'başka kaydın aynı türden olayı yazılır');
select public.apply_observations(pg_temp.kayit(:'kaynak'), pg_temp.commit('{BASKA-1}'));
select pg_temp.check(pg_temp.adaylar() = '{BASKA-1,YENI-1}', 'aynı profilde commit adayları birleşir');

-- ── Profilden çıkan dosyalar ────────────────────────────────────────────────
select public.apply_observations(pg_temp.kayit(:'kaynak'), pg_temp.bos(jsonb_build_object('work_items', jsonb_build_array(
    pg_temp.is('file', 'o/r:A.md', 'A-1'), pg_temp.is('file', 'o/r:B.md', 'B-1'), pg_temp.is('file', 'o/r:A.md', 'YENI-1')))));
select public.apply_observations(pg_temp.kayit(:'oteki_kaynak'), pg_temp.bos(jsonb_build_object('work_items', jsonb_build_array(pg_temp.is('file', 'o/r:A.md', 'O-1')))));
select public.retire_files(:'proje', '{o/r:B.md}');
update public.work_item_sources set removed_at = '2026-02-01Z' where ref = 'o/r:A.md' and removed_at is not null;
select public.retire_files(:'proje', '{o/r:B.md}');
select pg_temp.check((select bool_and(removed_at = '2026-02-01Z') from public.work_item_sources where ref = 'o/r:A.md' and removed_at is not null), 'kapanış zamanı sonradan değişmez');
select pg_temp.check((select array_agg(key order by key) from public.work_items where workspace_id = :'ws' and archived_at is not null) = '{A-1}',
    'yalnız o dosyadan gelen iş arşivlenir; başka kaynağı olan, duran dosyanın ve öteki projenin işi kalır');
select pg_temp.check((select count(*) from public.work_item_events e join public.work_items w on w.id = e.work_item_id where w.key = 'A-1' and e.kind = 'archived') = 1, 'arşiv bir kez yazılır');
select public.retire_files(:'proje', '{}');
select pg_temp.check((select archived_at is not null from public.work_items where key = 'B-1'), 'hiç dosya kalmazsa hepsi kapanır');

-- ── İşi üstlenme ve uyandırma ───────────────────────────────────────────────
select token as anahtar from private.worker \gset
update private.worker set lease_until = null, url = null where id;
select pg_temp.check(char_length(:'anahtar') = 72, 'anahtarı veritabanı üretir');
select pg_temp.check(public.begin_work('yanlış') = 'unauthorized' and public.begin_work(null) = 'unauthorized', 'yanlış anahtar geri çevrilir');
select pg_temp.check(public.begin_work(:'anahtar') = 'started' and public.begin_work(:'anahtar') = 'busy', 'aynı anda tek işleyici');
select public.end_work();
select pg_temp.check(public.begin_work(:'anahtar') = 'started', 'bırakılan iş yeniden üstlenilir');
update private.worker set lease_until = now() - interval '1 second' where id;
select pg_temp.check(public.begin_work(:'anahtar') = 'started', 'yarıda kesilen işleyicinin süresi dolar');

-- Gerçek pg_net kuyruğu varsa o, yoksa taklidi okunur
do $$ begin
    if to_regclass('net.http_request_queue') is null then
        create schema net;
        create table net.http_request_queue (url text, headers jsonb);
        create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
            returns bigint language sql as 'insert into net.http_request_queue values ($1, $4); select 1::bigint';
    end if;
end $$;
create function pg_temp.uyandirdi() returns boolean language plpgsql as $$
declare once bigint;
begin
    select count(*) into once from net.http_request_queue;
    perform private.tick();
    return (select count(*) from net.http_request_queue) > once;
end $$;
select public.end_work();
delete from public.inbox where workspace_id <> :'ws';
update public.inbox set processed_at = now();
update public.sources set sync_finished_at = now();
select pg_temp.kayit(:'kaynak') as k3 \gset
select pg_temp.check(not pg_temp.uyandirdi(), 'adres yazılmadan çağrı yapılmaz');
update private.worker set url = 'https://ornekpanel.supabase.co/functions/v1/github-sync' where id;
select pg_temp.check(pg_temp.uyandirdi(), 'bekleyen kayıt işleyiciyi uyandırır');
select pg_temp.check(exists (select 1 from net.http_request_queue where url like 'https://ornekpanel.%' and headers ->> 'X-Worker-Token' = :'anahtar'), 'çağrı adresi ve anahtarı taşır');
update public.inbox set next_attempt_at = now() + interval '1 minute' where id = :k3;
select pg_temp.check(not pg_temp.uyandirdi(), 'deneme zamanı gelmeyen kayıt uyandırmaz');
update public.inbox set next_attempt_at = null, attempts = 5 where id = :k3;
select pg_temp.check(not pg_temp.uyandirdi(), 'deneme hakkı biten kayıt uyandırmaz');
update public.sources set sync_finished_at = null where id = :'kaynak';
select pg_temp.check(pg_temp.uyandirdi(), 'bekleyen eşitleme uyandırır');
select public.begin_work(:'anahtar');
select pg_temp.check(not pg_temp.uyandirdi(), 'işleyici çalışırken uyandırılmaz');
do $$ begin
    if to_regclass('cron.job') is not null then
        perform pg_temp.check((select count(*) from cron.job where jobname = 'ajan-paneli-isci' and schedule = '* * * * *' and active) = 1, 'zamanlama bir kez kurulu');
    end if;
end $$;
rollback;

\o
select 'Ajan Paneli eşitleme testleri: tamam';
