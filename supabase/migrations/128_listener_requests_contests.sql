-- 128: Song requests and contests that really reach the station
--
-- Before this, /requests and /contests kept everything in the visitor's own
-- browser and showed invented songs, prizes, entries and winners.
--
-- ORDER: apply this, deploy the song-request function, then publish the site.
-- Safe to run twice.

-- ── Song requests ───────────────────────────────────────────────────────────
-- Written only by the song-request edge function, so a listener needs no
-- account. The listener's name and note are for staff and never public.

alter table public.song_requests alter column user_id drop not null;
alter table public.song_requests
  add column if not exists track_id       bigint,   -- Apple Music song id
  add column if not exists requester_name text,
  add column if not exists note           text,
  add column if not exists requester_hash text,     -- salted, for limits only
  add column if not exists network_hash   text;     -- salted, for limits only

-- 'pending' was the old column default; the table has never held a row.
alter table public.song_requests drop constraint if exists song_requests_status_check;
alter table public.song_requests alter column status set default 'new';
update public.song_requests set status = 'new' where status not in ('new','played','hidden');
alter table public.song_requests add constraint song_requests_status_check
  check (status in ('new','played','hidden'));

create index if not exists idx_song_requests_recent
  on public.song_requests (station_id, created_at desc);
create index if not exists idx_song_requests_requester
  on public.song_requests (requester_hash, created_at desc);
create index if not exists idx_song_requests_network
  on public.song_requests (network_hash, created_at desc);

drop policy if exists "Users can insert own requests" on public.song_requests;
drop policy if exists "Users can update own requests" on public.song_requests;
drop policy if exists "Users can view all requests"   on public.song_requests;
drop policy if exists song_requests_staff_read   on public.song_requests;
drop policy if exists song_requests_staff_status on public.song_requests;

revoke all on public.song_requests from anon, authenticated;
grant select on public.song_requests to authenticated;
grant update (status) on public.song_requests to authenticated;
grant all on public.song_requests to service_role;

create policy song_requests_staff_read on public.song_requests
  for select to authenticated using (public.is_staff());
create policy song_requests_staff_status on public.song_requests
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- The public list. Only songs matched to a real release appear, so nobody can
-- put their own words on the site. One person asking ten times counts once.
create or replace function public.most_requested_songs(p_days int default 7, p_limit int default 10)
returns table (track_id bigint, title text, artist text, album_art text, requests bigint)
language sql stable security definer set search_path to 'public' as $$
  select r.track_id, min(r.title), min(r.artist), min(r.album_art),
         count(distinct r.requester_hash)
    from public.song_requests r
   where r.station_id = 'station_wccg'
     and r.track_id is not null
     and r.status <> 'hidden'
     and r.created_at > now() - make_interval(days => least(greatest(p_days, 1), 31))
   group by r.track_id
   order by 5 desc, max(r.created_at) desc
   limit least(greatest(p_limit, 1), 25);
$$;
revoke all on function public.most_requested_songs(int, int) from public;
grant execute on function public.most_requested_songs(int, int) to anon, authenticated, service_role;

-- ── Contests ────────────────────────────────────────────────────────────────
-- FCC rule 73.1216 needs the material terms disclosed, so a contest cannot be
-- published without its prize, value, dates, how to enter and how it is won.

create table if not exists public.contests (
  id            uuid primary key default gen_random_uuid(),
  station_id    text not null default 'station_wccg' references public.stations(id),
  title         text not null check (char_length(title) between 3 and 90),
  prize         text not null check (char_length(prize) between 3 and 160),
  prize_value   numeric(10,2) check (prize_value >= 0),
  how_to_enter  text,
  how_won       text,
  sponsor       text,
  keyword       text,          -- said on the air; never sent to the public
  min_age       int  not null default 18 check (min_age between 13 and 99),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  status        text not null default 'draft' check (status in ('draft','published','cancelled')),
  winner_entry  uuid,
  winner_public text,          -- typed by staff once the winner has agreed
  drawn_at      timestamptz,
  created_at    timestamptz not null default now(),
  check (ends_at > starts_at),
  check (status <> 'published' or (
    prize_value is not null
    and char_length(btrim(coalesce(how_to_enter, ''))) >= 10
    and char_length(btrim(coalesce(how_won, ''))) >= 10))
);

create table if not exists public.contest_entries (
  id          uuid primary key default gen_random_uuid(),
  contest_id  uuid not null references public.contests(id) on delete cascade,
  station_id  text not null default 'station_wccg' references public.stations(id),
  name        text not null,
  email       text not null,
  phone       text not null,
  zip         text not null,
  ip_hash     text,
  eligible    boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index if not exists contest_entries_one_email
  on public.contest_entries (contest_id, lower(email));
create unique index if not exists contest_entries_one_phone
  on public.contest_entries (contest_id, phone);

alter table public.contests        enable row level security;
alter table public.contest_entries enable row level security;
revoke all on public.contests, public.contest_entries from anon, authenticated;
grant select, insert on public.contests to authenticated;
grant update (title, prize, prize_value, how_to_enter, how_won, sponsor, keyword,
              min_age, starts_at, ends_at, status, winner_public)
  on public.contests to authenticated;
grant select on public.contest_entries to authenticated;
grant update (eligible) on public.contest_entries to authenticated;
grant all on public.contests, public.contest_entries to service_role;

drop policy if exists contests_staff on public.contests;
drop policy if exists contest_entries_staff_read on public.contest_entries;
drop policy if exists contest_entries_staff_update on public.contest_entries;
create policy contests_staff on public.contests
  for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy contest_entries_staff_read on public.contest_entries
  for select to authenticated using (public.is_staff());
create policy contest_entries_staff_update on public.contest_entries
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- What visitors see. Says that a word is needed, never which word.
create or replace function public.public_contests()
returns table (id uuid, title text, prize text, prize_value numeric, how_to_enter text,
               how_won text, sponsor text, needs_word boolean, min_age int,
               starts_at timestamptz, ends_at timestamptz, winner_public text)
language sql stable security definer set search_path to 'public' as $$
  select c.id, c.title, c.prize, c.prize_value, c.how_to_enter, c.how_won, c.sponsor,
         nullif(btrim(coalesce(c.keyword, '')), '') is not null,
         c.min_age, c.starts_at, c.ends_at, c.winner_public
    from public.contests c
   where c.station_id = 'station_wccg' and c.status = 'published'
     and c.ends_at > now() - interval '60 days'
   order by c.ends_at;
$$;
revoke all on function public.public_contests() from public;
grant execute on function public.public_contests() to anon, authenticated, service_role;

-- Returns 'entered', or the reason it was not taken.
create or replace function public.enter_contest(
  p_contest uuid, p_name text, p_email text, p_phone text, p_zip text,
  p_of_age boolean, p_word text default null)
returns text
language plpgsql security definer set search_path to 'public' as $$
declare
  c        public.contests%rowtype;
  v_phone  text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_email  text := lower(btrim(coalesce(p_email, '')));
  v_name   text := btrim(coalesce(p_name, ''));
  v_ip     text := split_part(coalesce(
                     nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1);
  v_hash   text;
  v_word   text;
begin
  select * into c from public.contests where id = p_contest and status = 'published';
  if not found or now() < c.starts_at or now() >= c.ends_at then return 'closed'; end if;
  if p_of_age is not true then return 'age'; end if;
  if char_length(v_name) not between 2 and 80
     or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 160
     or char_length(v_phone) <> 10
     or btrim(coalesce(p_zip, '')) !~ '^\d{5}$' then
    return 'details';
  end if;

  v_hash := md5(c.id::text || v_ip);
  if v_ip <> '' then
    perform pg_advisory_xact_lock(hashtext(v_hash));
    if (select count(*) from public.contest_entries e
         where e.contest_id = c.id and e.ip_hash = v_hash
           and e.created_at > now() - interval '1 day') >= 10 then
      return 'busy';
    end if;
  end if;

  v_word := regexp_replace(lower(coalesce(c.keyword, '')), '[^a-z0-9]', '', 'g');
  if v_word <> '' and v_word <> regexp_replace(lower(coalesce(p_word, '')), '[^a-z0-9]', '', 'g') then
    return 'word';
  end if;

  insert into public.contest_entries (contest_id, station_id, name, email, phone, zip, ip_hash)
  values (c.id, c.station_id, v_name, v_email, v_phone, btrim(p_zip), v_hash)
  on conflict do nothing;
  return case when found then 'entered' else 'already' end;
end $$;
revoke all on function public.enter_contest(uuid, text, text, text, text, boolean, text) from public;
grant execute on function public.enter_contest(uuid, text, text, text, text, boolean, text)
  to anon, authenticated, service_role;

-- Random draw, after the close, once. To draw again, mark the first winner's
-- entry not eligible first.
create or replace function public.draw_contest_winner(p_contest uuid)
returns uuid
language plpgsql volatile security definer set search_path to 'public' as $$
declare
  c      public.contests%rowtype;
  v_pick uuid;
begin
  if not public.is_staff() then raise exception 'Staff only.'; end if;
  select * into c from public.contests where id = p_contest for update;
  if not found then raise exception 'Contest not found.'; end if;
  if c.ends_at > now() then raise exception 'This contest is still open.'; end if;
  if c.winner_entry is not null
     and exists (select 1 from public.contest_entries e where e.id = c.winner_entry and e.eligible) then
    raise exception 'A winner was already drawn.';
  end if;
  -- gen_random_uuid() is cryptographically random; random() is not.
  select e.id into v_pick from public.contest_entries e
   where e.contest_id = c.id and e.eligible order by gen_random_uuid() limit 1;
  if v_pick is null then raise exception 'There are no eligible entries.'; end if;
  update public.contests set winner_entry = v_pick, winner_public = null, drawn_at = now()
   where id = c.id;
  return v_pick;
end $$;
revoke all on function public.draw_contest_winner(uuid) from public, anon;
grant execute on function public.draw_contest_winner(uuid) to authenticated, service_role;

-- ── Placeholder street team stops ───────────────────────────────────────────
-- Six sample events seeded in March, never real appearances.
update public.check_in_locations set is_active = false
 where station_id = 'station_wccg' and created_at < '2026-12-31';
