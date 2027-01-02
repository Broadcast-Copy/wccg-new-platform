-- =====================================================================
-- 130_place_claims_and_rewards
-- Any business can claim its directory page; the station approves the claim.
-- Listeners spend points at claimed businesses, starting with the categories
-- in place_reward_settings (Restaurants at first; NULL means every category).
--
-- HOW A REDEMPTION WORKS
--   1. The owner proposes a reward worth $X, with a photo of it. The points price is always
--      X * points_per_dollar, so one setting changes what a point is worth.
--      Staff approve the reward before listeners see it.
--   2. At the counter the listener calls redeem_place_offer: points leave the
--      balance and a 6-character code is issued for code_minutes.
--   3. The cashier types the code on the counter page, which is opened with
--      the business's private key and needs no login (confirm_place_code).
--   4. A code nobody used gives the points back (cron, and on the next call).
--
-- The business funds the reward. Its exposure is capped by its own monthly
-- limit and by the days one listener must wait between uses.
--
-- ALSO CLOSED HERE, because points now buy things:
--   * directory_listings: any account could publish a live or featured page,
--     and an owner could hand over or feature a page. New pages now wait for
--     staff, and only staff change owner, status, featured, slug, category.
--   * award_points: reasons with no rule (LISTENING) took 500 points a call
--     without limit. Earning now stops at 1,000 points a day (the most anyone
--     earned in a day since July 2026 was under 900).
--   * redeem_reward: stock -1 means unlimited but was read as sold out, and
--     two calls at once could spend the same points.
--
-- Rollback: drop the place_* functions/tables below and the cron job, restore
-- award_points (080), redeem_reward (097) and the listing policies (001/067).
-- Proof: supabase/tests/place_rewards.test.mjs
-- =====================================================================

-- ── Directory pages ──────────────────────────────────────────────────
alter table public.directory_listings
  add column if not exists hours jsonb,
  add column if not exists menu_url text,
  add column if not exists claimed_at timestamptz;

-- Seven entries, Sunday first: '11:00-02:00', or null for closed. The same time
-- twice means open all day.
do $$ begin
  alter table public.directory_listings add constraint directory_listings_hours_week
    check (hours is null or (jsonb_typeof(hours) = 'array' and jsonb_array_length(hours) = 7));
exception when duplicate_object then null; end $$;

create or replace function public.directory_listings_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  -- Security-definer functions and staff are trusted; owners are not.
  if current_user not in ('authenticated', 'anon') or public.is_staff() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'PENDING';
    new.featured := false;
    new.claimed_at := null;
  else
    new.id := old.id;
    new.owner_id := old.owner_id;
    new.slug := old.slug;
    new.status := old.status;
    new.featured := old.featured;
    new.claimed_at := old.claimed_at;
    new.created_at := old.created_at;
    if old.status = 'ACTIVE' then new.category := old.category; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists directory_listings_guard on public.directory_listings;
create trigger directory_listings_guard before insert or update on public.directory_listings
  for each row execute function public.directory_listings_guard();

drop policy if exists "Owners can view their listings" on public.directory_listings;
create policy "Owners can view their listings" on public.directory_listings
  for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Staff manage listings" on public.directory_listings;
create policy "Staff manage listings" on public.directory_listings
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
-- Deleting a live page would take its reward records with it.
drop policy if exists "Owners can delete their listings" on public.directory_listings;
create policy "Owners can delete their listings" on public.directory_listings
  for delete to authenticated using (owner_id = (select auth.uid()) and status = 'PENDING');

-- ── Tables ───────────────────────────────────────────────────────────
create table if not exists public.place_reward_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  points_per_dollar int not null default 100 check (points_per_dollar between 1 and 100000),
  code_minutes int not null default 15 check (code_minutes between 5 and 120),
  categories text[] default array['Restaurants'],
  updated_at timestamptz not null default now()
);
insert into public.place_reward_settings (id) values (true) on conflict do nothing;

create table if not exists public.place_claims (
  id uuid primary key default gen_random_uuid(),
  place_id text not null references public.directory_listings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  contact_name text not null,
  contact_role text not null,
  contact_phone text not null,
  contact_email text,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists place_claims_one_pending on public.place_claims (place_id, user_id) where status = 'pending';
create index if not exists place_claims_status_idx on public.place_claims (status, created_at);
create index if not exists place_claims_user_idx on public.place_claims (user_id);

create table if not exists public.place_offers (
  id uuid primary key default gen_random_uuid(),
  place_id text not null references public.directory_listings(id) on delete cascade,
  title text not null,
  photo text not null,   -- path in the place-photos bucket
  terms text,
  value_cents int not null check (value_cents between 100 and 10000),
  points_cost int not null check (points_cost > 0),
  monthly_limit int not null default 25 check (monthly_limit between 1 and 1000),
  days_between int not null default 30 check (days_between between 1 and 365),
  status text not null default 'pending' check (status in ('pending', 'active', 'paused', 'rejected', 'ended')),
  reason text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists place_offers_place_idx on public.place_offers (place_id, status);

create table if not exists public.place_redemptions (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.place_offers(id) on delete cascade,
  place_id text not null references public.directory_listings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null,
  title text not null,
  photo text not null,
  value_cents int not null,
  points_cost int not null,
  history_id uuid,
  status text not null default 'issued' check (status in ('issued', 'used', 'returned')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create unique index if not exists place_redemptions_code_idx on public.place_redemptions (place_id, code) where status = 'issued';
create unique index if not exists place_redemptions_one_open on public.place_redemptions (user_id) where status = 'issued';
create index if not exists place_redemptions_offer_idx on public.place_redemptions (offer_id, created_at);
create index if not exists place_redemptions_place_idx on public.place_redemptions (place_id, status);
create index if not exists place_redemptions_user_idx on public.place_redemptions (user_id, created_at desc);

-- The key opens the counter page. Never readable from the API directly.
create table if not exists public.place_counter_keys (
  place_id text primary key references public.directory_listings(id) on delete cascade,
  key uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

-- Everything below is written by functions only.
revoke all on public.place_reward_settings, public.place_claims, public.place_offers,
  public.place_redemptions, public.place_counter_keys from anon, authenticated;
grant select on public.place_reward_settings, public.place_offers to anon, authenticated;
grant select on public.place_claims, public.place_redemptions to authenticated;
alter table public.place_reward_settings enable row level security;
alter table public.place_claims enable row level security;
alter table public.place_offers enable row level security;
alter table public.place_redemptions enable row level security;
alter table public.place_counter_keys enable row level security;

create or replace function public.manages_place(p_place text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.is_staff() or exists (
    select 1 from directory_listings where id = p_place and owner_id = auth.uid()));
$$;

drop policy if exists place_reward_settings_read on public.place_reward_settings;
create policy place_reward_settings_read on public.place_reward_settings for select using (true);
drop policy if exists place_claims_read on public.place_claims;
create policy place_claims_read on public.place_claims for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));
drop policy if exists place_offers_read_live on public.place_offers;
create policy place_offers_read_live on public.place_offers for select using (status = 'active');
drop policy if exists place_offers_read_managed on public.place_offers;
create policy place_offers_read_managed on public.place_offers for select to authenticated
  using (public.manages_place(place_id));
-- Owners see totals (place_reward_stats), never which listener came in.
drop policy if exists place_redemptions_read_own on public.place_redemptions;
create policy place_redemptions_read_own on public.place_redemptions for select to authenticated
  using (user_id = (select auth.uid()));

-- ── Claims ───────────────────────────────────────────────────────────
create or replace function public.submit_place_claim(
  p_place text, p_name text, p_role text, p_phone text, p_email text default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_place directory_listings%rowtype; v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in to claim this page.'; end if;
  select * into v_place from directory_listings where id = p_place and status = 'ACTIVE';
  if not found then raise exception 'We could not find that page.'; end if;
  if v_place.owner_id is not null then raise exception 'This page has already been claimed.'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 or length(btrim(coalesce(p_role, ''))) < 2
     or length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 then
    raise exception 'Enter your name, your role and a phone number with area code.';
  end if;
  if exists (select 1 from place_claims where place_id = p_place and user_id = v_uid and status = 'pending') then
    raise exception 'Your claim is already with the station.';
  end if;
  if (select count(*) from place_claims where user_id = v_uid and status = 'pending') >= 5 then
    raise exception 'You have 5 claims waiting. Let the station answer those first.';
  end if;
  insert into place_claims (place_id, user_id, contact_name, contact_role, contact_phone, contact_email, note)
  values (p_place, v_uid, left(btrim(p_name), 120), left(btrim(p_role), 80), left(btrim(p_phone), 40),
          nullif(left(btrim(coalesce(p_email, '')), 200), ''), nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  returning id into v_id;
  insert into notifications (user_id, type, title, body, link)
  select distinct ur.profile_id, 'place_claim', 'Page claim: ' || v_place.name, 'Check it and approve or decline.', '/my/admin/business-pages'
    from user_roles ur where replace(ur.role_id, 'role_', '') in ('admin', 'super_admin', 'management');
  return v_id;
end $$;

create or replace function public.review_place_claim(p_claim uuid, p_approve boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v place_claims%rowtype; v_owner uuid; v_name text;
begin
  if not public.is_staff() then raise exception 'Station staff only.'; end if;
  select * into v from place_claims where id = p_claim for update;
  if not found or v.status <> 'pending' then raise exception 'This claim was already answered.'; end if;
  select owner_id, name into v_owner, v_name from directory_listings where id = v.place_id for update;
  if p_approve then
    if v_owner is not null then raise exception 'This page already has an owner.'; end if;
    update directory_listings set owner_id = v.user_id, claimed_at = now(), updated_at = now() where id = v.place_id;
    insert into place_counter_keys (place_id) values (v.place_id)
      on conflict (place_id) do update set key = gen_random_uuid(), created_at = now();
    update place_claims set status = 'rejected', reason = 'Another claim for this page was approved.',
      reviewed_by = auth.uid(), reviewed_at = now()
      where place_id = v.place_id and status = 'pending' and id <> v.id;
  end if;
  update place_claims set status = case when p_approve then 'approved' else 'rejected' end,
    reason = nullif(btrim(coalesce(p_reason, '')), ''), reviewed_by = auth.uid(), reviewed_at = now() where id = v.id;
  insert into notifications (user_id, type, title, body, link)
  values (v.user_id, 'place_claim',
    case when p_approve then v_name || ' is yours to manage' else 'Your claim for ' || v_name || ' was not approved' end,
    case when p_approve then 'Update your page and add a reward for listeners.' else nullif(btrim(coalesce(p_reason, '')), '') end,
    '/my/business');
end $$;

-- A page someone added themselves: approving it publishes it as theirs.
create or replace function public.review_new_place(p_place text, p_approve boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v directory_listings%rowtype;
begin
  if not public.is_staff() then raise exception 'Station staff only.'; end if;
  select * into v from directory_listings where id = p_place for update;
  if not found or v.status <> 'PENDING' then raise exception 'This page was already answered.'; end if;
  update directory_listings set status = case when p_approve then 'ACTIVE' else 'INACTIVE' end::listing_status,
    claimed_at = case when p_approve and owner_id is not null then now() end, updated_at = now() where id = p_place;
  if v.owner_id is null then return; end if;
  if p_approve then insert into place_counter_keys (place_id) values (p_place) on conflict do nothing; end if;
  insert into notifications (user_id, type, title, body, link)
  values (v.owner_id, 'place_claim', v.name || case when p_approve then ' is in the directory' else ' was not added' end,
          nullif(btrim(coalesce(p_reason, '')), ''), '/my/business');
end $$;

-- Undo an approval given to the wrong person.
create or replace function public.release_place(p_place text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Station staff only.'; end if;
  update directory_listings set owner_id = null, claimed_at = null, updated_at = now() where id = p_place;
  update place_offers set status = 'ended', updated_at = now() where place_id = p_place and status <> 'ended';
  delete from place_counter_keys where place_id = p_place;
end $$;

-- ── Rewards a business offers ────────────────────────────────────────
create or replace function public.place_points_cost(p_value_cents int)
returns int language sql stable security definer set search_path = public as $$
  select greatest(1, ceil(p_value_cents * points_per_dollar / 100.0))::int from place_reward_settings;
$$;

create or replace function public.save_place_offer(
  p_offer uuid, p_place text, p_title text, p_terms text, p_value_cents int, p_monthly_limit int, p_days_between int, p_photo text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_place directory_listings%rowtype; v_cats text[];
begin
  if not public.manages_place(p_place) then raise exception 'You do not manage this page.'; end if;
  select * into v_place from directory_listings where id = p_place and status = 'ACTIVE' and owner_id is not null;
  if not found then raise exception 'Claim this page before adding a reward.'; end if;
  select categories into v_cats from place_reward_settings;
  if v_cats is not null and not (v_place.category = any (v_cats)) then
    raise exception 'Points rewards are not open to % yet.', v_place.category;
  end if;
  if length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'Describe the reward, such as $5 off any plate.'; end if;
  if p_photo is null or left(p_photo, length(p_place) + 1) <> p_place || '/' or length(p_photo) > 200 then
    raise exception 'Add a photo of the reward.';
  end if;
  if p_value_cents is null or p_value_cents not between 100 and 10000 then raise exception 'The value must be from $1 to $100.'; end if;
  if p_monthly_limit is null or p_monthly_limit not between 1 and 1000 then raise exception 'The monthly limit must be from 1 to 1,000.'; end if;
  if p_days_between is null or p_days_between not between 1 and 365 then raise exception 'The wait must be from 1 to 365 days.'; end if;
  if p_offer is null then
    if (select count(*) from place_offers where place_id = p_place and status in ('pending', 'active', 'paused')) >= 5 then
      raise exception 'A page can have 5 rewards at a time.';
    end if;
    insert into place_offers (place_id, title, photo, terms, value_cents, points_cost, monthly_limit, days_between)
    values (p_place, left(btrim(p_title), 80), p_photo, nullif(left(btrim(coalesce(p_terms, '')), 300), ''),
            p_value_cents, public.place_points_cost(p_value_cents), p_monthly_limit, p_days_between)
    returning id into v_id;
  else
    -- An edited reward goes back to staff, so what they approved is what shows.
    update place_offers set title = left(btrim(p_title), 80), photo = p_photo, terms = nullif(left(btrim(coalesce(p_terms, '')), 300), ''),
      value_cents = p_value_cents, points_cost = public.place_points_cost(p_value_cents),
      monthly_limit = p_monthly_limit, days_between = p_days_between,
      status = 'pending', approved_at = null, reason = null, updated_at = now()
      where id = p_offer and place_id = p_place and status <> 'ended' returning id into v_id;
    if v_id is null then raise exception 'We could not find that reward.'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.set_place_offer_status(p_offer uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v place_offers%rowtype; v_owner uuid; v_name text;
begin
  select * into v from place_offers where id = p_offer for update;
  if not found or not public.manages_place(v.place_id) then raise exception 'You do not manage this reward.'; end if;
  if v.status = 'ended' then raise exception 'This reward has ended. Add a new one.'; end if;
  select owner_id, name into v_owner, v_name from directory_listings where id = v.place_id;
  if public.is_staff() then
    if p_status not in ('active', 'paused', 'rejected', 'ended') then raise exception 'Unknown status.'; end if;
  elsif not (p_status in ('paused', 'ended') or (p_status = 'active' and v.status = 'paused' and v.approved_at is not null)) then
    raise exception 'The station approves this reward first.';
  elsif p_status = 'paused' and v.status <> 'active' then
    raise exception 'Only a live reward can be paused.';
  end if;
  update place_offers set status = p_status, reason = nullif(btrim(coalesce(p_reason, '')), ''), updated_at = now(),
    approved_at = case when p_status = 'active' then coalesce(approved_at, now()) else approved_at end where id = p_offer;
  if v.status = 'pending' and p_status in ('active', 'rejected') and v_owner is not null then
    insert into notifications (user_id, type, title, body, link)
    values (v_owner, 'place_offer', case when p_status = 'active' then 'Your reward is live: ' else 'Your reward needs a change: ' end || v.title,
            nullif(btrim(coalesce(p_reason, '')), ''), '/my/business');
  end if;
end $$;

create or replace function public.set_place_reward_settings(
  p_enabled boolean, p_points_per_dollar int, p_code_minutes int, p_categories text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Managers only.'; end if;
  update place_reward_settings set enabled = p_enabled, points_per_dollar = p_points_per_dollar,
    code_minutes = p_code_minutes, categories = p_categories, updated_at = now() where id;
  update place_offers set points_cost = public.place_points_cost(value_cents) where status <> 'ended';
end $$;

-- ── Spending points at the counter ───────────────────────────────────
-- Points go back by zeroing the spend row. A new positive row would count as
-- points earned on the weekly leaderboard.
create or replace function public.return_place_code(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v place_redemptions%rowtype;
begin
  update place_redemptions set status = 'returned' where id = p_id and status = 'issued' returning * into v;
  if not found then return; end if;
  update points_history set amount = 0, description = left(coalesce(description, '') || ' (not used, points returned)', 300)
    where id = v.history_id;
end $$;

create or replace function public.expire_place_codes()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from place_redemptions where status = 'issued' and expires_at <= now() for update skip locked loop
    perform public.return_place_code(r.id); n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.redeem_place_offer(p_offer uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); s place_reward_settings%rowtype; o place_offers%rowtype; p directory_listings%rowtype;
  r place_redemptions%rowtype; v_balance int; v_last timestamptz; v_hist uuid; v_code text;
  v_chars constant text := '23456789ACDEFGHJKMNPQRTUVWXY';  -- no look-alikes: 0 O, 1 I L, 5 S, 8 B, 2 Z
begin
  if v_uid is null then raise exception 'Sign in to use your points.'; end if;
  perform public.expire_place_codes();
  select * into s from place_reward_settings;
  if not s.enabled then raise exception 'Points rewards are paused right now.'; end if;
  select * into o from place_offers where id = p_offer for update;
  if not found or o.status <> 'active' then raise exception 'This reward is not available right now.'; end if;
  select * into p from directory_listings where id = o.place_id;
  if p.status <> 'ACTIVE' or p.owner_id is null or (s.categories is not null and not (p.category = any (s.categories)))
     or not exists (select 1 from place_counter_keys where place_id = p.id) then
    raise exception 'This reward is not available right now.';
  end if;
  if p.owner_id = v_uid then raise exception 'You cannot use points at your own business.'; end if;

  -- One listener at a time, so the same points are never spent twice.
  select balance into v_balance from user_points where user_id = v_uid for update;

  select * into r from place_redemptions where user_id = v_uid and status = 'issued';
  if found then
    if r.offer_id <> o.id then raise exception 'You already have a code open. Use it or cancel it first.'; end if;
  else
    select max(created_at) into v_last from place_redemptions
      where user_id = v_uid and offer_id = o.id and status = 'used';
    if v_last > now() - make_interval(days => o.days_between) then
      raise exception 'You can use this reward again on %.',
        to_char((v_last + make_interval(days => o.days_between)) at time zone 'America/New_York', 'FMMonth FMDD');
    end if;
    if (select count(*) from place_redemptions where offer_id = o.id and status in ('issued', 'used')
          and created_at >= date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York') >= o.monthly_limit then
      raise exception 'This reward is all used up for the month.';
    end if;
    if coalesce(v_balance, 0) < o.points_cost then
      raise exception 'You need % more points for this reward.', o.points_cost - coalesce(v_balance, 0);
    end if;
    insert into points_history (user_id, amount, reason, description, program)
    values (v_uid, -o.points_cost, 'PLACE_REWARD', o.title || ' at ' || p.name, 'rewards') returning id into v_hist;
    loop
      select string_agg(substr(v_chars, 1 + (get_byte(b, i) % length(v_chars)), 1), '') into v_code
        from (select uuid_send(gen_random_uuid()) b) x, generate_series(0, 5) i;
      exit when not exists (select 1 from place_redemptions where place_id = p.id and code = v_code and status = 'issued');
    end loop;
    insert into place_redemptions (offer_id, place_id, user_id, code, title, photo, value_cents, points_cost, history_id, expires_at)
    values (o.id, p.id, v_uid, v_code, o.title, o.photo, o.value_cents, o.points_cost, v_hist, now() + make_interval(mins => s.code_minutes))
    returning * into r;
  end if;
  return jsonb_build_object('id', r.id, 'code', r.code, 'expires_at', r.expires_at, 'points_cost', r.points_cost,
    'offer_id', r.offer_id, 'title', r.title, 'photo', r.photo, 'balance', (select balance from user_points where user_id = v_uid));
end $$;

create or replace function public.cancel_place_code(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from place_redemptions where id = p_id and user_id = auth.uid() and status = 'issued') then
    raise exception 'This code is no longer open.';
  end if;
  perform public.return_place_code(p_id);
end $$;

-- The key is the permission, so the counter needs no account.
create or replace function public.confirm_place_code(p_key uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_place text; r place_redemptions%rowtype; v_terms text;
begin
  select place_id into v_place from place_counter_keys where key = p_key;
  if v_place is null then return jsonb_build_object('result', 'bad_link'); end if;
  select * into r from place_redemptions
    where place_id = v_place and code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
    order by created_at desc limit 1 for update;
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  if r.status = 'used' then return jsonb_build_object('result', 'already_used', 'used_at', r.used_at, 'title', r.title); end if;
  if r.status = 'returned' or r.expires_at <= now() then
    perform public.return_place_code(r.id);
    return jsonb_build_object('result', 'expired', 'title', r.title);
  end if;
  update place_redemptions set status = 'used', used_at = now() where id = r.id;
  select terms into v_terms from place_offers where id = r.offer_id;
  return jsonb_build_object('result', 'ok', 'title', r.title, 'photo', r.photo, 'value_cents', r.value_cents, 'terms', v_terms);
end $$;

create or replace function public.counter_place_name(p_key uuid)
returns text language sql stable security definer set search_path = public as $$
  select l.name from place_counter_keys k join directory_listings l on l.id = k.place_id where k.key = p_key;
$$;

create or replace function public.place_counter_key(p_place text, p_reset boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not public.manages_place(p_place) then raise exception 'You do not manage this page.'; end if;
  if p_reset then update place_counter_keys set key = gen_random_uuid(), created_at = now() where place_id = p_place; end if;
  select key into v from place_counter_keys where place_id = p_place;
  return v;
end $$;

-- ── What works: one row per claimed business ─────────────────────────
-- Staff see every claimed page, an owner sees their own.
create or replace function public.place_reward_stats()
returns table (place_id text, name text, slug text, category text, claimed_at timestamptz, live_rewards int,
  used_month int, value_month_cents bigint, used_total int, customers int, returning_customers int, not_used int)
language sql stable security definer set search_path = public as $$
  with mine as (
    select * from directory_listings l where l.owner_id is not null and l.claimed_at is not null
      and (public.is_staff() or l.owner_id = auth.uid())
  ), per_customer as (
    select r.place_id, r.user_id, count(*) n from place_redemptions r where r.status = 'used' group by 1, 2
  )
  select l.id, l.name, l.slug, l.category, l.claimed_at,
    (select count(*) from place_offers o where o.place_id = l.id and o.status = 'active')::int,
    m.n::int, m.v, t.used::int,
    (select count(*) from per_customer c where c.place_id = l.id)::int,
    (select count(*) from per_customer c where c.place_id = l.id and c.n > 1)::int,
    t.returned::int
  from mine l
  cross join lateral (select count(*) n, coalesce(sum(r.value_cents), 0)::bigint v from place_redemptions r
    where r.place_id = l.id and r.status = 'used'
      and r.used_at >= date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York') m
  cross join lateral (select count(*) filter (where r.status = 'used') used, count(*) filter (where r.status = 'returned') returned
    from place_redemptions r where r.place_id = l.id) t
  order by t.used desc, l.name;
$$;

-- ── Points that can now buy things ───────────────────────────────────
create or replace function public.award_points(p_amount int, p_reason text, p_description text default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := (select auth.uid()); v_rule public.points_rules%rowtype;
  v_award int; v_last timestamptz; v_balance int; v_today bigint;
  v_day_cap constant int := 1000;
begin
  if v_uid is null then raise exception 'You must be signed in to earn points.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('award_points:' || v_uid::text, 0));
  select balance into v_balance from public.user_points where user_id = v_uid;
  v_balance := coalesce(v_balance, 0);
  if p_amount is null or p_amount <= 0 or p_reason is null or btrim(p_reason) = '' then return v_balance; end if;

  select * into v_rule from public.points_rules
   where is_active and trigger_type = p_reason order by points_amount desc limit 1;
  if v_rule.id is not null then
    v_award := v_rule.points_amount;                 -- rule is authoritative
    if coalesce(v_rule.cooldown_minutes, 0) > 0 then
      select max(created_at) into v_last from public.points_history where user_id = v_uid and reason = p_reason;
      if v_last is not null and v_last > now() - make_interval(mins => v_rule.cooldown_minutes) then
        return v_balance;                            -- cooling down: no-op
      end if;
    end if;
  else
    v_award := least(p_amount, 500);                 -- no rule: client amount, clamped
  end if;

  select coalesce(sum(amount), 0) into v_today from public.points_history
   where user_id = v_uid and amount > 0
     and created_at >= date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
  v_award := least(v_award, v_day_cap - v_today)::int;
  if v_award <= 0 then return v_balance; end if;     -- day cap reached: no-op

  insert into public.points_history (user_id, amount, reason, description)
  values (v_uid, v_award, p_reason, p_description);
  select balance into v_balance from public.user_points where user_id = v_uid;
  return coalesce(v_balance, v_award);
end $$;

create or replace function public.redeem_reward(p_reward_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.reward_catalog%rowtype; v_balance int; v_limited boolean;
begin
  if uid is null then raise exception 'You must be signed in to redeem rewards.'; end if;
  select * into r from public.reward_catalog where id = p_reward_id for update;
  if not found or coalesce(r.is_active, false) = false then raise exception 'This reward is no longer available.'; end if;
  v_limited := r.stock_count is not null and r.stock_count >= 0;   -- NULL and -1 mean unlimited
  if v_limited and r.stock_count = 0 then raise exception 'This reward is out of stock.'; end if;
  select balance into v_balance from public.user_points where user_id = uid for update;
  if coalesce(v_balance, 0) < r.points_cost then raise exception 'Not enough points to redeem this reward.'; end if;
  if v_limited then
    update public.reward_catalog set stock_count = stock_count - 1, updated_at = now() where id = p_reward_id;
  end if;
  insert into public.points_history (user_id, amount, reason, description, program)
  values (uid, -r.points_cost, 'redemption', r.name, 'rewards');
  return jsonb_build_object('ok', true, 'reward_id', r.id, 'name', r.name, 'points_cost', r.points_cost,
    'stock_left', case when v_limited then r.stock_count - 1 end);
end $$;

-- ── Photos ───────────────────────────────────────────────────────────
-- Owners add files under their own page's folder. Nobody replaces a file, so
-- the photo staff approved is the photo listeners see.
do $$ begin
  if to_regclass('storage.objects') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('place-photos', 'place-photos', true, 5242880, array['image/jpeg'])
  on conflict (id) do nothing;
  drop policy if exists "place photos: owners add" on storage.objects;
  create policy "place photos: owners add" on storage.objects for insert to authenticated
    with check (bucket_id = 'place-photos' and public.manages_place((storage.foldername(name))[1]));
  drop policy if exists "place photos: staff remove" on storage.objects;
  create policy "place photos: staff remove" on storage.objects for delete to authenticated
    using (bucket_id = 'place-photos' and (select public.is_staff()));
end $$;

-- ── Who may call what ────────────────────────────────────────────────
revoke all on function
  public.directory_listings_guard(), public.manages_place(text), public.place_points_cost(int),
  public.return_place_code(uuid), public.expire_place_codes(),
  public.submit_place_claim(text, text, text, text, text, text), public.review_place_claim(uuid, boolean, text),
  public.release_place(text), public.review_new_place(text, boolean, text), public.save_place_offer(uuid, text, text, text, int, int, int, text),
  public.set_place_offer_status(uuid, text, text), public.set_place_reward_settings(boolean, int, int, text[]),
  public.redeem_place_offer(uuid), public.cancel_place_code(uuid), public.confirm_place_code(uuid, text),
  public.counter_place_name(uuid), public.place_counter_key(text, boolean), public.place_reward_stats()
  from public, anon, authenticated;
grant execute on function
  public.manages_place(text),
  public.submit_place_claim(text, text, text, text, text, text), public.review_place_claim(uuid, boolean, text),
  public.release_place(text), public.review_new_place(text, boolean, text), public.save_place_offer(uuid, text, text, text, int, int, int, text),
  public.set_place_offer_status(uuid, text, text), public.set_place_reward_settings(boolean, int, int, text[]),
  public.redeem_place_offer(uuid), public.cancel_place_code(uuid),
  public.place_counter_key(text, boolean), public.place_reward_stats()
  to authenticated;
grant execute on function public.confirm_place_code(uuid, text), public.counter_place_name(uuid) to anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('expire-place-codes', '*/5 * * * *', 'select public.expire_place_codes()');
  end if;
end $$;
