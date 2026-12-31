-- 124: Community news (/news)
-- Headlines from the official Cumberland County, Cumberland County Schools and
-- Fayetteville PWC news pages. Written only by the community-news-sync edge
-- function. Headline, date and link ONLY: the PWC and CCS terms do not allow a
-- commercial site to copy their text or pictures without written permission.
--
-- ORDER: deploy the community-news-sync function first. The last statement
-- here starts automatic posting (every 10 minutes).
--   Stop it:       select cron.unschedule('community-news-sync');
--   Hide one post: update community_news set status = 'hidden' where id = '...';
--                  (a hidden post stays hidden; the sync never brings it back)

create table if not exists public.community_news (
  id            uuid primary key default gen_random_uuid(),
  source        text not null check (source in ('county','schools','pwc')),
  external_id   text not null,
  title         text not null,
  url           text not null check (url like 'https://%'),
  published_on  date not null,
  published_at  timestamptz,                 -- only when the source gives a time
  first_seen_at timestamptz not null default now(),
  -- visible | withdrawn (gone from the official page) | hidden (by staff)
  status        text not null default 'visible'
                check (status in ('visible','withdrawn','hidden')),
  unique (source, external_id)
);

create index if not exists idx_community_news_feed
  on public.community_news (published_on desc, published_at desc nulls last)
  where status = 'visible';

-- One row per source, so the page can say when each was last read and can
-- admit it when a source has stopped answering.
create table if not exists public.community_news_sources (
  source          text primary key,
  last_checked_at timestamptz,
  last_ok_at      timestamptz,
  last_error      text
);
insert into public.community_news_sources (source)
values ('county'), ('schools'), ('pwc')
on conflict do nothing;

alter table public.community_news         enable row level security;
alter table public.community_news_sources enable row level security;

revoke all on public.community_news, public.community_news_sources from anon, authenticated;
grant select on public.community_news to anon, authenticated;
grant update (status) on public.community_news to authenticated;
grant select (source, last_checked_at, last_ok_at) on public.community_news_sources to anon, authenticated;
grant all on public.community_news, public.community_news_sources to service_role;

create policy community_news_public_read on public.community_news
  for select using (status = 'visible' or public.is_admin());
create policy community_news_admin_status on public.community_news
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy community_news_sources_public_read on public.community_news_sources
  for select using (true);

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('community-news-sync')
where exists (select 1 from cron.job where jobname = 'community-news-sync');

-- The key is the site's public publishable key, needed only to route the call.
select cron.schedule(
  'community-news-sync',
  '3-59/10 * * * *',
  $$
  select net.http_post(
    url     := 'https://irjiqbmoohklagdegezz.supabase.co/functions/v1/community-news-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_w9EytFGBM7mEvefmGhsZ9w_bXbmNjQ4'
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
