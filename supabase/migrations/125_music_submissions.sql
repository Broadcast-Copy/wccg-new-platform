-- 125_music_submissions.sql
-- Keeps every song sent through the website's two music forms (/contact, Submit
-- Music tab, and /creators/upload-music), so the station has a list of who sent
-- what. Until now both forms threw the submission away.
--
-- Only the contact-form edge function writes here (service_role, which bypasses
-- RLS). Staff can read and update the status; visitors have no access at all,
-- because the rows hold names, emails and phone numbers.
-- Safe to run twice.

create table if not exists public.music_submissions (
  id uuid primary key,  -- derived from the content, so pressing send twice adds one row
  created_at timestamptz not null default now(),
  station_id text not null default 'station_wccg' references public.stations(id) on delete restrict,
  source text not null check (source in ('contact', 'upload-music')),
  artist_name text not null,
  legal_name text,
  email text not null,
  phone text,
  city text,
  state text,
  links text,
  song_title text not null,
  genre text,
  version text,
  music_link text not null,
  notes text,
  status text not null default 'new' check (status in ('new', 'reviewed', 'accepted', 'declined'))
);

create index if not exists music_submissions_created_idx on public.music_submissions (created_at desc);

alter table public.music_submissions enable row level security;

revoke all on public.music_submissions from public, anon, authenticated;
grant select, update (status) on public.music_submissions to authenticated;
grant all on public.music_submissions to service_role;

drop policy if exists tenant_isolation on public.music_submissions;
create policy tenant_isolation on public.music_submissions as restrictive
  using (public.can_access_station(station_id)) with check (public.can_access_station(station_id));

drop policy if exists music_submissions_staff_read on public.music_submissions;
create policy music_submissions_staff_read on public.music_submissions
  for select to authenticated using (public.is_staff());

drop policy if exists music_submissions_staff_status on public.music_submissions;
create policy music_submissions_staff_status on public.music_submissions
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
