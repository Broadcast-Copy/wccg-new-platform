-- =====================================================================
-- 124_audience_daily
-- One small table behind the staff "Audience growth" page: followers, views
-- and posts per social account, and listening per online stream, by day.
-- Some stream reports only exist per month; those rows say so (grain).
--
--   audience_daily          staff can read it, nobody can write it directly
--   audience_series()       everything the page needs in one call
--   station_push_audience() the station PC sends rows with the station key,
--                           like station_push_spot_airings (122)
--
-- Totals only: no listener, address or account is stored. No data is in this
-- file: this repository is public.
-- Proof: supabase/tests/audience.test.mjs
-- =====================================================================
create table if not exists public.audience_daily (
  station_id  text not null references public.stations(id) on delete cascade,
  channel     text not null check (channel ~ '^[a-z][a-z0-9_]{1,39}$'),
  metric      text not null check (metric in ('followers','views','posts','sessions','listeners','hours','peak','average')),
  grain       text not null default 'day' check (grain in ('day','month')),
  day         date not null,          -- for a month row, the 1st of that month
  value       numeric not null check (value >= 0),
  org_id      text not null references public.organizations(id) on delete restrict,
  received_at timestamptz not null default now(),
  primary key (station_id, channel, metric, grain, day),
  check (grain = 'day' or extract(day from day) = 1)
);
create index if not exists idx_audience_daily_org on public.audience_daily(org_id);
alter table public.audience_daily enable row level security;
revoke all on public.audience_daily from anon, authenticated;
grant select on public.audience_daily to authenticated;
create policy tenant_isolation on public.audience_daily as restrictive for all
  using (public.can_access_org(org_id)) with check (public.can_access_org(org_id));
create policy audience_daily_staff_read on public.audience_daily for select to authenticated
  using ((select public.is_staff()));

-- [{channel, metric, grain, points: [[day, value], ...]}, ...]. Runs as the
-- caller, so the policies above decide what comes back.
create or replace function public.audience_series(p_station text, p_from date)
returns jsonb
language sql stable security invoker
set search_path to 'public'
as $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.channel, s.metric, s.grain), '[]'::jsonb)
  from (
    select channel, metric, grain, max(received_at) as received_at,
           jsonb_agg(jsonb_build_array(day, value) order by day) as points
    from public.audience_daily
    where station_id = p_station and day >= p_from
    group by channel, metric, grain
  ) s;
$$;
revoke all on function public.audience_series(text, date) from public, anon;
grant execute on function public.audience_series(text, date) to authenticated;

-- Sending a row twice replaces it. The whole batch lands or none of it does.
create or replace function public.station_push_audience(p_station text, p_key text, p_rows jsonb)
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
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'rows must be a list of up to 5000' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as r(day date)
             where r.day > (now() at time zone 'America/New_York')::date) then
    raise exception 'a day in the future cannot be sent' using errcode = '22023';
  end if;
  insert into public.audience_daily (station_id, channel, metric, grain, day, value, org_id)
    select p_station, r.channel, r.metric, coalesce(r.grain, 'day'), r.day, r.value, v_org
    from jsonb_to_recordset(p_rows) as r(channel text, metric text, grain text, day date, value numeric)
    on conflict (station_id, channel, metric, grain, day)
    do update set value = excluded.value, received_at = now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.station_push_audience(text, text, jsonb) from public;
grant execute on function public.station_push_audience(text, text, jsonb) to anon, authenticated;
