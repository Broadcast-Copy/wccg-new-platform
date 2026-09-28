-- =====================================================================
-- 120_user_roles_read_self_only
-- Close the user_roles read leak: a signed-in account may read ONLY its own
-- role rows.
--
-- THE HOLE: 018 created two SELECT policies on public.user_roles.
--   user_roles_read_self  USING (auth.uid() = profile_id)
--   user_roles_read_auth  USING (auth.role() = 'authenticated')
-- Permissive policies are OR'd, so read_auth let ANY authenticated account --
-- including anyone who self-signs-up on wccg1045fm.com or
-- platform.broadcastcopy.ai -- list every row, i.e. who holds super_admin,
-- role_admin and management. Found 2026-09-28 during the back-office build.
--
-- WHO READS user_roles (audited 2026-09-28, live + repo):
--   * apps/web useUserRoles -- selects role_id WHERE profile_id = the caller:
--     its own rows only.
--   * 25 RLS policies on other tables (crm_clients, dj_drops, djs, projects,
--     site_content, storage.objects dj-drops, ...) embed
--     EXISTS (SELECT 1 FROM user_roles WHERE profile_id = auth.uid() AND ...):
--     the caller's own rows only.
--   * is_admin, is_staff, is_platform_admin (so is_station_staff and
--     can_access_station), bc_admin_users, bc_admin_grant/revoke_super_admin
--     and the 117 guards are SECURITY DEFINER owned by postgres: RLS does not
--     apply to them. This is how the back office lists admins
--     (bc_admin_users) -- unchanged.
--   * apps/api (legacy NestJS) uses the secret key, which bypasses RLS.
--   * Edge functions: none read it.
-- No reader needs another user's rows through the table policy, so nobody --
-- admins included -- gets a direct read-all policy (Jev 0.54 for this shape
-- vs 0.02 for adding an admin read-all). Admins keep what they have: their own
-- rows directly, everyone's through the SECURITY DEFINER RPCs above.
--
-- THE CHANGE:
--   * drop user_roles_read_auth;
--   * recreate user_roles_read_self with the same meaning, scoped TO
--     authenticated (anon never had a row to see: auth.uid() is null) and in
--     the (select auth.uid()) initplan form 067 uses on hot tables.
-- user_roles_service_write, the table grants and the 117 guards are untouched.
-- anon keeps its table SELECT grant on purpose (Jev split 0.52; evidence
-- decided): policies granted TO public evaluate their user_roles subquery for
-- anon too. Dry run 2026-09-28 with the grant revoked: anon reading
-- employee_invite_codes or impersonation_log failed with "permission denied
-- for table user_roles" instead of returning no rows. RLS alone shows anon
-- nothing (proved by the test).
--
-- Rollback (restores the leak -- only if something unforeseen breaks):
--   create policy user_roles_read_auth on public.user_roles
--     for select using (auth.role() = 'authenticated');
--
-- Proof: supabase/tests/user_roles_read_policy.test.sql (begin ... rollback).
-- =====================================================================

begin;

drop policy if exists user_roles_read_auth on public.user_roles;

drop policy if exists user_roles_read_self on public.user_roles;
create policy user_roles_read_self on public.user_roles
  for select
  to authenticated
  using (profile_id = (select auth.uid()));

comment on policy user_roles_read_self on public.user_roles is
  'A signed-in account reads only its own role rows. Lists of other users'' roles go through SECURITY DEFINER RPCs (bc_admin_users). Migration 120.';

commit;
