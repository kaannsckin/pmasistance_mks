-- Ajan Paneli satır kuralı ve yetki testleri (AP-0.4). Çalıştırma: agent-panel/supabase/tests/calistir.sh
-- Her denetim yanlışsa hata verir; betik hatasız biterse kurallar geçerli.
-- Kişiler: a1 = A alanının sahibi, a2 = A alanında izleyici, a3 = A'nın üyesi değil (kendi alanı B).
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\pset format unaligned
\o /dev/null

\set a1 '00000000-0000-0000-0000-0000000000a1'
\set a2 '00000000-0000-0000-0000-0000000000a2'
\set a3 '00000000-0000-0000-0000-0000000000a3'

create function pg_temp.check(ok boolean, name text) returns void language plpgsql as $$
begin
    if ok is distinct from true then raise exception 'DENETİM BAŞARISIZ: %', name; end if;
end $$;
-- Deyim, beklenen SQLSTATE ile hata vermeli (42501: yetki ya da satır kuralı reddi)
create function pg_temp.fails(statement text, state text, name text) returns void language plpgsql as $$
declare ok boolean := false;
begin
    begin
        execute statement;
    exception when others then
        if sqlstate = state then ok := true;
        else raise exception 'DENETİM BAŞARISIZ (% beklenirdi, % geldi: %): %', state, sqlstate, sqlerrm, name;
        end if;
    end;
    if not ok then raise exception 'DENETİM BAŞARISIZ (hata beklenirdi): %', name; end if;
end $$;
create function pg_temp.denied(statement text, name text) returns void language sql as $$
    select pg_temp.fails(statement, '42501', name)
$$;
create function pg_temp.affected(statement text) returns bigint language plpgsql as $$
declare n bigint;
begin
    execute statement;
    get diagnostics n = row_count;
    return n;
end $$;
-- İstekteki JWT'nin taklidi; kim boşsa anonim istek
create function pg_temp.oturum(kim uuid, aal text) returns void language plpgsql as $$
begin
    perform set_config('request.jwt.claims', case when kim is null then '{"role":"anon"}'
        else json_build_object('sub', kim, 'role', 'authenticated', 'aal', aal)::text end, false);
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

insert into auth.users (id, email) values
    (:'a1', 'sahip@example.org'), (:'a2', 'izleyici@example.org'), (:'a3', 'baska@example.org');

-- ── Yapı: her tablo korumalı, anon hiçbir şeye erişemez ─────────────────────
select pg_temp.check((select schema_version from public.meta) = :sema, 'şema sürümü migration sayısına eşit');
select pg_temp.check((select min_client_schema from public.meta) = 1, 'eklemeli migration eski istemcileri dışlamaz');
select pg_temp.fails('update public.meta set min_client_schema = schema_version + 1', '23514', 'istemci alt sınırı şemayı aşamaz');
select pg_temp.check(not exists (
    select 1 from pg_tables t where t.schemaname = 'public' and not t.rowsecurity
), 'public şemasındaki her tabloda RLS açık');
select pg_temp.check(not exists (
    select 1 from pg_tables t where t.schemaname = 'public' and not exists (
        select 1 from pg_policies p
        where p.schemaname = 'public' and p.tablename = t.tablename and p.permissive = 'RESTRICTIVE'
          and p.cmd = 'ALL' and 'public' = any (p.roles) and p.qual like '%private.aal2()%'
          and p.with_check like '%private.aal2()%')
), 'public şemasındaki her tabloda aal2 isteyen kısıtlayıcı politika var');
select pg_temp.check(not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
      and has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
), 'anon hiçbir tabloda yetki taşımıyor');
select pg_temp.check(not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'EXECUTE')
), 'anon hiçbir Ajan Paneli fonksiyonunu çalıştıramıyor');
select pg_temp.check(not has_function_privilege('authenticated', 'private.set_schema_version(integer)', 'EXECUTE'),
    'şema sürümünü yalnız migration yazar');

-- ── Sahip (aal2): ilk giriş, proje, kaynak, ajan ────────────────────────────
set role authenticated;
select pg_temp.oturum(:'a1', 'aal2');
select public.bootstrap_workspace('A alanı') as ws_a \gset
select pg_temp.check(public.bootstrap_workspace('başka ad') = :'ws_a', 'ikinci ilk giriş aynı alanı döner');
select pg_temp.check((select role from public.members where user_id = :'a1') = 'owner', 'ilk giren sahip olur');
select pg_temp.check((select count(*) from public.workspaces) = 1, 'sahip yalnız kendi alanını görür');
select pg_temp.check((select (schema_version, min_client_schema) from public.meta) = (:sema, 1), 'aal2 oturum şema uyumunu okur');
insert into public.projects (workspace_id, slug, name, profile) values (:'ws_a', 'ornek-uygulama', 'Örnek uygulama', '{"repos": []}')
    returning id as proje_a \gset
insert into public.sources (workspace_id, project_id, kind, name) values (:'ws_a', :'proje_a', 'github', 'GitHub');
insert into public.agents (workspace_id, project_id, name, runtime) values
    (:'ws_a', :'proje_a', 'Uygulayıcı', 'claude_code'), (:'ws_a', null, 'Yönetici', 'claude_code');
select pg_temp.check((select count(*) from public.agents) = 2, 'sahip ajan ekler (projeye ve alana)');
select pg_temp.check(pg_temp.affected(format('update public.workspaces set name = %L where id = %L', 'A alanı (yeni)', :'ws_a')) = 1,
    'sahip alanın adını değiştirir');
select pg_temp.denied(format('update public.workspaces set created_by = null where id = %L', :'ws_a'), 'alanın yalnız adı değişir');
select pg_temp.denied(format('insert into public.workspaces (name) values (%L)', 'el ile'), 'alan yalnız ilk girişle açılır');
select pg_temp.denied(format('delete from public.workspaces where id = %L', :'ws_a'), 'alan silinemez');
select pg_temp.denied(format('insert into public.members (workspace_id, user_id, role) values (%L, %L, %L)', :'ws_a', :'a3', 'owner'),
    'üye doğrudan eklenemez');
select pg_temp.denied(format('update public.members set role = %L where user_id = %L', 'viewer', :'a1'), 'üyelik doğrudan değişmez');
select pg_temp.denied('update public.meta set schema_version = 99', 'şema sürümü istemciden yazılmaz');
select pg_temp.denied('update public.meta set min_client_schema = 1', 'istemci alt sınırı istemciden yazılmaz');
select pg_temp.denied('select private.set_schema_version(99)', 'şema sürümü fonksiyonu istemciye kapalı');

-- Profil sürümü istemciden yazılmaz; profil değişince artar
update public.projects set name = 'Örnek uygulama 2', profile_version = 99 where id = :'proje_a';
select pg_temp.check((select profile_version from public.projects where id = :'proje_a') = 1, 'ad değişince profil sürümü aynı kalır');
update public.projects set profile = '{"repos": ["ornek-kurum/ornek-uygulama"]}' where id = :'proje_a';
select pg_temp.check((select profile_version from public.projects where id = :'proje_a') = 2, 'profil değişince sürüm artar');
select pg_temp.check((select updated_at > created_at from public.projects where id = :'proje_a'), 'güncellenme zamanı yenilenir');
reset role;

-- a2, A alanına izleyici olarak eklenir (üyelik yönetimi sonraki sürümde)
insert into public.members (workspace_id, user_id, role) values (:'ws_a', :'a2', 'viewer');

-- ── Anonim istek ────────────────────────────────────────────────────────────
set role anon;
select pg_temp.oturum(null, null);
do $$
declare t text;
begin
    foreach t in array array['meta', 'workspaces', 'members', 'projects', 'sources', 'agents'] loop
        perform pg_temp.denied(format('select 1 from public.%I', t), 'anon okuyamaz: ' || t);
    end loop;
end $$;
select pg_temp.denied('select public.bootstrap_workspace()', 'anon alan açamaz');
reset role;

-- ── Sahip, iki aşamalı doğrulama olmadan (aal1) ─────────────────────────────
set role authenticated;
select pg_temp.oturum(:'a1', 'aal1');
do $$
declare t text; n bigint;
begin
    foreach t in array array['meta', 'workspaces', 'members', 'projects', 'sources', 'agents'] loop
        execute format('select count(*) from public.%I', t) into n;
        perform pg_temp.check(n = 0, 'aal1 oturum satır görmez: ' || t);
    end loop;
end $$;
select pg_temp.denied(format('insert into public.projects (workspace_id, slug, name) values (%L, %L, %L)', :'ws_a', 'aal1', 'aal1'),
    'aal1 oturum yazamaz');
select pg_temp.check(pg_temp.affected(format('update public.projects set name = %L where id = %L', 'aal1', :'proje_a')) = 0,
    'aal1 oturum güncelleyemez');
select pg_temp.denied('select public.bootstrap_workspace()', 'aal1 oturum alan açamaz');
-- Oturumda aal bilgisi hiç yoksa da aal1 gibi davranılır
select pg_temp.oturum(:'a1', null);
select pg_temp.check((select count(*) from public.projects) = 0, 'aal bilgisi olmayan oturum satır görmez');
reset role;

-- ── İzleyici (aal2): okur, yazamaz ──────────────────────────────────────────
set role authenticated;
select pg_temp.oturum(:'a2', 'aal2');
select pg_temp.check((select count(*) from public.projects) = 1, 'izleyici projeyi okur');
select pg_temp.check((select count(*) from public.sources) = 1 and (select count(*) from public.agents) = 2, 'izleyici kaynak ve ajanları okur');
select pg_temp.check((select count(*) from public.members) = 2, 'izleyici alan üyelerini görür');
select pg_temp.check(public.bootstrap_workspace() = :'ws_a', 'izleyicinin ilk girişi yeni alan açmaz');
select pg_temp.denied(format('insert into public.projects (workspace_id, slug, name) values (%L, %L, %L)', :'ws_a', 'izleyici', 'İzleyici'),
    'izleyici proje ekleyemez');
select pg_temp.denied(format('insert into public.agents (workspace_id, name, runtime) values (%L, %L, %L)', :'ws_a', 'İzleyici', 'codex'),
    'izleyici ajan ekleyemez');
select pg_temp.check(pg_temp.affected(format('update public.projects set notes = %L where id = %L', 'izleyici', :'proje_a')) = 0,
    'izleyici projeyi değiştiremez');
select pg_temp.check(pg_temp.affected(format('delete from public.sources where project_id = %L', :'proje_a')) = 0,
    'izleyici kaynağı silemez');
select pg_temp.check(pg_temp.affected(format('update public.workspaces set name = %L where id = %L', 'izleyici', :'ws_a')) = 0,
    'izleyici alanın adını değiştiremez');
reset role;

-- ── Üye olmayan (aal2): başka alanı görmez, kendi alanını açar ──────────────
set role authenticated;
select pg_temp.oturum(:'a3', 'aal2');
select pg_temp.check((select count(*) from public.projects) = 0, 'üye olmayan projeyi görmez');
select pg_temp.check((select count(*) from public.members) = 0, 'üye olmayan üyelikleri görmez');
select pg_temp.denied(format('insert into public.projects (workspace_id, slug, name) values (%L, %L, %L)', :'ws_a', 'sizma', 'Sızma'),
    'üye olmayan başka alana proje ekleyemez');
select public.bootstrap_workspace() as ws_b \gset
select pg_temp.check(:'ws_b' <> :'ws_a', 'üye olmayan kendi alanını açar');
select pg_temp.check((select count(*) from public.workspaces) = 1, 'yalnız kendi alanını görür');
insert into public.projects (workspace_id, slug, name) values (:'ws_b', 'ornek-uygulama', 'Aynı kısa ad başka alanda')
    returning id as proje_b \gset
select pg_temp.denied(format('insert into public.sources (workspace_id, project_id, kind) values (%L, %L, %L)', :'ws_a', :'proje_b', 'github'),
    'üye olmayan başka alana kaynak ekleyemez');
reset role;

-- ── Bütünlük ────────────────────────────────────────────────────────────────
select pg_temp.fails(format('insert into public.sources (workspace_id, project_id, kind) values (%L, %L, %L)', :'ws_a', :'proje_b', 'github'),
    '23503', 'kaynak başka alanın projesine bağlanamaz');
select pg_temp.fails(format('insert into public.agents (workspace_id, project_id, name, runtime) values (%L, %L, %L, %L)', :'ws_a', :'proje_b', 'X', 'codex'),
    '23503', 'ajan başka alanın projesine bağlanamaz');
select pg_temp.fails(format('insert into public.agents (workspace_id, name, runtime) values (%L, %L, %L)', :'ws_a', 'Yönetici', 'codex'),
    '23505', 'alan geneli ajan adı tekil');
select pg_temp.fails(format('insert into public.projects (workspace_id, slug, name) values (%L, %L, %L)', :'ws_a', 'Örnek Proje', 'X'),
    '23514', 'kısa ad küçük harf ve tire');
select pg_temp.fails(format('insert into public.projects (workspace_id, slug, name, profile) values (%L, %L, %L, %L)', :'ws_a', 'dizi', 'X', '[]'),
    '23514', 'profil bir nesne');
select pg_temp.fails(format('insert into public.agents (workspace_id, name, runtime) values (%L, %L, %L)', :'ws_a', 'X', 'Claude Code'),
    '23514', 'çalışma ortamı katalog anahtarı biçiminde');

-- Proje silinince kaynakları ve projeye bağlı ajanları da silinir; alan geneli ajan kalır
set role authenticated;
select pg_temp.oturum(:'a1', 'aal2');
delete from public.projects where id = :'proje_a';
select pg_temp.check((select count(*) from public.sources) = 0, 'proje silinince kaynakları silinir');
select pg_temp.check((select count(*) from public.agents) = 1, 'alan geneli ajan kalır');
reset role;

\o
select 'Ajan Paneli RLS testleri: tamam';
