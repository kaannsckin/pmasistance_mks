-- Ajan Paneli yazma ve bağlama testleri (AP-1.8): apply_observations. Çalıştırma: agent-panel/supabase/tests/calistir.sh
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

insert into public.workspaces (name) values ('Bağlama') returning id as ws \gset
insert into public.projects (workspace_id, slug, name) values (:'ws', 'baglama', 'Bağlama') returning id as proje \gset
insert into public.sources (workspace_id, project_id, kind) values (:'ws', :'proje', 'github') returning id as kaynak \gset
insert into public.agents (workspace_id, project_id, name, runtime) values (:'ws', null, 'Genel', 'claude_code'), (:'ws', :'proje', 'Uygulayıcı', 'claude_code'),
    (:'ws', :'proje', 'Codex 1', 'codex'), (:'ws', :'proje', 'Codex 2', 'codex');

-- Saat: 2026-01-01 + n dakika
create function pg_temp.t(n numeric) returns timestamptz language sql as $$ select timestamptz '2026-01-01 00:00Z' + n * interval '1 minute' $$;
-- Bir olayı inbox'a koyup yazar; eksik bölümler boş sayılır
create function pg_temp.olay(veri jsonb, n numeric default 1000) returns bigint language plpgsql as $$
declare kayit bigint;
begin
    insert into public.inbox (workspace_id, source_id, kind, dedupe_key, payload, received_at)
        select s.workspace_id, s.id, 'ornek', gen_random_uuid()::text, '{}', pg_temp.t(n) from public.sources s join public.projects p on p.id = s.project_id
            where p.slug = 'baglama' returning id into kayit;
    perform public.apply_observations(kayit, '{"work_items": [], "events": [], "artifacts": [], "reviews": [], "decisions": [], "files": [],
        "transitions": {"ready": {"in_progress": "invalid", "done": "invalid"}, "in_progress": {"done": "invalid", "ready": "flow"}, "done": {"ready": "reopen"}}}' || veri);
    return kayit;
end $$;
create function pg_temp.issue(kimlik text, durum text, n numeric, baslik text default 'İş') returns jsonb language sql as $$
    select jsonb_build_object('origin', 'github', 'ref', '', 'key', kimlik, 'title', baslik, 'state', durum, 'source_state', 'open',
        'labels', array['hata'], 'occurred_at', pg_temp.t(n), 'actor', 'ornek-gelistirici', 'actor_type', 'human')
$$;
create function pg_temp.isler(variadic ogeler jsonb[]) returns jsonb language sql as $$ select jsonb_build_object('work_items', to_jsonb(ogeler)) $$;
-- Pano: kimlik → durum
create function pg_temp.pano(satirlar jsonb, n numeric, tam boolean default true, dosya text default 'ornek:PANO.md') returns jsonb language sql as $$
    select jsonb_build_object('work_items', coalesce(jsonb_agg(jsonb_build_object('origin', 'file', 'ref', dosya, 'key', s.key, 'title', 'Pano başlığı',
            'state', s.value, 'source_state', 'hücre', 'labels', '[]'::jsonb, 'occurred_at', pg_temp.t(n))), '[]'),
        'files', jsonb_build_array(jsonb_build_object('ref', dosya, 'occurred_at', pg_temp.t(n), 'complete', tam,
            'keys', (select coalesce(jsonb_agg(k), '[]') from jsonb_object_keys(satirlar) k)))) from jsonb_each_text(satirlar) s
$$;
create function pg_temp.cikti(tur text, kimlik text, n numeric, ek jsonb default '{}') returns jsonb language sql as $$
    select jsonb_build_object('kind', tur, 'external_id', kimlik, 'occurred_at', pg_temp.t(n), 'co_authors', '[]'::jsonb, 'candidate_keys', '[]'::jsonb,
        'related', '[]'::jsonb) || ek
$$;
create function pg_temp.ciktilar(variadic ogeler jsonb[]) returns jsonb language sql as $$ select jsonb_build_object('artifacts', to_jsonb(ogeler)) $$;
-- Çıktının bağları: "GRV-1:desen,GRV-2:desen"; bağsızsa "-"
create function pg_temp.bag(kimlik text) returns text language sql as $$
    select string_agg(coalesce(w.key || ':' || a.link_confidence, '-'), ',' order by w.key)
        from public.artifacts a left join public.work_items w on w.id = a.work_item_id where a.external_id = kimlik
$$;
create function pg_temp.durum(kimlik text) returns text language sql as $$ select state from public.work_items where key = kimlik $$;

-- ── İşler ve kaynakları ─────────────────────────────────────────────────────
select pg_temp.olay(pg_temp.isler(pg_temp.issue('GRV-1', 'ready', 10), pg_temp.issue('GRV-2', null, 10))) as olay_1 \gset
select pg_temp.check(pg_temp.durum('GRV-1') = 'ready' and pg_temp.durum('GRV-2') = 'backlog', 'yeni iş; durumu bilinmeyen backlog');
select pg_temp.check((select processed_at is not null and attempts = 1 from public.inbox where id = :olay_1), 'kayıt işlenmiş sayılır');
select public.apply_observations(:olay_1, pg_temp.isler(pg_temp.issue('GRV-1', 'done', 99)));
select pg_temp.check(pg_temp.durum('GRV-1') = 'ready', 'işlenmiş kayıt yeniden yazılmaz');

select pg_temp.olay(pg_temp.isler(pg_temp.issue('GRV-1', 'in_progress', 20, 'Yeni başlık')) || jsonb_build_object('events', jsonb_build_array(
    jsonb_build_object('key', 'GRV-1', 'kind', 'label_added', 'to_value', 'durum', 'occurred_at', pg_temp.t(20)),
    jsonb_build_object('key', 'YOK-1', 'kind', 'comment', 'occurred_at', pg_temp.t(20)))));
select pg_temp.check((select (title, state) = ('Yeni başlık', 'in_progress') from public.work_items where key = 'GRV-1'), 'başlık ve durum güncellenir');
select pg_temp.check((select array_agg(e.kind || ':' || coalesce(from_value, '') || '>' || to_value || ':' || coalesce(transition, '') order by e.id)
    from public.work_item_events e join public.work_items w on w.id = e.work_item_id where w.key = 'GRV-1')
    = array['state:>ready:', 'state:ready>in_progress:invalid', 'label_added:>durum:'], 'durum değişimi sınıfıyla, olaylar işiyle yazılır');
select pg_temp.olay(pg_temp.isler(pg_temp.issue('GRV-1', 'ready', 15, 'Eski başlık')));
select pg_temp.check((select (title, state) = ('Yeni başlık', 'in_progress') from public.work_items where key = 'GRV-1'), 'sırasız gelen eski olay yeniyi ezmez');
select pg_temp.olay(pg_temp.isler(pg_temp.issue('GRV-1', null, 25, 'Yeni başlık')));
select pg_temp.check(pg_temp.durum('GRV-1') = 'in_progress', 'durum söylemeyen olay durumu korur');

-- Pano aynı işi farklı durumla gösteriyor: yalnız panonun durumu değişince iş değişir
select pg_temp.olay(pg_temp.pano('{"GRV-1": "ready", "GRV-5": "ready", "GRV-6": "ready"}', 30));
select pg_temp.check(pg_temp.durum('GRV-1') = 'in_progress', 'sonradan katılan kaynak durumu ezmez');
select pg_temp.check((select title = 'Yeni başlık' and labels = '{hata}' from public.work_items where key = 'GRV-1'), 'pano başlığı ve etiketleri ezmez');
select pg_temp.check((select array_agg(s.state order by origin) = '{ready,in_progress}' from public.work_item_sources s join public.work_items w on w.id = s.work_item_id
    where w.key = 'GRV-1'), 'her kaynağın söylediği ayrı durur');
select pg_temp.olay(pg_temp.isler(pg_temp.issue('GRV-1', 'done', 31)));
select pg_temp.olay(pg_temp.pano('{"GRV-1": "ready", "GRV-5": "ready", "GRV-6": "ready"}', 32));
select pg_temp.check(pg_temp.durum('GRV-1') = 'done', 'değişmeyen pano kapanan işi geri açmaz');
select pg_temp.olay(pg_temp.pano('{"GRV-1": "in_progress", "GRV-5": "ready", "GRV-6": "ready"}', 33));
select pg_temp.check(pg_temp.durum('GRV-1') = 'in_progress', 'son değişen kaynak geçerli');

-- ── Arşivleme ───────────────────────────────────────────────────────────────
select pg_temp.olay(pg_temp.pano('{"GRV-6": "ready"}', 40, false));
select pg_temp.check((select count(*) = 0 from public.work_items where archived_at is not null), 'eksik okunan dosya arşivlemez');
select pg_temp.olay(pg_temp.pano('{"GRV-6": "ready"}', 29));
select pg_temp.check((select count(*) = 0 from public.work_items where archived_at is not null), 'dosyanın eski hâli arşivlemez');
select pg_temp.olay(pg_temp.pano('{"GRV-5": "ready"}', 41, true, 'ornek:BASKA.md'));
select pg_temp.check((select count(*) = 0 from public.work_items where archived_at is not null), 'başka dosya arşivlemez');
select pg_temp.olay(pg_temp.pano('{}', 42));
select pg_temp.check((select array_agg(key order by key) = '{GRV-6}' from public.work_items where archived_at is not null),
    'yalnız başka kaynağı kalmayan iş arşivlenir (GRV-1 issue, GRV-5 öteki dosyada)');
select pg_temp.olay(pg_temp.pano('{"GRV-6": "ready"}', 41));
select pg_temp.check((select archived_at is not null from public.work_items where key = 'GRV-6'), 'dosyanın eski hâli arşivi açmaz');
select pg_temp.olay(pg_temp.pano('{"GRV-6": "ready"}', 43));
select pg_temp.check((select archived_at is null from public.work_items where key = 'GRV-6'), 'geri gelen satır arşivden çıkar');
select pg_temp.check((select array_agg(e.kind order by e.id) = '{state,archived,unarchived}' from public.work_item_events e
    join public.work_items w on w.id = e.work_item_id where w.key = 'GRV-6'), 'arşiv olayları yazılır');

-- ── Bağlama ─────────────────────────────────────────────────────────────────
-- Birden fazla işe bağlanan PR; harf büyüklüğü sayılmaz; işi olmayan aday durur
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('pull_request', 'o/r#1', 50, '{"candidate_keys": ["grv-1", "GRV-2", "GRV-9"], "branch": "o/r:a", "status": "open", "sha": "aaaaaaa1"}')));
select pg_temp.check(pg_temp.bag('o/r#1') = 'GRV-1:desen,GRV-2:desen', 'PR iki işe bağlanır, bağsız satır kalmaz');
select pg_temp.olay(pg_temp.isler(pg_temp.issue('GRV-9', 'ready', 51)));
select pg_temp.check(pg_temp.bag('o/r#1') = 'GRV-1:desen,GRV-2:desen,GRV-9:desen', 'iş sonradan gelince bağlanır');
-- Eşleşmeyen PR
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('pull_request', 'o/r#2', 50, '{"candidate_keys": ["XYZ-1"], "branch": "o/r:b", "status": "open"}')));
select pg_temp.check(pg_temp.bag('o/r#2') = '-', 'eşleşmeyen PR tek bağsız satır');
-- PR'ın kimlikleri değişince bağları da değişir; eski olay değiştirmez
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('pull_request', 'o/r#1', 52, '{"candidate_keys": ["GRV-1"], "status": "open", "title": "Yeni"}')));
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('pull_request', 'o/r#1', 49, '{"candidate_keys": ["GRV-2"], "status": "draft", "title": "Eski"}')));
select pg_temp.check(pg_temp.bag('o/r#1') = 'GRV-1:desen' and (select (status, title, branch) = ('open', 'Yeni', 'o/r:a') from public.artifacts where external_id = 'o/r#1'),
    'PR''ın son hâli geçerli');

-- Tahmin: kimliği olmayan commit aynı dalın PR'ından; PR kapandıktan sonrası sayılmaz. Olay sırası sonucu değiştirmez.
select pg_temp.olay(pg_temp.ciktilar(
    pg_temp.cikti('branch', 'o/r:c', 60, '{"branch": "o/r:c"}'), pg_temp.cikti('commit', 'c0000001', 60, '{"branch": "o/r:c", "sha": "c0000001"}'),
    pg_temp.cikti('commit', 'c0000002', 60, '{"branch": "o/r:c", "candidate_keys": ["GRV-2"]}'), pg_temp.cikti('commit', 'c0000003', 70, '{"branch": "o/r:c"}')));
select pg_temp.check(pg_temp.bag('c0000001') = '-', 'dalın PR''ı yokken bağ yok');
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('pull_request', 'o/r#3', 65, '{"branch": "o/r:c", "candidate_keys": ["GRV-1"], "status": "merged"}')));
select pg_temp.check(pg_temp.bag('c0000001') = 'GRV-1:tahmin' and pg_temp.bag('o/r:c') = 'GRV-1:tahmin', 'commit ve dal PR''dan tahminle bağlanır');
select pg_temp.check(pg_temp.bag('c0000002') = 'GRV-2:desen', 'kendi kimliği olan commit tahmin almaz');
select pg_temp.check(pg_temp.bag('c0000003') = '-', 'PR kapandıktan sonraki commit bağlanmaz');
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('pull_request', 'o/r#3', 66, '{"branch": "o/r:c", "status": "merged"}')));
select pg_temp.check(pg_temp.bag('o/r#3') = 'GRV-2:tahmin' and pg_temp.bag('c0000001') = '-', 'kimliği kalkan PR commit''lerinden tahminle bağlanır, tahmin zincirlenmez');
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('commit', 'c0000004', 61, '{"branch": "o/r:c"}')));
select pg_temp.check(pg_temp.bag('c0000004') = '-', 'tahminli PR yeni tahmin üretmez');

-- Yeniden kullanılan dal: eski PR'ın tahmini bağı, yeni PR gelince kimliksiz commit'e geçmez
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('commit', 'f0000001', 60, '{"branch": "o/r:f", "candidate_keys": ["GRV-1"]}'),
    pg_temp.cikti('commit', 'f0000002', 60, '{"branch": "o/r:f"}'), pg_temp.cikti('pull_request', 'o/r#4', 65, '{"branch": "o/r:f", "status": "merged"}')));
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('pull_request', 'o/r#5', 66, '{"branch": "o/r:f", "status": "open"}')));
select pg_temp.check(pg_temp.bag('o/r#4') = 'GRV-1:tahmin' and pg_temp.bag('f0000002') = '-', 'tahmin eski PR üzerinden zincirlenmez');
-- Yalnız harf büyüklüğü farklı iki iş
select pg_temp.olay(pg_temp.isler(pg_temp.issue('AB-1', 'ready', 60)));
select pg_temp.olay(pg_temp.isler(pg_temp.issue('ab-1', 'ready', 60)) || pg_temp.ciktilar(pg_temp.cikti('commit', 'f0000003', 60, '{"candidate_keys": ["ab-1"]}')));
select pg_temp.check(pg_temp.bag('f0000003') = 'ab-1:desen', 'birebir eşleşen iş önce gelir');

-- Commit önce kendi dalında, sonra ana dalda görülür
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('commit', 'd0000001', 60, '{"branch": "o/r:grv-1", "candidate_keys": ["grv-1"]}')));
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('commit', 'd0000001', 60, '{"branch": "o/r:main"}')));
select pg_temp.check(pg_temp.bag('d0000001') = 'GRV-1:desen' and (select branch = 'o/r:grv-1' from public.artifacts where external_id = 'd0000001'),
    'ana dala alınan commit bağını korur');

-- Kontrol: PR'ından; PR yazılmamışsa sha'sından (fork) ve PR ilerlese de bağ kalır
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('check', 'check_run:1', 60, '{"related": ["o/r#1"], "sha": "aaaaaaa1"}'),
    pg_temp.cikti('check', 'check_run:2', 60, '{"sha": "aaaaaaa1"}'), pg_temp.cikti('check', 'check_run:3', 60, '{"sha": "c0000002"}')));
select pg_temp.check(pg_temp.bag('check_run:1') = 'GRV-1:desen' and pg_temp.bag('check_run:2') = 'GRV-1:desen' and pg_temp.bag('check_run:3') = 'GRV-2:desen',
    'kontrol PR''ının ve commit''inin işine bağlanır');
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('pull_request', 'o/r#1', 67, '{"candidate_keys": ["GRV-2"], "status": "open", "sha": "aaaaaaa2"}')));
select pg_temp.check(pg_temp.bag('check_run:1') = 'GRV-2:desen' and pg_temp.bag('check_run:2') = 'GRV-2:desen', 'PR''ın işi değişince kontrolleri de değişir');

-- ── Oturum → koşu ───────────────────────────────────────────────────────────
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('commit', 'e0000001', 80, '{"candidate_keys": ["GRV-1"]}'), pg_temp.cikti('commit', 'e0000002', 81),
    pg_temp.cikti('session_link', 'https://ornek/session_1', 80, '{"related": ["e0000001", "e0000002"], "session_ref": "session_1"}')));
select pg_temp.check(pg_temp.bag('https://ornek/session_1') = 'GRV-1:desen', 'oturum bağlantısı commit''inin işine bağlanır');
select pg_temp.check((select (r.runtime, r.state, w.key) = ('unknown', 'awaiting_followup', 'GRV-1') and r.agent_id is null from public.runs r
    join public.work_items w on w.id = r.work_item_id where session_ref = 'session_1'), 'oturum koşu açar, koşu tek işe bağlanır');
select pg_temp.check((select bool_and(run_id is not null and link_confidence is not null) from public.artifacts where external_id in ('e0000001', 'e0000002')),
    'commit''ler koşuya bağlanır (işi olmayan da)');
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('session_link', 'https://ornek/session_1', 90, '{"related": ["o/r#2"], "session_ref": "session_1", "author_runtime": "claude_code"}')));
select pg_temp.check((select count(*) = 1 and bool_and((r.runtime, a.name, r.started_at, r.last_signal_at) = ('claude_code', 'Uygulayıcı', pg_temp.t(80), pg_temp.t(90)))
    from public.runs r join public.agents a on a.id = r.agent_id where session_ref = 'session_1'), 'çalışma ortamı sonradan öğrenilir; koşu projenin ajanına bağlanır');
select pg_temp.check((select run_id is not null and work_item_id is null and link_confidence = 'kesin' from public.artifacts where external_id = 'o/r#2'),
    'işi olmayan PR koşusuna kesin bağlanır');
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('session_link', 'https://ornek/task_2', 90, '{"related": ["GRV-5"], "session_ref": "task_2", "author_runtime": "codex"}')));
select pg_temp.check(pg_temp.bag('https://ornek/task_2') = 'GRV-5:kesin', 'issue''ya yazılmış oturum bağlantısı kesin bağdır');
select pg_temp.check((select agent_id is null from public.runs where session_ref = 'task_2'), 'aynı ortamda iki ajan varsa koşu sahipsiz kalır');
select pg_temp.olay(pg_temp.ciktilar(pg_temp.cikti('session_link', 'https://ornek/task_2', 91, '{"related": ["e0000001"], "session_ref": "task_2", "author_runtime": "codex"}')));
select pg_temp.check((select work_item_id is null from public.runs where session_ref = 'task_2'), 'birden fazla işteki koşunun tek işi olmaz');
select pg_temp.check((select run_id is null and link_confidence = 'desen' from public.artifacts where external_id = 'e0000001'), 'iki oturumlu commit tek koşuya bağlanmaz');

-- ── Review ve kararlar ──────────────────────────────────────────────────────
create function pg_temp.review(karar text) returns jsonb language sql as $$ select jsonb_build_object('reviews', jsonb_build_array(jsonb_build_object(
    'pull_request', 'o/r#1', 'external_id', '1', 'reviewer', 'ornek-inceleyici', 'reviewer_type', 'human', 'independent', true, 'decision', karar))) $$;
select pg_temp.olay(pg_temp.review('approved'), 5);
select pg_temp.check((select (decision, submitted_at) = ('approved', pg_temp.t(5)) from public.reviews), 'zamanı olmayan review geliş zamanını alır');
select pg_temp.olay(pg_temp.review('dismissed'));
select pg_temp.olay(pg_temp.review('approved'));
select pg_temp.check((select count(*) = 1 and min(decision) = 'dismissed' from public.reviews), 'geri çevrilen review onaya dönmez');
create function pg_temp.karar(durum text, veren text, n numeric) returns jsonb language sql as $$ select jsonb_build_object('decisions', jsonb_build_array(jsonb_build_object(
    'key', '#9', 'title', 'Karar', 'state', durum, 'decided_by', veren, 'occurred_at', pg_temp.t(n)))) $$;
select pg_temp.olay(pg_temp.karar('decided', 'ornek-sahip', 20), 21);
select pg_temp.olay(pg_temp.karar('pending', null, 10));
select pg_temp.olay(pg_temp.karar('decided', 'ornek-duzenleyen', 30));
select pg_temp.check((select (state, decided_by) = ('decided', 'ornek-sahip') and decided_at is not null from public.decisions),
    'eski olay kararı geri almaz; sonraki düzenleme kararı vereni değiştirmez');

-- ── Kaynak durumu ve yalıtım ────────────────────────────────────────────────
select pg_temp.olay('{"source_error": "PANO.md: dosya bulunamadı."}');
select pg_temp.olay('{}');
select pg_temp.check((select last_error = 'PANO.md: dosya bulunamadı.' from public.sources where id = :'kaynak'), 'dosya okumayan olay kaynağın hatasını silmez');
select pg_temp.olay('{"source_error": null}');
select pg_temp.check((select last_error is null from public.sources where id = :'kaynak'), 'dosya düzelince hata silinir');
do $$ begin
    begin
        perform pg_temp.olay(pg_temp.isler(pg_temp.issue('YARIM-1', 'ready', 1), pg_temp.issue('YARIM-2', 'bitti', 1)));
        raise exception 'DENETİM BAŞARISIZ: geçersiz durum yazıldı';
    exception when check_violation then null; end;
    perform pg_temp.check(not exists (select 1 from public.work_items where key like 'YARIM%'), 'hata olursa kaydın hiçbir parçası yazılmaz');
end $$;
rollback;

\o
select 'Ajan Paneli bağlama testleri: tamam';
