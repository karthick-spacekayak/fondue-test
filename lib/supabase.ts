import { createClient } from "@supabase/supabase-js";
import { Buffer } from "node:buffer";
import { emptyApplicantForm } from "./application";
import type { ApplicantRecord, ApplicationStatus, EventAttendee, EventDraft, FondueEvent } from "./types";

const applicationsTable = "applications";
const eventsTable = "events";
const eventAttendeesTable = "event_attendees";
const applicantMediaBucket = "fondue-applicant-media";

export function hasSupabaseConfig() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && getSupabaseServerKey());
}

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serverKey = getSupabaseServerKey();

  if (!url || !serverKey) return null;

  return createClient(url, serverKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}

function getSupabaseServerKey() {
  return process.env.SUPABASE_SECRET_KEY || "";
}

export async function insertApplication(record: ApplicantRecord) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { persisted: false, reason: "Supabase is not configured." };

  const media = await uploadApplicationMedia(supabase, record);
  const { error } = await supabase.from(applicationsTable).insert(toApplicationRow(record, media));
  if (error) throw error;

  await supabase.from("application_status_events").insert({
    application_id: record.id,
    from_status: null,
    to_status: record.status,
    actor: "system",
    note: "Application submitted."
  });

  return { persisted: true };
}

export async function listApplications(email?: string) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { persisted: false, records: [] as ApplicantRecord[] };

  let query = supabase.from(applicationsTable).select("*").order("submitted_at", { ascending: false });
  if (email) query = query.eq("email", email.trim().toLowerCase());

  const { data, error } = await query;
  if (error) throw error;

  return { persisted: true, records: await Promise.all((data ?? []).map((row) => fromApplicationRow(row as Record<string, unknown>, supabase))) };
}

export async function updateApplicationStatus(id: string, status: ApplicationStatus) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { persisted: false };

  const { data: current } = await supabase.from(applicationsTable).select("status").eq("id", id).single();
  const { error } = await supabase
    .from(applicationsTable)
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;

  await supabase.from("application_status_events").insert({
    application_id: id,
    from_status: typeof current?.status === "string" ? current.status : null,
    to_status: status,
    actor: "admin",
    note: "Status changed from admin console."
  });

  return { persisted: true };
}

export async function listEvents(email?: string) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { persisted: false, events: [] as FondueEvent[] };

  const { data: events, error: eventsError } = await supabase
    .from(eventsTable)
    .select("*")
    .order("starts_at", { ascending: false });
  if (eventsError) throw eventsError;

  const { data: attendees, error: attendeesError } = await supabase
    .from(eventAttendeesTable)
    .select("*")
    .order("added_at", { ascending: false });
  if (attendeesError) throw attendeesError;

  const attendeeCounts = new Map<string, number>();
  const attendeesByEvent = new Map<string, EventAttendee[]>();
  for (const row of attendees ?? []) {
    const attendee = await fromEventAttendeeRow(row as Record<string, unknown>, supabase);
    attendeeCounts.set(attendee.eventId, (attendeeCounts.get(attendee.eventId) ?? 0) + 1);
    attendeesByEvent.set(attendee.eventId, [...(attendeesByEvent.get(attendee.eventId) ?? []), attendee]);
  }

  return {
    persisted: true,
    events: (events ?? []).map((row) => {
      const eventId = String(row.id);
      return fromEventRow(
        row as Record<string, unknown>,
        attendeesByEvent.get(eventId) ?? [],
        attendeeCounts.get(eventId) ?? 0
      );
    })
  };
}

export async function createEvent(draft: EventDraft) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { persisted: false, event: null as FondueEvent | null };

  const id = `evt-${Date.now()}`;
  const { data, error } = await supabase
    .from(eventsTable)
    .insert({
      id,
      title: draft.title,
      starts_at: draft.startsAt,
      city: draft.city,
      venue: draft.venue,
      theme: draft.theme,
      summary: draft.summary,
      cover_tone: draft.coverTone,
      status: draft.status,
      description: draft.description ?? "",
      vibe: draft.vibe ?? "",
      schedule: draft.schedule ?? [],
      rules: draft.rules ?? [],
      who_this_is_for: draft.whoThisIsFor ?? "",
      dress_guidance: draft.dressGuidance ?? "",
      energy_level: draft.energyLevel ?? "",
      capacity: draft.capacity ?? 0,
      spots_remaining: draft.capacity ?? 0
    })
    .select("*")
    .single();
  if (error) throw error;

  return { persisted: true, event: fromEventRow(data as Record<string, unknown>, [], 0) };
}

export async function addApplicantToEvent(eventId: string, applicationId: string) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { persisted: false, attendee: null as EventAttendee | null };

  const { data: application, error: applicationError } = await supabase
    .from(applicationsTable)
    .select("id, email, name, profile_photo_path, profile_photo_url, oauth_photo_url")
    .eq("id", applicationId)
    .single();
  if (applicationError) throw applicationError;

  const { data, error } = await supabase
    .from(eventAttendeesTable)
    .upsert(
      {
        event_id: eventId,
        application_id: applicationId,
        attendee_email: String(application.email).trim().toLowerCase(),
        attendee_name: String(application.name || application.email),
        attendee_photo_path: typeof application.profile_photo_path === "string" ? application.profile_photo_path : null,
        attendee_photo_url:
          typeof application.profile_photo_url === "string" && application.profile_photo_url
            ? application.profile_photo_url
            : typeof application.oauth_photo_url === "string"
              ? application.oauth_photo_url
              : null,
        status: "invited"
      },
      { onConflict: "event_id,application_id" }
    )
    .select("*")
    .single();
  if (error) throw error;

  return { persisted: true, attendee: await fromEventAttendeeRow(data as Record<string, unknown>, supabase) };
}

export async function saveEventReflection({
  applicationId,
  eventId,
  message,
  reply
}: {
  applicationId: string;
  eventId: string;
  message: string;
  reply: string;
}) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { persisted: false };

  const { data: application, error: applicationError } = await supabase
    .from(applicationsTable)
    .select("id, email, status, behavioral_profile")
    .eq("id", applicationId)
    .single();
  if (applicationError) throw applicationError;
  if (application.status !== "accepted") throw new Error("Reflection is only available for accepted applicants.");

  const { data: event, error: eventError } = await supabase
    .from(eventsTable)
    .select("id, title, status")
    .eq("id", eventId)
    .single();
  if (eventError) throw eventError;
  if (event.status !== "past") throw new Error("Reflection opens after a room has happened.");

  const { data: attendee, error: attendeeError } = await supabase
    .from(eventAttendeesTable)
    .select("id")
    .eq("event_id", eventId)
    .eq("application_id", applicationId)
    .maybeSingle();
  if (attendeeError) throw attendeeError;
  if (!attendee) throw new Error("Applicant is not attached to this room.");

  const note = message.trim();
  const guideReply = reply.trim();
  const createdAt = new Date().toISOString();

  const { error: feedbackError } = await supabase.from("post_event_feedback").insert({
    event_id: eventId,
    application_id: applicationId,
    emotional_response: note,
    notes: guideReply,
    attraction_signals: {
      source: "reflection_agent",
      room_title: event.title,
      captured_at: createdAt
    }
  });
  if (feedbackError) throw feedbackError;

  const currentProfile =
    application.behavioral_profile && typeof application.behavioral_profile === "object"
      ? application.behavioral_profile as Record<string, unknown>
      : {};

  const reflectionHistory = Array.isArray(currentProfile.reflections)
    ? currentProfile.reflections.slice(-9)
    : [];

  const { error: profileError } = await supabase
    .from(applicationsTable)
    .update({
      behavioral_profile: {
        ...currentProfile,
        last_reflection: {
          event_id: eventId,
          room_title: event.title,
          prompt: note,
          guide_reply: guideReply,
          captured_at: createdAt
        },
        reflections: [
          ...reflectionHistory,
          {
            event_id: eventId,
            room_title: event.title,
            prompt: note,
            captured_at: createdAt
          }
        ]
      },
      updated_at: createdAt
    })
    .eq("id", applicationId);
  if (profileError) throw profileError;

  return { persisted: true };
}

export async function savePostEventFeedback({
  applicationId,
  eventId,
  rating,
  comfortLevel,
  energyLevel,
  emotionalResponse,
  whoTheyLiked
}: {
  applicationId: string;
  eventId: string;
  rating: number;
  comfortLevel: number;
  energyLevel: number;
  emotionalResponse: string;
  whoTheyLiked: string;
}) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { persisted: false, reason: "Supabase is not configured." };

  const { data: attendee, error: attendeeError } = await supabase
    .from(eventAttendeesTable)
    .select("id")
    .eq("event_id", eventId)
    .eq("application_id", applicationId)
    .maybeSingle();
  if (attendeeError) throw attendeeError;
  if (!attendee) throw new Error("Applicant is not attached to this room.");

  const { error } = await supabase.from("post_event_feedback").insert({
    event_id: eventId,
    application_id: applicationId,
    rating,
    comfort_level: comfortLevel || null,
    energy_level: energyLevel || null,
    emotional_response: emotionalResponse,
    notes: whoTheyLiked ? `Who they'd meet again: ${whoTheyLiked}` : null,
    attraction_signals: whoTheyLiked
      ? { who_they_liked_raw: whoTheyLiked, source: "structured_feedback" }
      : { source: "structured_feedback" }
  });
  if (error) throw error;

  return { persisted: true };
}

export async function saveConnectionInterests({
  applicationId,
  eventId,
  interests
}: {
  applicationId: string;
  eventId: string;
  interests: { applicationId: string; attendeeEmail: string; attendeeName: string }[];
}) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { persisted: false, reason: "Supabase is not configured." };

  const { data: attendee, error: attendeeError } = await supabase
    .from(eventAttendeesTable)
    .select("id")
    .eq("event_id", eventId)
    .eq("application_id", applicationId)
    .maybeSingle();
  if (attendeeError) throw attendeeError;
  if (!attendee) throw new Error("Applicant did not attend this room.");

  const rows = interests.map((target) => ({
    event_id: eventId,
    from_application_id: applicationId,
    to_application_id: target.applicationId,
    status: "pending",
    from_interest: true,
    metadata: {
      to_attendee_email: target.attendeeEmail,
      to_attendee_name: target.attendeeName,
      source: "dashboard_connection_picker"
    }
  }));

  const { error } = await supabase.from("connections").insert(rows);
  if (error) throw error;

  // Promote reciprocated connections to mutual.
  for (const target of interests) {
    const { data: reverse } = await supabase
      .from("connections")
      .select("id")
      .eq("event_id", eventId)
      .eq("from_application_id", target.applicationId)
      .eq("to_application_id", applicationId)
      .eq("from_interest", true)
      .maybeSingle();

    if (reverse) {
      await supabase
        .from("connections")
        .update({ status: "mutual", revealed_at: new Date().toISOString(), to_interest: true })
        .eq("id", reverse.id);
    }
  }

  return { persisted: true };
}

type ApplicationMedia = {
  cameraPhotoPath: string | null;
  profilePhotoPath: string | null;
};

async function uploadApplicationMedia(supabase: ReturnType<typeof getSupabaseAdmin>, record: ApplicantRecord): Promise<ApplicationMedia> {
  if (!supabase) return { cameraPhotoPath: null, profilePhotoPath: null };

  const profilePhotoPath = await uploadDataUrl(
    supabase,
    record.form.profilePhotoDataUrl,
    `${record.id}/profile-photo`
  );
  const cameraPhotoPath = await uploadDataUrl(
    supabase,
    record.form.photoDataUrl,
    `${record.id}/live-camera-photo`
  );

  return { cameraPhotoPath, profilePhotoPath };
}

async function uploadDataUrl(supabase: ReturnType<typeof getSupabaseAdmin>, value: string, basePath: string) {
  if (!supabase) return null;
  const parsed = parseImageDataUrl(value);
  if (!parsed) return null;

  const path = `${basePath}.${parsed.extension}`;
  const { error } = await supabase.storage
    .from(applicantMediaBucket)
    .upload(path, parsed.bytes, {
      cacheControl: "3600",
      contentType: parsed.mimeType,
      upsert: true
    });
  if (error) throw error;
  return path;
}

function toApplicationRow(record: ApplicantRecord, media: ApplicationMedia) {
  const storedForm = {
    ...record.form,
    profilePhotoDataUrl: "",
    photoDataUrl: ""
  };

  return {
    id: record.id,
    submitted_at: record.submittedAt,
    updated_at: new Date().toISOString(),
    status: record.status,
    email: record.form.email.trim().toLowerCase(),
    name: record.form.name,
    age: record.form.age,
    birthday: record.form.birthday || null,
    identity: record.form.identity,
    orientation: record.form.orientation,
    city_state: record.form.cityState,
    relationship_status: record.form.relationshipStatus,
    conflict_style: record.form.conflictStyle || null,
    referral_code: record.form.referralCode ? record.form.referralCode.trim().toUpperCase() : null,
    auth_provider: record.form.authProvider,
    form: storedForm,
    ai_review: record.ai,
    psychological_profile: {
      intent_score: record.ai.intent_score,
      emotional_availability: record.ai.emotional_availability,
      relationship_readiness: record.ai.relationship_readiness,
      social_energy: record.ai.social_energy,
      values: record.ai.values
    },
    decision: record.ai.decision,
    confidence: record.ai.confidence,
    verification_score: record.ai.verification_score,
    verification_risk_score: record.ai.verification_risk_score,
    face_match_score: record.ai.face_match_score,
    face_match_verdict: record.ai.face_match_verdict,
    face_match_notes: record.ai.face_match_notes,
    camera_photo_path: media.cameraPhotoPath,
    profile_photo_path: media.profilePhotoPath,
    profile_photo_url: null,
    oauth_photo_url: record.form.authPicture || null,
    instagram_url: record.form.instagram || null,
    linkedin_url: record.form.linkedin || null,
    safety_flags: record.ai.safety_flags,
    admin_tags: []
  };
}

async function fromApplicationRow(row: Record<string, unknown>, supabase: ReturnType<typeof getSupabaseAdmin>): Promise<ApplicantRecord> {
  const form = {
    ...emptyApplicantForm,
    ...(row.form as Partial<ApplicantRecord["form"]>)
  };
  const profilePhotoPath = typeof row.profile_photo_path === "string" ? row.profile_photo_path : "";
  const cameraPhotoPath = typeof row.camera_photo_path === "string" ? row.camera_photo_path : "";
  const profileSignedUrl = await createSignedMediaUrl(supabase, profilePhotoPath);
  const cameraSignedUrl = await createSignedMediaUrl(supabase, cameraPhotoPath);

  return {
    id: String(row.id),
    submittedAt: String(row.submitted_at),
    status: String(row.status) as ApplicationStatus,
    form: {
      ...form,
      profilePhotoDataUrl: profileSignedUrl || form.profilePhotoDataUrl,
      photoDataUrl: cameraSignedUrl || form.photoDataUrl,
      profilePhotoFileName: form.profilePhotoFileName || fileNameFromPath(profilePhotoPath),
      photoFileName: form.photoFileName || fileNameFromPath(cameraPhotoPath)
    },
    ai: row.ai_review as ApplicantRecord["ai"]
  };
}

function fromEventRow(row: Record<string, unknown>, attendees: EventAttendee[], attendeeCount: number): FondueEvent {
  const schedule = Array.isArray(row.schedule)
    ? (row.schedule as { time?: string; title?: string; detail?: string }[])
        .filter((item) => item && (item.time || item.title))
        .map((item) => ({
          time: String(item.time ?? ""),
          title: String(item.title ?? ""),
          detail: item.detail ? String(item.detail) : undefined
        }))
    : [];

  const rules = Array.isArray(row.rules) ? (row.rules as unknown[]).map((item) => String(item)).filter(Boolean) : [];

  return {
    id: String(row.id),
    title: String(row.title),
    startsAt: String(row.starts_at),
    city: String(row.city ?? ""),
    venue: String(row.venue ?? ""),
    theme: String(row.theme ?? ""),
    summary: String(row.summary ?? ""),
    coverTone: String(row.cover_tone ?? "green"),
    status: String(row.status) as FondueEvent["status"],
    attendeeCount,
    attendees,
    description: typeof row.description === "string" ? row.description : "",
    vibe: typeof row.vibe === "string" ? row.vibe : "",
    schedule,
    rules,
    whoThisIsFor: typeof row.who_this_is_for === "string" ? row.who_this_is_for : "",
    dressGuidance: typeof row.dress_guidance === "string" ? row.dress_guidance : "",
    energyLevel: typeof row.energy_level === "string" ? row.energy_level : "",
    capacity: typeof row.capacity === "number" ? row.capacity : Number(row.capacity ?? 0),
    spotsRemaining: typeof row.spots_remaining === "number" ? row.spots_remaining : Number(row.spots_remaining ?? 0)
  };
}

async function fromEventAttendeeRow(row: Record<string, unknown>, supabase: ReturnType<typeof getSupabaseAdmin>): Promise<EventAttendee> {
  const photoPath = typeof row.attendee_photo_path === "string" ? row.attendee_photo_path : "";
  const signedPhotoUrl = await createSignedMediaUrl(supabase, photoPath);

  return {
    id: String(row.id),
    eventId: String(row.event_id),
    applicationId: String(row.application_id),
    attendeeEmail: String(row.attendee_email),
    attendeeName: String(row.attendee_name),
    attendeePhotoUrl: signedPhotoUrl || (typeof row.attendee_photo_url === "string" ? row.attendee_photo_url : undefined),
    status: String(row.status) as EventAttendee["status"],
    addedAt: String(row.added_at)
  };
}

async function createSignedMediaUrl(supabase: ReturnType<typeof getSupabaseAdmin>, path: string) {
  if (!supabase || !path) return "";
  const { data, error } = await supabase.storage.from(applicantMediaBucket).createSignedUrl(path, 60 * 60);
  if (error) return "";
  return data.signedUrl || "";
}

function parseImageDataUrl(value: string) {
  const match = value.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/);
  if (!match) return null;
  const mimeType = match[1] === "image/jpg" ? "image/jpeg" : match[1];
  const extension = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  return {
    bytes: Buffer.from(match[2], "base64"),
    extension,
    mimeType
  };
}

function fileNameFromPath(path: string) {
  return path.split("/").pop() || "";
}
