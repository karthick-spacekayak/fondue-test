-- Fondue Supabase setup
-- Run this in the Supabase SQL editor for a fresh project.
-- The app writes through server API routes using SUPABASE_SECRET_KEY.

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

create table if not exists public.user_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  email text not null unique,
  full_name text not null default '',
  phone text,
  age integer,
  gender text,
  orientation text,
  occupation text,
  city text,
  profile_photo_path text,
  profile_photo_url text,
  instagram_url text,
  linkedin_url text,
  google_account_email text,
  privacy_settings jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb
);

drop trigger if exists user_profiles_set_updated_at on public.user_profiles;
create trigger user_profiles_set_updated_at
before update on public.user_profiles
for each row execute function public.set_updated_at();

create table if not exists public.applications (
  id text primary key,
  user_profile_id uuid references public.user_profiles(id) on delete set null,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'applied'
    check (status in ('applied', 'accepted', 'rejected', 'waitlisted', 'needs_more_info')),
  email text not null,
  name text not null,
  age text,
  birthday date,
  identity text,
  orientation text,
  city_state text,
  relationship_status text,
  conflict_style text,
  referral_code text,
  auth_provider text,
  decision text not null
    check (decision in ('accept', 'reject', 'waitlist', 'needs_more_info')),
  confidence numeric not null default 0 check (confidence >= 0 and confidence <= 1),
  verification_score numeric not null default 0 check (verification_score >= 0 and verification_score <= 1),
  verification_risk_score numeric not null default 1 check (verification_risk_score >= 0 and verification_risk_score <= 1),
  face_match_score numeric not null default 0 check (face_match_score >= 0 and face_match_score <= 1),
  face_match_verdict text check (
    face_match_verdict is null
    or face_match_verdict in (
      'same_person', 'likely_same', 'uncertain',
      'likely_different', 'different_person', 'insufficient_data'
    )
  ),
  face_match_notes text,
  form jsonb not null,
  ai_review jsonb not null,
  psychological_profile jsonb not null default '{}'::jsonb,
  behavioral_profile jsonb not null default '{}'::jsonb,
  camera_photo_path text,
  profile_photo_path text,
  profile_photo_url text,
  oauth_photo_url text,
  instagram_url text,
  linkedin_url text,
  safety_flags text[] not null default '{}',
  admin_tags text[] not null default '{}'
);

alter table public.applications
add column if not exists user_profile_id uuid references public.user_profiles(id) on delete set null,
add column if not exists age text,
add column if not exists birthday date,
add column if not exists identity text,
add column if not exists orientation text,
add column if not exists relationship_status text,
add column if not exists conflict_style text,
add column if not exists referral_code text,
add column if not exists psychological_profile jsonb not null default '{}'::jsonb,
add column if not exists behavioral_profile jsonb not null default '{}'::jsonb,
add column if not exists profile_photo_path text,
add column if not exists profile_photo_url text,
add column if not exists face_match_score numeric not null default 0,
add column if not exists face_match_verdict text,
add column if not exists face_match_notes text,
add column if not exists safety_flags text[] not null default '{}',
add column if not exists admin_tags text[] not null default '{}';

drop trigger if exists applications_set_updated_at on public.applications;
create trigger applications_set_updated_at
before update on public.applications
for each row execute function public.set_updated_at();

create table if not exists public.application_status_events (
  id uuid primary key default gen_random_uuid(),
  application_id text not null references public.applications(id) on delete cascade,
  from_status text,
  to_status text not null
    check (to_status in ('applied', 'accepted', 'rejected', 'waitlisted', 'needs_more_info')),
  actor text not null default 'system',
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.application_admin_notes (
  id uuid primary key default gen_random_uuid(),
  application_id text not null references public.applications(id) on delete cascade,
  author text not null default 'admin',
  note text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  city text not null,
  address text,
  map_url text,
  capacity integer,
  tags text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb
);

drop trigger if exists venues_set_updated_at on public.venues;
create trigger venues_set_updated_at
before update on public.venues
for each row execute function public.set_updated_at();

create table if not exists public.events (
  id text primary key,
  venue_id uuid references public.venues(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null,
  starts_at timestamptz not null,
  city text not null default '',
  venue text not null default '',
  theme text not null default '',
  summary text not null default '',
  description text not null default '',
  vibe text not null default '',
  schedule jsonb not null default '[]'::jsonb,
  rules text[] not null default '{}',
  expectations text not null default '',
  who_this_is_for text not null default '',
  venue_info text not null default '',
  dress_guidance text not null default '',
  cover_tone text not null default 'green',
  cover_image_path text,
  gallery_paths text[] not null default '{}',
  video_urls text[] not null default '{}',
  event_type text not null default '',
  energy_level text not null default '',
  intent_type text not null default '',
  indoor_outdoor text not null default '',
  capacity integer not null default 0,
  spots_remaining integer not null default 0,
  gender_balance jsonb not null default '{}'::jsonb,
  invite_quotas jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}',
  status text not null default 'upcoming'
    check (status in ('draft', 'past', 'upcoming', 'cancelled', 'archived'))
);

alter table public.events
add column if not exists venue_id uuid references public.venues(id) on delete set null,
add column if not exists description text not null default '',
add column if not exists vibe text not null default '',
add column if not exists schedule jsonb not null default '[]'::jsonb,
add column if not exists rules text[] not null default '{}',
add column if not exists expectations text not null default '',
add column if not exists who_this_is_for text not null default '',
add column if not exists venue_info text not null default '',
add column if not exists dress_guidance text not null default '',
add column if not exists cover_image_path text,
add column if not exists gallery_paths text[] not null default '{}',
add column if not exists video_urls text[] not null default '{}',
add column if not exists event_type text not null default '',
add column if not exists energy_level text not null default '',
add column if not exists intent_type text not null default '',
add column if not exists indoor_outdoor text not null default '',
add column if not exists capacity integer not null default 0,
add column if not exists spots_remaining integer not null default 0,
add column if not exists gender_balance jsonb not null default '{}'::jsonb,
add column if not exists invite_quotas jsonb not null default '{}'::jsonb,
add column if not exists tags text[] not null default '{}';

drop trigger if exists events_set_updated_at on public.events;
create trigger events_set_updated_at
before update on public.events
for each row execute function public.set_updated_at();

create table if not exists public.event_attendees (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references public.events(id) on delete cascade,
  application_id text references public.applications(id) on delete cascade,
  user_profile_id uuid references public.user_profiles(id) on delete set null,
  attendee_email text not null,
  attendee_name text not null,
  attendee_photo_path text,
  attendee_photo_url text,
  status text not null default 'invited'
    check (status in ('invited', 'accepted', 'declined', 'attended', 'no_show', 'cancelled')),
  rsvp_status text not null default 'pending'
    check (rsvp_status in ('pending', 'accepted', 'declined', 'expired')),
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  added_at timestamptz not null default now(),
  unique (event_id, application_id)
);

alter table public.event_attendees
add column if not exists user_profile_id uuid references public.user_profiles(id) on delete set null,
add column if not exists attendee_photo_path text,
add column if not exists attendee_photo_url text,
add column if not exists rsvp_status text not null default 'pending',
add column if not exists checked_in_at timestamptz,
add column if not exists checked_out_at timestamptz;

create table if not exists public.cohorts (
  id uuid primary key default gen_random_uuid(),
  event_id text references public.events(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  theme text not null default '',
  vibe_tags text[] not null default '{}',
  emotional_energy text not null default '',
  conversation_style text not null default '',
  ai_notes jsonb not null default '{}'::jsonb
);

drop trigger if exists cohorts_set_updated_at on public.cohorts;
create trigger cohorts_set_updated_at
before update on public.cohorts
for each row execute function public.set_updated_at();

create table if not exists public.cohort_members (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  application_id text references public.applications(id) on delete cascade,
  user_profile_id uuid references public.user_profiles(id) on delete set null,
  role text not null default 'guest',
  compatibility_notes jsonb not null default '{}'::jsonb,
  added_at timestamptz not null default now(),
  unique (cohort_id, application_id)
);

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  event_id text references public.events(id) on delete cascade,
  application_id text references public.applications(id) on delete cascade,
  user_profile_id uuid references public.user_profiles(id) on delete set null,
  channel text not null default 'email'
    check (channel in ('email', 'sms', 'whatsapp', 'push')),
  recipient text not null,
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'opened', 'accepted', 'declined', 'expired')),
  personalized_copy text not null default '',
  sent_at timestamptz,
  opened_at timestamptz,
  responded_at timestamptz,
  expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  event_id text references public.events(id) on delete set null,
  from_application_id text references public.applications(id) on delete cascade,
  to_application_id text references public.applications(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'mutual', 'passed', 'blocked')),
  from_interest boolean,
  to_interest boolean,
  revealed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.post_event_feedback (
  id uuid primary key default gen_random_uuid(),
  event_id text references public.events(id) on delete cascade,
  application_id text references public.applications(id) on delete cascade,
  rating integer check (rating >= 1 and rating <= 5),
  emotional_response text,
  comfort_level integer check (comfort_level >= 1 and comfort_level <= 5),
  energy_level integer check (energy_level >= 1 and energy_level <= 5),
  attraction_signals jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_type text not null,
  owner_id text not null,
  bucket text not null,
  path text not null,
  mime_type text,
  purpose text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_profile_id uuid references public.user_profiles(id) on delete cascade,
  application_id text references public.applications(id) on delete cascade,
  channel text not null default 'email'
    check (channel in ('email', 'sms', 'whatsapp', 'push')),
  title text not null,
  body text not null,
  status text not null default 'queued'
    check (status in ('queued', 'sent', 'failed', 'read')),
  sent_at timestamptz,
  read_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.content_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  post_type text not null default 'blog'
    check (post_type in ('blog', 'essay', 'city', 'event_recap', 'page')),
  excerpt text not null default '',
  body text not null default '',
  cover_image_path text,
  seo jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists content_posts_set_updated_at on public.content_posts;
create trigger content_posts_set_updated_at
before update on public.content_posts
for each row execute function public.set_updated_at();

create table if not exists public.csv_imports (
  id uuid primary key default gen_random_uuid(),
  admin_email text not null,
  import_type text not null,
  file_name text not null default '',
  row_count integer not null default 0,
  success_count integer not null default 0,
  error_count integer not null default 0,
  errors jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null,
  actor_email text,
  user_profile_id uuid references public.user_profiles(id) on delete set null,
  application_id text references public.applications(id) on delete set null,
  event_id text references public.events(id) on delete set null,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.safety_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_profile_id uuid references public.user_profiles(id) on delete set null,
  reported_profile_id uuid references public.user_profiles(id) on delete set null,
  event_id text references public.events(id) on delete set null,
  status text not null default 'open'
    check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  reason text not null,
  details text,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists safety_reports_set_updated_at on public.safety_reports;
create trigger safety_reports_set_updated_at
before update on public.safety_reports
for each row execute function public.set_updated_at();

create index if not exists user_profiles_email_idx on public.user_profiles (lower(email));
create index if not exists applications_email_idx on public.applications (lower(email));
create index if not exists applications_status_idx on public.applications (status);
create index if not exists applications_decision_idx on public.applications (decision);
create index if not exists applications_verification_risk_idx on public.applications (verification_risk_score desc);
create index if not exists applications_submitted_at_idx on public.applications (submitted_at desc);
create index if not exists applications_birthday_idx on public.applications (birthday);
create index if not exists applications_referral_code_idx on public.applications (lower(referral_code));
create index if not exists applications_face_match_verdict_idx on public.applications (face_match_verdict);
create index if not exists application_status_events_application_id_idx
  on public.application_status_events (application_id, created_at desc);
create index if not exists application_admin_notes_application_id_idx
  on public.application_admin_notes (application_id, created_at desc);
create index if not exists events_status_starts_at_idx on public.events (status, starts_at desc);
create index if not exists events_city_starts_at_idx on public.events (city, starts_at desc);
create index if not exists events_starts_at_idx on public.events (starts_at desc);
create index if not exists event_attendees_event_id_idx on public.event_attendees (event_id, added_at desc);
create index if not exists event_attendees_application_id_idx on public.event_attendees (application_id, added_at desc);
create index if not exists event_attendees_email_idx on public.event_attendees (lower(attendee_email));
create index if not exists cohorts_event_id_idx on public.cohorts (event_id);
create index if not exists invitations_event_id_idx on public.invitations (event_id);
create index if not exists feedback_event_id_idx on public.post_event_feedback (event_id);
create index if not exists media_assets_owner_idx on public.media_assets (owner_type, owner_id);
create index if not exists notifications_application_id_idx on public.notifications (application_id, created_at desc);
create index if not exists analytics_events_name_idx on public.analytics_events (event_name, created_at desc);

alter table public.user_profiles enable row level security;
alter table public.applications enable row level security;
alter table public.application_status_events enable row level security;
alter table public.application_admin_notes enable row level security;
alter table public.venues enable row level security;
alter table public.events enable row level security;
alter table public.event_attendees enable row level security;
alter table public.cohorts enable row level security;
alter table public.cohort_members enable row level security;
alter table public.invitations enable row level security;
alter table public.connections enable row level security;
alter table public.post_event_feedback enable row level security;
alter table public.media_assets enable row level security;
alter table public.notifications enable row level security;
alter table public.content_posts enable row level security;
alter table public.csv_imports enable row level security;
alter table public.analytics_events enable row level security;
alter table public.safety_reports enable row level security;

drop policy if exists "server manages user_profiles" on public.user_profiles;
create policy "server manages user_profiles" on public.user_profiles for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages applications" on public.applications;
create policy "server manages applications" on public.applications for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages status events" on public.application_status_events;
create policy "server manages status events" on public.application_status_events for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages admin notes" on public.application_admin_notes;
create policy "server manages admin notes" on public.application_admin_notes for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages venues" on public.venues;
create policy "server manages venues" on public.venues for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages events" on public.events;
create policy "server manages events" on public.events for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages event attendees" on public.event_attendees;
create policy "server manages event attendees" on public.event_attendees for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages cohorts" on public.cohorts;
create policy "server manages cohorts" on public.cohorts for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages cohort members" on public.cohort_members;
create policy "server manages cohort members" on public.cohort_members for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages invitations" on public.invitations;
create policy "server manages invitations" on public.invitations for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages connections" on public.connections;
create policy "server manages connections" on public.connections for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages feedback" on public.post_event_feedback;
create policy "server manages feedback" on public.post_event_feedback for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages media assets" on public.media_assets;
create policy "server manages media assets" on public.media_assets for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages notifications" on public.notifications;
create policy "server manages notifications" on public.notifications for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages content posts" on public.content_posts;
create policy "server manages content posts" on public.content_posts for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages csv imports" on public.csv_imports;
create policy "server manages csv imports" on public.csv_imports for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages analytics events" on public.analytics_events;
create policy "server manages analytics events" on public.analytics_events for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
drop policy if exists "server manages safety reports" on public.safety_reports;
create policy "server manages safety reports" on public.safety_reports for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

insert into public.events (id, title, starts_at, city, venue, theme, summary, cover_tone, status, capacity, spots_remaining, event_type, energy_level, intent_type, indoor_outdoor, tags)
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
  'past' as status,
  18 + (n % 10) as capacity,
  0 as spots_remaining,
  (array['supper', 'walk', 'listening room', 'reading room'])[((n - 1) % 4) + 1] as event_type,
  (array['quiet', 'balanced', 'social'])[((n - 1) % 3) + 1] as energy_level,
  'intentional dating' as intent_type,
  (array['indoor', 'outdoor'])[((n - 1) % 2) + 1] as indoor_outdoor,
  array['Bengaluru-first', 'hosted', 'small room'] as tags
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
  capacity = excluded.capacity,
  spots_remaining = excluded.spots_remaining,
  event_type = excluded.event_type,
  energy_level = excluded.energy_level,
  intent_type = excluded.intent_type,
  indoor_outdoor = excluded.indoor_outdoor,
  tags = excluded.tags,
  updated_at = now();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'fondue-applicant-media',
  'fondue-applicant-media',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "server manages applicant media" on storage.objects;
create policy "server manages applicant media"
on storage.objects
for all
using (bucket_id = 'fondue-applicant-media' and auth.role() = 'service_role')
with check (bucket_id = 'fondue-applicant-media' and auth.role() = 'service_role');
