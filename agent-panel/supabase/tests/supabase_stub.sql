-- Supabase'in Ajan Paneli şemasının dayandığı kısmının taklidi: roller, auth.users, auth.uid(), auth.jwt() ve
-- Supabase'in public şemasındaki varsayılan yetkileri (yeni tablo ve fonksiyonlar anon'a da açılır; migration'ın
-- bunları geri alması bu yüzden sınanır). Yalnız Docker'sız yerel çalışmada, boş bir PostgreSQL'de kullanılır;
-- CI'da testler gerçek Supabase veritabanı imajında çalışır (tests/calistir.sh).
do $$ begin
    if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema if not exists auth;
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text);
create or replace function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
