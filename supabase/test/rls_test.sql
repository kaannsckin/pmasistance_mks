-- Rol ve kapsam kurallarının denetimi (supabase/schema.sql). Çalıştırma:
--   psql -v ON_ERROR_STOP=1 -f supabase/test/supabase_stub.sql -f supabase/schema.sql -f supabase/test/rls_test.sql
-- Her denetim yanlışsa hata verir; betik hatasız biterse kurallar geçerli.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\pset format unaligned

create function pg_temp.check(ok boolean, name text) returns void language plpgsql as $$
begin
    if ok is distinct from true then raise exception 'DENETİM BAŞARISIZ: %', name; end if;
end $$;
create function pg_temp.login(n int) returns void language plpgsql as $$
begin
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || n, false);
end $$;
-- İzinsiz yazma reddedilmeli (RLS: 42501)
create function pg_temp.denied(statement text, name text) returns void language plpgsql as $$
begin
    execute statement;
    raise exception 'DENETİM BAŞARISIZ (izin verildi): %', name;
exception when insufficient_privilege then null;
end $$;

insert into auth.users (id, email) values
    ('00000000-0000-0000-0000-000000000001', 'sahip@example.org'),
    ('00000000-0000-0000-0000-000000000002', 'mudur@example.org'),
    ('00000000-0000-0000-0000-000000000003', 'py1@example.org'),
    ('00000000-0000-0000-0000-000000000004', 'py2@example.org'),
    ('00000000-0000-0000-0000-000000000005', 'bolum@example.org'),
    ('00000000-0000-0000-0000-000000000006', 'disari@example.org'),
    ('00000000-0000-0000-0000-000000000007', 'demo@example.org');

-- İlk çalışma alanını kurulumdaki ilk kişi açar (PYB Destek + erişim yöneticisi olur)
set role authenticated;
select pg_temp.login(1);
select pg_temp.check(public.create_planasistan_workspace('11111111-1111-1111-1111-111111111111', 'Deneme',
    '{"people":[{"id":"p1","departmentCode":"X"},{"id":"p2","departmentCode":"X"},{"id":"p3","departmentCode":"D1"},{"id":"p4","departmentCode":"D1"}],
      "allocations":[{"projectId":"A","personId":"p1"},{"projectId":"B","personId":"p4"}],
      "planLocks":[],"departments":[],"aiPolicy":{"on":true}}'::jsonb,
    '[{"id":"A","pmPersonId":"p1"},{"id":"B","pmPersonId":"p2"}]'::jsonb,
    '{"notes":{"A":["notA"],"B":["notB"]},"customerRequests":{"A":["istekA"]}}'::jsonb) = '11111111-1111-1111-1111-111111111111', 'ilk çalışma alanı açılır');
reset role;
insert into public.workspace_members (workspace_id, user_id, role, person_id, project_ids, access_admin, all_roles) values
    ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000002', 'mudur', null, null, false, false),
    ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000003', 'py', 'p1', null, false, false),
    ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000004', 'py', 'p2', null, false, false),
    ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000005', 'bolum_sorumlu', 'p3', null, false, false),
    ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000007', 'mudur', null, null, true, true);
create temp view ws as select core from public.workspaces where id = '11111111-1111-1111-1111-111111111111';
grant select on ws to authenticated;

-- Ortak kayıt: müdür personeli değiştiremez, plan kilidini değiştirir
set role authenticated;
select pg_temp.login(2);
update public.workspaces set core = core || '{"people":[],"planLocks":[{"projectId":"A","status":"locked"}]}' where id = '11111111-1111-1111-1111-111111111111';
reset role;
select pg_temp.check((select jsonb_array_length(core->'people') = 4 from ws), 'müdür personeli silemez');
select pg_temp.check((select jsonb_array_length(core->'planLocks') = 1 from ws), 'müdür plan kilidini yazar');

-- PY: bölüm ve AI ayarını değiştiremez; kimseyi silemez; tahsiste yalnız kendi projesi
set role authenticated;
select pg_temp.login(3);
update public.workspaces set core = core || '{"departments":[{"code":"Z"}],"aiPolicy":{"on":false},"branding":{"workspaceName":"X"}}' where id = '11111111-1111-1111-1111-111111111111';
update public.workspaces set core = '{}' where id = '11111111-1111-1111-1111-111111111111';
update public.workspaces set core = core || '{"allocations":[{"projectId":"A","personId":"p1","plan":{"1":0.5}}]}' where id = '11111111-1111-1111-1111-111111111111';
reset role;
select pg_temp.check((select core->'departments' = '[]' and core->'aiPolicy' = '{"on":true}' from ws), 'PY bölüm ve AI ayarını değiştiremez');
select pg_temp.check((select not (core ? 'branding') from ws), 'PY çalışma alanı adını değiştiremez');
select pg_temp.check((select jsonb_array_length(core->'people') = 4 from ws), 'PY personeli silemez');
select pg_temp.check((select core->'allocations' = '[{"projectId":"A","personId":"p1"},{"projectId":"B","personId":"p4"}]' from ws), 'PY başka projenin tahsis satırını silemez');
set role authenticated;
select pg_temp.login(3);
update public.workspaces set core = core || '{"allocations":[{"projectId":"A","personId":"p1","plan":{"1":0.5}},{"projectId":"B","personId":"p4"}]}' where id = '11111111-1111-1111-1111-111111111111';
reset role;
select pg_temp.check((select core->'allocations'->0->'plan' = '{"1":0.5}' from ws), 'PY kendi projesinin tahsisini değiştirir');

-- Bölüm sorumlusu yalnız bölümünün satırları
set role authenticated;
select pg_temp.login(5);
update public.workspaces set core = core || '{"allocations":[{"projectId":"B","personId":"p4","plan":{"2":1}}]}' where id = '11111111-1111-1111-1111-111111111111';
reset role;
select pg_temp.check((select jsonb_array_length(core->'allocations') = 2 from ws), 'bölüm sorumlusu başka bölümün satırını silemez');

-- Notlar: ham belge yalnız PYB Destek'e; PY ve bölüm sorumlusu kendi projelerini görür
set role authenticated;
select pg_temp.login(3);
select pg_temp.check((select count(*) = 0 from public.workspace_private), 'PY ham özel belgeyi okuyamaz');
select pg_temp.check(public.read_planasistan_workspace('11111111-1111-1111-1111-111111111111')->'private'
    = '{"notes":{"A":["notA"]},"customerRequests":{"A":["istekA"]}}', 'PY yalnız kendi projesinin notlarını görür');
select pg_temp.check(public.save_planasistan_project_private('11111111-1111-1111-1111-111111111111', 1,
    '{"notes":{"A":["yeniA"],"B":["ezildi"]},"customerRequests":{}}') = 2, 'PY notunu yazar');
select pg_temp.login(5);
select pg_temp.check(public.read_planasistan_workspace('11111111-1111-1111-1111-111111111111')->'private'->'notes'
    = '{"B":["notB"]}', 'bölüm sorumlusu bölümünün çalıştığı projenin notunu görür');
select pg_temp.login(2);
select pg_temp.check(public.read_planasistan_workspace('11111111-1111-1111-1111-111111111111')->'private' = 'null', 'müdür notları görmez');
select pg_temp.check((select count(*) = 0 from public.workspace_private), 'müdür ham özel belgeyi okuyamaz');
select pg_temp.login(1);
select pg_temp.check((select data->'notes' = '{"A":["yeniA"],"B":["notB"]}' from public.workspace_private), 'PY başka projenin notunu ezemez');

-- Çalışma alanı açma: kayıt olan her hesap açamaz
select pg_temp.login(6);
select pg_temp.denied($$insert into public.workspaces (id, name) values ('22222222-2222-2222-2222-222222222222', 'x')$$, 'dışarıdaki hesap çalışma alanı açamaz');
select pg_temp.login(1);
insert into public.workspaces (id, name) values ('33333333-3333-3333-3333-333333333333', 'ikinci');

-- Proje açma: PY yalnız kendi adına; müdür açamaz
select pg_temp.login(3);
select pg_temp.denied($$insert into public.workspace_projects (workspace_id, project_id, data) values ('11111111-1111-1111-1111-111111111111', 'C', '{"id":"C","pmPersonId":"p2"}')$$, 'PY başkası adına proje açamaz');
insert into public.workspace_projects (workspace_id, project_id, data) values ('11111111-1111-1111-1111-111111111111', 'D', '{"id":"D","pmPersonId":"p1"}');
select pg_temp.login(2);
select pg_temp.denied($$insert into public.workspace_projects (workspace_id, project_id, data) values ('11111111-1111-1111-1111-111111111111', 'E', '{"id":"E"}')$$, 'müdür proje açamaz');

-- Demo hesabı: listede görünür; kapsam daralınca işaret kalkar
select pg_temp.login(1);
select pg_temp.check((select bool_and(all_roles) from public.list_planasistan_members('11111111-1111-1111-1111-111111111111') where email = 'demo@example.org'), 'demo işareti listede görünür');
select public.save_planasistan_member('11111111-1111-1111-1111-111111111111', 'demo@example.org', 'mudur', null, '{A}', false, false);
reset role;
select pg_temp.check((select not all_roles from public.workspace_members where user_id = '00000000-0000-0000-0000-000000000007'), 'daraltılan demo hesabının işareti kalkar');
select pg_temp.check(to_regprocedure('public.add_planasistan_workspace_member(uuid,text,text)') is null, 'tüm projeleri açan eski üye ekleme işlevi yok');

-- Whiteboard canlı kanalı: görüntüleyen içerik yayınlayamaz, varlığını bildirir
insert into public.workspace_whiteboard_items (workspace_id, project_id, board_id, item_id, kind, data, rev_t, rev_by)
values ('11111111-1111-1111-1111-111111111111', 'A', 'b1', 'meta', 'meta', '{"ownerId":"p1","access":{"everyone":"view"}}', 1, 'x');
set role authenticated;
select pg_temp.login(4);
select set_config('realtime.topic', 'wbb:11111111-1111-1111-1111-111111111111:A:b1', false);
select pg_temp.denied($$insert into realtime.messages (topic, extension, payload) values (realtime.topic(), 'broadcast', '{}')$$, 'görüntüleyen panoya içerik yayınlayamaz');
insert into realtime.messages (topic, extension, payload) values (realtime.topic(), 'presence', '{}');
select pg_temp.login(3);
insert into realtime.messages (topic, extension, payload) values (realtime.topic(), 'broadcast', '{}');
reset role;

select 'Supabase kural denetimleri geçti' as sonuc;
