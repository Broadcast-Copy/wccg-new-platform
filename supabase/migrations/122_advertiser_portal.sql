-- =====================================================================
-- 122_advertiser_portal
-- The advertiser portal, tied to the station's real client records
-- (crm_clients), not to a second self-signup advertiser table.
--
--   1. portal_client_ids()      which clients the signed-in account may see
--   2. staff-only client record the old policy handed a client the whole
--                               crm_clients row, internal notes included
--   3. storage policies         030 compared the object folder with the CLIENT
--                               name (unqualified "name" inside the subquery
--                               resolved to crm_clients.name), so no client
--                               could ever read or upload a file
--   4. portal_invites           one-time codes, stored hashed; no email is sent
--   5. portal_requests          a client asks for a campaign / change
--   6. crm_client_carts         which spot (cart number) belongs to whom, when
--   7. station_spot_airings     what aired, pushed from the station with the
--                               per-station key; clients read it through
--                               portal_airings() for their own carts only
--   8. ad_inquiries             the public "Advertise with us" form only
--                               pretended to send; now it is saved for sales
--
-- No client data is in this file: this repository is public.
-- Proof: supabase/tests/advertiser_portal.test.mjs
-- =====================================================================

-- 1 ------------------------------------------------------------------ --
create or replace function public.portal_client_ids()
returns setof uuid
language sql stable security definer
set search_path to 'public'
as $$
  select c.id from public.crm_clients c
  where c.portal_user_id = auth.uid() and c.status <> 'archived';
$$;
revoke all on function public.portal_client_ids() from public, anon;
grant execute on function public.portal_client_ids() to authenticated;

-- 2 ------------------------------------------------------------------ --
drop policy if exists "Client reads own record" on public.crm_clients;

create or replace function public.portal_my_clients()
returns table (id uuid, name text, contact_name text, contact_email text, contact_phone text)
language sql stable security definer
set search_path to 'public'
as $$
  select c.id, c.name, c.contact_name, c.contact_email, c.contact_phone
  from public.crm_clients c
  where c.id in (select public.portal_client_ids())
  order by c.name;
$$;
revoke all on function public.portal_my_clients() from public, anon;
grant execute on function public.portal_my_clients() to authenticated;

-- These read crm_clients as the caller, which no longer sees the row.
drop policy if exists sales_invoices_client_read on public.sales_invoices;
create policy sales_invoices_client_read on public.sales_invoices
  for select to authenticated
  using (client_id in (select public.portal_client_ids()));

drop policy if exists sales_invoice_items_client_read on public.sales_invoice_items;
create policy sales_invoice_items_client_read on public.sales_invoice_items
  for select to authenticated
  using (exists (select 1 from public.sales_invoices i
                 where i.id = sales_invoice_items.invoice_id
                   and i.client_id in (select public.portal_client_ids())));

drop policy if exists "Client reads own orders" on public.production_orders;
create policy "Client reads own orders" on public.production_orders
  for select to authenticated
  using (client_id in (select public.portal_client_ids()));

drop policy if exists "Client reads own order files" on public.production_order_files;
create policy "Client reads own order files" on public.production_order_files
  for select to authenticated
  using (exists (select 1 from public.production_orders o
                 where o.id = production_order_files.order_id
                   and o.client_id in (select public.portal_client_ids())));

drop policy if exists "Client reads own assets" on public.client_assets;
create policy "Client reads own assets" on public.client_assets
  for select to authenticated
  using (client_id in (select public.portal_client_ids()));

-- The path must sit in the client's own folder: staff open files by this path.
drop policy if exists "Client uploads own assets" on public.client_assets;
create policy "Client uploads own assets" on public.client_assets
  for insert to authenticated
  with check (client_id in (select public.portal_client_ids())
              and uploaded_by = auth.uid()
              and file_url is null
              and split_part(coalesce(storage_path, ''), '/', 1) = client_id::text);

-- 3 ------------------------------------------------------------------ --
drop policy if exists "Client reads own asset folder" on storage.objects;
create policy "Client reads own asset folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'crm-assets'
         and (storage.foldername(objects.name))[1] in (select public.portal_client_ids()::text));

drop policy if exists "Client uploads own asset folder" on storage.objects;
create policy "Client uploads own asset folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'crm-assets'
              and (storage.foldername(objects.name))[1] in (select public.portal_client_ids()::text));

-- 4 ------------------------------------------------------------------ --
create table if not exists public.portal_invites (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.crm_clients(id) on delete cascade,
  code_hash  text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_at    timestamptz,
  used_by    uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  org_id     text not null default 'org_carson' references public.organizations(id) on delete restrict
);
create index if not exists idx_portal_invites_client on public.portal_invites(client_id);
create index if not exists idx_portal_invites_created_by on public.portal_invites(created_by);
create index if not exists idx_portal_invites_used_by on public.portal_invites(used_by);
create index if not exists idx_portal_invites_org on public.portal_invites(org_id);
alter table public.portal_invites enable row level security;
revoke all on public.portal_invites from anon, authenticated;
-- No policies: read and written only by the functions below.

-- Returns the code once. Making a new code cancels the client's older ones.
create or replace function public.portal_create_invite(p_client uuid)
returns text
language plpgsql security definer
set search_path to 'public', 'extensions'
as $$
declare v_code text; v_org text;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select org_id into v_org from public.crm_clients
    where id = p_client and status <> 'archived' and public.can_access_org(org_id);
  if v_org is null then raise exception 'client not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.crm_clients where id = p_client and portal_user_id is not null) then
    raise exception 'this client already has a login; disconnect it first' using errcode = '23505';
  end if;
  v_code := encode(gen_random_bytes(16), 'hex');
  update public.portal_invites set revoked_at = now()
    where client_id = p_client and used_at is null and revoked_at is null;
  insert into public.portal_invites (client_id, code_hash, created_by, org_id)
    values (p_client, encode(digest(v_code, 'sha256'), 'hex'), auth.uid(), v_org);
  return v_code;
end $$;

create or replace function public.portal_accept_invite(p_code text)
returns text
language plpgsql security definer
set search_path to 'public', 'extensions'
as $$
declare v_inv public.portal_invites; v_name text;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v_inv from public.portal_invites
    where code_hash = encode(digest(lower(trim(coalesce(p_code, ''))), 'sha256'), 'hex')
    for update;
  if v_inv.id is null or v_inv.used_at is not null or v_inv.revoked_at is not null
     or v_inv.expires_at < now() then
    raise exception 'This invite code is not valid any more. Ask the station for a new one.' using errcode = 'P0001';
  end if;
  update public.crm_clients
    set portal_user_id = auth.uid(),
        portal_email = (select u.email from auth.users u where u.id = auth.uid())
    where id = v_inv.client_id and portal_user_id is null and status <> 'archived'
    returning name into v_name;
  if v_name is null then
    raise exception 'This invite code is not valid any more. Ask the station for a new one.' using errcode = 'P0001';
  end if;
  update public.portal_invites set used_at = now(), used_by = auth.uid() where id = v_inv.id;
  return v_name;
end $$;

create or replace function public.portal_disconnect(p_client uuid)
returns void
language plpgsql security definer
set search_path to 'public'
as $$
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  update public.crm_clients set portal_user_id = null, portal_email = null
    where id = p_client and public.can_access_org(org_id);
  update public.portal_invites set revoked_at = now()
    where client_id = p_client and used_at is null and revoked_at is null;
end $$;

create or replace function public.portal_open_invites()
returns table (client_id uuid, expires_at timestamptz)
language sql stable security definer
set search_path to 'public'
as $$
  select i.client_id, max(i.expires_at) from public.portal_invites i
  where public.is_staff() and public.can_access_org(i.org_id)
    and i.used_at is null and i.revoked_at is null and i.expires_at > now()
  group by i.client_id;
$$;

revoke all on function public.portal_create_invite(uuid), public.portal_accept_invite(text),
  public.portal_disconnect(uuid), public.portal_open_invites() from public, anon;
grant execute on function public.portal_create_invite(uuid), public.portal_accept_invite(text),
  public.portal_disconnect(uuid), public.portal_open_invites() to authenticated;

-- 5 ------------------------------------------------------------------ --
create table if not exists public.portal_requests (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.crm_clients(id) on delete cascade,
  created_by     uuid references auth.users(id) on delete set null,
  kind           text not null check (kind in ('new_campaign','renew','new_commercial','change','question')),
  details        text not null check (length(trim(details)) between 1 and 4000),
  spot_length    int check (spot_length in (15, 30, 60)),
  starts_on      date,
  ends_on        date,
  monthly_budget numeric(12,2) check (monthly_budget >= 0),
  contact_phone  text check (length(contact_phone) <= 40),
  asset_ids      uuid[] not null default '{}' check (cardinality(asset_ids) <= 10),
  status         text not null default 'new' check (status in ('new','in_progress','booked','closed')),
  staff_reply    text check (length(staff_reply) <= 4000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  org_id         text not null default 'org_carson' references public.organizations(id) on delete restrict,
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index if not exists idx_portal_requests_client on public.portal_requests(client_id, created_at desc);
create index if not exists idx_portal_requests_status on public.portal_requests(status);
create index if not exists idx_portal_requests_created_by on public.portal_requests(created_by);
create index if not exists idx_portal_requests_org on public.portal_requests(org_id);
drop trigger if exists trg_portal_requests_updated_at on public.portal_requests;
create trigger trg_portal_requests_updated_at before update on public.portal_requests
  for each row execute function public.sales_set_updated_at();
alter table public.portal_requests enable row level security;
revoke all on public.portal_requests from anon;

create policy tenant_isolation on public.portal_requests as restrictive for all
  using (public.can_access_org(org_id)) with check (public.can_access_org(org_id));
create policy portal_requests_staff_all on public.portal_requests for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy portal_requests_client_read on public.portal_requests for select to authenticated
  using (client_id in (select public.portal_client_ids()));
create policy portal_requests_client_insert on public.portal_requests for insert to authenticated
  with check (client_id in (select public.portal_client_ids())
              and created_by = auth.uid() and status = 'new' and staff_reply is null);

-- 6 ------------------------------------------------------------------ --
-- Cart numbers are reused, so a cart belongs to a client BETWEEN two dates.
create table if not exists public.crm_client_carts (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.crm_clients(id) on delete cascade,
  cart       int not null check (cart between 1 and 1999),
  label      text not null check (length(trim(label)) between 1 and 120),
  starts_on  date not null,
  ends_on    date,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  org_id     text not null default 'org_carson' references public.organizations(id) on delete restrict,
  check (ends_on is null or ends_on >= starts_on)
);
create index if not exists idx_crm_client_carts_client on public.crm_client_carts(client_id);
create index if not exists idx_crm_client_carts_cart on public.crm_client_carts(org_id, cart);
create index if not exists idx_crm_client_carts_created_by on public.crm_client_carts(created_by);
alter table public.crm_client_carts enable row level security;
revoke all on public.crm_client_carts from anon;
create policy tenant_isolation on public.crm_client_carts as restrictive for all
  using (public.can_access_org(org_id)) with check (public.can_access_org(org_id));
create policy crm_client_carts_staff_all on public.crm_client_carts for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

-- One owner per cart per day: otherwise one client could see another's airplay.
create or replace function public.crm_client_carts_no_overlap()
returns trigger language plpgsql
set search_path to 'public'
as $$
begin
  perform pg_advisory_xact_lock(hashtext('crm_client_carts:' || new.org_id || ':' || new.cart));
  if exists (select 1 from public.crm_client_carts x
             where x.org_id = new.org_id and x.cart = new.cart and x.id <> new.id
               and daterange(x.starts_on, x.ends_on, '[]') && daterange(new.starts_on, new.ends_on, '[]')) then
    raise exception 'cart % already belongs to a client in those dates', new.cart using errcode = '23P01';
  end if;
  return new;
end $$;
drop trigger if exists trg_crm_client_carts_no_overlap on public.crm_client_carts;
create trigger trg_crm_client_carts_no_overlap before insert or update on public.crm_client_carts
  for each row execute function public.crm_client_carts_no_overlap();

-- 7 ------------------------------------------------------------------ --
create table if not exists public.station_spot_airings (
  station_id text not null references public.stations(id) on delete cascade,
  aired_on   date not null,
  aired_at   time not null,          -- station local time, as the player logged it
  cart       int not null check (cart between 1 and 1999),
  seconds    smallint check (seconds between 0 and 3600),
  org_id     text not null references public.organizations(id) on delete restrict,
  primary key (station_id, aired_on, aired_at, cart)
);
create index if not exists idx_station_spot_airings_cart on public.station_spot_airings(org_id, cart, aired_on);
create table if not exists public.station_spot_airing_days (
  station_id  text not null references public.stations(id) on delete cascade,
  aired_on    date not null,
  received_at timestamptz not null default now(),
  primary key (station_id, aired_on)
);
alter table public.station_spot_airings enable row level security;
alter table public.station_spot_airing_days enable row level security;
revoke all on public.station_spot_airings, public.station_spot_airing_days from anon, authenticated;
grant select on public.station_spot_airings, public.station_spot_airing_days to authenticated;
create policy tenant_isolation on public.station_spot_airings as restrictive for all
  using (public.can_access_org(org_id)) with check (public.can_access_org(org_id));
create policy station_spot_airings_staff_read on public.station_spot_airings for select to authenticated
  using ((select public.is_staff()));
create policy station_spot_airing_days_staff_read on public.station_spot_airing_days for select to authenticated
  using ((select public.is_staff()));

-- The station PC replaces one finished day at a time; sending a day twice is safe.
create or replace function public.station_push_spot_airings(p_station text, p_key text, p_date date, p_rows jsonb)
returns int
language plpgsql security definer
set search_path to 'public'
as $$
declare v_org text; n int;
begin
  select s.org_id into v_org from public.airsuite_station_keys k
    join public.stations s on s.id = k.station_id
    where k.station_id = p_station and k.key::text = p_key;
  if v_org is null then raise exception 'unauthorized' using errcode = '42501'; end if;
  if p_date is null or p_date >= (now() at time zone 'America/New_York')::date then
    raise exception 'only a finished day can be sent' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 3000 then
    raise exception 'rows must be a list of up to 3000' using errcode = '22023';
  end if;
  delete from public.station_spot_airings where station_id = p_station and aired_on = p_date;
  insert into public.station_spot_airings (station_id, aired_on, aired_at, cart, seconds, org_id)
    select p_station, p_date, r.aired_at, r.cart, r.seconds, v_org
    from jsonb_to_recordset(p_rows) as r(aired_at time, cart int, seconds smallint);
  get diagnostics n = row_count;
  insert into public.station_spot_airing_days (station_id, aired_on) values (p_station, p_date)
    on conflict (station_id, aired_on) do update set received_at = now();
  return n;
end $$;
revoke all on function public.station_push_spot_airings(text, text, date, jsonb) from public;
grant execute on function public.station_push_spot_airings(text, text, date, jsonb) to anon, authenticated;

create or replace function public.portal_airings(p_client uuid, p_from date, p_to date)
returns table (aired_on date, aired_at time, cart int, label text, seconds smallint)
language sql stable security definer
set search_path to 'public'
as $$
  select a.aired_on, a.aired_at, a.cart, k.label, a.seconds
  from public.crm_client_carts k
  join public.station_spot_airings a
    on a.org_id = k.org_id and a.cart = k.cart
   and a.aired_on >= k.starts_on and (k.ends_on is null or a.aired_on <= k.ends_on)
  where k.client_id = p_client
    and (p_client in (select public.portal_client_ids())
         or (public.is_staff() and public.can_access_org(k.org_id)))
    and a.aired_on between p_from and least(p_to, p_from + 92)
  order by a.aired_on desc, a.aired_at, a.cart;
$$;
revoke all on function public.portal_airings(uuid, date, date) from public, anon;
grant execute on function public.portal_airings(uuid, date, date) to authenticated;

-- The latest day the station has sent, so the report can say how current it is.
create or replace function public.portal_airings_through()
returns date
language sql stable security definer
set search_path to 'public'
as $$
  select max(d.aired_on) from public.station_spot_airing_days d
  join public.stations s on s.id = d.station_id
  where public.can_access_org(s.org_id);
$$;
revoke all on function public.portal_airings_through() from public, anon;
grant execute on function public.portal_airings_through() to authenticated;

-- 8 ------------------------------------------------------------------ --
create table if not exists public.ad_inquiries (
  id            uuid primary key default gen_random_uuid(),
  business_name text not null check (length(trim(business_name)) between 1 and 200),
  contact_name  text not null check (length(trim(contact_name)) between 1 and 200),
  email         text not null check (length(email) <= 320 and position('@' in email) > 1),
  phone         text check (length(phone) <= 40),
  budget        text check (length(budget) <= 40),
  message       text check (length(message) <= 4000),
  status        text not null default 'new' check (status in ('new','contacted','won','lost')),
  created_at    timestamptz not null default now(),
  org_id        text not null default 'org_carson' references public.organizations(id) on delete restrict
);
create index if not exists idx_ad_inquiries_created_at on public.ad_inquiries(created_at desc);
create index if not exists idx_ad_inquiries_org on public.ad_inquiries(org_id);
alter table public.ad_inquiries enable row level security;
revoke all on public.ad_inquiries from anon;
grant insert (business_name, contact_name, email, phone, budget, message) on public.ad_inquiries to anon;
create policy tenant_isolation on public.ad_inquiries as restrictive for all
  using (public.can_access_org(org_id)) with check (public.can_access_org(org_id));
create policy ad_inquiries_public_insert on public.ad_inquiries for insert to anon, authenticated
  with check (status = 'new');
create policy ad_inquiries_staff_read on public.ad_inquiries for select to authenticated
  using ((select public.is_staff()));
create policy ad_inquiries_staff_update on public.ad_inquiries for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
