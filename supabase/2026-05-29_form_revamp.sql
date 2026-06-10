-- Form + AI review additions for the v2 application revamp.
-- New form fields: birthday (replaces typed age), conflict_style, referral_code.
-- New AI review fields: face_match_score, face_match_verdict, face_match_notes.
-- Safe to re-run.

alter table public.applications
add column if not exists birthday date,
add column if not exists conflict_style text,
add column if not exists referral_code text,
add column if not exists face_match_score numeric not null default 0
  check (face_match_score >= 0 and face_match_score <= 1),
add column if not exists face_match_verdict text
  check (
    face_match_verdict is null
    or face_match_verdict in (
      'same_person', 'likely_same', 'uncertain',
      'likely_different', 'different_person', 'insufficient_data'
    )
  ),
add column if not exists face_match_notes text;

-- Indexes for the new fields that admin will filter by.
create index if not exists applications_birthday_idx on public.applications (birthday);
create index if not exists applications_referral_code_idx on public.applications (lower(referral_code));
create index if not exists applications_face_match_verdict_idx on public.applications (face_match_verdict);
