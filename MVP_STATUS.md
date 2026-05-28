# Fondue MVP Status

## Shipped Cleanly

- Next.js + TypeScript PWA-style MVP with routes for `/`, `/signup`, `/apply`, `/login`, `/status`, `/events`, and `/admin`.
- Editorial Fondue UI direction: dark green, ivory, restrained gold, serif display type, calm spacing, mobile bottom nav, install prompt, and PWA manifest/service worker.
- Separate applicant sign-up, returning login, and admin login flows.
- Email/password login and signup through Supabase when configured, with local fallback for development.
- Google login/account signal.
- Optional LinkedIn and Instagram OAuth connection as verification signals, separate from login.
- Multi-step application flow with progress tracker, validation, dropdowns for quick fields, long-form emotional/relationship answers, social profile fields, uploaded profile photo, and live camera capture.
- Duplicate-application guard:
  - applicants cannot reopen the form after applying;
  - `Apply` routes existing applicants to status;
  - events unlock only after admin acceptance.
- Real Gemini application review after submit only. No live AI reads while the applicant fills the form.
- Gemini receives written answers plus uploaded profile photo and live camera capture.
- Server-side guardrails normalize Gemini output so gibberish, underage, thin answers, and weak verification cannot keep high-confidence recommendations.
- Configurable rubric in `config/rubric.json` for founder taste, evaluator character, agent personas, score weights, and thresholds.
- Admin review console:
  - application queue;
  - full submitted form view;
  - AI recommendation, rationale, score weightage, traits, flags, and reviewer notes;
  - uploaded profile photo, live camera photo, and connected profile photo side-by-side;
  - accept, reject, waitlist, and needs-more-info actions.
- Admin event operations:
  - create events;
  - add accepted applicants to events;
  - bulk-add accepted applicants to an event by CSV email upload;
  - export applications CSV;
  - export events CSV.
- Events page:
  - public visitors can view the past room archive;
  - accepted applicants get a richer explore view with their rooms;
  - room reflection opens only after an accepted applicant has a past room attached.
- Voice reflection:
  - text and voice input after a room;
  - Gemini handles transcription and reflection;
  - ElevenLabs TTS is used when configured, with Gemini TTS fallback;
  - accepted-member reflections are saved into `post_event_feedback` and the applicant `behavioral_profile`.
- Supabase server persistence through API routes:
  - `GET /api/applications`
  - `POST /api/applications`
  - `PATCH /api/applications/[id]/status`
  - `GET /api/events`
  - `POST /api/events`
  - `POST /api/events/[id]/attendees`
- Supabase Storage for applicant media:
  - uploaded profile photo and live camera photo go to private `fondue-applicant-media`;
  - database stores storage paths instead of base64 image payloads;
  - read APIs return signed URLs for admin/user rendering.
- Clean `supabase/schema.sql` now covers the current app plus serious product surfaces:
  - user profiles;
  - applications;
  - status history;
  - admin notes;
  - venues;
  - events;
  - event attendees;
  - cohorts and cohort members;
  - invitations;
  - connections;
  - post-event feedback;
  - media assets;
  - notifications;
  - content posts;
  - CSV imports;
  - analytics events;
  - safety reports;
  - private storage bucket and service-role RLS policies.

## Current AI Behavior

- Applicant sees only status, never private AI reasoning.
- Admin sees the Gemini recommendation and local guardrail outputs.
- AI evaluates:
  - intent;
  - emotional availability;
  - relationship readiness;
  - application quality;
  - social energy;
  - profile name consistency;
  - photo quality/consistency triage;
  - verification risk;
  - suggested admin next step.
- Photo review is quality and consistency triage, not a legal biometric identity claim.

## Supabase Files

- Fresh project setup: `supabase/schema.sql`
- Existing-project media migration: `supabase/2026-05-28_application_photos.sql`
- Existing-project events migration from earlier: `supabase/2026-05-27_events.sql`
- Existing-project reflection migration: `supabase/2026-05-28_event_reflections.sql`

## Still Pending

- Real Supabase role-based admin authorization instead of client-provided admin email checks.
- Password reset and OTP login UI.
- Profile edit/delete/privacy controls.
- Event edit/duplicate/cancel/archive UI.
- Event filters/search/detail pages.
- Real event image/gallery upload UI.
- Cohort builder UI and AI-assisted cohorting.
- Invitation send/tracking channels: email, SMS, WhatsApp, push.
- RSVP, reminders, feedback surveys, and connection matching.
- CMS/blog/city pages/event recap publishing.
- Production analytics and audit trail.
- Rate limiting, monitoring, and production security hardening.

## Verification

- `npm run typecheck` passes.
- `npm run build` passes.
- No dev server is left running.
