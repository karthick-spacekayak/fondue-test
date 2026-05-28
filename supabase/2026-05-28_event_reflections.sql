-- Adds the storage surface used by the accepted-member room reflection agent.
-- Safe to run on an existing Fondue Supabase project.

alter table public.applications
add column if not exists behavioral_profile jsonb not null default '{}'::jsonb;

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

create index if not exists feedback_event_id_idx on public.post_event_feedback (event_id);

alter table public.post_event_feedback enable row level security;

drop policy if exists "server manages feedback" on public.post_event_feedback;
create policy "server manages feedback"
on public.post_event_feedback
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');
