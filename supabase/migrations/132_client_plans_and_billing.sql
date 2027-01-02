-- =====================================================================
-- 132_client_plans_and_billing
-- Closes the gaps between "a client wrote in" and "the client paid":
--
--   1. plans      the station sends a priced plan, the client approves it in
--                 the portal. What they approved is kept word for word
--   2. invoices   made in one step from an approved plan, or from the spots an
--                 agency order really aired. Payments carry a date and method
--   3. alerts     the sales team hears about every request, order and answer;
--                 clients hear about replies, plans and invoices
--
-- No card details are stored. pay_url is a link to the station's own payment page.
-- No client data is in this file: this repository is public.
-- Proof: supabase/tests/client_billing.test.mjs
-- =====================================================================

-- 1 ------------------------------------------------------------------ --
alter table public.sales_deals
  add column if not exists starts_on     date,
  add column if not exists ends_on       date,
  add column if not exists terms         text check (length(terms) <= 4000),  -- the client reads this; notes stay internal
  add column if not exists sent_at       timestamptz,
  add column if not exists expires_on    date,
  add column if not exists accepted_at   timestamptz,
  add column if not exists accepted_by   uuid references auth.users(id) on delete set null,
  add column if not exists accepted_name text,
  add column if not exists sent_plan     jsonb,        -- frozen when sent: later edits show only after sending again
  add column if not exists declined_at   timestamptz,
  add column if not exists decline_reason text check (length(decline_reason) <= 1000);
create index if not exists idx_sales_deals_accepted_by on public.sales_deals(accepted_by);

alter table public.portal_requests
  add column if not exists deal_id uuid references public.sales_deals(id) on delete set null;
create index if not exists idx_portal_requests_deal on public.portal_requests(deal_id);
drop policy if exists portal_requests_client_insert on public.portal_requests;
create policy portal_requests_client_insert on public.portal_requests for insert to authenticated
  with check (client_id in (select public.portal_client_ids())
              and created_by = auth.uid() and status = 'new' and staff_reply is null and deal_id is null);

-- A plan belongs to the client it was sent to.
create or replace function public.sales_deal_client_guard()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if old.accepted_at is not null and new.status in ('lead','quoted') then
    raise exception 'The client already approved this plan. Refresh the page.' using errcode = 'P0001'; end if;
  if new.client_id is distinct from old.client_id then
    if old.accepted_at is not null then
      raise exception 'The client already approved this plan, so it cannot move to another client.' using errcode = 'P0001'; end if;
    new.sent_at := null; new.sent_plan := null;
  end if;
  return new;
end $$;
drop trigger if exists trg_sales_deal_client_guard on public.sales_deals;
create trigger trg_sales_deal_client_guard before update of client_id, status on public.sales_deals
  for each row execute function public.sales_deal_client_guard();

-- The plan as the client will see it. Amounts are worked out here, not in a browser.
create or replace function public.sales_deal_plan(p_deal uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('title', d.title, 'terms', d.terms, 'starts_on', d.starts_on, 'ends_on', d.ends_on,
    'items', coalesce(i.items, '[]'), 'total', coalesce(i.total, 0))
  from public.sales_deals d
  left join lateral (
    select jsonb_agg(jsonb_build_object('description', x.description, 'qty', x.qty, 'unit_price', x.unit_price,
             'line_total', round(x.qty * x.unit_price, 2)) order by x.description, x.qty, x.unit_price) items,
           sum(round(x.qty * x.unit_price, 2)) total
    from public.sales_deal_items x where x.deal_id = d.id) i on true
  where d.id = p_deal;
$$;
revoke all on function public.sales_deal_plan(uuid) from public, anon, authenticated;

create or replace function public.sales_send_plan(p_deal uuid, p_starts date, p_ends date, p_terms text, p_expires date)
returns void language plpgsql security definer set search_path to 'public' as $$
declare d public.sales_deals; v_plan jsonb; v_today date := (now() at time zone 'America/New_York')::date;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into d from public.sales_deals where id = p_deal and public.can_access_org(org_id) for update;
  if d.id is null then raise exception 'deal not found' using errcode = 'P0002'; end if;
  if d.status not in ('lead','quoted') then raise exception 'This deal is already %.', d.status using errcode = 'P0001'; end if;
  if d.client_id is null then raise exception 'Choose a client first.' using errcode = '22023'; end if;
  if (public.sales_deal_plan(d.id)->>'total')::numeric <= 0 then raise exception 'Add at least one line with a price first.' using errcode = '22023'; end if;
  if p_ends < p_starts then raise exception 'The last day is before the first day.' using errcode = '22023'; end if;
  if p_expires is null or p_expires < v_today then raise exception 'Choose a reply-by date that has not passed.' using errcode = '22023'; end if;
  update public.sales_deals set starts_on = p_starts, ends_on = p_ends, terms = nullif(trim(p_terms), ''), expires_on = p_expires where id = d.id;
  v_plan := public.sales_deal_plan(d.id);
  update public.sales_deals set sent_plan = v_plan, subtotal = (v_plan->>'total')::numeric,
    status = 'quoted', sent_at = now(), declined_at = null, decline_reason = null where id = d.id;
  update public.portal_requests set status = 'in_progress' where deal_id = d.id and status = 'new';
end $$;

create or replace function public.portal_plans(p_client uuid)
returns table (id uuid, state text, plan jsonb, version text, sent_at timestamptz, expires_on date,
  accepted_at timestamptz, accepted_name text)
language sql stable security definer set search_path to 'public' as $$
  select d.id,
    case when d.accepted_at is not null then 'accepted' when d.declined_at is not null then 'declined'
         when d.status <> 'quoted' then 'closed'
         when d.expires_on < (now() at time zone 'America/New_York')::date then 'expired' else 'open' end,
    d.sent_plan, md5(d.sent_plan::text), d.sent_at, d.expires_on, d.accepted_at, d.accepted_name
  from public.sales_deals d
  where d.client_id = p_client and p_client in (select public.portal_client_ids()) and d.sent_at is not null
  order by d.sent_at desc;
$$;

-- p_version is the version the client was looking at: a plan that changed since is not approved by mistake.
create or replace function public.portal_answer_plan(p_deal uuid, p_accept boolean, p_version text, p_name text default null, p_reason text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare d public.sales_deals;
begin
  select * into d from public.sales_deals where id = p_deal and sent_at is not null
    and client_id in (select public.portal_client_ids()) for update;
  if d.id is null then raise exception 'That plan is not on your account.' using errcode = '42501'; end if;
  if d.status <> 'quoted' or d.accepted_at is not null or d.declined_at is not null then
    raise exception 'This plan was already answered.' using errcode = 'P0001'; end if;
  if not coalesce(p_accept, false) then
    update public.sales_deals set declined_at = now(), decline_reason = nullif(trim(p_reason), '') where id = d.id;
    return;
  end if;
  if d.expires_on < (now() at time zone 'America/New_York')::date then
    raise exception 'This plan has expired. Ask the station to send it again.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 120 then raise exception 'Type your full name to approve.' using errcode = '22023'; end if;
  if md5(d.sent_plan::text) is distinct from p_version then
    raise exception 'The station changed this plan. Refresh the page and read it again.' using errcode = 'P0001'; end if;
  update public.sales_deals set status = 'won', accepted_at = now(), accepted_by = auth.uid(), accepted_name = trim(p_name),
    subtotal = (d.sent_plan->>'total')::numeric where id = d.id;
  -- Airtime and production need a commercial. Sponsorships and DJ bookings alone do not.
  if exists (select 1 from public.sales_deal_items i left join public.sales_products p on p.id = i.product_id
             where i.deal_id = d.id and (p.category is null or p.category in ('ad_spot','production'))) then
    insert into public.production_orders (client_id, title, type, brief, due_date, metadata, org_id)
      values (d.client_id, 'Commercial for ' || d.title, 'commercial',
        'The client approved this plan. Make or load the commercial, then book the spots. '
        || coalesce('First day on the air: ' || to_char(d.starts_on, 'FMMonth FMDD, YYYY') || '. ', '') || coalesce(d.terms, ''),
        d.starts_on - 2, jsonb_build_object('deal_id', d.id), d.org_id);
  end if;
end $$;

-- Starts a priced plan from what the client asked for. Asking twice gives the same deal.
create or replace function public.sales_deal_from_request(p_request uuid)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare r public.portal_requests; v_id uuid;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into r from public.portal_requests where id = p_request and public.can_access_org(org_id) for update;
  if r.id is null then raise exception 'request not found' using errcode = 'P0002'; end if;
  if r.deal_id is not null then return r.deal_id; end if;
  insert into public.sales_deals (client_id, associate_id, title, status, notes, starts_on, ends_on, org_id)
    values (r.client_id, auth.uid(), case r.kind when 'renew' then 'Campaign renewal' when 'new_commercial' then 'New commercial' else 'Radio campaign' end,
      'lead', concat_ws(E'\n', 'Source: client portal', r.details,
        case when r.spot_length is not null then r.spot_length || ' second spots' end,
        case when r.monthly_budget is not null then 'Monthly budget: $' || r.monthly_budget end,
        'Phone: ' || r.contact_phone), r.starts_on, r.ends_on, r.org_id)
    returning id into v_id;
  update public.portal_requests set deal_id = v_id, status = case when status = 'new' then 'in_progress' else status end where id = r.id;
  return v_id;
end $$;

-- 2 ------------------------------------------------------------------ --
alter table public.sales_invoices
  add column if not exists agency_id       uuid references public.agencies(id) on delete restrict,
  add column if not exists agency_order_id uuid references public.agency_orders(id) on delete restrict,
  add column if not exists period_from     date,
  add column if not exists period_to       date,
  add column if not exists pay_url         text check (pay_url ~ '^https://[^[:space:]]+$' and length(pay_url) <= 500),
  add column if not exists paid_on         date,
  add column if not exists paid_method     text check (paid_method in ('check','card','ach','cash','other')),
  add column if not exists paid_ref        text check (length(paid_ref) <= 120);
-- An agency invoice shows the agency's net price, so it never carries the advertiser's client_id.
alter table public.sales_invoices drop constraint if exists sales_invoices_one_payer;
alter table public.sales_invoices add constraint sales_invoices_one_payer check (agency_id is null or client_id is null);
create index if not exists idx_sales_invoices_agency on public.sales_invoices(agency_id);
create index if not exists idx_sales_invoices_agency_order on public.sales_invoices(agency_order_id);
create unique index if not exists idx_sales_invoices_one_per_deal on public.sales_invoices(deal_id) where status <> 'void';
alter table public.agency_order_spots
  add column if not exists invoice_id uuid references public.sales_invoices(id) on delete set null;
create index if not exists idx_agency_order_spots_invoice on public.agency_order_spots(invoice_id);

drop policy if exists sales_invoices_agency_read on public.sales_invoices;
create policy sales_invoices_agency_read on public.sales_invoices for select to authenticated
  using (agency_id in (select public.agency_ids()));
drop policy if exists sales_invoice_items_agency_read on public.sales_invoice_items;
create policy sales_invoice_items_agency_read on public.sales_invoice_items for select to authenticated
  using (exists (select 1 from public.sales_invoices i where i.id = sales_invoice_items.invoice_id
                   and i.agency_id in (select public.agency_ids())));

create or replace function public.sales_make_invoice(p_deal uuid)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare d public.sales_deals; v_plan jsonb; v_id uuid; v_today date := (now() at time zone 'America/New_York')::date;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into d from public.sales_deals where id = p_deal and public.can_access_org(org_id) for update;
  if d.id is null then raise exception 'deal not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.sales_invoices where deal_id = d.id and status <> 'void') then
    raise exception 'This deal already has an invoice.' using errcode = 'P0001'; end if;
  if d.status <> 'won' then raise exception 'Only a won deal can be invoiced.' using errcode = 'P0001'; end if;
  if d.client_id is null then raise exception 'Choose a client on the deal first.' using errcode = '22023'; end if;
  v_plan := case when d.accepted_at is not null then d.sent_plan else public.sales_deal_plan(d.id) end;
  if jsonb_array_length(v_plan->'items') = 0 and d.subtotal > 0 then
    v_plan := jsonb_set(v_plan, '{items}', jsonb_build_array(jsonb_build_object('description', d.title, 'qty', 1, 'unit_price', d.subtotal, 'line_total', d.subtotal)))
      || jsonb_build_object('total', d.subtotal);
  end if;
  if (v_plan->>'total')::numeric <= 0 then raise exception 'This deal has no price yet.' using errcode = '22023'; end if;
  insert into public.sales_invoices (deal_id, client_id, associate_id, title, issue_date, due_date, subtotal, total, org_id)
    values (d.id, d.client_id, auth.uid(), d.title, v_today, v_today + 30, (v_plan->>'total')::numeric, (v_plan->>'total')::numeric, d.org_id)
    returning id into v_id;
  insert into public.sales_invoice_items (invoice_id, description, qty, unit_price, line_total, org_id)
    select v_id, i.description, i.qty, i.unit_price, i.line_total, d.org_id
    from jsonb_to_recordset(v_plan->'items') as i(description text, qty int, unit_price numeric, line_total numeric);
  update public.sales_deals set status = 'invoiced' where id = d.id;
  return v_id;
end $$;

-- Bills an agency for spots that aired in the period and were not billed before.
-- Refuses while the station has not sent the full air record for those days.
create or replace function public.agency_make_invoice(p_order uuid, p_from date, p_to date)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare o public.agency_orders; v_id uuid; v_missing date; v_gross numeric; v_fee numeric; v_ids uuid[]; v_name text;
  v_today date := (now() at time zone 'America/New_York')::date;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into o from public.agency_orders where id = p_order and public.can_access_org(org_id) for update;
  if o.id is null then raise exception 'order not found' using errcode = 'P0002'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Check the billing dates.' using errcode = '22023'; end if;
  if p_to >= v_today then raise exception 'Bill through yesterday or earlier.' using errcode = '22023'; end if;
  select min(sp.air_date) into v_missing from public.agency_order_spots sp
    where sp.order_id = o.id and sp.state = 'booked' and sp.air_date between p_from and p_to
      and not exists (select 1 from public.station_spot_airing_days a join public.stations st on st.id = a.station_id
                      where st.org_id = o.org_id and a.aired_on = sp.air_date);
  if v_missing is not null then
    raise exception 'The station has not sent the air record for % yet.', to_char(v_missing, 'FMMonth FMDD') using errcode = 'P0001'; end if;
  select array_agg(s.id) into v_ids from public.agency_order_schedule(o.id) s
    join public.agency_order_spots sp on sp.id = s.id
    where s.state = 'aired' and s.air_date between p_from and p_to and sp.invoice_id is null;
  if v_ids is null then raise exception 'No unbilled spots aired in those dates.' using errcode = 'P0001'; end if;
  select sum(ln.rate) into v_gross from public.agency_order_spots sp join public.agency_order_lines ln on ln.id = sp.line_id where sp.id = any (v_ids);
  if v_gross <= 0 then raise exception 'Those spots have no price, so there is nothing to bill.' using errcode = 'P0001'; end if;
  v_fee := round(v_gross * o.commission_pct / 100, 2);
  select name into v_name from public.crm_clients where id = o.client_id;
  insert into public.sales_invoices (agency_id, agency_order_id, associate_id, title, issue_date, due_date, period_from, period_to, subtotal, total, org_id)
    values (o.agency_id, o.id, auth.uid(), v_name || ': ' || o.title || ', order ' || o.order_no || coalesce(', estimate ' || o.estimate_no, ''),
      v_today, v_today + 30, p_from, p_to, v_gross - v_fee, v_gross - v_fee, o.org_id)
    returning id into v_id;
  insert into public.sales_invoice_items (invoice_id, description, qty, unit_price, line_total, org_id)
    select v_id, ln.label || ', ' || ln.spot_length || ' seconds, aired', count(*), ln.rate, sum(ln.rate), o.org_id
    from public.agency_order_spots sp join public.agency_order_lines ln on ln.id = sp.line_id
    where sp.id = any (v_ids) group by ln.id;
  if v_fee > 0 then
    insert into public.sales_invoice_items (invoice_id, description, qty, unit_price, line_total, org_id)
      values (v_id, 'Agency commission, ' || trim_scale(o.commission_pct) || '%', 1, -v_fee, -v_fee, o.org_id);
  end if;
  update public.agency_order_spots set invoice_id = v_id where id = any (v_ids);
  return v_id;
end $$;

-- p_status: paid, unpaid (undo a payment) or void. Keeps the deal or agency order in step.
create or replace function public.sales_set_invoice_status(p_invoice uuid, p_status text, p_method text default null, p_ref text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v public.sales_invoices; v_today date := (now() at time zone 'America/New_York')::date;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into v from public.sales_invoices where id = p_invoice and public.can_access_org(org_id) for update;
  if v.id is null then raise exception 'invoice not found' using errcode = 'P0002'; end if;
  if v.status = 'void' then raise exception 'This invoice was voided.' using errcode = 'P0001'; end if;
  if p_status not in ('paid','unpaid','void') or p_status is null then raise exception 'unknown status' using errcode = '22023'; end if;
  if p_status = 'paid' and p_method is null then raise exception 'Choose how it was paid.' using errcode = '22023'; end if;
  if p_status = 'void' and v.status = 'paid' then raise exception 'Mark it unpaid before voiding it.' using errcode = 'P0001'; end if;
  update public.sales_invoices set status = p_status,
    paid_on = case when p_status = 'paid' then v_today end,
    paid_method = case when p_status = 'paid' then p_method end,
    paid_ref = case when p_status = 'paid' then nullif(trim(p_ref), '') end where id = v.id;
  if v.deal_id is not null then
    update public.sales_deals set status = case p_status when 'paid' then 'paid' when 'void' then 'won' else 'invoiced' end where id = v.deal_id;
  end if;
  if v.agency_order_id is not null then
    if p_status = 'void' then update public.agency_order_spots set invoice_id = null where invoice_id = v.id; end if;
    -- The order counts as paid only when it is over and everything that aired is billed and paid.
    update public.agency_orders o set paid_at = case
      when p_status = 'paid' and o.ends_on < v_today
        and not exists (select 1 from public.sales_invoices i where i.agency_order_id = o.id and i.status = 'unpaid')
        and not exists (select 1 from public.agency_order_schedule(o.id) s join public.agency_order_spots sp on sp.id = s.id
                        where s.state = 'aired' and sp.invoice_id is null) then now() end
      where o.id = v.agency_order_id;
  end if;
end $$;

revoke all on function public.sales_send_plan(uuid, date, date, text, date), public.portal_plans(uuid),
  public.portal_answer_plan(uuid, boolean, text, text, text), public.sales_deal_from_request(uuid),
  public.sales_make_invoice(uuid), public.agency_make_invoice(uuid, date, date),
  public.sales_set_invoice_status(uuid, text, text, text) from public, anon;
grant execute on function public.sales_send_plan(uuid, date, date, text, date), public.portal_plans(uuid),
  public.portal_answer_plan(uuid, boolean, text, text, text), public.sales_deal_from_request(uuid),
  public.sales_make_invoice(uuid), public.agency_make_invoice(uuid, date, date),
  public.sales_set_invoice_status(uuid, text, text, text) to authenticated;

-- 3 ------------------------------------------------------------------ --
-- Alerts never stop the order itself: a failure here is logged and ignored.
-- The email goes to the station's inbox only. Nothing here emails a client.
create or replace function public.notify_sales_team(p_event text, p_id uuid, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path to 'public', 'extensions' as $$
begin
  insert into public.notifications (user_id, type, title, body, link)
    select distinct ur.profile_id, 'SALES', left(p_title, 200), left(p_body, 200), p_link from public.user_roles ur
    join public.profiles p on p.id = ur.profile_id
    where replace(ur.role_id, 'role_', '') in ('sales','admin','super_admin','management','gm','traffic');
  perform net.http_post(
    url     := 'https://irjiqbmoohklagdegezz.supabase.co/functions/v1/notify-sales',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body    := jsonb_build_object('event', p_event, 'id', p_id));
exception when others then raise warning 'sales alert failed: %', sqlerrm;
end $$;

create or replace function public.notify_account(p_client uuid, p_agency uuid, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.notifications (user_id, type, title, body, link)
    select u, 'ACCOUNT', left(p_title, 200), left(p_body, 200), p_link from (
      select c.portal_user_id u from public.crm_clients c where c.id = p_client and c.portal_user_id is not null
      union select m.user_id from public.agency_members m where m.agency_id = p_agency) x
    join public.profiles p on p.id = x.u;
exception when others then raise warning 'account alert failed: %', sqlerrm;
end $$;
revoke all on function public.notify_sales_team(text, uuid, text, text, text),
  public.notify_account(uuid, uuid, text, text, text) from public, anon, authenticated;

create or replace function public.trg_sales_alerts()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_name text;
begin
  if tg_table_name = 'portal_requests' then
    if tg_op = 'INSERT' then
      select name into v_name from public.crm_clients where id = new.client_id;
      perform public.notify_sales_team('request', new.id, v_name || ' sent a request', new.details, '/my/sales/portal');
    elsif new.staff_reply is distinct from old.staff_reply and new.staff_reply is not null then
      perform public.notify_account(new.client_id, null, 'WCCG replied to your request', new.staff_reply, '/advertise/portal/requests');
    end if;
  elsif tg_table_name = 'agency_orders' then
    select name into v_name from public.agencies where id = new.agency_id;
    if tg_op = 'INSERT' then
      perform public.notify_sales_team('order', new.id, v_name || ' sent order ' || new.order_no, new.title, '/my/sales/agencies');
    elsif new.cancel_requested_at is not null and old.cancel_requested_at is null then
      perform public.notify_sales_team('cancel', new.id, v_name || ' asked to cancel order ' || new.order_no, new.cancel_reason, '/my/sales/agencies');
    elsif new.decided_at is not null and old.decided_at is null and not new.decided_auto then
      perform public.notify_account(null, new.agency_id, 'Order ' || new.order_no || ' was ' || new.status, new.station_note, '/advertise/agency/order?id=' || new.id);
    end if;
  elsif tg_table_name = 'sales_deals' then
    select name into v_name from public.crm_clients where id = new.client_id;
    if new.accepted_at is not null and old.accepted_at is null then
      perform public.notify_sales_team('plan', new.id, v_name || ' approved a plan', new.title, '/my/sales/deals?id=' || new.id);
    elsif new.declined_at is not null and old.declined_at is null then
      perform public.notify_sales_team('plan', new.id, v_name || ' turned down a plan', coalesce(new.decline_reason, new.title), '/my/sales/deals?id=' || new.id);
    elsif new.sent_at is distinct from old.sent_at and new.sent_at is not null then
      perform public.notify_account(new.client_id, null, 'WCCG sent you a plan to approve', new.title, '/advertise/portal/plans');
    end if;
  elsif tg_table_name = 'sales_invoices' then
    perform public.notify_account(new.client_id, new.agency_id, 'New invoice ' || new.invoice_number, new.title,
      case when new.agency_id is null then '/advertise/portal/invoices' else '/advertise/agency/invoices' end);
  end if;
  return null;
end $$;
revoke all on function public.trg_sales_alerts(), public.sales_deal_client_guard() from public, anon, authenticated;

drop trigger if exists trg_portal_requests_alert on public.portal_requests;
create trigger trg_portal_requests_alert after insert or update on public.portal_requests
  for each row execute function public.trg_sales_alerts();
drop trigger if exists trg_agency_orders_alert on public.agency_orders;
create trigger trg_agency_orders_alert after insert or update on public.agency_orders
  for each row execute function public.trg_sales_alerts();
drop trigger if exists trg_sales_deals_alert on public.sales_deals;
create trigger trg_sales_deals_alert after update on public.sales_deals
  for each row execute function public.trg_sales_alerts();
drop trigger if exists trg_sales_invoices_alert on public.sales_invoices;
create trigger trg_sales_invoices_alert after insert on public.sales_invoices
  for each row execute function public.trg_sales_alerts();
