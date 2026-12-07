-- ===========================================================================
-- Demo / eğitim hesabı: bir hesap, TEK bir çalışma alanında tüm rollerde çalışabilsin.
--
-- Yalnız demo ya da eğitim çalışma alanında kullanın. Kurumsal veri taşıyan
-- çalışma alanında çalıştırmayın: hesap o alanda erişim yöneticisi olur ve
-- bütün projeleri görür. Kişisel (kurum dışı) e-posta hesaplarına vermeyin.
--
-- Çalıştırmadan önce aşağıdaki iki değeri doldurun:
--   demo_email     → demo hesabın e-postası
--   demo_workspace → demo çalışma alanının kimliği (workspaces.id)
--
-- Önce schema.sql çalıştırılmış olmalı (workspace_members.all_roles sütunu).
-- Hesap Supabase'de en az bir kez e-posta koduyla giriş yapmış olmalı
-- (auth.users satırı oluşur).
--
-- Sonuç: hesap bu çalışma alanında üyedir; uygulamada "Profil değiştir" ile
-- tüm rollere (Müdür, PYB Sorumlusu, PYB Destek, PY, Bölüm Sorumlusu) ve
-- kişilere geçebilir. Sunucu tarafında o çalışma alanının erişim yöneticisidir.
-- Dosya tekrar çalıştırılabilir. Geri almak için en alttaki bloğu kullanın.
-- ===========================================================================

do $$
declare
    demo_email text := '';          -- ör. demo@kurum.gov.tr
    demo_workspace uuid := null;     -- ör. '00000000-0000-0000-0000-000000000000'
    demo_user uuid;
begin
    if demo_email = '' or demo_workspace is null then
        raise exception 'demo_email ve demo_workspace değerlerini dosyanın başında doldurun.';
    end if;
    select id into demo_user from auth.users where lower(email) = lower(demo_email);
    if demo_user is null then
        raise exception '% Supabase''de bulunamadı: önce uygulamada bu e-postayla kodla giriş yapın.', demo_email;
    end if;
    if not exists (select 1 from public.workspaces where id = demo_workspace) then
        raise exception 'Çalışma alanı bulunamadı: %', demo_workspace;
    end if;

    insert into public.workspace_members (workspace_id, user_id, role, access_admin, all_roles, project_ids)
    values (demo_workspace, demo_user, 'pyb_destek', true, true, null)
    on conflict (workspace_id, user_id) do update
        set all_roles = true, access_admin = true, project_ids = null;
end $$;

-- Kontrol: tüm rollerde çalışabilen hesaplar (her çalışma alanında gözden geçirin)
select w.name as calisma_alani, u.email, m.role, m.all_roles, m.access_admin, m.project_ids
from public.workspace_members m
join public.workspaces w on w.id = m.workspace_id
join auth.users u on u.id = m.user_id
where m.all_roles
order by w.name, u.email;

-- Geri almak (demo yetkisini kaldırmak; üyelik ve erişim yöneticiliği kalır):
-- update public.workspace_members m set all_roles = false
-- from auth.users u where u.id = m.user_id and lower(u.email) = lower('<demo e-postası>');
