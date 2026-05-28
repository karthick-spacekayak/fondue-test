-- Adds explicit fields and private storage for applicant media.
-- Run this on existing Supabase projects that already have the base schema.

alter table public.applications
add column if not exists profile_photo_path text,
add column if not exists profile_photo_url text;

alter table public.event_attendees
add column if not exists attendee_photo_path text,
add column if not exists attendee_photo_url text;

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
