-- =====================================================================
-- 121_is_admin_role_spellings
-- One admin role (owner, 2026-12-21): is_admin() accepts both spellings.
--
-- THE HOLE: 029 wrote is_admin() against 'role_admin', 'role_super_admin' and
-- 'role_management', but accounts are stored as 'super_admin' and 'management'
-- too, so those admins failed the check. is_staff() and is_platform_admin()
-- already compare replace(role_id, 'role_', ''); is_admin() now does the same.
--
-- WHO READS is_admin(): policies on profiles, impersonation_log, gift_cards
-- and productions, and the profiles_guard_privileged trigger function.
-- is_platform_admin() (the back office, super admin only) is untouched, and so
-- are the function's grants. The profiles.user_type branch is unchanged.
--
-- Rollback: re-run the is_admin() definition in 029_security_rls_hardening.sql.
-- Applied live 2026-12-21 (owner approved), after 17/17 rehearsal checks.
-- Proof: supabase/tests/is_admin_role_spellings.test.sql (begin ... rollback).
-- =====================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    exists (
      select 1 from public.user_roles ur
      where ur.profile_id = auth.uid()
        and replace(ur.role_id, 'role_', '') in ('admin','super_admin','management')
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.user_type in ('admin','super_admin','management')
    );
$function$;
