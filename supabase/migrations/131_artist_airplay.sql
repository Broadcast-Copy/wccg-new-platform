-- =====================================================================
-- 131_artist_airplay.sql
--
-- Artist pages (/artists): a signed-in artist sends songs to the station,
-- reads the station's answer, and sees every time a song of theirs aired.
-- Staff work from /my/admin/music. Builds on music_submissions (125) and the
-- per-station key (099).
--
--   1. music_submissions: who sent it, files, and the station's answer
--   2. Private file storage, one folder per artist
--   3. Carts: which library cart is the artist's song, and between which dates
--   4. Songs that aired, sent by the station PC once a day
--   5. What an artist can call
--   6. What staff can call
--
-- Plays come only from the station's own record of what aired. Nothing here
-- estimates or fills in a play.
-- Proof: supabase/tests/artist_airplay.test.mjs
-- =====================================================================

-- 1 ------------------------------------------------------------------ --
alter table public.music_submissions
  add column if not exists user_id     uuid references auth.users(id) on delete set null,
  add column if not exists already_airing boolean not null default false,
  add column if not exists audio_path  text,
  add column if not exists cover_path  text,
  add column if not exists rights_confirmed_at timestamptz,
  add column if not exists artist_note text check (length(artist_note) <= 1000),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null;
comment on column public.music_submissions.artist_note is 'The station''s answer. The artist reads this.';

alter table public.music_submissions alter column music_link drop not null;
alter table public.music_submissions drop constraint if exists music_submissions_source_check;
alter table public.music_submissions add constraint music_submissions_source_check
  check (source in ('contact', 'upload-music', 'artist-page'));
alter table public.music_submissions drop constraint if exists music_submissions_has_song;
alter table public.music_submissions add constraint music_submissions_has_song
  check (music_link is not null or audio_path is not null or already_airing);

create index if not exists idx_music_submissions_user on public.music_submissions (user_id, created_at desc);
create index if not exists idx_music_submissions_email on public.music_submissions (lower(email)) where user_id is null;
create index if not exists idx_music_submissions_reviewed_by on public.music_submissions (reviewed_by);

-- Answers go through staff_answer_song below, which records who and when.
revoke update (status) on public.music_submissions from authenticated;
drop policy if exists music_submissions_staff_status on public.music_submissions;

-- 2 ------------------------------------------------------------------ --
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artist-music', 'artist-music', false, 104857600,
        array['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/wave','audio/flac','audio/x-flac','image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Artist reads own music folder" on storage.objects;
create policy "Artist reads own music folder" on storage.objects for select to authenticated
  using (bucket_id = 'artist-music' and (storage.foldername(objects.name))[1] = (select auth.uid())::text);
drop policy if exists "Artist uploads to own music folder" on storage.objects;
create policy "Artist uploads to own music folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'artist-music' and (storage.foldername(objects.name))[1] = (select auth.uid())::text);
drop policy if exists "Staff read artist music" on storage.objects;
create policy "Staff read artist music" on storage.objects for select to authenticated
  using (bucket_id = 'artist-music' and (select public.is_staff()));

-- 3 ------------------------------------------------------------------ --
-- The library reuses cart numbers, so a cart is an artist's song BETWEEN dates.
create table if not exists public.artist_song_carts (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.music_submissions(id) on delete cascade,
  cart          int not null check (cart between 1 and 999999),
  starts_on     date not null,
  ends_on       date,
  created_by    uuid default auth.uid() references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  station_id    text not null references public.stations(id) on delete restrict,
  check (ends_on is null or ends_on >= starts_on)
);
create index if not exists idx_artist_song_carts_submission on public.artist_song_carts (submission_id);
create index if not exists idx_artist_song_carts_created_by on public.artist_song_carts (created_by);
create index if not exists idx_artist_song_carts_station on public.artist_song_carts (station_id);

-- 4 ------------------------------------------------------------------ --
create table if not exists public.station_song_airings (
  station_id text not null references public.stations(id) on delete cascade,
  aired_on   date not null,
  aired_at   time not null,          -- station local time, when the song started
  cart       int not null check (cart between 1 and 999999),
  artist     text,
  title      text,
  seconds    smallint check (seconds between 0 and 3600),  -- how long it actually played
  primary key (station_id, aired_on, aired_at, cart)
);
create index if not exists idx_station_song_airings_cart on public.station_song_airings (station_id, cart, aired_on);
create table if not exists public.station_song_airing_days (
  station_id  text not null references public.stations(id) on delete cascade,
  aired_on    date not null,
  received_at timestamptz not null default now(),
  has_gaps    boolean not null default false,  -- the station's record misses part of the day
  primary key (station_id, aired_on)
);

do $$ declare t text; begin
  foreach t in array array['artist_song_carts', 'station_song_airings', 'station_song_airing_days'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists tenant_isolation on public.%I', t);
    execute format('create policy tenant_isolation on public.%I as restrictive for all using (public.can_access_station(station_id)) with check (public.can_access_station(station_id))', t);
    execute format('drop policy if exists %I on public.%I', t || '_staff_read', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_staff()))', t || '_staff_read', t);
  end loop;
end $$;

-- The station PC replaces one finished day at a time; sending a day twice is safe.
create or replace function public.station_push_song_airings(p_station text, p_key text, p_date date, p_rows jsonb, p_gaps boolean default false)
returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if not exists (select 1 from public.airsuite_station_keys k where k.station_id = p_station and k.key::text = p_key) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_date is null or p_date >= (now() at time zone 'America/New_York')::date then
    raise exception 'only a finished day can be sent' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 2000 then
    raise exception 'rows must be a list of 1 to 2000' using errcode = '22023';
  end if;
  delete from public.station_song_airings where station_id = p_station and aired_on = p_date;
  insert into public.station_song_airings (station_id, aired_on, aired_at, cart, artist, title, seconds)
    select distinct on (r.aired_at, r.cart) p_station, p_date, r.aired_at, r.cart,
           left(r.artist, 200), left(r.title, 200), r.seconds
    from jsonb_to_recordset(p_rows) as r(aired_at time, cart int, artist text, title text, seconds smallint)
    order by r.aired_at, r.cart, r.seconds desc nulls last;
  get diagnostics n = row_count;
  insert into public.station_song_airing_days (station_id, aired_on, has_gaps) values (p_station, p_date, coalesce(p_gaps, false))
    on conflict (station_id, aired_on) do update set received_at = now(), has_gaps = excluded.has_gaps;
  return n;
end $$;
revoke all on function public.station_push_song_airings(text, text, date, jsonb, boolean) from public;
grant execute on function public.station_push_song_airings(text, text, date, jsonb, boolean) to anon, authenticated;

-- One row per play, for every submission. A song cut off in its first 30 seconds
-- is not counted as a play. Not callable from the site: the
-- functions below decide whose plays a person may read.
create or replace function public.artist_plays(p_submission uuid)
returns table (aired_on date, aired_at time, seconds smallint)
language sql stable security definer set search_path to 'public' as $$
  select distinct a.aired_on, a.aired_at, a.seconds
  from public.artist_song_carts k
  join public.station_song_airings a on a.station_id = k.station_id and a.cart = k.cart
   and a.aired_on >= k.starts_on and (k.ends_on is null or a.aired_on <= k.ends_on)
  where k.submission_id = p_submission and (a.seconds is null or a.seconds >= 30);
$$;
revoke all on function public.artist_plays(uuid) from public, anon, authenticated;

-- 5 ------------------------------------------------------------------ --
create or replace function public.artist_send_song(p jsonb)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid(); v_email text; v_id uuid := gen_random_uuid(); v_path text;
  v_artist text := trim(coalesce(p->>'artist_name', '')); v_song text := trim(coalesce(p->>'song_title', ''));
  v_link text := nullif(trim(p->>'music_link'), ''); v_airing boolean := coalesce((p->>'already_airing')::boolean, false);
begin
  if v_uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  select email into v_email from auth.users where id = v_uid;
  if v_email is null then raise exception 'Your account needs an email address.' using errcode = '22023'; end if;
  if length(v_artist) not between 1 and 120 then raise exception 'Enter the artist name.' using errcode = '22023'; end if;
  if length(v_song) not between 1 and 160 then raise exception 'Enter the song title.' using errcode = '22023'; end if;
  if v_link is not null and (v_link !~* '^https?://[^\s]+$' or length(v_link) > 500) then
    raise exception 'The link has to start with https://' using errcode = '22023';
  end if;
  foreach v_path in array array_remove(array[p->>'audio_path', p->>'cover_path'], null) loop
    if split_part(v_path, '/', 1) <> v_uid::text
       or not exists (select 1 from storage.objects o where o.bucket_id = 'artist-music' and o.name = v_path) then
      raise exception 'A file did not upload. Try again.' using errcode = '22023';
    end if;
  end loop;
  if not v_airing and v_link is null and p->>'audio_path' is null then
    raise exception 'Add the song file or a link to it.' using errcode = '22023';
  end if;
  if not coalesce((p->>'rights')::boolean, false) then
    raise exception 'Confirm that you have the rights to this song.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('artist_send_song:' || v_uid));
  if (select count(*) from public.music_submissions where user_id = v_uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That is 20 songs today. Send the rest tomorrow.' using errcode = '22023';
  end if;
  insert into public.music_submissions (id, source, user_id, email, artist_name, song_title, phone, city, genre, version,
      music_link, audio_path, cover_path, notes, already_airing, rights_confirmed_at)
    values (v_id, 'artist-page', v_uid, v_email, v_artist, v_song, left(nullif(trim(p->>'phone'), ''), 40),
      left(nullif(trim(p->>'city'), ''), 120), left(nullif(trim(p->>'genre'), ''), 60), left(nullif(trim(p->>'version'), ''), 20),
      v_link, p->>'audio_path', p->>'cover_path', left(nullif(trim(p->>'notes'), ''), 2000), v_airing, now());
  return v_id;
end $$;

-- Songs sent through the older forms, before the artist had an account, join the
-- account that proved it owns the same email address.
create or replace function public.artist_claim_by_email()
returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  update public.music_submissions m set user_id = u.id
    from auth.users u
    where u.id = auth.uid() and u.email_confirmed_at is not null
      and m.user_id is null and lower(m.email) = lower(u.email);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.artist_songs()
returns table (id uuid, artist_name text, song_title text, status text, already_airing boolean, artist_note text,
  cover_path text, sent_at timestamptz, linked boolean, plays int, plays_7 int, plays_30 int,
  last_on date, last_at time, recent_days date[])
language sql stable security definer set search_path to 'public' as $$
  with d as (select max(aired_on) as through from public.station_song_airing_days where station_id = 'station_wccg')
  select m.id, m.artist_name, m.song_title, m.status, m.already_airing, m.artist_note, m.cover_path, m.created_at,
    exists (select 1 from public.artist_song_carts k where k.submission_id = m.id),
    count(p.aired_on)::int,
    (count(p.aired_on) filter (where p.aired_on > d.through - 7))::int,
    (count(p.aired_on) filter (where p.aired_on > d.through - 30))::int,
    max(p.aired_on), (array_agg(p.aired_at order by p.aired_on desc nulls last, p.aired_at desc))[1],
    coalesce(array_agg(p.aired_on order by p.aired_on) filter (where p.aired_on > d.through - 30), '{}')
  from public.music_submissions m cross join d
  left join lateral public.artist_plays(m.id) p on true
  where m.user_id = auth.uid()
  group by m.id, d.through
  order by max(p.aired_on) desc nulls last, m.created_at desc;
$$;

create or replace function public.artist_song_plays(p_submission uuid, p_from date, p_to date)
returns table (aired_on date, aired_at time, seconds smallint)
language sql stable security definer set search_path to 'public' as $$
  select p.* from public.artist_plays(p_submission) p
  where p.aired_on between p_from and least(p_to, p_from + 366)
    and exists (select 1 from public.music_submissions m where m.id = p_submission
                and (m.user_id = auth.uid() or (public.is_staff() and public.can_access_station(m.station_id))))
  order by p.aired_on desc, p.aired_at desc;
$$;

-- First and last day the station has sent, so the page can say what it covers.
create or replace function public.artist_plays_cover()
returns table (first_day date, last_day date)
language sql stable security definer set search_path to 'public' as $$
  select min(aired_on), max(aired_on) from public.station_song_airing_days where station_id = 'station_wccg';
$$;

-- Days when the station's record misses some hours, so a play may be missing too.
create or replace function public.artist_gap_days(p_from date, p_to date)
returns setof date language sql stable security definer set search_path to 'public' as $$
  select aired_on from public.station_song_airing_days
  where station_id = 'station_wccg' and has_gaps and aired_on between p_from and p_to order by 1;
$$;

-- 6 ------------------------------------------------------------------ --
create or replace function public.staff_song_station(p_submission uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare v text;
begin
  if not public.is_staff() then raise exception 'staff only' using errcode = '42501'; end if;
  select station_id into v from public.music_submissions where id = p_submission and public.can_access_station(station_id);
  if v is null then raise exception 'song not found' using errcode = 'P0002'; end if;
  return v;
end $$;

create or replace function public.staff_answer_song(p_submission uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.staff_song_station(p_submission);
  update public.music_submissions set status = p_status, artist_note = nullif(trim(p_note), ''),
    reviewed_at = now(), reviewed_by = auth.uid() where id = p_submission;
end $$;

-- Songs that have aired, to find the cart. Searches what the station sent.
create or replace function public.staff_find_cart(p_search text)
returns table (cart int, artist text, title text, plays int, first_on date, last_on date)
language sql stable security definer set search_path to 'public' as $$
  select a.cart, a.artist, a.title, count(*)::int, min(a.aired_on), max(a.aired_on)
  from public.station_song_airings a
  where public.is_staff() and public.can_access_station(a.station_id) and length(trim(p_search)) >= 2
    and (a.cart::text = trim(p_search)
         or position(lower(trim(p_search)) in lower(coalesce(a.artist, '') || ' ' || coalesce(a.title, ''))) > 0)
  group by a.cart, a.artist, a.title
  order by max(a.aired_on) desc, count(*) desc limit 25;
$$;

create or replace function public.staff_link_cart(p_submission uuid, p_cart int, p_from date, p_to date default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_station text := public.staff_song_station(p_submission); v_id uuid;
begin
  if p_from is null then raise exception 'Choose the first day.' using errcode = '22023'; end if;
  insert into public.artist_song_carts (submission_id, cart, starts_on, ends_on, station_id)
    values (p_submission, p_cart, p_from, p_to, v_station) returning id into v_id;
  update public.music_submissions set status = 'accepted', reviewed_at = now(), reviewed_by = auth.uid()
    where id = p_submission and status <> 'accepted';
  return v_id;
end $$;

create or replace function public.staff_unlink_cart(p_link uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.staff_song_station((select submission_id from public.artist_song_carts where id = p_link));
  delete from public.artist_song_carts where id = p_link;
end $$;

do $$ declare f text; begin
  foreach f in array array['artist_send_song(jsonb)', 'artist_claim_by_email()', 'artist_songs()',
    'artist_song_plays(uuid, date, date)', 'artist_plays_cover()', 'artist_gap_days(date, date)', 'staff_song_station(uuid)',
    'staff_answer_song(uuid, text, text)', 'staff_find_cart(text)', 'staff_link_cart(uuid, int, date, date)',
    'staff_unlink_cart(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
