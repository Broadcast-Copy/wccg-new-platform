-- =====================================================================
-- supabase/tests/user_roles_read_policy.test.sql
-- Re-runnable proof for migration 120 (user_roles: a signed-in account reads
-- only its own role rows).
--
-- SAFE AGAINST PRODUCTION: everything runs inside ONE transaction that ends in
-- ROLLBACK. The only write is one throwaway 'sales' role row for an existing
-- non-staff account (the "probe"), which the rollback removes. No account is
-- created, no role is revoked, nothing is truncated.
--
-- Run AFTER 120 is applied (MCP execute_sql, or the SQL editor). The last
-- statement before the rollback returns one row per check; every `ok` must be
-- true. To dry-run BEFORE applying, paste the migration body (without its own
-- begin;/commit; lines) right after the `begin;` below.
--
-- Actors, simulated with `set role` + request.jwt.claims:
--   anon         -- the public key, signed out
--   plain        -- an existing signed-in account with NO role rows
--   probe        -- another such account, given 'sales' inside this test
--   holders      -- every account that holds a role row (super admin included)
--
-- "Every existing reader still works" is checked generically: each RLS policy
-- on another table whose predicate reads user_roles is evaluated as every
-- actor under the new policy, and compared with the same predicate evaluated
-- by the table owner (RLS bypassed = exactly what the old read-all policy let
-- that predicate see). Same for is_admin / is_staff / is_platform_admin and
-- the web app's useUserRoles query.
-- =====================================================================

begin;

-- ------------------------------------------------------------- harness --
create temp table _r (n serial, label text, ok boolean, detail text);
grant all on _r to public;
grant usage on sequence _r_n_seq to public;

create function pg_temp.chk(p_label text, p_ok boolean, p_detail text default null)
returns void language sql as $$
  insert into pg_temp._r (label, ok, detail) values (p_label, coalesce(p_ok, false), p_detail);
$$;

create function pg_temp.expect_error(p_label text, p_sql text, p_state text default '42501')
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
    perform pg_temp.chk(p_label, false, 'no error raised');
  exception when others then
    perform pg_temp.chk(p_label, sqlstate = p_state, sqlstate || ': ' || sqlerrm);
  end;
end $$;

create function pg_temp.expect_rows(p_label text, p_sql text, p_expected bigint)
returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute format('select count(*) from (%s) q', p_sql) into n;
    perform pg_temp.chk(p_label, n = p_expected, 'rows=' || n || ' expected=' || p_expected);
  exception when others then
    perform pg_temp.chk(p_label, false, sqlstate || ': ' || sqlerrm);
  end;
end $$;

-- Switch actor: 'anon', 'owner', or an account's uuid (as authenticated).
-- 'truth:<uuid>' is the owner (RLS bypassed) carrying that account's claims,
-- so auth.uid() still answers as the account. SET ROLE is checked against the
-- SESSION user, so switching back up from anon works.
create function pg_temp.become(p_who text)
returns void language plpgsql as $$
begin
  if p_who = 'anon' then
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  elsif p_who = 'owner' then
    perform set_config('role', 'none', true);
    perform set_config('request.jwt.claims', '', true);
  elsif p_who = 'truth:anon' then
    perform set_config('role', 'none', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  elsif p_who like 'truth:%' then
    perform set_config('role', 'none', true);
    perform set_config('request.jwt.claims',
      json_build_object('sub', substr(p_who, 7), 'role', 'authenticated')::text, true);
  else
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims',
      json_build_object('sub', p_who, 'role', 'authenticated')::text, true);
  end if;
end $$;

-- Evaluate a policy predicate on its own. The two storage.objects predicates
-- also test bucket_id, supplied here as the bucket they guard.
create function pg_temp.eval_pred(p_pred text)
returns text language plpgsql as $$
declare b boolean;
begin
  execute format('select (%s) from (select %L::text as bucket_id) s', p_pred, 'dj-drops') into b;
  return coalesce(b::text, 'null');
exception when others then
  return 'ERROR ' || sqlstate || ': ' || sqlerrm;
end $$;

-- ------------------------------------------------------------ fixtures --
create temp table _fx as
with no_roles as (
  select p.id, row_number() over (order by p.created_at, p.id) as rn
    from public.profiles p
    join auth.users u on u.id = p.id
   where not exists (select 1 from public.user_roles ur where ur.profile_id = p.id)
)
select
  (select ur.profile_id from public.user_roles ur
    where replace(ur.role_id, 'role_', '') = 'super_admin'
    order by ur.created_at limit 1)                      as sa,
  (select id from no_roles where rn = 1)                 as plain,
  (select id from no_roles where rn = 2)                 as probe;
grant select on _fx to public;

-- The probe becomes a staff member (sales) for the length of this test.
insert into public.user_roles (profile_id, role_id)
select probe, 'sales' from pg_temp._fx;

-- Every actor, labelled by what it holds (never by e-mail).
create temp table _actors as
select 'anon'::text as who, null::uuid as uid, 'anon'::text as label
union all
select f.plain::text, f.plain, 'plain (no roles)' from pg_temp._fx f
union all
select h.profile_id::text, h.profile_id,
       case when h.profile_id = f.probe then 'probe' else 'holder' end
       || ' [' || string_agg(h.role_id, ',' order by h.role_id) || ']'
  from public.user_roles h, pg_temp._fx f
 group by h.profile_id, f.probe;
grant select on _actors to public;

-- Every policy on another table whose predicate reads user_roles.
create temp table _pol as
select row_number() over (order by schemaname, tablename, policyname) as i,
       schemaname || '.' || tablename || ' / ' || policyname || ' (' || cmd || ')' as name,
       pred
  from pg_policies,
       lateral (values (qual), (with_check)) v(pred)
 where tablename <> 'user_roles'
   and pred ilike '%user_roles%'
 group by schemaname, tablename, policyname, cmd, pred;
grant select on _pol to public;

-- What the super admin's back-office RPC returns, filled below as that actor.
create temp table _listed (user_id uuid, is_super_admin boolean, total_count bigint);
create temp table _listed_admins (user_id uuid);
grant all on _listed, _listed_admins to public;

do $$ begin
  perform pg_temp.chk('fixture: a super admin exists', (select sa from pg_temp._fx) is not null);
  perform pg_temp.chk('fixture: two role-less accounts exist',
    (select plain is not null and probe is not null and plain <> probe from pg_temp._fx));
  perform pg_temp.chk('fixture: other tables'' policies read user_roles',
    (select count(*) from pg_temp._pol) > 0,
    (select count(*) from pg_temp._pol) || ' predicates on '
      || (select count(distinct split_part(name, ' / ', 1)) from pg_temp._pol) || ' tables');
end $$;

-- ========================================================= structure --
do $$ begin
  perform pg_temp.chk('policy: user_roles_read_auth is gone',
    not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_roles'
                  and policyname = 'user_roles_read_auth'));
  perform pg_temp.chk('policy: read_self = SELECT, TO authenticated, own rows only',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_roles'
              and policyname = 'user_roles_read_self' and cmd = 'SELECT' and permissive = 'PERMISSIVE'
              and roles = '{authenticated}'
              and qual = '(profile_id = ( SELECT auth.uid() AS uid))'),
    (select qual || ' to ' || roles::text from pg_policies
      where schemaname = 'public' and tablename = 'user_roles' and policyname = 'user_roles_read_self'));
  perform pg_temp.chk('policy: only read_self + service_write remain on user_roles',
    (select array_agg(policyname::text order by policyname) from pg_policies
      where schemaname = 'public' and tablename = 'user_roles')
      = array['user_roles_read_self', 'user_roles_service_write']);
  perform pg_temp.chk('policy: service_write unchanged',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_roles'
              and policyname = 'user_roles_service_write' and cmd = 'ALL'
              and qual = '(auth.role() = ''service_role''::text)'));
  perform pg_temp.chk('RLS still enabled on user_roles',
    (select relrowsecurity from pg_class where oid = 'public.user_roles'::regclass));
  perform pg_temp.chk('117 last-super-admin guards still attached',
    (select count(*) from pg_trigger where tgrelid = 'public.user_roles'::regclass
      and tgname in ('bc_guard_last_super_admin', 'bc_guard_user_roles_truncate')) = 2);
end $$;

-- ============================================================== anon --
select pg_temp.become('anon');
select pg_temp.expect_rows('anon: reads no user_roles rows',
  $q$select 1 from public.user_roles$q$, 0);
select pg_temp.expect_rows('anon: sees no super_admin row',
  $q$select 1 from public.user_roles where replace(role_id, 'role_', '') = 'super_admin'$q$, 0);
do $$ begin
  perform pg_temp.chk('anon: is_platform_admin() is false', not coalesce(public.is_platform_admin(), false));
end $$;
select pg_temp.expect_error('anon: bc_admin_users refused',
  $q$select * from public.bc_admin_users(null, true, 50, 0)$q$, '42501');

-- ===================================================== plain account --
select pg_temp.become((select plain::text from pg_temp._fx));
select pg_temp.expect_rows('plain: reads no user_roles rows (holds none)',
  $q$select 1 from public.user_roles$q$, 0);
select pg_temp.expect_rows('plain: cannot see the super admin''s row',
  $q$select 1 from public.user_roles where profile_id = (select sa from pg_temp._fx)$q$, 0);
select pg_temp.expect_rows('plain: cannot find super_admin / role_admin / management holders',
  $q$select 1 from public.user_roles
      where replace(role_id, 'role_', '') in ('super_admin', 'admin', 'management')$q$, 0);
select pg_temp.expect_error('plain: bc_admin_users refused',
  $q$select * from public.bc_admin_users(null, true, 50, 0)$q$, '42501');
select pg_temp.expect_error('plain: cannot grant itself super_admin',
  $q$insert into public.user_roles (profile_id, role_id) values (auth.uid(), 'super_admin')$q$, '42501');
do $$ begin
  perform pg_temp.chk('plain: is_platform_admin() / is_staff() false',
    not public.is_platform_admin() and not public.is_staff());
end $$;

-- ========================================================= probe (sales) --
select pg_temp.become((select probe::text from pg_temp._fx));
select pg_temp.expect_rows('probe: reads exactly its own row',
  $q$select 1 from public.user_roles where profile_id = auth.uid() and role_id = 'sales'$q$, 1);
select pg_temp.expect_rows('probe: reads no other account''s row',
  $q$select 1 from public.user_roles where profile_id is distinct from auth.uid()$q$, 0);
do $$ begin
  perform pg_temp.chk('probe: is_staff() true through its own row', public.is_staff());
end $$;

-- ======================================================== super admin --
select pg_temp.become((select sa::text from pg_temp._fx));
select pg_temp.expect_rows('super admin: reads no other account''s row directly',
  $q$select 1 from public.user_roles where profile_id is distinct from auth.uid()$q$, 0);
do $$ begin
  perform pg_temp.chk('super admin: is_platform_admin() is true', public.is_platform_admin());
end $$;
insert into pg_temp._listed
select user_id, is_super_admin, total_count from public.bc_admin_users(null, false, 200, 0);
insert into pg_temp._listed_admins
select user_id from public.bc_admin_users(null, true, 200, 0);

select pg_temp.become('owner');
do $$ begin
  perform pg_temp.chk('super admin: bc_admin_users(admins_only) still lists every super admin',
    (select array_agg(user_id order by user_id) from pg_temp._listed_admins)
      = (select array_agg(distinct profile_id order by profile_id) from public.user_roles
          where replace(role_id, 'role_', '') = 'super_admin'),
    (select count(*) from pg_temp._listed_admins) || ' listed');
  perform pg_temp.chk('super admin: bc_admin_users flags every listed account correctly',
    (select count(*) from pg_temp._listed) > 0
    and not exists (
      select 1 from pg_temp._listed l
       where l.is_super_admin is distinct from exists (
               select 1 from public.user_roles ur
                where ur.profile_id = l.user_id and replace(ur.role_id, 'role_', '') = 'super_admin')),
    (select count(*) from pg_temp._listed) || ' of ' || coalesce((select max(total_count) from pg_temp._listed), 0) || ' accounts checked');
end $$;

-- ======================================= every existing reader, every actor --
-- For each actor: its own rows (useUserRoles), the three role helpers, and
-- every other table's user_roles predicate -- under the new policy vs the
-- owner's view with the same claims.
create temp table _cmp (label text, reader text, got text, want text);
grant all on _cmp to public;

do $$
declare a record; p record; got text; want text;
begin
  for a in select * from pg_temp._actors order by label loop
    -- web app: useUserRoles -> .from('user_roles').select('role_id').eq('profile_id', me)
    if a.uid is not null then
      perform pg_temp.become(a.who);
      select coalesce(string_agg(role_id, ',' order by role_id), '') into got
        from public.user_roles where profile_id = a.uid;
      perform pg_temp.become('truth:' || a.who);
      select coalesce(string_agg(role_id, ',' order by role_id), '') into want
        from public.user_roles where profile_id = a.uid;
      insert into pg_temp._cmp values (a.label, 'useUserRoles own rows', got, want);
    end if;

    -- SECURITY DEFINER helpers (is_station_staff / can_access_station build on these)
    perform pg_temp.become(a.who);
    got := concat_ws(',', public.is_admin(), public.is_staff(), public.is_platform_admin());
    perform pg_temp.become('truth:' || a.who);
    want := concat_ws(',', public.is_admin(), public.is_staff(), public.is_platform_admin());
    insert into pg_temp._cmp values (a.label, 'is_admin,is_staff,is_platform_admin', got, want);

    -- other tables' policies
    for p in select * from pg_temp._pol order by i loop
      perform pg_temp.become(a.who);
      got := pg_temp.eval_pred(p.pred);
      perform pg_temp.become('truth:' || a.who);
      want := pg_temp.eval_pred(p.pred);
      insert into pg_temp._cmp values (a.label, p.name, got, want);
    end loop;
  end loop;
  perform pg_temp.become('owner');
end $$;

do $$
declare r record;
begin
  for r in
    select reader,
           count(*) as n,
           count(*) filter (where got is distinct from want or got like 'ERROR%') as bad,
           string_agg(label || ': got ' || got || ' want ' || want, '; ')
             filter (where got is distinct from want or got like 'ERROR%') as why,
           count(*) filter (where got = 'true') as n_true,
           string_agg(distinct nullif(got, ''), ' | ') as vals
      from pg_temp._cmp
     group by reader
     order by reader
  loop
    perform pg_temp.chk('reader unchanged: ' || r.reader, r.bad = 0,
      coalesce(r.why, r.n || ' actors agree' ||
        case when r.reader like '% / %' then ' (' || r.n_true || ' allowed)'
             else ' (values: ' || coalesce(r.vals, 'none') || ')' end));
  end loop;
  perform pg_temp.chk('readers: at least one actor is allowed by some staff/admin predicate (non-vacuous)',
    exists (select 1 from pg_temp._cmp where got = 'true' and reader like '%/%'));
end $$;

-- ============================================================= result --
select pg_temp.become('owner');
select n, ok, label, detail from pg_temp._r order by ok, n;

rollback;
