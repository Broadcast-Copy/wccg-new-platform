-- =====================================================================
-- supabase/tests/is_admin_role_spellings.test.sql
-- Re-runnable proof for migration 121: is_admin() accepts every spelling of
-- the admin roles, and nobody else gains anything.
-- SAFE AGAINST PRODUCTION: one transaction, ends in ROLLBACK. The only writes
-- are throwaway role rows for one role-less, non-admin account.
-- To dry-run BEFORE applying, paste the migration body after `begin;`.
-- Every `ok` must be true.
-- =====================================================================

begin;

create temp table _r (n serial, label text, ok boolean);

do $$
declare h record; probe uuid; r text; want boolean;
begin
  -- every account that holds a role today
  for h in
    select ur.profile_id,
           bool_or(replace(ur.role_id, 'role_', '') in ('admin','super_admin','management')) as adm,
           bool_or(replace(ur.role_id, 'role_', '') = 'super_admin') as sup,
           bool_or(p.user_type in ('admin','super_admin','management')) as by_type,
           string_agg(ur.role_id, ',' order by ur.role_id) as roles
      from public.user_roles ur left join public.profiles p on p.id = ur.profile_id
     group by ur.profile_id
  loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', h.profile_id, 'role', 'authenticated')::text, true);
    insert into _r (label, ok) values
      ('holder [' || h.roles || ']: is_admin',
        public.is_admin() = (h.adm or coalesce(h.by_type, false))),
      ('holder [' || h.roles || ']: back office stays super admin only',
        public.is_platform_admin() = h.sup);
  end loop;

  -- a role-less account, then the same account with each spelling
  select p.id into probe from public.profiles p join auth.users u on u.id = p.id
   where not exists (select 1 from public.user_roles ur where ur.profile_id = p.id)
     and coalesce(p.user_type, '') not in ('admin','super_admin','management')
   order by p.created_at, p.id limit 1;
  insert into _r (label, ok) values ('fixture: a role-less account exists', probe is not null);
  perform set_config('request.jwt.claims',
    json_build_object('sub', probe, 'role', 'authenticated')::text, true);
  insert into _r (label, ok) values ('no role: not an admin', not public.is_admin());
  foreach r in array array['admin','role_admin','management','role_management',
                           'super_admin','role_super_admin','sales','production'] loop
    want := r not in ('sales','production');
    begin
      insert into public.user_roles (profile_id, role_id) values (probe, r);
      insert into _r (label, ok) values ('role ' || r || ': is_admin = ' || want, public.is_admin() = want);
      delete from public.user_roles where profile_id = probe and role_id = r;
    exception when foreign_key_violation then
      insert into _r (label, ok) values ('role ' || r || ': not in the roles table, cannot be held', true);
    end;
  end loop;

  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  insert into _r (label, ok) values ('signed out: not an admin', not public.is_admin());
end $$;

select n, ok, label from _r order by ok, n;

rollback;
