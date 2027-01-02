-- =====================================================================
-- 126_agency_portal
-- Ad agencies place orders for their own clients and follow every spot from
-- ordered, to booked on the log, to aired. Builds on 122 (advertiser portal).
--
--   1. tables          agencies, their logins, their clients, orders, lines,
--                      one row per spot, and commercials
--   2. who sees what   an agency sees its own orders only. It never reads
--                      crm_clients, invoices, or a client's direct business
--   3. invites         one-time links, stored hashed. Nothing is emailed
--   4. ordering        every order is checked by the database, not the browser
--   5. staff           decide, cancel, mark paid
--   6. station         the station PC collects accepted orders with its own key
--                      and reports what it booked. Nothing here writes to a log
--
-- An order that passes every check is accepted without a person ONLY when that
-- agency's auto_accept is on. It is off for every new agency.
--
-- No agency or client data is in this file: this repository is public.
-- Proof: supabase/tests/agency_portal.test.mjs
-- =====================================================================

-- 1 ------------------------------------------------------------------ --
create table if not exists public.agency_settings (
  org_id        text primary key references public.organizations(id) on delete cascade,
  cutoff_time   time not null default '15:00',   -- station time; later counts as the next day
  lead_days     int not null default 2 check (lead_days between 1 and 30),
  avails_max_age interval not null default '26 hours',
  max_per_hour  int not null default 2 check (max_per_hour between 1 and 10),
  -- Weekday hours kept short on purpose: never sold without the station's word.
  ask_from      int not null default 6,
  ask_to        int not null default 14,
  -- After this time tomorrow's log can no longer take new spots.
  station_cutoff time not null default '19:30'
);
insert into public.agency_settings (org_id) select 'org_carson'
  where exists (select 1 from public.organizations where id = 'org_carson') on conflict do nothing;

-- The 2024-2025 rate card, as published on the site (apps/web/src/data/rate-card.ts).
create table if not exists public.agency_rates (
  id         text primary key,
  label      text not null,
  days       int[] not null check (days <@ array[1,2,3,4,5,6,7] and cardinality(days) > 0), -- 1 = Monday
  from_hour  int not null check (from_hour between 0 and 23),
  to_hour    int not null check (to_hour between 1 and 24),
  rate       numeric(10,2) not null check (rate >= 0),
  sort       int not null default 0,
  is_active  boolean not null default true,
  org_id     text not null default 'org_carson' references public.organizations(id) on delete restrict,
  check (to_hour > from_hour)
);
insert into public.agency_rates (id, label, days, from_hour, to_hour, rate, sort) values
  ('ros',           'Any time, station places',  '{1,2,3,4,5,6,7}', 6, 24, 25, 1),
  ('wd_morning',    'Weekday morning drive',     '{1,2,3,4,5}',  6, 10, 60, 2),
  ('wd_midday',     'Weekday midday',            '{1,2,3,4,5}', 10, 15, 50, 3),
  ('wd_afternoon',  'Weekday afternoon drive',   '{1,2,3,4,5}', 15, 19, 40, 4),
  ('wd_evening',    'Weekday evening',           '{1,2,3,4,5}', 19, 24, 30, 5),
  ('wd_overnight',  'Weekday overnight',         '{1,2,3,4,5}',  0,  6, 15, 6),
  ('sat_morning',   'Saturday morning',          '{6}',  6, 10, 30, 7),
  ('sat_midday',    'Saturday midday',           '{6}', 10, 14, 25, 8),
  ('sat_afternoon', 'Saturday afternoon',        '{6}', 14, 19, 25, 9),
  ('sat_evening',   'Saturday evening',          '{6}', 19, 24, 25, 10),
  ('sat_overnight', 'Saturday overnight',        '{6}',  0,  6, 15, 11),
  ('sun_gospel',    'Sunday gospel',             '{7}',  6, 15, 30, 12),
  ('sun_afternoon', 'Sunday afternoon',          '{7}', 15, 19, 25, 13),
  ('sun_evening',   'Sunday evening',            '{7}', 19, 24, 25, 14),
  ('sun_overnight', 'Sunday overnight',          '{7}',  0,  6, 15, 15)
on conflict (id) do nothing;

create table if not exists public.agencies (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(trim(name)) between 1 and 160),
  contact_name   text, contact_email text, contact_phone text,
  status         text not null default 'active' check (status in ('active','paused')),
  commission_pct numeric(5,2) not null default 15 check (commission_pct between 0 and 50),
  auto_accept    boolean not null default false,
  credit_limit   numeric(12,2) check (credit_limit >= 0),   -- null = no credit agreed yet
  notes          text,                                      -- staff only
  created_by     uuid default auth.uid() references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  org_id         text not null default 'org_carson' references public.organizations(id) on delete restrict
);

create table if not exists public.agency_members (
  agency_id uuid not null references public.agencies(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  email     text,
  joined_at timestamptz not null default now(),
  org_id    text not null default 'org_carson' references public.organizations(id) on delete restrict,
  primary key (agency_id, user_id)
);
create index if not exists idx_agency_members_user on public.agency_members(user_id);

create table if not exists public.agency_clients (
  agency_id   uuid not null references public.agencies(id) on delete cascade,
  client_id   uuid not null references public.crm_clients(id) on delete cascade,
  agreed_rate numeric(10,2) check (agreed_rate >= 0),  -- a negotiated price per spot, if there is one
  created_at  timestamptz not null default now(),
  org_id      text not null default 'org_carson' references public.organizations(id) on delete restrict,
  primary key (agency_id, client_id)
);
create index if not exists idx_agency_clients_client on public.agency_clients(client_id);

create table if not exists public.agency_invites (
  id         uuid primary key default gen_random_uuid(),
  agency_id  uuid not null references public.agencies(id) on delete cascade,
  code_hash  text not null unique,
  for_whom   text check (length(for_whom) <= 160),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_at    timestamptz,
  used_by    uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  org_id     text not null default 'org_carson' references public.organizations(id) on delete restrict
);
create index if not exists idx_agency_invites_agency on public.agency_invites(agency_id);

create table if not exists public.agency_orders (
  id             uuid primary key default gen_random_uuid(),
  order_no       bigint generated always as identity (start with 1001) unique,
  agency_id      uuid not null references public.agencies(id) on delete restrict,
  client_id      uuid not null references public.crm_clients(id) on delete restrict,
  title          text not null check (length(trim(title)) between 1 and 160),
  estimate_no    text check (length(estimate_no) <= 60),
  starts_on      date not null,
  ends_on        date not null,
  instructions   text check (length(instructions) <= 4000),
  is_political   boolean not null default false,
  station_makes_spot boolean not null default false,
  status         text not null default 'review' check (status in ('review','accepted','declined','cancelled')),
  checks         jsonb not null default '[]',
  spots          int not null default 0,
  gross          numeric(12,2) not null default 0,
  commission_pct numeric(5,2) not null default 0,
  net            numeric(12,2) not null default 0,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  decided_at     timestamptz,
  decided_by     uuid references auth.users(id) on delete set null,
  decided_auto   boolean not null default false,
  station_note   text check (length(station_note) <= 4000),   -- the agency sees this
  cancel_requested_at timestamptz,
  cancel_reason  text check (length(cancel_reason) <= 1000),
  paid_at        timestamptz,
  org_id         text not null default 'org_carson' references public.organizations(id) on delete restrict,
  check (ends_on >= starts_on)
);
create index if not exists idx_agency_orders_agency on public.agency_orders(agency_id, created_at desc);
create index if not exists idx_agency_orders_client on public.agency_orders(client_id);
create index if not exists idx_agency_orders_status on public.agency_orders(status);

create table if not exists public.agency_order_lines (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.agency_orders(id) on delete cascade,
  rate_id     text not null references public.agency_rates(id) on delete restrict,
  label       text not null,
  from_hour   int not null,
  to_hour     int not null,
  spot_length int not null check (spot_length in (15, 30, 60)),
  per_day     int[] not null check (cardinality(per_day) = 7),  -- Monday first
  rate        numeric(10,2) not null check (rate >= 0),
  card_rate   numeric(10,2) not null,
  org_id      text not null default 'org_carson' references public.organizations(id) on delete restrict
);
create index if not exists idx_agency_order_lines_order on public.agency_order_lines(order_id);
create index if not exists idx_agency_order_lines_rate on public.agency_order_lines(rate_id);

-- One row per spot: what was ordered, and what the station did with it.
create table if not exists public.agency_order_spots (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.agency_orders(id) on delete cascade,
  line_id     uuid not null references public.agency_order_lines(id) on delete cascade,
  air_date    date not null,
  from_hour   int not null,
  to_hour     int not null,
  spot_length int not null,
  -- removing = booked, then cancelled: the station still has to take it out
  state       text not null default 'ordered' check (state in ('ordered','booked','no_room','removing','cancelled')),
  booked_time time,
  cart        int check (cart between 1 and 1999),
  org_id      text not null default 'org_carson' references public.organizations(id) on delete restrict,
  check (state <> 'booked' or (booked_time is not null and cart is not null))
);
create index if not exists idx_agency_order_spots_order on public.agency_order_spots(order_id, air_date);
create index if not exists idx_agency_order_spots_line on public.agency_order_spots(line_id);
create index if not exists idx_agency_order_spots_cart on public.agency_order_spots(cart, air_date) where cart is not null;
create index if not exists idx_agency_order_spots_date on public.agency_order_spots(org_id, air_date);

create table if not exists public.agency_order_files (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.agency_orders(id) on delete cascade,
  kind         text not null check (kind in ('audio','script')),
  name         text not null check (length(name) between 1 and 200),
  storage_path text not null,
  spot_length  int check (spot_length in (15, 30, 60)),
  isci         text check (length(isci) <= 40),
  cart         int check (cart between 1 and 1999),   -- given by the station once the audio is loaded
  is_active    boolean not null default true,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  org_id       text not null default 'org_carson' references public.organizations(id) on delete restrict,
  check (kind <> 'audio' or spot_length is not null)
);
create index if not exists idx_agency_order_files_order on public.agency_order_files(order_id);

-- How many commercial positions are still open, hour by hour, as the station
-- reports it. A spot takes one position whatever its length.
create table if not exists public.station_avails (
  station_id   text not null references public.stations(id) on delete cascade,
  air_date     date not null,
  hour         int not null check (hour between 0 and 23),
  open_spots   int not null check (open_spots between 0 and 100),
  received_at  timestamptz not null default now(),
  org_id       text not null references public.organizations(id) on delete restrict,
  primary key (station_id, air_date, hour)
);
create index if not exists idx_station_avails_org on public.station_avails(org_id, air_date);

-- 2 ------------------------------------------------------------------ --
create or replace function public.agency_ids()
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select m.agency_id from public.agency_members m where m.user_id = auth.uid();
$$;
revoke all on function public.agency_ids() from public, anon;
grant execute on function public.agency_ids() to authenticated;

do $$ declare t text; begin
  foreach t in array array['agency_settings','agency_rates','agencies','agency_members','agency_clients',
      'agency_invites','agency_orders','agency_order_lines','agency_order_spots','agency_order_files','station_avails'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('create policy tenant_isolation on public.%I as restrictive for all using (public.can_access_org(org_id)) with check (public.can_access_org(org_id))', t);
  end loop;
end $$;

-- Staff set up agencies directly; orders change only through the functions below.
grant select, insert, update, delete on public.agencies, public.agency_clients to authenticated;
grant select, delete on public.agency_members to authenticated;
grant select, update on public.agency_settings, public.agency_rates to authenticated;
grant select on public.agency_orders, public.agency_order_lines, public.agency_order_spots,
  public.agency_order_files, public.station_avails to authenticated;
-- agency_invites: no grant and no policy. Only the functions touch it.

do $$ declare t text; begin
  foreach t in array array['agency_settings','agency_rates','agencies','agency_members','agency_clients',
      'agency_orders','agency_order_lines','agency_order_spots','agency_order_files','station_avails'] loop
    execute format('create policy %I on public.%I for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t || '_staff', t);
  end loop;
end $$;

create policy agency_rates_agency_read on public.agency_rates for select to authenticated
  using (is_active and exists (select 1 from public.agency_ids()));
create policy agency_orders_agency_read on public.agency_orders for select to authenticated
  using (agency_id in (select public.agency_ids()));
create policy agency_order_lines_agency_read on public.agency_order_lines for select to authenticated
  using (exists (select 1 from public.agency_orders o where o.id = order_id and o.agency_id in (select public.agency_ids())));
create policy agency_order_files_agency_read on public.agency_order_files for select to authenticated
  using (exists (select 1 from public.agency_orders o where o.id = order_id and o.agency_id in (select public.agency_ids())));
-- agency_order_spots: agencies read these through agency_order_schedule().

-- The first day an order may start.
create or replace function public.agency_first_date(p_org text)
returns date language sql stable security definer set search_path to 'public' as $$
  select (now() at time zone 'America/New_York')::date + s.lead_days
       + case when (now() at time zone 'America/New_York')::time >= s.cutoff_time then 1 else 0 end
  from public.agency_settings s where s.org_id = p_org;
$$;
revoke all on function public.agency_first_date(text) from public, anon;
grant execute on function public.agency_first_date(text) to authenticated;

-- What a signed-in buyer may know about their agency. Notes, credit limit and
-- the automatic setting stay with the station.
create or replace function public.agency_my()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'name', a.name, 'status', a.status, 'commission_pct', a.commission_pct,
    'first_date', public.agency_first_date(a.org_id),
    'clients', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'agreed_rate', ac.agreed_rate) order by c.name), '[]')
                from public.agency_clients ac join public.crm_clients c on c.id = ac.client_id
                where ac.agency_id = a.id and c.status <> 'archived'),
    -- names for past orders too, after a client moves away
    'client_names', (select coalesce(jsonb_object_agg(c.id, c.name), '{}') from public.crm_clients c
                     where c.id in (select o.client_id from public.agency_orders o where o.agency_id = a.id
                                    union select ac.client_id from public.agency_clients ac where ac.agency_id = a.id))
  ) order by a.name), '[]')
  from public.agencies a where a.id in (select public.agency_ids());
$$;
revoke all on function public.agency_my() from public, anon;
grant execute on function public.agency_my() to authenticated;

-- Commercials: crm-assets/agency/<agency id>/<file>
create policy "Agency reads own folder" on storage.objects for select to authenticated
  using (bucket_id = 'crm-assets' and (storage.foldername(objects.name))[1] = 'agency'
         and (storage.foldername(objects.name))[2] in (select public.agency_ids()::text));
create policy "Agency uploads own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'crm-assets' and (storage.foldername(objects.name))[1] = 'agency'
              and (storage.foldername(objects.name))[2] in (select public.agency_ids()::text));

-- 3 ------------------------------------------------------------------ --
-- Each buyer at an agency gets a link of their own. The code is returned once.
create or replace function public.agency_create_invite(p_agency uuid, p_for text default null)
returns text language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v_code text; v_org text;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select org_id into v_org from public.agencies where id = p_agency and public.can_access_org(org_id);
  if v_org is null then raise exception 'agency not found' using errcode = 'P0002'; end if;
  v_code := encode(gen_random_bytes(16), 'hex');
  insert into public.agency_invites (agency_id, code_hash, for_whom, created_by, org_id)
    values (p_agency, encode(digest(v_code, 'sha256'), 'hex'), nullif(trim(p_for), ''), auth.uid(), v_org);
  return v_code;
end $$;

create or replace function public.agency_accept_invite(p_code text)
returns text language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v_inv public.agency_invites; v_name text;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v_inv from public.agency_invites
    where code_hash = encode(digest(lower(trim(coalesce(p_code, ''))), 'sha256'), 'hex') for update;
  if v_inv.id is null or v_inv.used_at is not null or v_inv.revoked_at is not null or v_inv.expires_at < now() then
    raise exception 'This invite is not valid any more. Ask the station for a new one.' using errcode = 'P0001';
  end if;
  insert into public.agency_members (agency_id, user_id, email, org_id)
    values (v_inv.agency_id, auth.uid(), (select u.email from auth.users u where u.id = auth.uid()), v_inv.org_id)
    on conflict do nothing;
  update public.agency_invites set used_at = now(), used_by = auth.uid() where id = v_inv.id;
  select name into v_name from public.agencies where id = v_inv.agency_id;
  return v_name;
end $$;

create or replace function public.agency_open_invites(p_agency uuid)
returns table (id uuid, for_whom text, expires_at timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select i.id, i.for_whom, i.expires_at from public.agency_invites i
  where i.agency_id = p_agency and public.is_staff() and public.can_access_org(i.org_id)
    and i.used_at is null and i.revoked_at is null and i.expires_at > now()
  order by i.created_at;
$$;

create or replace function public.agency_revoke_invite(p_invite uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  update public.agency_invites set revoked_at = now()
    where id = p_invite and used_at is null and public.can_access_org(org_id);
end $$;

-- 4 ------------------------------------------------------------------ --
-- One check = {key, ok, text}. ok is null when the database cannot tell.
-- Anything but true sends the order to a person.
create or replace function public.agency_order_checks(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  o public.agency_orders; a public.agencies; s public.agency_settings;
  r jsonb := '[]'; v_agreed numeric; v_low int; v_owed numeric; v_missing int; v_full date; v_busy int; v_ask int;
begin
  select * into o from public.agency_orders where id = p_order;
  select * into a from public.agencies where id = o.agency_id;
  select * into s from public.agency_settings where org_id = o.org_id;

  r := r || jsonb_build_object('key', 'dates', 'ok', o.starts_on >= public.agency_first_date(o.org_id),
    'text', case when o.starts_on >= public.agency_first_date(o.org_id) then 'There is time to get this on the air'
                 else 'The first day is too close for this order' end);

  select agreed_rate into v_agreed from public.agency_clients where agency_id = o.agency_id and client_id = o.client_id;
  select count(*) into v_low from public.agency_order_lines l
    where l.order_id = o.id and l.rate < coalesce(least(v_agreed, l.card_rate), l.card_rate);
  r := r || jsonb_build_object('key', 'rates', 'ok', v_low = 0,
    'text', case when v_low = 0 then 'Prices match the rate card or your agreed price' else 'Some prices are below the rate card' end);

  select count(*) into v_busy from public.agency_order_lines l
    where l.order_id = o.id and (select max(x) from unnest(l.per_day) x) > s.max_per_hour * (l.to_hour - l.from_hour);
  r := r || jsonb_build_object('key', 'spacing', 'ok', v_busy = 0,
    'text', case when v_busy = 0 then 'The spots can be spread out' else 'Too many spots in one time window to spread out' end);

  select count(*) into v_ask from public.agency_order_spots sp
    where sp.order_id = o.id and extract(isodow from sp.air_date) < 6 and sp.from_hour >= s.ask_from and sp.to_hour <= s.ask_to;
  r := r || jsonb_build_object('key', 'hours', 'ok', case when v_ask = 0 then true end,
    'text', case when v_ask > 0 then 'Weekday mornings carry network shows with few breaks. The station will tell you what fits.'
                 when exists (select 1 from public.agency_order_spots sp where sp.order_id = o.id and extract(isodow from sp.air_date) < 6
                                and sp.from_hour < s.ask_to and sp.to_hour > s.ask_from)
                   then 'On weekdays, expect these spots after ' || to_char(make_time(s.ask_to, 0, 0), 'FMHH12 AM')
                 else 'These hours are open to order' end);

  -- Open time. For every stretch of hours, the spots that must run inside it
  -- have to fit what is open there, together with accepted orders the station
  -- has not booked yet (booked ones are already out of the open time).
  select count(*) into v_missing
    from (select distinct sp.air_date, h from public.agency_order_spots sp, generate_series(sp.from_hour, sp.to_hour - 1) h
          where sp.order_id = o.id) need
    where not exists (select 1 from public.station_avails v where v.org_id = o.org_id and v.air_date = need.air_date
                        and v.hour = need.h and v.received_at > now() - s.avails_max_age);
  if v_missing = 0 then
    with w as (
      select sp.air_date, sp.from_hour f, sp.to_hour t, count(*) n, bool_or(sp.order_id = o.id) mine
      from public.agency_order_spots sp join public.agency_orders x on x.id = sp.order_id
      where sp.org_id = o.org_id and sp.state = 'ordered' and (x.id = o.id or x.status = 'accepted')
        and not (extract(isodow from sp.air_date) < 6 and sp.from_hour >= s.ask_from and sp.to_hour <= s.ask_to)
        and sp.air_date in (select y.air_date from public.agency_order_spots y where y.order_id = o.id)
      group by 1, 2, 3
    ), stretch as (
      select distinct a1.air_date, a1.f, b1.t from w a1 join w b1 on b1.air_date = a1.air_date and b1.t > a1.f
    ), need as (
      select h.air_date, h.f, h.t, sum(w.n) spots from stretch h
        join w on w.air_date = h.air_date and w.f >= h.f and w.t <= h.t
        group by 1, 2, 3 having bool_or(w.mine)
    )
    select min(n.air_date) into v_full from need n
      where n.spots > (select coalesce(sum(v.open_spots), 0) from public.station_avails v
                     where v.org_id = o.org_id and v.air_date = n.air_date and v.hour >= n.f and v.hour < n.t
                       and not (extract(isodow from v.air_date) < 6 and v.hour >= s.ask_from and v.hour < s.ask_to));
  end if;
  r := r || jsonb_build_object('key', 'room', 'ok', case when v_missing > 0 then null else v_full is null end,
    'text', case when v_missing > 0 then 'The station still has to confirm open time'
                 when v_full is null then 'There is open time for every spot'
                 else 'Not enough open time on ' || to_char(v_full, 'FMMon FMDD') end);

  select coalesce(sum(net), 0) into v_owed from public.agency_orders
    where agency_id = o.agency_id and status = 'accepted' and paid_at is null and id <> o.id;
  r := r || jsonb_build_object('key', 'credit', 'ok',
      case when a.credit_limit is null then null else v_owed + o.net <= a.credit_limit end,
    'text', case when a.credit_limit is null then 'The station has not set up billing terms yet'
                 when v_owed + o.net <= a.credit_limit then 'Within your billing terms'
                 else 'Over your billing terms with the station' end);

  r := r || jsonb_build_object('key', 'political', 'ok', not o.is_political,
    'text', case when o.is_political then 'Political ads need station paperwork first' else 'Not a political ad' end);
  return r;
end $$;
revoke all on function public.agency_order_checks(uuid) from public, anon, authenticated;

-- Ties a cart to the client for the order's dates (122: one owner per cart per
-- day), so airings are never credited to the wrong advertiser.
create or replace function public.agency_claim_cart(p_order uuid, p_cart int)
returns void language plpgsql security definer set search_path to 'public' as $$
declare o public.agency_orders; v_row uuid;
begin
  select * into o from public.agency_orders where id = p_order;
  select id into v_row from public.crm_client_carts k where k.org_id = o.org_id and k.client_id = o.client_id and k.cart = p_cart
    and daterange(k.starts_on, k.ends_on, '[]') && daterange(o.starts_on, o.ends_on, '[]') order by k.starts_on limit 1;
  if v_row is null then
    insert into public.crm_client_carts (client_id, cart, label, starts_on, ends_on, org_id)
      values (o.client_id, p_cart, left(o.title, 120), o.starts_on, o.ends_on, o.org_id);
  else
    update public.crm_client_carts set starts_on = least(starts_on, o.starts_on),
      ends_on = case when ends_on is null then null else greatest(ends_on, o.ends_on) end where id = v_row;
  end if;
end $$;

-- A reused commercial brings its cart along, unless the cart now belongs to someone else.
create or replace function public.agency_claim_carts(p_order uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare f record;
begin
  for f in select id, cart from public.agency_order_files where order_id = p_order and cart is not null and is_active loop
    begin perform public.agency_claim_cart(p_order, f.cart);
    exception when exclusion_violation then update public.agency_order_files set cart = null where id = f.id; end;
  end loop;
end $$;
revoke all on function public.agency_claim_cart(uuid, int), public.agency_claim_carts(uuid) from public, anon, authenticated;

-- p = {client_id, title, estimate_no, starts_on, ends_on, instructions, is_political,
--      station_makes_spot, reuse_from (an earlier order's id: same client, same commercial), lines:[{rate_id, spot_length, per_day:[7], rate}]}
-- p_preview runs the same checks and saves nothing.
create or replace function public.agency_submit_order(p_agency uuid, p jsonb, p_preview boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  a public.agencies; v_id uuid; v_no bigint; l jsonb; v_rate public.agency_rates; v_line uuid; v_days int[];
  v_start date; v_end date; v_checks jsonb; v_status text := 'review'; v_spots int; v_gross numeric; v_net numeric; v_out jsonb;
begin
  if not (p_agency in (select public.agency_ids())) then raise exception 'not your agency' using errcode = '42501'; end if;
  select * into a from public.agencies where id = p_agency;
  if a.status <> 'active' then raise exception 'Ordering is paused for this agency. Please call the station.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.agency_clients ac join public.crm_clients c on c.id = ac.client_id
                 where ac.agency_id = p_agency and ac.client_id = (p->>'client_id')::uuid and c.status <> 'archived') then
    raise exception 'That client is not on your account.' using errcode = '42501';
  end if;
  v_start := (p->>'starts_on')::date; v_end := (p->>'ends_on')::date;
  if v_start is null or v_end is null or v_end < v_start then raise exception 'Check the start and end dates.' using errcode = '22023'; end if;
  if v_end - v_start > 366 then raise exception 'An order can run for up to one year.' using errcode = '22023'; end if;
  if v_start <= (now() at time zone 'America/New_York')::date then raise exception 'The first day has to be in the future.' using errcode = '22023'; end if;
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') not between 1 and 30 then
    raise exception 'Add between 1 and 30 lines.' using errcode = '22023'; end if;

  -- One order at a time, so two orders cannot both take the last open time or credit.
  perform pg_advisory_xact_lock(hashtext('agency_orders:' || a.org_id));

  begin
    insert into public.agency_orders (agency_id, client_id, title, estimate_no, starts_on, ends_on, instructions,
        is_political, station_makes_spot, commission_pct, created_by, org_id)
      values (p_agency, (p->>'client_id')::uuid, trim(p->>'title'), nullif(trim(p->>'estimate_no'), ''), v_start, v_end,
        nullif(trim(p->>'instructions'), ''), coalesce((p->>'is_political')::boolean, false),
        coalesce((p->>'station_makes_spot')::boolean, false), a.commission_pct, auth.uid(), a.org_id)
      returning id, order_no into v_id, v_no;

    for l in select * from jsonb_array_elements(p->'lines') loop
      select * into v_rate from public.agency_rates where id = l->>'rate_id' and is_active and org_id = a.org_id;
      if v_rate.id is null then raise exception 'Choose a time for every line.' using errcode = '22023'; end if;
      select array_agg(x::int order by n) into v_days from jsonb_array_elements_text(l->'per_day') with ordinality t(x, n);
      if v_days is null or cardinality(v_days) <> 7 or exists (select 1 from unnest(v_days) x where x is null or x not between 0 and 48) then
        raise exception 'Check the number of spots on each day.' using errcode = '22023'; end if;
      if exists (select 1 from generate_series(1, 7) d where v_days[d] > 0 and not d = any (v_rate.days)) then
        raise exception '% does not run on every day you picked.', v_rate.label using errcode = '22023'; end if;
      insert into public.agency_order_lines (order_id, rate_id, label, from_hour, to_hour, spot_length, per_day, rate, card_rate, org_id)
        values (v_id, v_rate.id, v_rate.label, v_rate.from_hour, v_rate.to_hour, (l->>'spot_length')::int, v_days,
          coalesce((l->>'rate')::numeric, v_rate.rate), v_rate.rate, a.org_id)
        returning id into v_line;
      insert into public.agency_order_spots (order_id, line_id, air_date, from_hour, to_hour, spot_length, org_id)
        select v_id, v_line, d::date, v_rate.from_hour, v_rate.to_hour, (l->>'spot_length')::int, a.org_id
        from generate_series(v_start::timestamp, v_end::timestamp, interval '1 day') d,
             generate_series(1, v_days[extract(isodow from d)::int]);
    end loop;

    select count(*), coalesce(sum(ln.rate), 0) into v_spots, v_gross
      from public.agency_order_spots sp join public.agency_order_lines ln on ln.id = sp.line_id where sp.order_id = v_id;
    if v_spots = 0 then raise exception 'No spots fall inside those dates.' using errcode = '22023'; end if;
    if v_spots > 5000 then raise exception 'That is more than 5,000 spots. Please split the order.' using errcode = '22023'; end if;
    v_net := round(v_gross * (1 - a.commission_pct / 100), 2);
    update public.agency_orders set spots = v_spots, gross = v_gross, net = v_net where id = v_id;

    insert into public.agency_order_files (order_id, kind, name, storage_path, spot_length, isci, cart, created_by, org_id)
      select v_id, 'audio', f.name, f.storage_path, f.spot_length, f.isci, f.cart, auth.uid(), f.org_id
      from public.agency_order_files f join public.agency_orders old on old.id = f.order_id
      where old.id = (p->>'reuse_from')::uuid and old.agency_id = p_agency and old.client_id = (p->>'client_id')::uuid
        and f.kind = 'audio' and f.is_active
        and f.spot_length in (select ln.spot_length from public.agency_order_lines ln where ln.order_id = v_id);

    v_checks := public.agency_order_checks(v_id);
    if a.auto_accept and not exists (select 1 from jsonb_array_elements(v_checks) c where (c->>'ok') is distinct from 'true') then
      v_status := 'accepted';
    end if;
    if v_status = 'accepted' then perform public.agency_claim_carts(v_id); end if;
    update public.agency_orders set checks = v_checks, status = v_status,
      decided_auto = (v_status = 'accepted'), decided_at = case when v_status = 'accepted' then now() end where id = v_id;
    v_out := jsonb_build_object('id', v_id, 'order_no', v_no, 'status', v_status, 'checks', v_checks,
      'spots', v_spots, 'gross', v_gross, 'net', v_net);
    if p_preview then raise exception using errcode = 'PV001', message = 'preview', detail = v_out::text; end if;
  exception when sqlstate 'PV001' then  -- everything above is undone
    get stacked diagnostics v_out = pg_exception_detail;
    v_out := v_out - 'id' - 'order_no';
  end;
  return v_out;
end $$;

-- Records a file the agency has already put in its own folder.
create or replace function public.agency_add_file(p_order uuid, p_kind text, p_name text, p_path text,
  p_length int default null, p_seconds numeric default null, p_isci text default null, p_replace boolean default false)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare o public.agency_orders; v_id uuid;
begin
  select * into o from public.agency_orders where id = p_order
    and (agency_id in (select public.agency_ids()) or (public.is_staff() and public.can_access_org(org_id)));
  if o.id is null then raise exception 'order not found' using errcode = '42501'; end if;
  if o.status in ('declined','cancelled') then raise exception 'This order is closed.' using errcode = 'P0001'; end if;
  if p_path !~ ('^agency/' || o.agency_id || '/[^/]+$')
     or not exists (select 1 from storage.objects s where s.bucket_id = 'crm-assets' and s.name = p_path) then
    raise exception 'The file did not arrive. Please upload it again.' using errcode = '22023'; end if;
  if p_kind = 'audio' then
    if not exists (select 1 from public.agency_order_lines where order_id = o.id and spot_length = p_length) then
      raise exception 'This order has no spots of that length.' using errcode = '22023'; end if;
    if p_seconds is not null and abs(p_seconds - p_length) > 1.5 then
      raise exception 'That file runs % seconds, not %.', round(p_seconds, 1), p_length using errcode = '22023'; end if;
    if p_replace then update public.agency_order_files set is_active = false
      where order_id = o.id and kind = 'audio' and spot_length = p_length; end if;
  end if;
  insert into public.agency_order_files (order_id, kind, name, storage_path, spot_length, isci, created_by, org_id)
    values (o.id, p_kind, left(p_name, 200), p_path, case when p_kind = 'audio' then p_length end,
      nullif(trim(p_isci), ''), auth.uid(), o.org_id) returning id into v_id;
  return v_id;
end $$;

-- An order still in review is cancelled at once. An accepted one is a request:
-- the station confirms from which day.
create or replace function public.agency_cancel_order(p_order uuid, p_reason text default null)
returns text language plpgsql security definer set search_path to 'public' as $$
declare o public.agency_orders;
begin
  select * into o from public.agency_orders where id = p_order and agency_id in (select public.agency_ids()) for update;
  if o.id is null then raise exception 'order not found' using errcode = '42501'; end if;
  if o.status = 'review' then
    update public.agency_orders set status = 'cancelled', cancel_reason = left(p_reason, 1000), cancel_requested_at = now() where id = o.id;
    update public.agency_order_spots set state = 'cancelled' where order_id = o.id;
    return 'cancelled';
  elsif o.status = 'accepted' then
    update public.agency_orders set cancel_reason = left(p_reason, 1000), cancel_requested_at = coalesce(cancel_requested_at, now()) where id = o.id;
    return 'requested';
  end if;
  raise exception 'This order is already closed.' using errcode = 'P0001';
end $$;

-- Every spot with its real outcome. A booked spot is matched to the airing of
-- the same cart that day, in order; with none, the day being complete means missed.
create or replace function public.agency_order_schedule(p_order uuid)
returns table (id uuid, line_id uuid, air_date date, from_hour int, to_hour int, spot_length int,
  state text, booked_time time, aired_time time)
language sql stable security definer set search_path to 'public' as $$
  with o as (
    select x.id, x.org_id from public.agency_orders x where x.id = p_order
      and (x.agency_id in (select public.agency_ids()) or (public.is_staff() and public.can_access_org(x.org_id)))
  ), mine as (
    select sp.* from public.agency_order_spots sp join o on o.id = sp.order_id
  ), booked as (  -- ranked across every order, so one airing never counts twice
    select sp.id, sp.org_id, sp.cart, sp.air_date,
      row_number() over (partition by sp.org_id, sp.cart, sp.air_date order by sp.booked_time, sp.id) n
    from public.agency_order_spots sp
    where sp.state = 'booked' and (sp.org_id, sp.cart, sp.air_date) in (select m.org_id, m.cart, m.air_date from mine m where m.cart is not null)
  ), aired as (
    select s.org_id, s.cart, s.aired_on, s.aired_at,
      row_number() over (partition by s.org_id, s.cart, s.aired_on order by s.aired_at) n
    from public.station_spot_airings s
    where (s.org_id, s.cart, s.aired_on) in (select b.org_id, b.cart, b.air_date from booked b)
  )
  select m.id, m.line_id, m.air_date, m.from_hour, m.to_hour, m.spot_length,
    case when m.state = 'booked' and a.aired_at is not null then 'aired'
         when m.state = 'booked' and exists (select 1 from public.station_spot_airing_days d join public.stations st on st.id = d.station_id
                                             where st.org_id = m.org_id and d.aired_on = m.air_date) then 'missed'
         when m.state = 'removing' then 'cancelled'
         when m.state = 'ordered' and m.air_date < (now() at time zone 'America/New_York')::date then 'missed'
         else m.state end,
    m.booked_time, a.aired_at
  from mine m
  left join booked b on b.id = m.id
  left join aired a on a.org_id = b.org_id and a.cart = b.cart and a.aired_on = b.air_date and a.n = b.n
  order by m.air_date, coalesce(a.aired_at, m.booked_time), m.from_hour, m.id;
$$;

-- How far along each accepted order is, for the order list.
create or replace function public.agency_progress(p_agency uuid)
returns table (order_id uuid, aired int, booked int, waiting int, problem int)
language sql stable security definer set search_path to 'public' as $$
  select o.id, count(*) filter (where s.state = 'aired')::int, count(*) filter (where s.state = 'booked')::int,
    count(*) filter (where s.state = 'ordered')::int, count(*) filter (where s.state in ('missed','no_room'))::int
  from (select x.id from public.agency_orders x where x.agency_id = p_agency and x.status = 'accepted'
          and x.agency_id in (select public.agency_ids()) order by x.created_at desc limit 60) o
  cross join lateral public.agency_order_schedule(o.id) s
  group by o.id;
$$;
revoke all on function public.agency_progress(uuid) from public, anon;
grant execute on function public.agency_progress(uuid) to authenticated;

-- 5 ------------------------------------------------------------------ --
create or replace function public.agency_decide_order(p_order uuid, p_accept boolean, p_note text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare o public.agency_orders;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into o from public.agency_orders where id = p_order and public.can_access_org(org_id) for update;
  if o.id is null then raise exception 'order not found' using errcode = 'P0002'; end if;
  if o.status <> 'review' then raise exception 'this order is already %', o.status using errcode = 'P0001'; end if;
  if p_accept and o.starts_on <= (now() at time zone 'America/New_York')::date then
    raise exception 'the first day has passed; ask the agency to send new dates' using errcode = 'P0001'; end if;
  update public.agency_orders set status = case when p_accept then 'accepted' else 'declined' end,
    decided_at = now(), decided_by = auth.uid(), station_note = nullif(trim(p_note), '') where id = o.id;
  if p_accept then perform public.agency_claim_carts(o.id); end if;
  if not p_accept then update public.agency_order_spots set state = 'cancelled' where order_id = o.id; end if;
end $$;

-- The station has loaded this commercial under a cart number. Spots go to the
-- log only after this.
create or replace function public.agency_set_cart(p_file uuid, p_cart int)
returns void language plpgsql security definer set search_path to 'public' as $$
declare f public.agency_order_files;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into f from public.agency_order_files where id = p_file and kind = 'audio' and is_active and public.can_access_org(org_id) for update;
  if f.id is null then raise exception 'commercial not found' using errcode = 'P0002'; end if;
  if p_cart is null or p_cart not between 1 and 1999 or p_cart between 200 and 300 then
    raise exception 'use a commercial cart: 1 to 199 or 301 to 1999' using errcode = '22023'; end if;
  perform public.agency_claim_cart(f.order_id, p_cart);
  update public.agency_order_files set cart = p_cart where id = p_file;
end $$;

create or replace function public.agency_staff_cancel(p_order uuid, p_from date, p_note text default null)
returns int language plpgsql security definer set search_path to 'public' as $$
declare o public.agency_orders; n int;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into o from public.agency_orders where id = p_order and status = 'accepted' and public.can_access_org(org_id) for update;
  if o.id is null then raise exception 'order not found' using errcode = 'P0002'; end if;
  if p_from is null or p_from <= (now() at time zone 'America/New_York')::date then
    raise exception 'today''s log is already on the air; choose a later day' using errcode = '22023'; end if;
  update public.agency_order_spots set state = case when state = 'booked' then 'removing' else 'cancelled' end
    where order_id = o.id and air_date >= p_from and state in ('ordered','booked','no_room');
  get diagnostics n = row_count;
  -- What is left is what gets billed.
  update public.agency_orders x set
      spots = t.n, gross = t.g, net = round(t.g * (1 - x.commission_pct / 100), 2),
      status = case when t.n = 0 then 'cancelled' else x.status end,
      ends_on = case when t.n = 0 then x.ends_on else greatest(x.starts_on, least(x.ends_on, p_from - 1)) end,
      cancel_requested_at = coalesce(x.cancel_requested_at, now()),
      station_note = coalesce(nullif(trim(p_note), ''), x.station_note)
    from (select count(*) n, coalesce(sum(l.rate), 0) g from public.agency_order_spots sp
            join public.agency_order_lines l on l.id = sp.line_id
            where sp.order_id = o.id and sp.state in ('ordered','booked','no_room')) t
    where x.id = o.id;
  return n;
end $$;

create or replace function public.agency_mark_paid(p_order uuid, p_paid boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  update public.agency_orders set paid_at = case when p_paid then now() end
    where id = p_order and status = 'accepted' and public.can_access_org(org_id);
  if not found then raise exception 'order not found' using errcode = 'P0002'; end if;
end $$;

-- 6 ------------------------------------------------------------------ --
create or replace function public.agency_station_org(p_station text, p_key text)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare v_org text;
begin
  select s.org_id into v_org from public.airsuite_station_keys k join public.stations s on s.id = k.station_id
    where k.station_id = p_station and k.key::text = p_key;
  if v_org is null then raise exception 'unauthorized' using errcode = '42501'; end if;
  return v_org;
end $$;
revoke all on function public.agency_station_org(text, text) from public, anon, authenticated;

-- Work for the station: spots to book (once their commercial has a cart),
-- and booked spots to take back out.
create or replace function public.station_agency_work(p_station text, p_key text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_org text := public.agency_station_org(p_station, p_key);
begin
  return (select coalesce(jsonb_agg(w.j order by w.order_no), '[]') from (
    select o.order_no, jsonb_build_object('order_id', o.id, 'order_no', o.order_no, 'agency', a.name, 'client', c.name,
      'title', o.title, 'estimate_no', o.estimate_no, 'instructions', o.instructions,
      'files', (select coalesce(jsonb_agg(jsonb_build_object('cart', f.cart,
                  'spot_length', f.spot_length, 'isci', f.isci) order by f.created_at), '[]')
                from public.agency_order_files f where f.order_id = o.id and f.kind = 'audio' and f.is_active and f.cart is not null),
      'book', (select coalesce(jsonb_agg(jsonb_build_object('id', sp.id, 'date', sp.air_date, 'from_hour', sp.from_hour,
                  'to_hour', sp.to_hour, 'spot_length', sp.spot_length) order by sp.air_date, sp.from_hour, sp.id), '[]')
               from public.agency_order_spots sp where sp.order_id = o.id and o.status = 'accepted' and sp.state = 'ordered'
                 and sp.air_date > (now() at time zone 'America/New_York')::date
                   + case when (now() at time zone 'America/New_York')::time >= (select g.station_cutoff from public.agency_settings g where g.org_id = v_org) then 1 else 0 end
                 and exists (select 1 from public.agency_order_files f where f.order_id = o.id and f.kind = 'audio'
                               and f.is_active and f.cart is not null and f.spot_length = sp.spot_length)),
      'remove', (select coalesce(jsonb_agg(jsonb_build_object('id', sp.id, 'date', sp.air_date, 'time', sp.booked_time,
                  'cart', sp.cart) order by sp.air_date, sp.booked_time), '[]')
               from public.agency_order_spots sp where sp.order_id = o.id and sp.state = 'removing')) j
    from public.agency_orders o join public.agencies a on a.id = o.agency_id join public.crm_clients c on c.id = o.client_id
    where o.org_id = v_org and o.status in ('accepted','cancelled')
  ) w where jsonb_array_length(w.j->'book') + jsonb_array_length(w.j->'remove') > 0);
end $$;

-- p_rows = [{id, state: booked|no_room|cancelled, time, cart}]. Safe to send twice.
-- no_room also takes back a booked spot that lost its place, until its day has passed.
-- A spot the station moved later is reported again with its new time.
create or replace function public.station_agency_report(p_station text, p_key text, p_rows jsonb)
returns int language plpgsql security definer set search_path to 'public' as $$
declare v_org text := public.agency_station_org(p_station, p_key); n int;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'rows must be a list of up to 5000' using errcode = '22023'; end if;
  update public.agency_order_spots sp set
      -- cancelled while the station was booking it: it has to come back out
      state = case when sp.state in ('removing','cancelled') and r.state = 'booked' then 'removing' else r.state end,
      booked_time = case when r.state = 'booked' then r.time end, cart = case when r.state = 'booked' then r.cart end
    from jsonb_to_recordset(p_rows) as r(id uuid, state text, "time" time, cart int)
    where sp.id = r.id and sp.org_id = v_org
      and exists (select 1 from public.agency_orders o where o.id = sp.order_id and o.status in ('accepted','cancelled'))
      and r.state in ('booked','no_room','cancelled')
      and (case r.state when 'cancelled' then sp.state = 'removing'
                        when 'no_room' then sp.state in ('ordered','no_room') or (sp.state = 'booked'
                          and sp.air_date >= (now() at time zone 'America/New_York')::date)
                        else true end);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.station_push_avails(p_station text, p_key text, p_rows jsonb)
returns int language plpgsql security definer set search_path to 'public' as $$
declare v_org text := public.agency_station_org(p_station, p_key); n int;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 10000 then
    raise exception 'rows must be a list of up to 10000' using errcode = '22023'; end if;
  insert into public.station_avails (station_id, air_date, hour, open_spots, org_id)
    select p_station, r.date, r.hour, greatest(0, r.open_spots), v_org
    from jsonb_to_recordset(p_rows) as r(date date, hour int, open_spots int)
    on conflict (station_id, air_date, hour) do update set open_spots = excluded.open_spots, received_at = now();
  get diagnostics n = row_count;
  delete from public.station_avails where station_id = p_station and air_date < (now() at time zone 'America/New_York')::date;
  return n;
end $$;

revoke all on function public.agency_create_invite(uuid, text), public.agency_accept_invite(text),
  public.agency_open_invites(uuid), public.agency_revoke_invite(uuid), public.agency_submit_order(uuid, jsonb, boolean),
  public.agency_add_file(uuid, text, text, text, int, numeric, text, boolean), public.agency_cancel_order(uuid, text),
  public.agency_order_schedule(uuid), public.agency_decide_order(uuid, boolean, text),
  public.agency_staff_cancel(uuid, date, text), public.agency_mark_paid(uuid, boolean), public.agency_set_cart(uuid, int) from public, anon;
grant execute on function public.agency_create_invite(uuid, text), public.agency_accept_invite(text),
  public.agency_open_invites(uuid), public.agency_revoke_invite(uuid), public.agency_submit_order(uuid, jsonb, boolean),
  public.agency_add_file(uuid, text, text, text, int, numeric, text, boolean), public.agency_cancel_order(uuid, text),
  public.agency_order_schedule(uuid), public.agency_decide_order(uuid, boolean, text),
  public.agency_staff_cancel(uuid, date, text), public.agency_mark_paid(uuid, boolean), public.agency_set_cart(uuid, int) to authenticated;
revoke all on function public.station_agency_work(text, text), public.station_agency_report(text, text, jsonb),
  public.station_push_avails(text, text, jsonb) from public;
grant execute on function public.station_agency_work(text, text), public.station_agency_report(text, text, jsonb),
  public.station_push_avails(text, text, jsonb) to anon, authenticated;
