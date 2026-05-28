-- Fondue events migration
-- Run this in Supabase SQL editor if your existing project already has the base applications schema.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.events (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null,
  starts_at timestamptz not null,
  city text not null default '',
  venue text not null default '',
  theme text not null default '',
  summary text not null default '',
  cover_tone text not null default 'green',
  status text not null default 'upcoming'
    check (status in ('past', 'upcoming'))
);

drop trigger if exists events_set_updated_at on public.events;
create trigger events_set_updated_at
before update on public.events
for each row execute function public.set_updated_at();

create table if not exists public.event_attendees (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references public.events(id) on delete cascade,
  application_id text not null references public.applications(id) on delete cascade,
  attendee_email text not null,
  attendee_name text not null,
  attendee_photo_url text,
  status text not null default 'invited'
    check (status in ('invited', 'attended', 'no_show', 'cancelled')),
  added_at timestamptz not null default now(),
  unique (event_id, application_id)
);

create index if not exists events_status_starts_at_idx on public.events (status, starts_at desc);
create index if not exists events_starts_at_idx on public.events (starts_at desc);
create index if not exists event_attendees_event_id_idx on public.event_attendees (event_id, added_at desc);
create index if not exists event_attendees_application_id_idx on public.event_attendees (application_id, added_at desc);
create index if not exists event_attendees_email_idx on public.event_attendees (lower(attendee_email));

alter table public.event_attendees
add column if not exists attendee_photo_url text;

alter table public.events enable row level security;
alter table public.event_attendees enable row level security;

drop policy if exists "server manages events" on public.events;
create policy "server manages events"
on public.events
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

drop policy if exists "server manages event attendees" on public.event_attendees;
create policy "server manages event attendees"
on public.event_attendees
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

insert into public.events (id, title, starts_at, city, venue, theme, summary, cover_tone, status)
select
  'evt-past-' || lpad(n::text, 3, '0') as id,
  (array['Library After Hours', 'The Long Table', 'Sunday Walk Club', 'Listening Room', 'No-Swipe Supper'])[((n - 1) % 5) + 1] || ' ' || n as title,
  ('2024-01-07 19:30:00+00'::timestamptz + ((n - 1) * interval '4 days')) as starts_at,
  (array['Bengaluru', 'Bengaluru', 'Bengaluru', 'Bengaluru', 'Mumbai', 'Delhi', 'Goa', 'Hyderabad', 'Pune', 'Chennai'])[((n - 1) % 10) + 1] as city,
  (array[
    'Indiranagar private dining room',
    'Church Street listening bar',
    'Cubbon Park walk',
    'Koramangala coffee room',
    'Bandra wine room',
    'Khan Market supper club',
    'Assagao garden table',
    'Jubilee Hills cafe',
    'Koregaon Park courtyard',
    'Alwarpet reading room'
  ])[((n - 1) % 10) + 1] as venue,
  (array[
    'Books, filter coffee, and first conversations',
    'Dinner party energy without the dinner party pressure',
    'Walks, conversation, and soft starts',
    'Live music and better pauses',
    'Good chairs, real names, low lights'
  ])[((n - 1) % 5) + 1] as theme,
  'A hosted Fondue room with small group energy, clear context, and no endless chat.' as summary,
  (array['green', 'gold', 'sage', 'rose'])[((n - 1) % 4) + 1] as cover_tone,
  'past' as status
from generate_series(1, 100) as n
on conflict (id) do update
set
  title = excluded.title,
  starts_at = excluded.starts_at,
  city = excluded.city,
  venue = excluded.venue,
  theme = excluded.theme,
  summary = excluded.summary,
  cover_tone = excluded.cover_tone,
  status = excluded.status,
  updated_at = now();
