-- 126: Community events (/events)
-- Local events from outside organizers, kept apart from public.events (the
-- station's own events and tickets). Title, time, place and a link to the
-- organizer ONLY: no copied descriptions or pictures.
--   source 'library'   = read from the public library's calendar feed by the
--                        community-events-sync edge function
--   source 'organizer' = added by hand from the organizer's own page, because
--                        their sites offer no feed or bar automated reading
--
-- ORDER: deploy the community-events-sync function first. The last statement
-- here starts the automatic library updates (every 3 hours).
--   Stop it:        select cron.unschedule('community-events-sync');
--   Hide one event: update community_events set status = 'hidden' where id = '...';

create table if not exists public.community_events (
  id            uuid primary key default gen_random_uuid(),
  source        text not null check (source in ('library','organizer')),
  external_id   text not null,
  title         text not null,
  starts_on     date not null,               -- Fayetteville calendar date
  start_time    time,                        -- Fayetteville clock; null = all day or not given
  ends_on       date check (ends_on >= starts_on),
  venue         text not null,
  url           text not null check (url like 'https://%'),
  organizer     text not null,
  category      text not null
                check (category in ('music','comedy','sports','arts','community','library')),
  note          text,
  first_seen_at timestamptz not null default now(),
  -- visible | withdrawn (gone from the feed) | hidden (by staff)
  status        text not null default 'visible'
                check (status in ('visible','withdrawn','hidden')),
  unique (source, external_id)
);

create index if not exists idx_community_events_upcoming
  on public.community_events (starts_on, start_time) where status = 'visible';

insert into public.community_news_sources (source) values ('library') on conflict do nothing;

alter table public.community_events enable row level security;
revoke all on public.community_events from anon, authenticated;
grant select on public.community_events to anon, authenticated;
grant insert, update, delete on public.community_events to authenticated;
grant all on public.community_events to service_role;

create policy community_events_public_read on public.community_events
  for select using (status = 'visible' or public.is_admin());
create policy community_events_admin_write on public.community_events
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Checked against each organizer's own page on 2026-12-31.
insert into public.community_events
  (source, external_id, title, starts_on, start_time, ends_on, venue, url, organizer, category, note)
values
  ('organizer', 'nye-2026', 'District New Year''s Eve Spectacular with Gym Class Heroes', '2026-12-31', '19:30', null, 'Festival Park, 335 Ray Ave.', 'https://www.visitfaync.com/events/2026-district-nye-spectacular/', 'City of Fayetteville and Cool Spring Downtown District', 'music', null),
  ('organizer', 'fsu-w-0102', 'Fayetteville State women''s basketball vs. Southern Wesleyan', '2027-01-02', '14:00', null, 'Capel Arena', 'https://fsubroncos.com/sports/womens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', null),
  ('organizer', 'fsu-0109', 'Fayetteville State basketball vs. Winston-Salem State', '2027-01-09', '14:00', null, 'Capel Arena', 'https://fsubroncos.com/sports/mens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', 'Women first, men at 4 PM'),
  ('organizer', 'fsu-0114', 'Fayetteville State basketball vs. Elizabeth City State', '2027-01-14', '17:30', null, 'Capel Arena', 'https://fsubroncos.com/sports/mens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', 'Women first, men at 7:30 PM'),
  ('organizer', 'fsu-0121', 'Fayetteville State basketball vs. Shaw', '2027-01-21', '17:30', null, 'Capel Arena', 'https://fsubroncos.com/sports/mens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', 'Women first, men at 7:30 PM'),
  ('organizer', 'fsu-0123', 'Fayetteville State basketball vs. Lincoln (Pa.)', '2027-01-23', '14:00', null, 'Capel Arena', 'https://fsubroncos.com/sports/mens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', 'Women first, men at 4 PM'),
  ('organizer', 'fsu-0128', 'Fayetteville State basketball vs. Bowie State', '2027-01-28', '17:30', null, 'Capel Arena', 'https://fsubroncos.com/sports/mens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', 'Women first, men at 7:30 PM'),
  ('organizer', 'fsu-0206', 'Fayetteville State basketball vs. Johnson C. Smith', '2027-02-06', '14:00', null, 'Capel Arena', 'https://fsubroncos.com/sports/mens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', 'Women first, men at 4 PM'),
  ('organizer', 'fsu-0210', 'Fayetteville State basketball vs. Claflin', '2027-02-10', '17:30', null, 'Capel Arena', 'https://fsubroncos.com/sports/mens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', 'Women first, men at 7:30 PM'),
  ('organizer', 'fsu-0213', 'Fayetteville State basketball vs. Bluefield State', '2027-02-13', '14:00', null, 'Capel Arena', 'https://fsubroncos.com/sports/mens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', 'Women first, men at 4 PM'),
  ('organizer', 'fsu-0219', 'Fayetteville State basketball vs. Livingstone', '2027-02-19', '17:30', null, 'Capel Arena', 'https://fsubroncos.com/sports/mens-basketball/schedule/2026-27', 'Fayetteville State Athletics', 'sports', 'Women first, men at 7:30 PM'),
  ('organizer', 'marksmen-0108', 'Marksmen hockey vs. Athens: Sitcom Night', '2027-01-08', '19:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0109', 'Marksmen hockey vs. Athens: Shrek Night', '2027-01-09', '18:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0122', 'Marksmen hockey vs. Quad City: Rock the Rink', '2027-01-22', '19:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0123', 'Marksmen hockey vs. Quad City: Star Wars Night', '2027-01-23', '18:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0124', 'Marksmen hockey vs. Quad City: Salute to Service', '2027-01-24', '15:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0205', 'Marksmen hockey vs. Pee Dee: Around the World', '2027-02-05', '19:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0206', 'Marksmen hockey vs. Pee Dee: Operation Sellout', '2027-02-06', '18:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0219', 'Marksmen hockey vs. Pensacola: Slap Shot Night', '2027-02-19', '19:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0220', 'Marksmen hockey vs. Pensacola: Heroes Night', '2027-02-20', '18:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0221', 'Marksmen hockey vs. Pensacola: Salute to Service', '2027-02-21', '15:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0311', 'Marksmen hockey vs. Roanoke: School Day Game', '2027-03-11', '10:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0312', 'Marksmen hockey vs. Huntsville: Lego Night', '2027-03-12', '19:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0313', 'Marksmen hockey vs. Huntsville: Return of the Fatbacks', '2027-03-13', '18:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0326', 'Marksmen hockey vs. Birmingham: Mighty Ducks Night', '2027-03-26', '19:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'marksmen-0327', 'Marksmen hockey vs. Birmingham: Marky''s Birthday Bash', '2027-03-27', '18:00', null, 'Crown Coliseum', 'https://marksmenhockey.com/schedule/', 'Fayetteville Marksmen', 'sports', null),
  ('organizer', 'crown-runway', 'The Runway Is Everything', '2027-01-09', '19:00', null, 'Crown Expo Center', 'https://www.crowncomplexnc.com/events/detail/the-runway-is-everything-a-girl-to-remember-production', 'Crown Complex', 'arts', 'Doors at 6 PM'),
  ('organizer', 'crown-tobymac', 'TobyMac: Hits Deep Tour 2027', '2027-01-28', '19:00', null, 'Crown Coliseum', 'https://www.crowncomplexnc.com/events/detail/toby-macs-hits-deep-tour-2027', 'Crown Complex', 'music', null),
  ('organizer', 'crown-fishing', 'Fayetteville Fishing Expo', '2027-02-05', '10:00', '2027-02-07', 'Crown Expo Center', 'https://www.crowncomplexnc.com/events/detail/fayetteville-fishing-expo', 'Crown Complex', 'community', null),
  ('organizer', 'cfrt-frozen', 'Frozen: The Musical', '2027-01-21', '19:00', '2027-02-14', 'Cape Fear Regional Theatre, 1209 Hay St.', 'https://www.cfrt.org/frozen-the-musical/', 'Cape Fear Regional Theatre', 'arts', 'Times change by day'),
  ('organizer', 'fso-0123', 'Fayetteville Symphony: Dvořák 8', '2027-01-23', '19:30', null, 'Pine Forest High School', 'https://www.fayettevillesymphony.org/calendar/', 'Fayetteville Symphony Orchestra', 'music', null),
  ('organizer', 'fso-0220', 'Fayetteville Symphony: Tchaikovsky 5', '2027-02-20', '19:30', null, 'Pine Forest High School', 'https://www.fayettevillesymphony.org/calendar/', 'Fayetteville Symphony Orchestra', 'music', null),
  ('organizer', 'fso-0410', '5 Folk Songs in Counterpoint', '2027-04-10', '19:30', null, 'St. John''s Episcopal Church', 'https://www.fayettevillesymphony.org/calendar/', 'Fayetteville Symphony Orchestra', 'music', null),
  ('organizer', 'cameo-badmomz', 'Bad Momz of Comedy', '2027-01-22', '20:00', null, 'Cameo Art House Theatre, 225 Hay St.', 'https://ticketmesandhills.com/events/bad-momz-of-comedy-at-the-cameo-1-22-2027', 'Cameo Art House Theatre', 'comedy', '18 and up. Doors at 7 PM'),
  ('organizer', 'cameo-summerstock', 'Summer Stock (1950) on the big screen', '2027-01-24', '16:30', null, 'Cameo Art House Theatre, 225 Hay St.', 'https://ticketmesandhills.com/events/summer-stock-1-24-2027', 'Cameo Art House Theatre', 'arts', null),
  ('organizer', 'candle-queen', 'Candlelight concert: Queen vs. ABBA', '2027-02-12', '18:30', null, 'Cameo Art House Theatre, 225 Hay St.', 'https://feverup.com/m/805002', 'Candlelight Concerts', 'music', 'Second show at 8:30 PM'),
  ('organizer', 'candle-mj', 'Candlelight concert: Tribute to Michael Jackson', '2027-02-27', '18:30', null, 'Cameo Art House Theatre, 225 Hay St.', 'https://feverup.com/m/852824', 'Candlelight Concerts', 'music', 'Second show at 8:30 PM'),
  ('organizer', 'paddys-0107', 'Josh Black at Paddy''s Comedy Club', '2027-01-07', null, null, 'Paddy''s Comedy Club, 2606 Raeford Rd.', 'https://fayettevillespremiercomedyclub.com/', 'Paddy''s Comedy Club', 'comedy', '18 and up. Showtime on their page'),
  ('organizer', 'paddys-0114', 'Sherri Priester at Paddy''s Comedy Club', '2027-01-14', null, null, 'Paddy''s Comedy Club, 2606 Raeford Rd.', 'https://fayettevillespremiercomedyclub.com/', 'Paddy''s Comedy Club', 'comedy', '18 and up. Showtime on their page'),
  ('organizer', 'paddys-0121', 'Marcus Monroe at Paddy''s Comedy Club', '2027-01-21', null, null, 'Paddy''s Comedy Club, 2606 Raeford Rd.', 'https://fayettevillespremiercomedyclub.com/', 'Paddy''s Comedy Club', 'comedy', '18 and up. Showtime on their page'),
  ('organizer', 'paddys-0128', 'Dusty Cagle at Paddy''s Comedy Club', '2027-01-28', null, null, 'Paddy''s Comedy Club, 2606 Raeford Rd.', 'https://fayettevillespremiercomedyclub.com/', 'Paddy''s Comedy Club', 'comedy', '18 and up. Showtime on their page'),
  ('organizer', 'paddys-0227', 'David Lucas at Paddy''s Comedy Club', '2027-02-27', null, null, 'Paddy''s Comedy Club, 2606 Raeford Rd.', 'https://fayettevillespremiercomedyclub.com/', 'Paddy''s Comedy Club', 'comedy', '18 and up. Showtime on their page'),
  ('organizer', 'paddys-0116', 'Steve Hofstetter and Friends', '2027-01-16', '19:00', null, 'Paddy''s Comedy Club, 2606 Raeford Rd.', 'https://www.stevehofstetter.com/tour/16709', 'Paddy''s Comedy Club', 'comedy', '18 and up'),
  ('organizer', 'arts-barbershops', 'Not Too Much Off the Top: Barbershops and Salons as Gathering Spaces', '2027-01-22', '18:00', '2027-02-28', 'Arts Council, 301 Hay St.', 'https://www.theartscouncil.com/post/arts-council-of-fayetteville-cumberland-county-announces-2026-2027-season-of-exhibits', 'Arts Council of Fayetteville/Cumberland County', 'arts', 'Free exhibit. Opening reception 6 to 8 PM Jan. 22'),
  ('organizer', 'race-voice5k', 'Be Their Voice 5K', '2027-01-23', '09:00', null, 'Methodist University', 'https://runsignup.com/Race/NC/Fayetteville/StopHumanTrafficking5k', 'Be Their Voice 5K', 'community', null),
  ('organizer', 'dogwood-2027', 'Fayetteville Dogwood Festival', '2027-04-23', null, '2027-04-25', 'Downtown Fayetteville', 'https://www.thedogwoodfestival.com/', 'Fayetteville Dogwood Festival', 'community', 'Free')
on conflict (source, external_id) do nothing;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('community-events-sync')
where exists (select 1 from cron.job where jobname = 'community-events-sync');

-- The key is the site's public publishable key, needed only to route the call.
select cron.schedule(
  'community-events-sync',
  '17 */3 * * *',
  $$
  select net.http_post(
    url     := 'https://irjiqbmoohklagdegezz.supabase.co/functions/v1/community-events-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_w9EytFGBM7mEvefmGhsZ9w_bXbmNjQ4'
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
