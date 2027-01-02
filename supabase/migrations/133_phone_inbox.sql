-- 133: Phone inbox
-- Every call the phone assistants take (main line and hotline) lands in the CRM
-- as a phone_messages row. The CRM then sends it to a department:
--   1. the department the caller asked for, if the assistant heard one, else
--   2. the department whose "handles" list has that kind of message, else
--   3. Front Desk.
-- Callers are matched to their CRM client by phone number. Department members get
-- a site notification. Advertising calls also become a lead and a deal; that part
-- is the phone-message edge function, which uses the same code as the contact form.
--
-- Department names are only labels and can be changed on the page. No staff names
-- or phone numbers are in this file: this repository is public.
-- Proof: supabase/tests/phone_inbox.test.mjs

create table if not exists public.phone_departments (
  id              text primary key,
  name            text not null check (length(trim(name)) between 1 and 40),
  handles         text[] not null default '{}',
  -- Staff phone for live transfers, +1 and ten digits. Empty = always take a message.
  transfer_number text check (transfer_number ~ '^\+1[0-9]{10}$'),
  sort            int not null default 0
);

insert into public.phone_departments (id, name, handles, sort) values
  ('sales',      'Sales',      array['commercial'], 1),
  ('music',      'Music',      array['song'],       2),
  ('promotions', 'Promotions', array['shoutout'],   3),
  ('front_desk', 'Front Desk', array['voicemail','unfinished'], 4)
on conflict (id) do nothing;

create table if not exists public.phone_department_members (
  department_id text not null references public.phone_departments(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  primary key (department_id, user_id)
);
create index if not exists idx_phone_members_user on public.phone_department_members (user_id);

create table if not exists public.phone_messages (
  id            uuid primary key,
  org_id        text not null default 'org_carson',
  call_id       text not null,
  line          text not null check (line in ('main','hotline')),
  -- voicemail | shoutout | commercial (wants to advertise) | song (asked for the
  -- upload link) | unfinished (hung up before leaving anything)
  kind          text not null check (kind in ('voicemail','shoutout','commercial','song','unfinished')),
  department_id text references public.phone_departments(id) on update cascade on delete set null,
  assigned_to   uuid references auth.users(id) on delete set null,
  asked_for     text,
  client_id     uuid references public.crm_clients(id) on delete set null,
  caller_name   text,
  caller_phone  text,
  summary       text,
  transcript    text,
  audio_path    text,
  audio_seconds int,
  ok_to_air     boolean not null default false,
  link_texted   boolean not null default false,
  status        text not null default 'new' check (status in ('new','done')),
  handled_by    uuid references auth.users(id) on delete set null,
  handled_at    timestamptz,
  staff_note    text,
  created_at    timestamptz not null default now()
);
create index if not exists idx_phone_messages_inbox on public.phone_messages (department_id, status, created_at desc);
create index if not exists idx_phone_messages_client on public.phone_messages (client_id) where client_id is not null;
create index if not exists idx_phone_messages_assigned on public.phone_messages (assigned_to) where assigned_to is not null;

-- Routing ------------------------------------------------------------------ --
create or replace function public.phone_message_route()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.department_id is null
     or not exists (select 1 from phone_departments where id = new.department_id) then
    new.department_id := coalesce(
      (select id from phone_departments where new.kind = any(handles) order by sort limit 1),
      (select id from phone_departments where id = 'front_desk'));
  end if;
  if new.client_id is null and length(regexp_replace(coalesce(new.caller_phone,''), '\D', '', 'g')) >= 10 then
    select c.id into new.client_id from crm_clients c
     where c.org_id = new.org_id and c.status <> 'archived'
       and right(regexp_replace(coalesce(c.contact_phone,''), '\D', '', 'g'), 10)
         = right(regexp_replace(new.caller_phone, '\D', '', 'g'), 10)
     order by c.created_at limit 1;
  end if;
  return new;
end $$;
drop trigger if exists phone_message_route on public.phone_messages;
create trigger phone_message_route before insert on public.phone_messages
  for each row execute function public.phone_message_route();

create or replace function public.phone_message_notify()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'UPDATE' and new.department_id is not distinct from old.department_id
     and new.assigned_to is not distinct from old.assigned_to then
    return new;
  end if;
  insert into notifications (user_id, type, title, body, link)
  select u.user_id, 'PHONE_MESSAGE',
         'New phone message from ' || coalesce(new.caller_name, new.caller_phone, 'a caller'),
         left(coalesce(new.summary, new.transcript), 200), '/my/phone'
  from (
    select user_id from phone_department_members
     where department_id = new.department_id and new.assigned_to is null
    union
    select new.assigned_to where new.assigned_to is not null
  ) u
  where u.user_id is distinct from auth.uid();
  return new;
end $$;
drop trigger if exists phone_message_notify on public.phone_messages;
create trigger phone_message_notify after insert or update on public.phone_messages
  for each row execute function public.phone_message_notify();

-- Who sees what ------------------------------------------------------------ --
-- CRM staff see everything. Anyone else sees their department's messages and the
-- ones handed to them.
create or replace function public.can_see_phone(p_department text, p_assigned uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select is_staff() or p_assigned = auth.uid() or exists (
    select 1 from phone_department_members m
    where m.user_id = auth.uid() and m.department_id = p_department);
$$;

create or replace function public.uses_phone_inbox()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select is_staff()
      or exists (select 1 from phone_department_members where user_id = auth.uid())
      or exists (select 1 from phone_messages where assigned_to = auth.uid());
$$;

alter table public.phone_departments enable row level security;
alter table public.phone_department_members enable row level security;
alter table public.phone_messages enable row level security;
revoke all on public.phone_departments, public.phone_department_members, public.phone_messages from anon, authenticated;
grant select, insert, update, delete on public.phone_departments, public.phone_department_members to authenticated;
grant select on public.phone_messages to authenticated;
grant all on public.phone_departments, public.phone_department_members, public.phone_messages to service_role;

create policy phone_departments_read on public.phone_departments
  for select to authenticated using ((select public.uses_phone_inbox()));
create policy phone_departments_admin on public.phone_departments
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy phone_members_read on public.phone_department_members
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_staff()));
create policy phone_members_admin on public.phone_department_members
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy tenant_isolation on public.phone_messages
  as restrictive for all using (public.can_access_org(org_id)) with check (public.can_access_org(org_id));
create policy phone_messages_read on public.phone_messages
  for select to authenticated using (public.can_see_phone(department_id, assigned_to));

-- Staff change messages only through this, so handing a message to a department
-- you are not in works, and what the caller said can't be edited.
create or replace function public.update_phone_message(
  p_id uuid, p_status text, p_department text, p_assigned uuid, p_note text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from phone_messages m where m.id = p_id
                 and can_access_org(m.org_id) and can_see_phone(m.department_id, m.assigned_to)) then
    raise exception 'message not found' using errcode = 'P0002';
  end if;
  update phone_messages set
    handled_by = case when p_status <> 'done' then null when status = 'done' then handled_by else auth.uid() end,
    handled_at = case when p_status <> 'done' then null when status = 'done' then handled_at else now() end,
    status = p_status, department_id = p_department, assigned_to = p_assigned,
    staff_note = nullif(trim(p_note), '')
  where id = p_id;
end $$;

-- Names for "hand to" and department membership: station people only.
create or replace function public.phone_people()
returns table (id uuid, name text) language sql stable security definer set search_path to 'public' as $$
  select p.id, coalesce(nullif(trim(p.display_name), ''), nullif(trim(concat_ws(' ', p.first_name, p.last_name)), ''), 'No name')
  from profiles p
  where p.is_active and uses_phone_inbox()
    and (p.is_internal or exists (select 1 from user_roles r where r.profile_id = p.id
           and replace(r.role_id, 'role_', '') in ('admin','super_admin','management','sales','production','promotions')))
  order by 2;
$$;

revoke all on function public.phone_message_route(), public.phone_message_notify() from public, anon, authenticated;
revoke all on function public.can_see_phone(text, uuid), public.uses_phone_inbox(), public.phone_people(),
  public.update_phone_message(uuid, text, text, uuid, text) from public, anon;
grant execute on function public.can_see_phone(text, uuid), public.uses_phone_inbox(), public.phone_people(),
  public.update_phone_message(uuid, text, text, uuid, text) to authenticated;

-- Recordings: private. Written only by the edge function; played by whoever can
-- see the message.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('phone-audio', 'phone-audio', false, 20971520, array['audio/wav'])
on conflict (id) do nothing;

create policy "Phone audio follows its message" on storage.objects
  for select to authenticated
  using (bucket_id = 'phone-audio'
         and exists (select 1 from public.phone_messages m where m.audio_path = objects.name));
