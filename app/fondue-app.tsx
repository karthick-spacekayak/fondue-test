"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  computeAgeFromBirthday,
  emptyApplicantForm,
  isValidPersonName,
  maxBirthdayForAge,
  minBirthdayForAge
} from "@/lib/application";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import type {
  AIReview,
  AppNotification,
  ApplicantForm,
  ApplicantRecord,
  ApplicationStatus,
  AuthProfile,
  Cohort,
  CohortMember,
  EventAttendee,
  EventDraft,
  EventScheduleItem,
  FondueEvent,
  Invitation,
  VerificationConnection
} from "@/lib/types";

const storageKey = "fondue-mvp-applicants-gemini-v2";
const eventsStorageKey = "fondue-mvp-events-india-v2";
const cohortsStorageKey = "fondue-mvp-cohorts-v1";
const invitationsStorageKey = "fondue-mvp-invitations-v1";
const notificationsStorageKey = "fondue-mvp-notifications-v1";
const fallbackAdminEmails = ["admin@fondue.local"];

function adminEmailList() {
  return (process.env.NEXT_PUBLIC_ADMIN_EMAILS || fallbackAdminEmails.join(","))
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

const sampleAttendeeNames = [
  "Aarav",
  "Ananya",
  "Rhea",
  "Kabir",
  "Mira",
  "Dev",
  "Isha",
  "Nikhil",
  "Tara",
  "Arjun",
  "Sana",
  "Vihaan",
  "Meera",
  "Aditi",
  "Rahul",
  "Naina",
  "Karan",
  "Diya",
  "Zoya",
  "Rohan",
  "Leela",
  "Neil",
  "Anika",
  "Vivaan"
];

function seedAvatarUrl(seed: string) {
  // Deterministic avatar per name — uses pravatar (free, no API key).
  return `https://i.pravatar.cc/150?u=${encodeURIComponent(seed)}`;
}

function seedAttendees(eventId: string, count: number) {
  return Array.from({ length: count }, (_, index): EventAttendee => {
    const name = sampleAttendeeNames[(index + eventId.length) % sampleAttendeeNames.length];
    const email = `${eventId}-${index + 1}@fondue.example`;
    return {
      id: `${eventId}-person-${index + 1}`,
      eventId,
      applicationId: `seed-${eventId}-${index + 1}`,
      attendeeEmail: email,
      attendeeName: name,
      attendeePhotoUrl: seedAvatarUrl(`${name}-${email}`),
      status: "attended",
      addedAt: new Date(Date.UTC(2024, 0, 1 + index)).toISOString()
    };
  });
}

function createSeedEvents() {
  const cities = ["Bengaluru", "Bengaluru", "Bengaluru", "Bengaluru", "Mumbai", "Delhi", "Goa", "Hyderabad", "Pune", "Chennai"];
  const venues = [
    "Indiranagar private dining room",
    "Church Street listening bar",
    "Cubbon Park walk",
    "Koramangala coffee room",
    "Bandra wine room",
    "Khan Market supper club",
    "Assagao garden table",
    "Jubilee Hills cafe",
    "Koregaon Park courtyard",
    "Alwarpet reading room"
  ];
  const themes = [
    "Books, filter coffee, and first conversations",
    "Dinner party energy without the dinner party pressure",
    "Walks, conversation, and soft starts",
    "Live music and better pauses",
    "Good chairs, real names, low lights"
  ];
  const vibes = [
    "Slow conversation. Warm light. The kind of room where someone reads a passage aloud.",
    "Dinner party energy: no pressure, no introductions speech, just a long table and a host.",
    "A walking room. We move at the pace of the person who needs the most space.",
    "Vinyl plays low. Phones face down. People speak when they have something to say.",
    "Six chairs, one host, two hours. The room is small on purpose."
  ];
  const whoFor = [
    "People who are intentional about who they spend evenings with.",
    "Anyone curious about the people behind their work, not just the work.",
    "People who'd rather walk and talk than sit across a table on a first meeting.",
    "Listeners. Quiet observers. People who don't fight for the floor.",
    "People who prefer one good evening to ten busy ones."
  ];
  const dress = [
    "Whatever you'd wear to a friend's dinner. Comfort over signal.",
    "Casual but considered. The kind of outfit you remember choosing.",
    "Layers. We move outdoors and back in.",
    "Soft and easy. The room is not for performance.",
    "Yours. Whatever lets you be the most you tonight."
  ];
  const rulesSet = [
    ["Real names, no aliases.", "Phones face down on the table.", "What stays in the room, stays in the room."],
    ["Arrive on time, leave when it feels right.", "One conversation at a time.", "No work pitches."],
    ["Listen twice before you speak.", "Curiosity over commentary.", "Care for the person to your left."]
  ];
  const schedules = [
    [
      { time: "7:30", title: "Arrive", detail: "Coats off. Drinks poured. No introductions speech." },
      { time: "8:00", title: "Long table", detail: "Three courses. One question per course." },
      { time: "9:45", title: "Soft close", detail: "Stay if you'd like. Leave when it feels right." }
    ],
    [
      { time: "7:15", title: "Gather", detail: "Coffee and a quiet hello at the door." },
      { time: "7:45", title: "Listening", detail: "Two short readings. Then we talk about them." },
      { time: "9:15", title: "Free room", detail: "Stay back. Some of the best parts happen after." }
    ],
    [
      { time: "6:45", title: "Meet at the gate", detail: "Quick warm-up, then we walk." },
      { time: "7:00", title: "Walking room", detail: "Forty-five minutes of slow walking and quieter talk." },
      { time: "8:00", title: "Sit down", detail: "Filter coffee and a long second hour." }
    ]
  ];
  const tones = ["green", "gold", "sage", "rose"];
  const titles = ["Cubbon After Hours", "The Long Table", "Sunday Walk Club", "Listening Room", "No-Swipe Supper"];

  return Array.from({ length: 100 }, (_, index): FondueEvent => {
    const date = new Date(Date.UTC(2024, 0, 7 + index * 4, 19, 30, 0));
    const theme = themes[index % themes.length];
    const attendeeCount = 8 + (index % 17);
    const id = `evt-past-${String(index + 1).padStart(3, "0")}`;
    const baseTitle = titles[index % titles.length];
    return {
      id,
      title: `${baseTitle} ${index + 1}`,
      startsAt: date.toISOString(),
      city: cities[index % cities.length],
      venue: venues[index % venues.length],
      theme,
      summary: `A hosted Fondue room for ${theme.toLowerCase()}. Small group, clear context, and no endless chat.`,
      coverTone: tones[index % tones.length],
      status: "past",
      attendeeCount,
      attendees: seedAttendees(id, Math.min(8, attendeeCount)),
      description: `${baseTitle} brings a small, hosted group together for an evening of ${theme.toLowerCase()}. Each Fondue room is composed deliberately — not by algorithm but by reading every application that crosses the queue.`,
      vibe: vibes[index % vibes.length],
      whoThisIsFor: whoFor[index % whoFor.length],
      dressGuidance: dress[index % dress.length],
      rules: rulesSet[index % rulesSet.length],
      schedule: schedules[index % schedules.length],
      energyLevel: ["quiet", "balanced", "social"][index % 3],
      capacity: attendeeCount + 2,
      spotsRemaining: 0
    };
  }).sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
}

const sceneOptions = [
  "Cozy cafes with great coffee",
  "Wine + cocktail bars",
  "Fitness / running",
  "Poetry / open mics / book clubs",
  "Tech / startups",
  "Spirituality & wellness",
  "Still figuring it out"
];

const identityOptions = ["Woman", "Man", "Non-binary", "Prefer to self-describe"];
const orientationOptions = ["Straight", "Gay", "Lesbian", "Bisexual", "Queer", "Prefer to self-describe"];
const cityOptions = ["Bengaluru", "Mumbai", "Delhi NCR", "Hyderabad", "Pune", "Chennai", "Goa", "Other"];
const relationshipStatusOptions = ["Single", "Recently single", "Divorced", "Separated"];
const lookingForOptions = [
  "A long, slow partnership",
  "Meaningful dating, intentional pace",
  "Someone to grow with over time",
  "Real friendship that might become more",
  "Open to where it goes, no rush",
  "Still figuring it out"
];
const socialActivityOptions = [
  "Quiet — one or two evenings a month",
  "Considered — one evening a week",
  "Engaged — two or three evenings a week",
  "Often out — most weeknights or weekends",
  "Social anchor — I host things often"
];
const conflictStyleOptions = [
  "Avoidant — I tend to step back and process before engaging",
  "Expressive — I name what I feel and want to talk it through",
  "Balanced — I can pause when needed and speak up when it matters"
];

type View =
  | "landing"
  | "login"
  | "signup"
  | "apply"
  | "summary"
  | "events"
  | "eventDetail"
  | "dashboard"
  | "profile"
  | "admin"
  | "adminApplications"
  | "adminEvents"
  | "adminCohorts"
  | "adminInvitations";

type ReviewResponse = {
  review?: AIReview;
  error?: string;
  detail?: string;
};

type ApplicationsResponse = {
  persisted?: boolean;
  records?: ApplicantRecord[];
  error?: string;
  detail?: string;
};

type EventsResponse = {
  persisted?: boolean;
  events?: FondueEvent[];
  event?: FondueEvent | null;
  attendee?: EventAttendee | null;
  error?: string;
  detail?: string;
};

const seedEvents = createSeedEvents();

function ensureAttendees(eventsList: FondueEvent[]): FondueEvent[] {
  return eventsList.map((event) => {
    if (event.attendees.length > 0) return event;
    const target = event.attendeeCount && event.attendeeCount > 0 ? event.attendeeCount : 8 + (event.id.length % 11);
    const seeded = seedAttendees(event.id, Math.min(8, target));
    return {
      ...event,
      attendees: seeded,
      attendeeCount: event.attendeeCount && event.attendeeCount > 0 ? event.attendeeCount : target
    };
  });
}

export default function FondueApp() {
  const pathname = usePathname();
  const router = useRouter();
  const [view, setView] = useState<View>("landing");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ApplicantForm>(emptyApplicantForm);
  const [applicants, setApplicants] = useState<ApplicantRecord[]>([]);
  const [events, setEvents] = useState<FondueEvent[]>([]);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [lastApplicantId, setLastApplicantId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [authProfile, setAuthProfile] = useState<AuthProfile | null>(null);
  const [verificationConnections, setVerificationConnections] = useState<VerificationConnection[]>([]);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState("");
  const [loginMessage, setLoginMessage] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [storageMode, setStorageMode] = useState<"loading" | "supabase" | "local">("loading");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const next = viewFromPath(pathname ?? "/");
    setView(next);
    if (next === "eventDetail") {
      const id = eventIdFromPath(pathname ?? "/");
      if (id) setSelectedEventId(id);
    }
  }, [pathname]);

  useEffect(() => {
    fetch("/api/applications")
      .then((response) => response.json())
      .then((data: ApplicationsResponse) => {
        if (data.persisted && data.records) {
          setApplicants(data.records);
          setSelectedId(data.records[0]?.id ?? "");
          setStorageMode("supabase");
          return;
        }

        loadLocalApplicants();
        setStorageMode("local");
      })
      .catch(() => {
        loadLocalApplicants();
        setStorageMode("local");
      });
  }, []);

  useEffect(() => {
    const query = authProfile?.email ? `?email=${encodeURIComponent(authProfile.email)}` : "";
    fetch(`/api/events${query}`)
      .then((response) => response.json())
      .then((data: EventsResponse) => {
        if (data.persisted && data.events) {
          setEvents(ensureAttendees(data.events));
          return;
        }

        const stored = window.localStorage.getItem(eventsStorageKey);
        if (stored) {
          try {
            const parsed = JSON.parse(stored) as FondueEvent[];
            if (Array.isArray(parsed) && parsed.length) {
              setEvents(ensureAttendees(parsed));
              return;
            }
          } catch {
            window.localStorage.removeItem(eventsStorageKey);
          }
        }

        setEvents(ensureAttendees(seedEvents));
      })
      .catch(() => setEvents(ensureAttendees(seedEvents)));
  }, [authProfile?.email]);

  useEffect(() => {
    if (storageMode === "loading" || storageMode === "supabase") return;
    loadLocalApplicants();
  }, [storageMode]);

  useEffect(() => {
    if (storageMode !== "local") return;
    window.localStorage.setItem(storageKey, JSON.stringify(applicants));
  }, [applicants, storageMode]);

  useEffect(() => {
    if (!events.length) return;
    window.localStorage.setItem(eventsStorageKey, JSON.stringify(events));
  }, [events]);

  useEffect(() => {
    try {
      const c = window.localStorage.getItem(cohortsStorageKey);
      if (c) setCohorts(JSON.parse(c) as Cohort[]);
    } catch {
      window.localStorage.removeItem(cohortsStorageKey);
    }
    try {
      const i = window.localStorage.getItem(invitationsStorageKey);
      if (i) setInvitations(JSON.parse(i) as Invitation[]);
    } catch {
      window.localStorage.removeItem(invitationsStorageKey);
    }
    try {
      const n = window.localStorage.getItem(notificationsStorageKey);
      if (n) setNotifications(JSON.parse(n) as AppNotification[]);
    } catch {
      window.localStorage.removeItem(notificationsStorageKey);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(cohortsStorageKey, JSON.stringify(cohorts));
  }, [cohorts]);

  useEffect(() => {
    window.localStorage.setItem(invitationsStorageKey, JSON.stringify(invitations));
  }, [invitations]);

  useEffect(() => {
    window.localStorage.setItem(notificationsStorageKey, JSON.stringify(notifications));
  }, [notifications]);

  useEffect(() => {
    if (!authProfile) return;

    setForm((current) => ({
      ...current,
      name: current.name.trim() ? current.name : authProfile.name,
      email: authProfile.email,
      authProvider: authProfile.provider,
      authName: authProfile.name,
      authEmail: authProfile.email,
      authEmailVerified: Boolean(authProfile.emailVerified),
      authPicture: authProfile.picture || "",
      verificationConnections
    }));
  }, [authProfile, verificationConnections]);

  useEffect(() => {
    if (!authProfile?.email) return;
    setAuthEmail(authProfile.email);
  }, [authProfile?.email]);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    const buildProfileFromSupabaseUser = (user: NonNullable<Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"]>["user"]): AuthProfile | null => {
      if (!user?.email) return null;
      const providerName = user.app_metadata?.provider === "google" ? "google" : "email";
      return {
        provider: providerName,
        providerId: user.id,
        name: String(user.user_metadata?.name || user.user_metadata?.full_name || user.email.split("@")[0] || ""),
        email: user.email,
        picture:
          typeof user.user_metadata?.avatar_url === "string"
            ? user.user_metadata.avatar_url
            : typeof user.user_metadata?.picture === "string"
              ? user.user_metadata.picture
              : undefined,
        emailVerified: Boolean(user.email_confirmed_at)
      };
    };

    supabase.auth.getSession().then(({ data }) => {
      const profile = data.session?.user ? buildProfileFromSupabaseUser(data.session.user) : null;
      if (!profile) return;
      setAuthProfile(profile);
      setAuthEmail(profile.email);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const profile = session?.user ? buildProfileFromSupabaseUser(session.user) : null;
      if (!profile) return;
      setAuthProfile(profile);
      setAuthEmail(profile.email);
    });

    const cleanupListener = () => authListener.subscription.unsubscribe();

    fetch("/api/auth/me")
      .then((response) => response.json())
      .then((data: { profile?: AuthProfile | null; verificationConnections?: VerificationConnection[] }) => {
        if (data.profile) {
          setAuthProfile(data.profile);
        }
        if (Array.isArray(data.verificationConnections)) {
          setVerificationConnections(data.verificationConnections);
        }
      })
      .catch(() => undefined);

    const params = new URLSearchParams(window.location.search);
    const authError = params.get("auth_error");
    const auth = params.get("auth");
    if (authError || auth) {
      if (authError) {
        setLoginMessage(authError);
        navigate("login");
      } else if (auth === "email-confirmed") {
        setLoginMessage("Email confirmed. Log in to continue.");
        setPendingConfirmationEmail("");
        navigate("login");
      } else if (auth) {
        setLoginMessage(`Signed in with ${auth}. You can start or continue your application.`);
        navigate("login");
      }
      // Clear the params so a reload doesn't re-redirect.
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, "", cleanUrl);
    }

    return cleanupListener;
  }, []);

  const selectedApplicant = applicants.find((applicant) => applicant.id === selectedId) ?? applicants[0] ?? null;
  const lastApplicant = applicants.find((applicant) => applicant.id === lastApplicantId);
  const signedInApplicant = authProfile
    ? applicants.find((applicant) => applicant.form.email.trim().toLowerCase() === authProfile.email.trim().toLowerCase()) ?? null
    : null;

  function loadLocalApplicants() {
    const stored = window.localStorage.getItem(storageKey);
    if (!stored) return;

    try {
      const parsed = JSON.parse(stored) as ApplicantRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        setApplicants(parsed);
        setSelectedId(parsed[0].id);
      }
    } catch {
      window.localStorage.removeItem(storageKey);
    }
  }

  function applicantForEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    return applicants.find((applicant) => applicant.form.email.trim().toLowerCase() === normalized) ?? null;
  }

  function updateForm(patch: Partial<ApplicantForm>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function toggleScene(scene: string) {
    const scenes = form.scenes.includes(scene)
      ? form.scenes.filter((item) => item !== scene)
      : [...form.scenes, scene];
    updateForm({ scenes });
  }

  async function submitApplication() {
    if (!isValidPersonName(form.name)) {
      setSubmitError("Use only letters, spaces, hyphens, or apostrophes in your name.");
      return;
    }

    const derivedAge = computeAgeFromBirthday(form.birthday);
    if (derivedAge === null) {
      setSubmitError("Please enter your date of birth.");
      return;
    }
    if (derivedAge < 18) {
      setSubmitError("Fondue is 18+. We cannot move this application forward.");
      return;
    }

    const existing = applicantForEmail(form.email || authProfile?.email || "");
    if (existing) {
      setLastApplicantId(existing.id);
      setSelectedId(existing.id);
      setSubmitError("You have already applied. Your status is available here.");
      navigate(existing.status === "accepted" ? "events" : "summary");
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");

    let ai: AIReview;
    try {
      const response = await fetch("/api/application-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form })
      });
      const data = (await response.json()) as ReviewResponse;

      if (!response.ok || !data.review) {
        throw new Error([data.error, data.detail].filter(Boolean).join(" ") || "Application review failed.");
      }

      ai = data.review;
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Application review failed.");
      setIsSubmitting(false);
      return;
    }

    const record: ApplicantRecord = {
      id: `app-${Date.now()}`,
      submittedAt: new Date().toISOString(),
      status: "applied",
      form,
      ai
    };

    setApplicants((current) => [record, ...current]);
    persistApplication(record);
    setLastApplicantId(record.id);
    setSelectedId(record.id);
    navigate("summary");
    setIsSubmitting(false);
  }

  function updateStatus(id: string, status: ApplicationStatus) {
    const target = applicants.find((applicant) => applicant.id === id);
    setApplicants((current) =>
      current.map((applicant) => (applicant.id === id ? { ...applicant, status } : applicant))
    );
    fetch(`/api/applications/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminEmail: authProfile?.email, status })
    }).catch(() => undefined);

    if (target) {
      const titleMap: Record<ApplicationStatus, string> = {
        applied: "Your application is under review.",
        accepted: "You're in.",
        rejected: "Update from Fondue.",
        waitlisted: "Waitlisted for now.",
        needs_more_info: "Fondue needs a little more from you."
      };
      const bodyMap: Record<ApplicationStatus, string> = {
        applied: "We received your application. Quiet review begins soon.",
        accepted: "Fondue can now invite you into a room when one fits.",
        rejected: "We're not moving forward right now. Thank you for sharing yourself.",
        waitlisted: "Your application stays in the queue for a stronger room match.",
        needs_more_info: "The team will reach out for a few more details."
      };
      pushNotification({
        email: target.form.email,
        title: titleMap[status],
        body: bodyMap[status],
        category: "status"
      });
    }
  }

  function pushNotification(input: Omit<AppNotification, "id" | "createdAt" | "read">) {
    const note: AppNotification = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      read: false,
      ...input,
      email: input.email.trim().toLowerCase()
    };
    setNotifications((current) => [note, ...current].slice(0, 60));
  }

  function markNotificationsRead(email: string) {
    const normalized = email.trim().toLowerCase();
    setNotifications((current) =>
      current.map((note) => (note.email === normalized ? { ...note, read: true } : note))
    );
  }

  function createCohort(draft: Omit<Cohort, "id" | "members" | "createdAt">) {
    const cohort: Cohort = {
      id: `cohort-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      members: [],
      ...draft
    };
    setCohorts((current) => [cohort, ...current]);
    return cohort;
  }

  function addCohortMember(cohortId: string, applicant: ApplicantRecord) {
    const cohort = cohorts.find((item) => item.id === cohortId);
    if (!cohort) return;
    if (cohort.members.some((member) => member.applicationId === applicant.id)) return;

    const member: CohortMember = {
      id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      cohortId,
      applicationId: applicant.id,
      attendeeName: applicant.form.name || applicant.form.email,
      attendeeEmail: applicant.form.email.trim().toLowerCase(),
      compatibilityScore: scoreApplicantForCohort(applicant, cohort),
      addedAt: new Date().toISOString()
    };
    setCohorts((current) =>
      current.map((item) =>
        item.id === cohortId ? { ...item, members: [...item.members, member] } : item
      )
    );
  }

  function removeCohortMember(cohortId: string, memberId: string) {
    setCohorts((current) =>
      current.map((item) =>
        item.id === cohortId
          ? { ...item, members: item.members.filter((member) => member.id !== memberId) }
          : item
      )
    );
  }

  function sendInvitations(eventId: string, cohort: Cohort) {
    const event = events.find((item) => item.id === eventId);
    if (!event) return 0;
    const now = new Date().toISOString();
    let sentCount = 0;

    setInvitations((current) => {
      const next = [...current];
      for (const member of cohort.members) {
        const exists = next.find(
          (invite) => invite.eventId === eventId && invite.applicationId === member.applicationId
        );
        if (exists) {
          if (exists.status === "draft") {
            exists.status = "sent";
            exists.sentAt = now;
            sentCount += 1;
          }
          continue;
        }
        next.push({
          id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          eventId,
          applicationId: member.applicationId,
          attendeeEmail: member.attendeeEmail,
          attendeeName: member.attendeeName,
          channel: "email",
          status: "sent",
          personalizedCopy: `You're invited to ${event.title} on ${formatDate(event.startsAt)} in ${event.city}.`,
          sentAt: now
        });
        sentCount += 1;
      }
      return next;
    });

    for (const member of cohort.members) {
      pushNotification({
        email: member.attendeeEmail,
        title: `Invite: ${event.title}`,
        body: `A quiet invitation to a Fondue room on ${formatDate(event.startsAt)} in ${event.city}.`,
        category: "invite",
        eventId: event.id
      });
    }

    return sentCount;
  }

  function seedDemoData() {
    const now = new Date();
    const demoEmail = "demo@fondue.local";
    const demoApplicantId = "demo-applicant-001";
    const upcomingId = `evt-upcoming-${now.getFullYear()}${now.getMonth() + 1}`;
    const recentPastId = "evt-past-001";

    const demoApplicant: ApplicantRecord = {
      id: demoApplicantId,
      submittedAt: new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString(),
      status: "accepted",
      form: {
        ...emptyApplicantForm,
        name: "Demo Seeker",
        email: demoEmail,
        age: "29",
        identity: "Woman",
        orientation: "Straight",
        cityState: "Bengaluru",
        workWonder: "Product designer who reads more than she should. Sundays are slow.",
        scenes: ["Cozy cafes with great coffee", "Poetry / open mics / book clubs", "Spirituality & wellness"],
        relationshipStatus: "Single",
        datingExperience: "Apps felt loud. I want fewer, better conversations.",
        lookingFor: "A long, slow partnership. Someone who is curious and kind.",
        partnerValues: "Curiosity, patience, a sense of humor, real presence.",
        friendDescriptors: "Calm, observant, deeply loyal to a small circle.",
        irlSocialActivity: "Two solid evenings a week is plenty.",
        referredBy: "Friend who attended last Listening Room",
        consent: true,
        authProvider: "email",
        authName: "Demo Seeker",
        authEmail: demoEmail,
        authEmailVerified: true,
        authPicture: seedAvatarUrl(`Demo-Seeker-${demoEmail}`)
      },
      ai: {
        intent_score: 0.88,
        emotional_availability: 0.82,
        relationship_readiness: 0.86,
        application_quality: 0.9,
        social_energy: "balanced",
        profile_name_match_score: 0.94,
        photo_verification_score: 0.92,
        face_match_score: 0.91,
        face_match_verdict: "same_person",
        face_match_notes: "Face shape, hair line, and eye placement align across uploaded photo and live capture.",
        verification_score: 0.85,
        verification_risk_score: 0.12,
        values: ["growth", "curiosity", "patience", "presence"],
        decision: "accept",
        confidence: 0.9,
        summary:
          "Specific, grounded application. Clear intent, calm energy, and a stated preference for slower rooms.",
        decision_rationale:
          "Strong signal across intent, readiness, and emotional availability. Fits a quiet, conversation-led room.",
        evaluator_character: "Thoughtful evaluator",
        evaluator_agents: ["intent-reader", "values-extractor", "energy-tagger"],
        suggested_next_step: "Place in next Listening Room cohort.",
        profile_verification_notes: ["Name matches across email and live photo."],
        photo_verification_notes: ["Live capture matches uploaded profile photo."],
        verification_weightage: ["Live photo", "Name match", "Referral signal"],
        decision_weightage: ["Intent (0.25)", "Values (0.20)", "Readiness (0.15)"],
        safety_flags: [],
        reviewer_notes: ["Strong fit for slower, listening-led rooms."]
      }
    };

    const upcomingEvent: FondueEvent = {
      id: upcomingId,
      title: "Listening Room — Indiranagar",
      startsAt: new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString(),
      city: "Bengaluru",
      venue: "Indiranagar private dining room",
      theme: "Good chairs, real names, low lights",
      summary: "A small, hosted listening room for slow conversation and quiet listening.",
      coverTone: "gold",
      status: "upcoming",
      attendeeCount: 0,
      attendees: [],
      description:
        "An evening designed around the rhythm of conversation rather than the noise of it. Six chairs, one host, and two hours that pass without you noticing.",
      vibe: "Slow conversation. Warm light. Phones face down on the table.",
      whoThisIsFor: "People who'd rather listen carefully than perform loudly.",
      dressGuidance: "Whatever you'd wear to a friend's dinner.",
      rules: ["Real names, no aliases.", "Phones face down on the table.", "What stays in the room, stays in the room."],
      schedule: [
        { time: "7:30", title: "Arrive", detail: "Coats off. Drinks poured. No introductions speech." },
        { time: "8:00", title: "Long table", detail: "Three courses. One question per course." },
        { time: "9:45", title: "Soft close", detail: "Stay if you'd like. Leave when it feels right." }
      ],
      energyLevel: "quiet",
      capacity: 8,
      spotsRemaining: 2
    };

    const recentPastEvent = events.find((event) => event.id === recentPastId);
    const recentPastEnhanced: FondueEvent | null = recentPastEvent
      ? {
          ...recentPastEvent,
          attendees: [
            ...recentPastEvent.attendees.filter((a) => a.attendeeEmail.toLowerCase() !== demoEmail),
            {
              id: `att-${demoApplicantId}-${recentPastId}`,
              eventId: recentPastId,
              applicationId: demoApplicantId,
              attendeeEmail: demoEmail,
              attendeeName: "Demo Seeker",
              attendeePhotoUrl: seedAvatarUrl(`Demo-Seeker-${demoEmail}`),
              status: "attended" as const,
              addedAt: new Date(now.getTime() - 21 * 24 * 3600 * 1000).toISOString()
            }
          ],
          attendeeCount: recentPastEvent.attendeeCount + 1
        }
      : null;

    setApplicants((current) => {
      const without = current.filter((item) => item.id !== demoApplicantId);
      return [demoApplicant, ...without];
    });

    setEvents((current) => {
      const without = current.filter((event) => event.id !== upcomingId);
      const mapped = recentPastEnhanced
        ? without.map((event) => (event.id === recentPastId ? recentPastEnhanced : event))
        : without;
      return [upcomingEvent, ...mapped];
    });

    const demoCohort: Cohort = {
      id: `cohort-demo-${upcomingId}`,
      eventId: upcomingId,
      name: "Listening Room cohort A",
      theme: "Quiet conversation, low light",
      vibeTags: ["calm", "curious", "patience", "presence"],
      emotionalEnergy: "quiet",
      conversationStyle: "listening-led",
      members: [
        {
          id: `cm-demo-1`,
          cohortId: `cohort-demo-${upcomingId}`,
          applicationId: demoApplicantId,
          attendeeName: "Demo Seeker",
          attendeeEmail: demoEmail,
          compatibilityScore: 0.84,
          addedAt: now.toISOString()
        }
      ],
      createdAt: now.toISOString()
    };
    setCohorts((current) => {
      const without = current.filter((cohort) => cohort.id !== demoCohort.id);
      return [demoCohort, ...without];
    });

    const demoInvitation: Invitation = {
      id: `inv-demo-${upcomingId}`,
      eventId: upcomingId,
      applicationId: demoApplicantId,
      attendeeEmail: demoEmail,
      attendeeName: "Demo Seeker",
      channel: "email",
      status: "sent",
      personalizedCopy: `You're invited to ${upcomingEvent.title} on ${formatDate(upcomingEvent.startsAt)} in ${upcomingEvent.city}.`,
      sentAt: now.toISOString()
    };
    setInvitations((current) => {
      const without = current.filter((invite) => invite.id !== demoInvitation.id);
      return [demoInvitation, ...without];
    });

    setNotifications((current) => {
      const seedNotes: AppNotification[] = [
        {
          id: `note-demo-1`,
          email: demoEmail,
          title: `Invite: ${upcomingEvent.title}`,
          body: `A quiet invitation to a Fondue room on ${formatDate(upcomingEvent.startsAt)} in ${upcomingEvent.city}.`,
          category: "invite",
          eventId: upcomingId,
          createdAt: new Date(now.getTime() - 2 * 3600 * 1000).toISOString(),
          read: false
        },
        {
          id: `note-demo-2`,
          email: demoEmail,
          title: "You're in.",
          body: "Fondue can now invite you into a room when one fits.",
          category: "status",
          createdAt: new Date(now.getTime() - 6 * 24 * 3600 * 1000).toISOString(),
          read: true
        },
        {
          id: `note-demo-3`,
          email: demoEmail,
          title: "A quiet match from Listening Room",
          body: "Someone from the room marked you back. Reach out at your own pace.",
          category: "connection",
          createdAt: new Date(now.getTime() - 18 * 24 * 3600 * 1000).toISOString(),
          read: true
        }
      ];
      const filtered = current.filter((note) => !note.id.startsWith("note-demo-"));
      return [...seedNotes, ...filtered];
    });

    return demoApplicant;
  }

  function respondToInvitation(invitationId: string, response: "accepted" | "declined") {
    setInvitations((current) =>
      current.map((invite) =>
        invite.id === invitationId
          ? { ...invite, status: response, respondedAt: new Date().toISOString() }
          : invite
      )
    );

    const invite = invitations.find((item) => item.id === invitationId);
    const event = events.find((item) => item.id === invite?.eventId);
    if (invite && event && response === "accepted") {
      const applicant = applicants.find((item) => item.id === invite.applicationId);
      if (applicant) addApplicantToEvent(event.id, applicant);
    }
  }

  async function createAdminEvent(draft: EventDraft) {
    const fallbackEvent: FondueEvent = {
      id: `evt-${Date.now()}`,
      ...draft,
      attendeeCount: 0,
      attendees: []
    };

    try {
      const response = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminEmail: authProfile?.email, event: draft })
      });
      const data = (await response.json()) as EventsResponse;
      setEvents((current) => [data.event ?? fallbackEvent, ...current]);
    } catch {
      setEvents((current) => [fallbackEvent, ...current]);
    }
  }

  async function addApplicantToEvent(eventId: string, applicant: ApplicantRecord) {
    const photoUrl =
      applicant.form.profilePhotoDataUrl ||
      applicant.form.authPicture ||
      seedAvatarUrl(`${applicant.form.name || applicant.form.email}-${applicant.form.email}`);
    const fallbackAttendee: EventAttendee = {
      id: `att-${Date.now()}`,
      eventId,
      applicationId: applicant.id,
      attendeeEmail: applicant.form.email.trim().toLowerCase(),
      attendeeName: applicant.form.name || applicant.form.email,
      attendeePhotoUrl: photoUrl,
      status: "invited",
      addedAt: new Date().toISOString()
    };

    try {
      const response = await fetch(`/api/events/${eventId}/attendees`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminEmail: authProfile?.email, applicationId: applicant.id })
      });
      const data = (await response.json()) as EventsResponse;
      const attendee = data.attendee
        ? { ...data.attendee, attendeePhotoUrl: data.attendee.attendeePhotoUrl || photoUrl }
        : fallbackAttendee;
      mergeEventAttendee(attendee);
    } catch {
      mergeEventAttendee(fallbackAttendee);
    }
  }

  function mergeEventAttendee(attendee: EventAttendee) {
    setEvents((current) =>
      current.map((event) =>
        event.id === attendee.eventId
          ? {
              ...event,
              attendeeCount: event.attendees.some((item) => item.applicationId === attendee.applicationId)
                ? event.attendeeCount
                : event.attendeeCount + 1,
              attendees: [
                attendee,
                ...event.attendees.filter((item) => item.applicationId !== attendee.applicationId)
              ]
            }
          : event
      )
    );
  }

  function applicationWithAuth() {
    if (!authProfile) return emptyApplicantForm;
    return applicationWithProfile(authProfile);
  }

  function applicationWithProfile(profile: AuthProfile) {
    return {
      ...emptyApplicantForm,
      name: profile.name,
      email: profile.email,
      authProvider: profile.provider,
      authName: profile.name,
      authEmail: profile.email,
      authEmailVerified: Boolean(profile.emailVerified),
      authPicture: profile.picture || "",
      verificationConnections
    };
  }

  function startFreshApplication() {
    if (!authProfile) {
      setLoginMessage("Login or create an account before applying.");
      navigate("signup");
      return;
    }

    const existing = applicantForEmail(authProfile.email);
    if (existing) {
      setLastApplicantId(existing.id);
      setSelectedId(existing.id);
      setLoginMessage("You have already applied. You can track status from here.");
      navigate(existing.status === "accepted" ? "events" : "summary");
      return;
    }

    setForm(applicationWithAuth());
    setStep(0);
    setLastApplicantId(null);
    setSubmitError("");
    navigate("apply");
  }

  function openLogin() {
    setLoginMessage("");
    navigate("login");
  }

  function openSignup() {
    setLoginMessage("");
    navigate("signup");
  }

  function openApply() {
    setLoginMessage("");
    if (!authProfile) {
      navigate("signup");
      return;
    }

    const existing = applicantForEmail(authProfile.email);
    if (existing) {
      setLastApplicantId(existing.id);
      setSelectedId(existing.id);
      navigate(existing.status === "accepted" ? "events" : "summary");
      return;
    }

    startFreshApplication();
  }

  async function loginWithEmailPassword() {
    setLoginMessage("");
    const email = authEmail.trim().toLowerCase();
    if (!email || !authPassword) {
      setLoginMessage("Enter email and password.");
      return;
    }

    const supabase = getSupabaseBrowser();
    if (!supabase) {
      const profile: AuthProfile = {
        provider: "email",
        providerId: `local-${email}`,
        name: authName.trim() || email.split("@")[0],
        email,
        emailVerified: false
      };
      setAuthProfile(profile);
      setLoginMessage("");
      routeAfterAuth(profile);
      return;
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password: authPassword });
    if (error || !data.user?.email) {
      const message = error?.message?.toLowerCase().includes("invalid")
        ? "No account found for that email. If you're new to Fondue, use Create an account to apply."
        : error?.message || "Login failed.";
      setLoginMessage(message);
      return;
    }

    const profile: AuthProfile = {
      provider: "email",
      providerId: data.user.id,
      name: String(data.user.user_metadata?.name || data.user.email.split("@")[0] || ""),
      email: data.user.email,
      picture: typeof data.user.user_metadata?.avatar_url === "string" ? data.user.user_metadata.avatar_url : undefined,
      emailVerified: Boolean(data.user.email_confirmed_at)
    };
    setAuthProfile(profile);
    setLoginMessage("");
    routeAfterAuth(profile);
  }

  async function signupWithEmailPassword() {
    setLoginMessage("");
    const email = authEmail.trim().toLowerCase();
    if (!email || authPassword.length < 6) {
      setLoginMessage("Use an email and a password with at least 6 characters.");
      return;
    }

    const supabase = getSupabaseBrowser();
    if (!supabase) {
      const profile: AuthProfile = {
        provider: "email",
        providerId: `local-${email}`,
        name: authName.trim() || email.split("@")[0],
        email,
        emailVerified: false
      };
      setAuthProfile(profile);
      setLoginMessage("");
      routeAfterAuth(profile);
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password: authPassword,
      options: {
        data: { name: authName.trim() },
        emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/login?auth=email-confirmed` : undefined
      }
    });
    if (error || !data.user?.email) {
      setLoginMessage(error?.message || "Email signup failed.");
      return;
    }

    // Supabase returns session: null when email confirmation is pending.
    // Don't fake-log them in — show a clear confirmation-pending screen.
    if (!data.session) {
      setPendingConfirmationEmail(email);
      setLoginMessage("");
      return;
    }

    const profile: AuthProfile = {
      provider: "email",
      providerId: data.user.id,
      name: String(data.user.user_metadata?.name || authName.trim() || data.user.email.split("@")[0] || ""),
      email: data.user.email,
      emailVerified: Boolean(data.user.email_confirmed_at)
    };
    setAuthProfile(profile);
    setLoginMessage("");
    routeAfterAuth(profile);
  }

  async function resendConfirmationEmail() {
    if (!pendingConfirmationEmail) return;
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: pendingConfirmationEmail,
      options: {
        emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/login?auth=email-confirmed` : undefined
      }
    });
    setLoginMessage(error ? error.message : "Confirmation email re-sent. Check your inbox.");
  }

  function routeAfterAuth(profile: AuthProfile) {
    const existing = applicantForEmail(profile.email);
    if (existing) {
      setLastApplicantId(existing.id);
      setSelectedId(existing.id);
      navigate("dashboard");
      return;
    }
    if (view === "signup") {
      setForm(applicationWithProfile(profile));
      setStep(0);
      navigate("apply");
      return;
    }
    navigate("dashboard");
  }

  async function logout() {
    await getSupabaseBrowser()?.auth.signOut();
    setAuthProfile(null);
    setAuthEmail("");
    setAuthPassword("");
    window.location.href = "/api/auth/logout";
  }

  function loginAsAdmin() {
    if (!authProfile) {
      setLoginMessage("Login with an admin email first.");
      navigate("admin");
      return;
    }

    if (!adminEmailList().includes(authProfile.email.trim().toLowerCase())) {
      setLoginMessage("This email is not on the Fondue admin list.");
      return;
    }

    setLoginMessage("");
    setAdminUnlocked(true);
    navigate("admin");
  }

  function navigate(nextView: View) {
    const path = pathFromView(nextView);
    if (path !== pathname) router.push(path);
    setView(nextView);
  }

  function navigateToEvent(eventId: string) {
    setSelectedEventId(eventId);
    const path = `/events/${encodeURIComponent(eventId)}`;
    if (path !== pathname) router.push(path);
    setView("eventDetail");
  }

  async function persistApplication(record: ApplicantRecord) {
    try {
      const response = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record })
      });
      const data = (await response.json()) as ApplicationsResponse;
      setStorageMode(data.persisted ? "supabase" : "local");
    } catch {
      setStorageMode("local");
    }
  }

  return (
    <main className="app-shell">
      <TopNav
        authProfile={authProfile}
        currentView={view}
        onApply={openApply}
        onDashboard={() => navigate("dashboard")}
        onEvents={() => navigate("events")}
        onHome={() => navigate(authProfile ? "dashboard" : "landing")}
        onLogin={openLogin}
        onLogout={logout}
        onProfile={() => navigate("profile")}
      />

      {view === "landing" && (
        <LandingHero
          authProfile={authProfile}
          onApply={openApply}
          onEvents={() => navigate("events")}
          onLogin={openLogin}
        />
      )}

      {view === "login" && (
        <LoginGateway
          applicant={signedInApplicant}
          authEmail={authEmail}
          authName={authName}
          authPassword={authPassword}
          authProfile={authProfile}
          message={loginMessage}
          onAuthEmail={setAuthEmail}
          onAuthName={setAuthName}
          onAuthPassword={setAuthPassword}
          onApply={openApply}
          onEmailLogin={loginWithEmailPassword}
          onEmailSignup={openSignup}
          onEvents={() => navigate("events")}
          onSignup={openSignup}
        />
      )}

      {view === "signup" && pendingConfirmationEmail && (
        <ConfirmEmailPending
          email={pendingConfirmationEmail}
          message={loginMessage}
          onBackToLogin={() => {
            setPendingConfirmationEmail("");
            openLogin();
          }}
          onResend={resendConfirmationEmail}
        />
      )}

      {view === "signup" && !pendingConfirmationEmail && (
        <SignupGateway
          authEmail={authEmail}
          authName={authName}
          authPassword={authPassword}
          authProfile={authProfile}
          message={loginMessage}
          onAuthEmail={setAuthEmail}
          onAuthName={setAuthName}
          onAuthPassword={setAuthPassword}
          onApply={startFreshApplication}
          onEmailLogin={loginWithEmailPassword}
          onEmailSignup={signupWithEmailPassword}
          onLogin={openLogin}
        />
      )}

      {view === "apply" && !authProfile && (
        <LoginRequiredApply onLogin={openLogin} onSignup={openSignup} />
      )}

      {view === "apply" && authProfile && storageMode === "loading" && (
        <section className="summary-section">
          <div className="section-heading">
            <p className="eyebrow">Apply</p>
            <h2>Checking your application status.</h2>
            <p>Fondue is making sure duplicate applications do not enter the queue.</p>
          </div>
        </section>
      )}

      {view === "apply" && authProfile && storageMode !== "loading" && signedInApplicant && (
        <AlreadyAppliedGate applicant={signedInApplicant} onEvents={() => navigate("events")} />
      )}

      {view === "apply" && authProfile && storageMode !== "loading" && !signedInApplicant && (
        <ApplicationAssistant
          authProfile={authProfile}
          verificationConnections={verificationConnections}
          form={form}
          isSubmitting={isSubmitting}
          step={step}
          submitError={submitError}
          onBack={() => setStep((current) => Math.max(0, current - 1))}
          onNext={() => setStep((current) => Math.min(questionSteps.length - 1, current + 1))}
          onSubmit={submitApplication}
          onToggleScene={toggleScene}
          onUpdate={updateForm}
        />
      )}

      {view === "summary" && lastApplicant && <ApplicantSummary applicant={lastApplicant} events={events} profile={authProfile} onEvents={() => navigate("events")} />}

      {view === "events" && storageMode === "loading" && (
        <section className="summary-section">
          <div className="section-heading">
            <p className="eyebrow">Events</p>
            <h2>Checking access.</h2>
            <p>Fondue opens event discovery only after acceptance.</p>
          </div>
        </section>
      )}

      {view === "events" && storageMode !== "loading" && (
        <PastEvents
          applicant={signedInApplicant ?? lastApplicant ?? null}
          events={events}
          profile={authProfile}
          onLogin={openLogin}
          onOpenEvent={navigateToEvent}
        />
      )}

      {view === "eventDetail" && (
        <EventDetail
          eventId={selectedEventId}
          events={events}
          profile={authProfile}
          applicant={signedInApplicant ?? lastApplicant ?? null}
          onApply={openApply}
          onBack={() => navigate("events")}
          onLogin={openLogin}
        />
      )}

      {view === "dashboard" && (
        <Dashboard
          applicant={signedInApplicant ?? lastApplicant ?? null}
          events={events}
          invitations={invitations}
          notifications={notifications}
          profile={authProfile}
          onApply={openApply}
          onLogin={openLogin}
          onMarkRead={markNotificationsRead}
          onOpenEvent={navigateToEvent}
          onProfile={() => navigate("profile")}
          onExplore={() => navigate("events")}
          onRespondInvite={respondToInvitation}
        />
      )}

      {view === "profile" && (
        <ProfilePage
          applicant={signedInApplicant ?? lastApplicant ?? null}
          profile={authProfile}
          verificationConnections={verificationConnections}
          onApply={openApply}
          onLogin={openLogin}
        />
      )}

      {isAdminView(view) && !adminUnlocked && (
        <AdminLoginGateway
          authEmail={authEmail}
          authName={authName}
          authPassword={authPassword}
          authProfile={authProfile}
          message={loginMessage}
          onAuthEmail={setAuthEmail}
          onAuthName={setAuthName}
          onAuthPassword={setAuthPassword}
          onAdminLogin={loginAsAdmin}
          onEmailLogin={loginWithEmailPassword}
          onEmailSignup={signupWithEmailPassword}
        />
      )}

      {isAdminView(view) && adminUnlocked && (
        <AdminShell
          applicants={applicants}
          cohorts={cohorts}
          currentView={view}
          events={events}
          invitations={invitations}
          onAddApplicantToEvent={addApplicantToEvent}
          onAddCohortMember={addCohortMember}
          onCreateCohort={createCohort}
          onCreateEvent={createAdminEvent}
          onNavigate={(target) => navigate(target)}
          onRemoveCohortMember={removeCohortMember}
          onSeedDemo={seedDemoData}
          onSelect={setSelectedId}
          onSendInvitations={sendInvitations}
          onStatus={updateStatus}
          selectedApplicant={selectedApplicant}
          selectedId={selectedApplicant?.id ?? ""}
          storageMode={storageMode}
        />
      )}
      <MobileNav
        authProfile={authProfile}
        currentView={view}
        onApply={openApply}
        onDashboard={() => navigate("dashboard")}
        onEvents={() => navigate("events")}
        onHome={() => navigate("landing")}
        onLogin={openLogin}
        onLogout={logout}
        onProfile={() => navigate("profile")}
        onSignup={openSignup}
      />
    </main>
  );
}

function TopNav({
  authProfile,
  currentView,
  onApply,
  onDashboard,
  onEvents,
  onHome,
  onLogin,
  onLogout,
  onProfile
}: {
  authProfile: AuthProfile | null;
  currentView: View;
  onApply: () => void;
  onDashboard: () => void;
  onEvents: () => void;
  onHome: () => void;
  onLogin: () => void;
  onLogout: () => void;
  onProfile: () => void;
}) {
  return (
    <header className="top-nav">
      <button className="brand-button" onClick={onHome}>
        Fondue
      </button>
      <nav aria-label="Primary navigation">
        {authProfile ? (
          <>
            <button className={currentView === "dashboard" ? "nav-link active" : "nav-link"} onClick={onDashboard}>
              Dashboard
            </button>
            <button
              className={currentView === "events" || currentView === "eventDetail" ? "nav-link active" : "nav-link"}
              onClick={onEvents}
            >
              Experiences
            </button>
            <button
              className={currentView === "apply" || currentView === "summary" ? "nav-link active" : "nav-link"}
              onClick={onApply}
            >
              Application
            </button>
            <button className={currentView === "profile" ? "nav-link active" : "nav-link"} onClick={onProfile}>
              Profile
            </button>
            <button className="nav-link nav-logout" onClick={onLogout}>
              Logout
            </button>
          </>
        ) : (
          <>
            <button
              className={currentView === "events" || currentView === "eventDetail" ? "nav-link active" : "nav-link"}
              onClick={onEvents}
            >
              Experiences
            </button>
            <button
              className={currentView === "signup" || currentView === "apply" ? "nav-link active" : "nav-link"}
              onClick={onApply}
            >
              Apply
            </button>
            <button className={currentView === "login" ? "nav-link active" : "nav-link"} onClick={onLogin}>
              Log in
            </button>
          </>
        )}
      </nav>
    </header>
  );
}

function MobileNav({
  authProfile,
  currentView,
  onApply,
  onDashboard,
  onEvents,
  onHome,
  onLogin,
  onLogout,
  onProfile,
  onSignup
}: {
  authProfile: AuthProfile | null;
  currentView: View;
  onApply: () => void;
  onDashboard: () => void;
  onEvents: () => void;
  onHome: () => void;
  onLogin: () => void;
  onLogout: () => void;
  onProfile: () => void;
  onSignup: () => void;
}) {
  if (authProfile) {
    return (
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button className={currentView === "dashboard" ? "active" : ""} onClick={onDashboard}>
          Home
        </button>
        <button
          className={currentView === "events" || currentView === "eventDetail" ? "active" : ""}
          onClick={onEvents}
        >
          Rooms
        </button>
        <button
          className={currentView === "apply" || currentView === "summary" ? "active" : ""}
          onClick={onApply}
        >
          Apply
        </button>
        <button className={currentView === "profile" ? "active" : ""} onClick={onProfile}>
          Profile
        </button>
        <button onClick={onLogout}>Out</button>
      </nav>
    );
  }

  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      <button className={currentView === "landing" ? "active" : ""} onClick={onHome}>
        Home
      </button>
      <button
        className={currentView === "events" || currentView === "eventDetail" ? "active" : ""}
        onClick={onEvents}
      >
        Rooms
      </button>
      <button
        className={currentView === "signup" || currentView === "apply" ? "active" : ""}
        onClick={onSignup}
      >
        Apply
      </button>
      <button className={currentView === "login" ? "active" : ""} onClick={onLogin}>
        Log in
      </button>
    </nav>
  );
}

function LandingHero({
  authProfile,
  onApply,
  onEvents,
  onLogin
}: {
  authProfile: AuthProfile | null;
  onApply: () => void;
  onEvents: () => void;
  onLogin: () => void;
}) {
  return (
    <>
      <section className="hero-section editorial-home">
        <div className="hero-copy">
          <p className="eyebrow">Intentional rooms · invite only</p>
          <h1>Find your person with your people.</h1>
          <p className="hero-body">
            Fondue brings intentional people into small real-world rooms. No browsing. No swiping. A short application, then a
            warm room that has been thought about before the invite goes out.
          </p>
          <div className="hero-actions">
            <button className="primary-button" onClick={onApply}>
              {authProfile ? "Continue Application" : "Apply"}
            </button>
            <button className="secondary-button" onClick={authProfile ? onEvents : onLogin}>
              {authProfile ? "Past Rooms" : "Log In"}
            </button>
          </div>
        </div>
        <div className="hero-stats" aria-label="Fondue application highlights">
          <span>A short application</span>
          <span>Warm hosted rooms</span>
          <span>Reflection after you meet</span>
        </div>
      </section>

      <section className="home-band home-why">
        <div className="home-band-header">
          <p className="eyebrow">Why Fondue</p>
          <h2>Some conversations are worth showing up for.</h2>
          <p className="home-why-lede">
            We don&apos;t optimize for engagement. We optimize for alignment, presence, and emotional resonance.
            Fondue is not a swipe deck. It is a small room, a warm host, and people you might actually want to meet.
          </p>
        </div>
        <div className="home-why-grid">
          <article>
            <p className="eyebrow">Intentional, not transactional</p>
            <h3>Read by humans.</h3>
            <p>Every application is read. Fit, sincerity, and readiness matter more than polish.</p>
          </article>
          <article>
            <p className="eyebrow">Cohort, not match</p>
            <h3>Aligned rooms, not algorithms.</h3>
            <p>We do not match you with one person. We design the room so the right conversations can happen.</p>
          </article>
          <article>
            <p className="eyebrow">Calm, not loud</p>
            <h3>No swiping. No urgency.</h3>
            <p>You come because the room sounds like yours. You leave because something stayed with you.</p>
          </article>
        </div>
      </section>

      <section className="home-command-band">
        <div className="command-row">
          <span>01</span>
          <strong>Apply with care</strong>
          <p>Tell us what you want, where you spend time, and how meeting people has actually felt.</p>
        </div>
        <div className="command-row">
          <span>02</span>
          <strong>We read it ourselves</strong>
          <p>Real review, not a vibe check. Fit, sincerity, and readiness matter more than polish.</p>
        </div>
        <div className="command-row">
          <span>03</span>
          <strong>Show up to a real room</strong>
          <p>If we see a fit, you are invited into a small hosted room where the people and timing make sense.</p>
        </div>
      </section>

      <section className="home-band home-system">
        <div className="home-band-header">
          <p className="eyebrow">How it feels</p>
          <h2>More dinner party than dating app.</h2>
        </div>
        <div className="home-room-preview" aria-label="Fondue room preview">
          <div className="room-note">
            <span>7:30 PM</span>
            <strong>Low lights, good chairs, no swiping.</strong>
            <p>A room where people have enough context to start somewhere real.</p>
          </div>
          <div className="room-list">
            <span>Warm host</span>
            <span>Thoughtful mix</span>
            <span>Real names</span>
            <span>No endless chat</span>
          </div>
          <div className="room-note quiet">
            <span>After you apply</span>
            <strong>We look for sincerity, readiness, and fit.</strong>
            <p>Not everyone needs to be loud. The strongest people are usually specific, kind, and clear.</p>
          </div>
        </div>
      </section>

      <section className="home-band">
        <div className="home-band-header">
          <p className="eyebrow">What we look for</p>
          <h2>A good room starts before the invite.</h2>
        </div>
        <div className="home-proof-grid">
          <div>
            <strong>01</strong>
            <h3>You sound like yourself.</h3>
            <p>Specific answers beat polished answers. We want a person, not a performance.</p>
          </div>
          <div>
            <strong>02</strong>
            <h3>You want something real.</h3>
            <p>Fondue is for people who are ready to meet with intention, not collect attention.</p>
          </div>
          <div>
            <strong>03</strong>
            <h3>You can be placed well.</h3>
            <p>Your city, circles, pace, and values help us understand which room could work.</p>
          </div>
        </div>
      </section>

      <section className="home-band home-testimonials">
        <div className="home-band-header">
          <p className="eyebrow">From the rooms</p>
          <h2>Quiet words from people who came.</h2>
        </div>
        <div className="testimonial-grid">
          <figure>
            <blockquote>
              &ldquo;Walked in not knowing anyone. Left feeling like I&apos;d been somewhere that mattered.&rdquo;
            </blockquote>
            <figcaption>— Rhea, Bengaluru</figcaption>
          </figure>
          <figure>
            <blockquote>
              &ldquo;The first time in years a room felt designed for the kind of conversation I actually wanted.&rdquo;
            </blockquote>
            <figcaption>— Dev, Mumbai</figcaption>
          </figure>
          <figure>
            <blockquote>
              &ldquo;No swiping. No performance. Just a few well-chosen people and a slow evening.&rdquo;
            </blockquote>
            <figcaption>— Naina, Delhi</figcaption>
          </figure>
        </div>
      </section>

      <section className="home-band home-final-cta">
        <div className="home-band-header">
          <p className="eyebrow">When you are ready</p>
          <h2>Come as you are. But come with intention.</h2>
          <p>The application is short. The room is small. The next step is yours.</p>
        </div>
        <div className="home-cta-row">
          <button className="primary-button" onClick={onApply}>
            {authProfile ? "Continue Application" : "Start Application"}
          </button>
          {!authProfile && (
            <button className="secondary-button" onClick={onLogin}>
              I already applied
            </button>
          )}
        </div>
      </section>
    </>
  );
}

function ConfirmEmailPending({
  email,
  message,
  onBackToLogin,
  onResend
}: {
  email: string;
  message: string;
  onBackToLogin: () => void;
  onResend: () => void;
}) {
  return (
    <section className="summary-section auth-section">
      <div className="section-heading">
        <p className="eyebrow">Check your email</p>
        <h2>Confirm your address.</h2>
        <p>
          We sent a confirmation link to <strong>{email}</strong>. Click it to verify the address, then come back here and log in.
        </p>
      </div>

      <div className="auth-card-wrap">
        <div className="auth-card">
          <p>Didn&apos;t get the email? Check spam, or resend it below.</p>
          <div className="hero-actions login-actions">
            <button className="primary-button" onClick={onBackToLogin} type="button">
              Go to Log In
            </button>
            <button className="secondary-button" onClick={onResend} type="button">
              Resend Email
            </button>
          </div>
          {message && <p className="microcopy">{message}</p>}
          <p className="microcopy">
            Demo tip: if you control the Supabase project, you can disable email confirmation under Authentication → Sign In / Providers → Email → toggle off &ldquo;Confirm email&rdquo;. That lets new sign-ups log in immediately.
          </p>
        </div>
      </div>
    </section>
  );
}

function LoginGateway({
  applicant,
  authEmail,
  authName,
  authPassword,
  authProfile,
  message,
  onAuthEmail,
  onAuthName,
  onAuthPassword,
  onApply,
  onEmailLogin,
  onEmailSignup,
  onEvents,
  onSignup
}: {
  applicant: ApplicantRecord | null;
  authEmail: string;
  authName: string;
  authPassword: string;
  authProfile: AuthProfile | null;
  message: string;
  onAuthEmail: (value: string) => void;
  onAuthName: (value: string) => void;
  onAuthPassword: (value: string) => void;
  onApply: () => void;
  onEmailLogin: () => void;
  onEmailSignup: () => void;
  onEvents: () => void;
  onSignup: () => void;
}) {
  return (
    <section className="summary-section auth-section">
      <div className="section-heading">
        <p className="eyebrow">Log in</p>
        <h2>{authProfile ? "Welcome back." : "Return to Fondue."}</h2>
        <p>
          {authProfile
            ? "Pick up where you left off — check status, explore past rooms, or continue your application."
            : "Login is for returning Fondue applicants. New here? Use Create an account to apply."}
        </p>
      </div>

      <div className="auth-card-wrap">
        <div className="auth-card">
          {authProfile ? (
            <>
              <div className="profile-pill">
                {authProfile.picture && <img alt="" src={authProfile.picture} />}
                <span>
                  Signed in as <strong>{authProfile.name || authProfile.email}</strong>
                </span>
              </div>
              {applicant ? (
                <>
                  <StatusPill status={userFacingStatus(applicant.status)} />
                  <h3 className="auth-status-title">{applicantStatusTitle(applicant.status)}</h3>
                  <p>{applicantStatusCopy(applicant.status)}</p>
                  <div className="hero-actions login-actions">
                    {applicant.status === "accepted" ? (
                      <button className="primary-button" onClick={onEvents}>
                        Explore Rooms
                      </button>
                    ) : (
                      <button className="primary-button" onClick={onEvents}>
                        View Past Rooms
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <h3 className="auth-status-title">No application yet.</h3>
                  <p>You are signed in. Start a fresh application when you are ready.</p>
                  <div className="hero-actions login-actions">
                    <button className="primary-button" onClick={onApply}>
                      Start Application
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            <EmailPasswordBox
              authEmail={authEmail}
              authName={authName}
              authPassword={authPassword}
              mode="login"
              onAuthEmail={onAuthEmail}
              onAuthName={onAuthName}
              onAuthPassword={onAuthPassword}
              onEmailLogin={onEmailLogin}
              onEmailSignup={onEmailSignup}
              onSwitchMode={onSignup}
            />
          )}
        </div>
      </div>

      {message && <p className="login-message">{message}</p>}
    </section>
  );
}

function SignupGateway({
  authEmail,
  authName,
  authPassword,
  authProfile,
  message,
  onAuthEmail,
  onAuthName,
  onAuthPassword,
  onApply,
  onEmailLogin,
  onEmailSignup,
  onLogin
}: {
  authEmail: string;
  authName: string;
  authPassword: string;
  authProfile: AuthProfile | null;
  message: string;
  onAuthEmail: (value: string) => void;
  onAuthName: (value: string) => void;
  onAuthPassword: (value: string) => void;
  onApply: () => void;
  onEmailLogin: () => void;
  onEmailSignup: () => void;
  onLogin: () => void;
}) {
  return (
    <section className="summary-section auth-section">
      <div className="section-heading">
        <p className="eyebrow">Create account</p>
        <h2>Start a new Fondue application.</h2>
        <p>To apply, you need a Fondue account. Create yours below and we&apos;ll take you straight into the application.</p>
      </div>

      <div className="auth-card-wrap">
        <div className="auth-card">
          {authProfile ? (
            <>
              <div className="profile-pill">
                {authProfile.picture && <img alt="" src={authProfile.picture} />}
                <span>
                  Signed in as <strong>{authProfile.name || authProfile.email}</strong>
                </span>
              </div>
              <div className="hero-actions login-actions">
                <button className="primary-button" onClick={onApply}>
                  Start Application
                </button>
              </div>
            </>
          ) : (
            <EmailPasswordBox
              authEmail={authEmail}
              authName={authName}
              authPassword={authPassword}
              mode="signup"
              onAuthEmail={onAuthEmail}
              onAuthName={onAuthName}
              onAuthPassword={onAuthPassword}
              onEmailLogin={onEmailLogin}
              onEmailSignup={onEmailSignup}
              onSwitchMode={onLogin}
            />
          )}
        </div>
      </div>

      {message && <p className="login-message">{message}</p>}
    </section>
  );
}

function EmailPasswordBox({
  authEmail,
  authName,
  authPassword,
  mode,
  onAuthEmail,
  onAuthName,
  onAuthPassword,
  onEmailLogin,
  onEmailSignup,
  onSwitchMode
}: {
  authEmail: string;
  authName: string;
  authPassword: string;
  mode: "login" | "signup";
  onAuthEmail: (value: string) => void;
  onAuthName: (value: string) => void;
  onAuthPassword: (value: string) => void;
  onEmailLogin: () => void;
  onEmailSignup: () => void;
  onSwitchMode?: () => void;
}) {
  const submit = mode === "signup" ? onEmailSignup : onEmailLogin;
  const canSubmit = authEmail.trim() && authPassword.trim() && (mode === "login" || authName.trim());

  return (
    <form
      className="field-grid auth-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit) submit();
      }}
    >
      {mode === "signup" && <Field label="Name" value={authName} onChange={onAuthName} />}
      <Field label="Email" type="email" value={authEmail} onChange={onAuthEmail} />
      <Field label="Password" type="password" value={authPassword} onChange={onAuthPassword} />
      <div className="hero-actions login-actions">
        <button className="primary-button" type="submit" disabled={!canSubmit}>
          {mode === "signup" ? "Create Account" : "Log In"}
        </button>
      </div>
      <div className="auth-divider"><span>or</span></div>
      <button
        className="auth-button"
        type="button"
        onClick={async () => {
          const supabase = getSupabaseBrowser();
          if (!supabase) {
            window.alert("Google sign-in requires Supabase to be configured.");
            return;
          }
          await supabase.auth.signInWithOAuth({
            provider: "google",
            options: {
              redirectTo: `${window.location.origin}/dashboard`
            }
          });
        }}
      >
        Continue with Google
      </button>
      {onSwitchMode && (
        <button className="auth-switch" type="button" onClick={onSwitchMode}>
          {mode === "signup" ? "Already have an account? Log in" : "New to Fondue? Create an account"}
        </button>
      )}
    </form>
  );
}

type AgentMessage = {
  role: "you" | "fondue";
  text: string;
};

function EventReflectionAgent({
  applicant,
  events,
  profile
}: {
  applicant: ApplicantRecord | null;
  events: FondueEvent[];
  profile: AuthProfile;
}) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      role: "fondue",
      text: "Tell me what stayed with you from the room. I will ask a few quiet questions so Fondue can understand your rhythm better."
    }
  ]);
  const [isWorking, setIsWorking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [lastSaved, setLastSaved] = useState("");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const attachedEvents = events.filter((event) =>
    event.attendees.some((attendee) => attendee.attendeeEmail.toLowerCase() === profile.email.toLowerCase())
  );
  const attendedEvents = attachedEvents.filter((event) => event.status === "past");
  const reflectionEvent = attendedEvents[0];

  if (applicant?.status !== "accepted" || !attendedEvents.length) return null;

  async function askGuide(message: string) {
    const text = message.trim();
    if (!text) return;

    setInput("");
    setIsWorking(true);
    setMessages((current) => [...current, { role: "you", text }]);

    try {
      const response = await fetch("/api/returning-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          context: {
            email: profile.email,
            name: profile.name,
            applicationStatus: applicant?.status ?? "not_applied",
            applicationSummary: applicant?.ai.summary ?? "",
            attendedEvents: attendedEvents.map((event) => `${event.title} in ${event.city} on ${formatDate(event.startsAt)}`),
            profileSignals: {
              emotionalAvailability: applicant?.ai.emotional_availability,
              relationshipReadiness: applicant?.ai.relationship_readiness,
              socialEnergy: applicant?.ai.social_energy,
              values: applicant?.ai.values
            }
          }
        })
      });
      const data = (await response.json()) as { reply?: string; error?: string };
      const reply = data.reply || data.error || "I could not answer that yet.";
      setMessages((current) => [...current, { role: "fondue", text: reply }]);
      saveReflection(text, reply);
      if (voiceEnabled) speak(reply);
    } catch {
      setMessages((current) => [...current, { role: "fondue", text: "I could not reach the guide right now." }]);
    } finally {
      setIsWorking(false);
    }
  }

  async function saveReflection(message: string, reply: string) {
    if (!reflectionEvent) return;

    try {
      const response = await fetch("/api/reflections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: applicant?.id,
          eventId: reflectionEvent.id,
          message,
          reply
        })
      });
      const data = (await response.json()) as { persisted?: boolean };
      if (response.ok && data.persisted) setLastSaved("Saved to your Fondue profile.");
    } catch {
      setLastSaved("");
    }
  }

  async function speak(text: string) {
    try {
      const response = await fetch("/api/agent/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text })
      });
      const data = (await response.json()) as { audioDataUrl?: string };
      if (data.audioDataUrl) {
        await new Audio(data.audioDataUrl).play();
      }
    } catch {
      window.speechSynthesis?.speak(new SpeechSynthesisUtterance(text));
    }
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMessages((current) => [...current, { role: "fondue", text: "Voice recording is not available in this browser." }]);
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream);
    streamRef.current = stream;
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      const audioDataUrl = await blobToDataUrl(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
      setIsWorking(true);
      try {
        const response = await fetch("/api/agent/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audioDataUrl })
        });
        const data = (await response.json()) as { transcript?: string; error?: string };
        if (data.transcript) askGuide(data.transcript);
        else setMessages((current) => [...current, { role: "fondue", text: data.error || "I could not hear that clearly." }]);
      } finally {
        setIsWorking(false);
      }
    };
    recorder.start();
    setIsRecording(true);
  }

  function stopRecording() {
    recorderRef.current?.stop();
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    setIsRecording(false);
  }

  return (
    <div className="returning-agent-panel">
      <div>
        <p className="eyebrow">Room reflection</p>
        <h3>Refine how Fondue understands you.</h3>
        <p>After you attend a room, use voice or text to reflect on pace, energy, conversation, and what should feel different next time.</p>
      </div>
      <div className="agent-thread">
        {messages.map((message, index) => (
          <p className={message.role === "you" ? "agent-message user" : "agent-message"} key={`${message.role}-${index}`}>
            <strong>{message.role === "you" ? "You" : "Fondue"}</strong>
            {message.text}
          </p>
        ))}
      </div>
      <div className="agent-controls">
        <input
          aria-label="Ask Fondue"
          placeholder="What did the room feel like?"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") askGuide(input);
          }}
        />
        <button className="primary-button" disabled={isWorking || !input.trim()} onClick={() => askGuide(input)}>
          Ask
        </button>
        <button className="secondary-button" disabled={isWorking} onClick={isRecording ? stopRecording : startRecording}>
          {isRecording ? "Stop" : "Voice"}
        </button>
      </div>
      <label className="checkbox-row compact">
        <input checked={voiceEnabled} onChange={(event) => setVoiceEnabled(event.target.checked)} type="checkbox" />
        <span>Speak replies</span>
      </label>
      {lastSaved && <p className="microcopy">{lastSaved}</p>}
    </div>
  );
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function LoginRequiredApply({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  return (
    <section className="summary-section">
      <div className="section-heading">
        <p className="eyebrow">Apply</p>
        <h2>Login before you apply.</h2>
        <p>Create an account or login first. Then Fondue can keep your application, profile connections, and event history tied to one person.</p>
      </div>
      <div className="application-grid">
        <div className="result-panel">
          <div className="hero-actions">
            <button className="primary-button" onClick={onSignup}>
              Create Account
            </button>
            <button className="secondary-button" onClick={onLogin}>
              Login
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function VerificationConnections({ connections }: { connections: VerificationConnection[] }) {
  const connected = new Set(connections.map((connection) => connection.provider));

  return (
    <div className="verification-connectors">
      <a className={connected.has("linkedin") ? "connector-card connected" : "connector-card"} href="/api/auth/linkedin/start">
        <strong>LinkedIn</strong>
        <span>{connected.has("linkedin") ? "Connected" : "Connect LinkedIn"}</span>
      </a>
      <a className={connected.has("instagram") ? "connector-card connected" : "connector-card"} href="/api/auth/instagram/start">
        <strong>Instagram</strong>
        <span>{connected.has("instagram") ? "Connected" : "Connect Instagram"}</span>
      </a>
      <p>Not mandatory. Connected profiles are stronger than pasted links.</p>
    </div>
  );
}

function AdminLoginGateway({
  authEmail,
  authName,
  authPassword,
  authProfile,
  message,
  onAuthEmail,
  onAuthName,
  onAuthPassword,
  onAdminLogin,
  onEmailLogin,
  onEmailSignup
}: {
  authEmail: string;
  authName: string;
  authPassword: string;
  authProfile: AuthProfile | null;
  message: string;
  onAuthEmail: (value: string) => void;
  onAuthName: (value: string) => void;
  onAuthPassword: (value: string) => void;
  onAdminLogin: () => void;
  onEmailLogin: () => void;
  onEmailSignup: () => void;
}) {
  return (
    <section className="summary-section">
      <div className="section-heading">
        <p className="eyebrow">Admin</p>
        <h2>Operations login.</h2>
        <p>Login with an approved Fondue admin email. Admin review is separate from applicant sign up.</p>
      </div>
      <div className="application-grid">
        <div className="result-panel">
          {authProfile ? (
            <div className="profile-pill">
              {authProfile.picture && <img alt="" src={authProfile.picture} />}
              <span>
                Signed in with {providerLabel(authProfile.provider)}: <strong>{authProfile.email}</strong>
              </span>
            </div>
          ) : (
            <EmailPasswordBox
              authEmail={authEmail}
              authName={authName}
              authPassword={authPassword}
              mode="login"
              onAuthEmail={onAuthEmail}
              onAuthName={onAuthName}
              onAuthPassword={onAuthPassword}
              onEmailLogin={onEmailLogin}
              onEmailSignup={onEmailSignup}
            />
          )}
          <div className="hero-actions login-actions">
            <button className="primary-button" disabled={!authProfile} onClick={onAdminLogin}>
              Open Queue
            </button>
          </div>
        </div>
      </div>
      {message && <p className="login-message">{message}</p>}
    </section>
  );
}

function validateApplicationStep(step: number, form: ApplicantForm, derivedAge: number | null): string {
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());

  switch (step) {
    case 0:
      if (!form.name.trim()) return "Add your full name to continue.";
      if (!isValidPersonName(form.name)) return "Name can only contain letters, spaces, hyphens, or apostrophes.";
      if (!form.email.trim()) return "Add your email to continue.";
      if (!emailValid) return "That email doesn't look right.";
      if (!form.birthday) return "Add your date of birth.";
      if (derivedAge === null) return "We couldn't read that date of birth.";
      if (derivedAge < 18) return "Fondue is 18+. We can't move this application forward.";
      if (!form.identity) return "Pick how you identify.";
      if (!form.orientation) return "Pick your orientation.";
      if (!form.cityState) return "Pick your city.";
      return "";
    case 1:
      if (!form.workWonder.trim()) return "Tell us a little about what moves you in work or outside it.";
      if (form.workWonder.trim().length < 20) return "Add a bit more — one or two sentences is plenty.";
      if (form.scenes.length === 0) return "Pick at least one scene that feels like yours.";
      return "";
    case 2:
      if (!form.relationshipStatus) return "Pick your relationship status.";
      if (!form.datingExperience.trim()) return "Tell us how dating has felt — a couple of honest sentences.";
      if (form.datingExperience.trim().length < 20) return "A little more, please — one or two real sentences.";
      return "";
    case 3:
      if (!form.lookingFor) return "Pick what you're looking for through Fondue.";
      if (!form.partnerValues.trim()) return "Name a few values you'd want in someone close to you.";
      if (form.partnerValues.trim().length < 10) return "Add a couple more words — even three is fine.";
      return "";
    case 4:
      if (!form.friendDescriptors.trim()) return "Tell us how your friends would describe you.";
      if (form.friendDescriptors.trim().length < 10) return "Add a couple more words.";
      if (!form.irlSocialActivity) return "Pick how socially active you usually are.";
      if (!form.conflictStyle) return "Pick how you usually handle disagreement.";
      return "";
    case 5:
      if (!form.profilePhotoDataUrl && !form.authPicture) return "Upload a profile photo (or connect Google to use that one).";
      if (!form.photoDataUrl) return "Take a live camera photo so admin can run a quick consistency check.";
      return "";
    case 6:
      if (!form.consent) return "Tick the consent box to submit your application.";
      return "";
    default:
      return "";
  }
}

const questionSteps = [
  {
    title: "First, who are you?",
    prompt: "These basics help us place the application with the right person."
  },
  {
    title: "What moves you?",
    prompt: "Fondue looks for a real person behind the resume, routine, and interests."
  },
  {
    title: "How has dating felt?",
    prompt: "The strongest answers describe real patterns, not generic app fatigue."
  },
  {
    title: "What are you looking for?",
    prompt: "This is the heart of the application. Be clear about what feels right now."
  },
  {
    title: "How do people experience you?",
    prompt: "Values, friend descriptors, and IRL rhythm help infer readiness and social energy."
  },
  {
    title: "Verify the profile",
    prompt: "Connect your profiles if you want a stronger check. If you cannot, typed links still help."
  },
  {
    title: "Consent and submit",
    prompt: "Submit when the application feels honest and complete."
  }
];

function ApplicationAssistant({
  authProfile,
  verificationConnections,
  form,
  isSubmitting,
  onBack,
  onNext,
  onSubmit,
  onToggleScene,
  onUpdate,
  submitError,
  step
}: {
  authProfile: AuthProfile | null;
  verificationConnections: VerificationConnection[];
  form: ApplicantForm;
  isSubmitting: boolean;
  submitError: string;
  step: number;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
  onToggleScene: (scene: string) => void;
  onUpdate: (patch: Partial<ApplicantForm>) => void;
}) {
  const isLastStep = step === questionSteps.length - 1;
  const derivedAge = computeAgeFromBirthday(form.birthday);
  const stepError = validateApplicationStep(step, form, derivedAge);
  const stepValid = stepError === "";
  const canSubmit =
    form.consent &&
    isValidPersonName(form.name) &&
    form.email.trim() &&
    derivedAge !== null &&
    derivedAge >= 18 &&
    form.datingExperience.trim() &&
    form.lookingFor.trim() &&
    form.partnerValues.trim() &&
    form.profilePhotoDataUrl &&
    form.photoDataUrl;

  return (
    <section className="flow-section">
      <div className="section-heading">
        <p className="eyebrow">Apply to Fondue</p>
        <h2>{questionSteps[step].title}</h2>
        <p>{questionSteps[step].prompt}</p>
      </div>

      <div className="application-grid">
        <div className="form-panel">
          <Progress step={step} total={questionSteps.length} />
          {authProfile && (
            <p className="question-note">
              Signed in with {providerLabel(authProfile.provider)} as {authProfile.email}. Connected verification profiles:{" "}
              {verificationConnections.length ? verificationConnections.map((connection) => connection.provider).join(", ") : "none"}.
            </p>
          )}
          {step === 0 && <IdentityStep form={form} onUpdate={onUpdate} />}
          {step === 1 && <ContextStep form={form} onToggleScene={onToggleScene} onUpdate={onUpdate} />}
          {step === 2 && <DatingStep form={form} onUpdate={onUpdate} />}
          {step === 3 && <IntentStep form={form} onUpdate={onUpdate} />}
          {step === 4 && <ValuesStep form={form} onUpdate={onUpdate} />}
          {step === 5 && <VerificationStep form={form} verificationConnections={verificationConnections} onUpdate={onUpdate} />}
          {step === 6 && <ConsentStep form={form} onUpdate={onUpdate} />}

          <div className="form-actions">
            <button className="secondary-button" onClick={onBack} disabled={step === 0 || isSubmitting}>
              Back
            </button>
            {!isLastStep && (
              <button className="primary-button" onClick={onNext} disabled={isSubmitting || !stepValid}>
                Continue
              </button>
            )}
            {isLastStep && (
              <button className="primary-button" onClick={onSubmit} disabled={!canSubmit || isSubmitting}>
                {isSubmitting ? "Submitting..." : "Submit Application"}
              </button>
            )}
          </div>
          {stepError && <p className="form-error">{stepError}</p>}
          {submitError && <p className="form-error">{submitError}</p>}
        </div>
      </div>
    </section>
  );
}

function IdentityStep({ form, onUpdate }: StepProps) {
  const nameInvalid = form.name.trim().length > 0 && !isValidPersonName(form.name);
  const derivedAge = computeAgeFromBirthday(form.birthday);
  const ageTooYoung = derivedAge !== null && derivedAge < 18;
  const maxBirthday = maxBirthdayForAge(18);
  const minBirthday = minBirthdayForAge(99);

  function setBirthday(birthday: string) {
    const age = computeAgeFromBirthday(birthday);
    onUpdate({ birthday, age: age !== null ? String(age) : "" });
  }

  function setName(value: string) {
    onUpdate({ name: value });
  }

  return (
    <div className="field-grid two-column">
      <label>
        <span>Full name</span>
        <input
          type="text"
          value={form.name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={nameInvalid}
        />
        {nameInvalid && (
          <small className="field-error">Use letters, spaces, hyphens, or apostrophes only.</small>
        )}
      </label>
      <Field label="Email" type="email" value={form.email} onChange={(email) => onUpdate({ email })} />
      <label>
        <span>Date of birth</span>
        <input
          type="date"
          value={form.birthday}
          min={minBirthday}
          max={maxBirthday}
          onChange={(event) => setBirthday(event.target.value)}
          aria-invalid={ageTooYoung}
        />
        {form.birthday && derivedAge !== null && !ageTooYoung && (
          <small className="field-hint">You are {derivedAge}.</small>
        )}
        {ageTooYoung && (
          <small className="field-error">Fondue is 18+. You won&apos;t be able to submit this application.</small>
        )}
      </label>
      <SelectField label="How do you identify?" options={identityOptions} value={form.identity} onChange={(identity) => onUpdate({ identity })} />
      <SelectField label="Orientation" options={orientationOptions} value={form.orientation} onChange={(orientation) => onUpdate({ orientation })} />
      <SelectField label="City" options={cityOptions} value={form.cityState} onChange={(cityState) => onUpdate({ cityState })} />
    </div>
  );
}

function ContextStep({
  form,
  onToggleScene,
  onUpdate
}: StepProps & {
  onToggleScene: (scene: string) => void;
}) {
  return (
    <div className="field-grid">
      <Textarea
        label="What moves you in work, wonder, or outside work?"
        value={form.workWonder}
        onChange={(workWonder) => onUpdate({ workWonder })}
      />
      <div>
        <span className="field-label">Which circles, spaces, or scenes do you find yourself in?</span>
        <div className="choice-grid" aria-label="Scene choices">
          {sceneOptions.map((scene) => (
            <button
              className={form.scenes.includes(scene) ? "choice-chip selected" : "choice-chip"}
              key={scene}
              onClick={() => onToggleScene(scene)}
              type="button"
            >
              {scene}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function DatingStep({ form, onUpdate }: StepProps) {
  return (
    <div className="field-grid">
      <SelectField
        label="What is your relationship status?"
        options={relationshipStatusOptions}
        value={form.relationshipStatus}
        onChange={(relationshipStatus) => onUpdate({ relationshipStatus })}
      />
      <Textarea
        label="How has dating felt so far, on apps or in real life?"
        value={form.datingExperience}
        onChange={(datingExperience) => onUpdate({ datingExperience })}
      />
    </div>
  );
}

function IntentStep({ form, onUpdate }: StepProps) {
  return (
    <div className="field-grid">
      <SelectField
        label="What are you looking for through Fondue?"
        options={lookingForOptions}
        value={form.lookingFor}
        onChange={(lookingFor) => onUpdate({ lookingFor })}
      />
      <Textarea
        label="What values matter most in someone you would want to grow close to?"
        value={form.partnerValues}
        onChange={(partnerValues) => onUpdate({ partnerValues })}
      />
    </div>
  );
}

function ValuesStep({ form, onUpdate }: StepProps) {
  return (
    <div className="field-grid">
      <Textarea
        label="What would your friends say you are like?"
        value={form.friendDescriptors}
        onChange={(friendDescriptors) => onUpdate({ friendDescriptors })}
      />
      <SelectField
        label="How socially active are you IRL?"
        options={socialActivityOptions}
        value={form.irlSocialActivity}
        onChange={(irlSocialActivity) => onUpdate({ irlSocialActivity })}
      />
      <SelectField
        label="How do you usually handle disagreement?"
        options={conflictStyleOptions}
        value={form.conflictStyle}
        onChange={(conflictStyle) => onUpdate({ conflictStyle })}
      />
    </div>
  );
}

function VerificationStep({
  form,
  onUpdate,
  verificationConnections
}: StepProps & {
  verificationConnections: VerificationConnection[];
}) {
  const [photoError, setPhotoError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  async function startCamera() {
    setPhotoError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhotoError("Camera capture is not available in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 960 } },
        audio: false
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      setPhotoError("Camera permission was denied or no camera was found.");
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraActive(false);
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || video.readyState < 2) {
      setPhotoError("Camera is not ready yet.");
      return;
    }

    const canvas = document.createElement("canvas");
    const size = Math.min(video.videoWidth || 720, video.videoHeight || 720);
    canvas.width = 720;
    canvas.height = 720;
    const context = canvas.getContext("2d");
    if (!context) {
      setPhotoError("Could not capture from the camera.");
      return;
    }

    const sx = ((video.videoWidth || size) - size) / 2;
    const sy = ((video.videoHeight || size) - size) / 2;
    context.drawImage(video, sx, sy, size, size, 0, 0, 720, 720);
    onUpdate({ photoDataUrl: canvas.toDataURL("image/jpeg", 0.82), photoFileName: "Camera capture" });
    stopCamera();
  }

  function uploadProfilePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPhotoError("Choose an image file for the profile photo.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const size = Math.min(image.naturalWidth, image.naturalHeight);
      canvas.width = 900;
      canvas.height = 900;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(objectUrl);
        setPhotoError("Could not process that image.");
        return;
      }

      const sx = (image.naturalWidth - size) / 2;
      const sy = (image.naturalHeight - size) / 2;
      context.drawImage(image, sx, sy, size, size, 0, 0, 900, 900);
      onUpdate({ profilePhotoDataUrl: canvas.toDataURL("image/jpeg", 0.82), profilePhotoFileName: file.name });
      URL.revokeObjectURL(objectUrl);
      setPhotoError("");
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setPhotoError("Could not read that image.");
    };
    image.src = objectUrl;
  }

  return (
    <div className="field-grid">
      <div className="connect-panel">
        <span className="field-label">Connect profiles</span>
        <VerificationConnections connections={verificationConnections} />
      </div>
      <div className="upload-panel">
        <label>
          <span>Upload a profile picture</span>
          <input accept="image/*" onChange={uploadProfilePhoto} type="file" />
        </label>
        <p className="microcopy">This is the picture Fondue can use as your profile image if you are accepted.</p>
      </div>
      {(form.profilePhotoDataUrl || form.authPicture) && (
        <div className="photo-preview">
          <img alt="" src={form.profilePhotoDataUrl || form.authPicture} />
          <span>{form.profilePhotoFileName || "Connected profile photo"}</span>
        </div>
      )}
      <div className="camera-panel">
        <span className="field-label">Take a live applicant photo</span>
        <video
          autoPlay
          muted
          playsInline
          ref={videoRef}
          className={cameraActive ? "camera-feed active" : "camera-feed"}
        />
        <div className="hero-actions">
          {!cameraActive && (
            <button className="secondary-button" onClick={startCamera} type="button">
              Open Camera
            </button>
          )}
          {cameraActive && (
            <>
              <button className="primary-button" onClick={capturePhoto} type="button">
                Take Photo
              </button>
              <button className="secondary-button" onClick={stopCamera} type="button">
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
      {form.photoDataUrl && (
        <div className="photo-preview">
          <img alt="" src={form.photoDataUrl} />
          <span>{form.photoFileName || "Photo attached"}</span>
        </div>
      )}
      {photoError && <p className="form-error">{photoError}</p>}
      <Field label="Instagram handle or URL, if you did not connect" value={form.instagram} onChange={(instagram) => onUpdate({ instagram })} />
      <Field label="LinkedIn profile URL, if you did not connect" value={form.linkedin} onChange={(linkedin) => onUpdate({ linkedin })} />
      <Field label="Who nudged you toward Fondue? (their name)" value={form.referredBy} onChange={(referredBy) => onUpdate({ referredBy })} />
      <label>
        <span>Referral code (optional)</span>
        <input
          type="text"
          value={form.referralCode}
          onChange={(event) => onUpdate({ referralCode: event.target.value.trim().toUpperCase() })}
          placeholder="e.g. FONDUE-ABC123"
        />
        <small className="field-hint">
          If a current Fondue member shared a referral code with you, paste it here — applications referred by the
          community are read more warmly.
        </small>
      </label>
    </div>
  );
}

function ConsentStep({ form, onUpdate }: StepProps) {
  return (
    <div className="consent-panel">
      <label className="checkbox-row">
        <input
          checked={form.consent}
          onChange={(event) => onUpdate({ consent: event.target.checked })}
          type="checkbox"
        />
        <span>I consent to Fondue reviewing my application, photo, and profile details for internal decision-making.</span>
      </label>
      <p>
        Review starts only after submission. Applicants see status only; detailed notes stay internal.
      </p>
    </div>
  );
}

type StepProps = {
  form: ApplicantForm;
  onUpdate: (patch: Partial<ApplicantForm>) => void;
};

function ApplicantSummary({
  applicant,
  events,
  onEvents,
  profile
}: {
  applicant: ApplicantRecord;
  events: FondueEvent[];
  onEvents: () => void;
  profile: AuthProfile | null;
}) {
  return (
    <section className="summary-section">
      <div className="section-heading">
        <p className="eyebrow">Application received</p>
        <h2>{applicant.form.name}, you&apos;re in the Fondue queue.</h2>
        <p>Your application has been submitted. Fondue will review it and update your status.</p>
      </div>
      <div className="summary-grid">
        <div className="result-panel">
          <StatusPill status={userFacingStatus(applicant.status)} />
          <h3>{applicantStatusTitle(applicant.status)}</h3>
          <p>{applicantStatusCopy(applicant.status)}</p>
          <div className="applicant-receipt">
            <span>Email</span>
            <strong>{applicant.form.email}</strong>
            <span>Location</span>
            <strong>{applicant.form.cityState || "Not provided"}</strong>
            <span>Submitted</span>
            <strong>{formatDate(applicant.submittedAt)}</strong>
          </div>
        </div>
        <div className="result-panel muted">
          <p className="eyebrow">Next</p>
          <h3>What happens now</h3>
          <p>
            Fondue uses your answers and account signals to support internal review. Detailed notes stay with the team.
          </p>
          {applicant.status === "accepted" && (
            <div className="hero-actions">
              <button className="primary-button" onClick={onEvents}>
                Explore Events
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function AlreadyAppliedGate({ applicant, onEvents }: { applicant: ApplicantRecord; onEvents: () => void }) {
  return (
    <section className="summary-section">
      <div className="section-heading">
        <p className="eyebrow">Application already submitted</p>
        <h2>You do not need to apply again.</h2>
        <p>Fondue has your application. From here, you can track the status and explore only when accepted.</p>
      </div>
      <div className="summary-grid">
        <div className="result-panel">
          <StatusPill status={userFacingStatus(applicant.status)} />
          <h3>{applicantStatusTitle(applicant.status)}</h3>
          <p>{applicantStatusCopy(applicant.status)}</p>
        </div>
        <div className="result-panel muted">
          <p className="eyebrow">Next</p>
          <h3>{applicant.status === "accepted" ? "Events are open." : "Wait for review."}</h3>
          <p>
            {applicant.status === "accepted"
              ? "You can now explore Fondue rooms and see events attached to your account."
              : "The application form stays closed after submission so duplicate applications do not enter the queue."}
          </p>
          {applicant.status === "accepted" && (
            <div className="hero-actions">
              <button className="primary-button" onClick={onEvents}>
                Explore Events
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function PastEvents({
  applicant,
  events,
  onLogin,
  onOpenEvent,
  profile
}: {
  applicant: ApplicantRecord | null;
  events: FondueEvent[];
  onLogin: () => void;
  onOpenEvent: (eventId: string) => void;
  profile: AuthProfile | null;
}) {
  const pageSize = 12;
  const [page, setPage] = useState(1);
  const [cityFilter, setCityFilter] = useState("All");
  const normalizedEmail = profile?.email.trim().toLowerCase() || applicant?.form.email.trim().toLowerCase() || "";
  const canExplore = applicant?.status === "accepted";
  const yourEvents = normalizedEmail
    ? events.filter((event) => event.attendees.some((attendee) => attendee.attendeeEmail.toLowerCase() === normalizedEmail))
    : [];
  const allPastEvents = events
    .filter((event) => event.status === "past")
    .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
  const cities = ["All", ...Array.from(new Set(allPastEvents.map((event) => event.city).filter(Boolean)))];
  const pastEvents = cityFilter === "All" ? allPastEvents : allPastEvents.filter((event) => event.city === cityFilter);
  const totalPages = Math.max(1, Math.ceil(pastEvents.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleEvents = pastEvents.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <section className="summary-section events-section">
      <div className="section-heading">
        <p className="eyebrow">{canExplore ? "Explore" : "Past rooms"}</p>
        <h2>{canExplore ? "Find the rooms that feel like you." : "Rooms that already happened."}</h2>
        <p>
          {canExplore
            ? "Your rooms sit beside the wider Fondue archive, so you can see what kind of atmosphere you may be invited into next."
            : "Past rooms are public because they show what Fondue is building. Personalized rooms open after acceptance."}
        </p>
      </div>

      <div className="events-grid">
        <div className="result-panel">
          <p className="eyebrow">{canExplore ? "Your rooms" : "How access works"}</p>
          {canExplore ? (
            yourEvents.length ? (
              <div className="event-list compact">
                {yourEvents.map((event) => (
                  <EventCard event={event} key={event.id} viewerEmail={normalizedEmail} onOpen={() => onOpenEvent(event.id)} />
                ))}
              </div>
            ) : (
              <>
                <h3>No rooms attached yet.</h3>
                <p>Once Fondue adds your application to an event, it will show here.</p>
              </>
            )
          ) : applicant ? (
            <>
              <StatusPill status={applicant.status} />
              <h3>Explore the archive while you wait.</h3>
              <p>Invites and room reflection open after acceptance.</p>
            </>
          ) : profile ? (
            <>
              <h3>You can look around first.</h3>
              <p>Apply when you are ready for Fondue to understand your intent and place you with care.</p>
            </>
          ) : (
            <>
              <h3>Past rooms are open to view.</h3>
              <p>Login or apply when you want Fondue to consider you for future rooms.</p>
              <div className="hero-actions">
                <button className="primary-button" onClick={onLogin}>
                  Login
                </button>
              </div>
            </>
          )}
          {canExplore && profile && <EventReflectionAgent applicant={applicant} events={yourEvents} profile={profile} />}
        </div>

        <div>
          <div className="event-toolbar">
            <span>{allPastEvents.length} past rooms</span>
            <select value={cityFilter} onChange={(event) => { setCityFilter(event.target.value); setPage(1); }}>
              {cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>
          <div className="event-list">
            {visibleEvents.map((event) => (
              <EventCard event={event} key={event.id} viewerEmail={normalizedEmail} onOpen={() => onOpenEvent(event.id)} />
            ))}
          </div>
          <div className="pagination-row">
            <span>
              Page {safePage} of {totalPages} · {pastEvents.length} past rooms
            </span>
            <div>
              <button className="secondary-button" disabled={safePage === 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                Previous
              </button>
              <button className="secondary-button" disabled={safePage === totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function EventCard({
  event,
  onOpen,
  viewerEmail
}: {
  event: FondueEvent;
  onOpen?: () => void;
  viewerEmail: string;
}) {
  const attendee = event.attendees.find((item) => item.attendeeEmail.toLowerCase() === viewerEmail);

  return (
    <article className={`event-card tone-${event.coverTone}`}>
      <div>
        <span>{formatDate(event.startsAt)}</span>
        <h3>{event.title}</h3>
        <p>{event.summary}</p>
      </div>
      <div className="event-meta">
        <strong>{event.city}</strong>
        <span>{event.venue}</span>
        <span>{event.theme}</span>
        <span>{event.attendeeCount || event.attendees.length || "A few"} people attended</span>
        {onOpen && (
          <button className="secondary-button event-card-cta" onClick={onOpen} type="button">
            Open Room
          </button>
        )}
      </div>
      {attendee && <span className="status-pill accept">Added to your account</span>}
      <div className="attendee-strip" aria-label="People from this room">
        {event.attendees.slice(0, 8).map((person) => (
          <span key={person.id} title={person.attendeeName}>
            {person.attendeePhotoUrl ? <img alt="" src={person.attendeePhotoUrl} /> : initials(person.attendeeName)}
          </span>
        ))}
      </div>
    </article>
  );
}

function DashboardNeedsMoreInfo({
  applicant,
  greetingName,
  onApply
}: {
  applicant: ApplicantRecord;
  greetingName: string;
  onApply: () => void;
}) {
  const reviewerNotes = applicant.ai.reviewer_notes ?? [];

  return (
    <section className="summary-section dashboard-section">
      <div className="section-heading">
        <p className="eyebrow">Hi {greetingName}</p>
        <h2>{applicantStatusTitle(applicant.status)}</h2>
        <p>{applicantStatusCopy(applicant.status)}</p>
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-card dashboard-card-wide">
          <p className="eyebrow">Update your application</p>
          <h3>Take another pass at a few answers.</h3>
          <p className="card-explainer">
            We can&apos;t move forward yet because parts of the application read a little thin. Take five minutes to
            update what feels right, and we&apos;ll put you back in the queue.
          </p>
          {reviewerNotes.length > 0 && (
            <div className="needs-info-notes">
              <strong>What to look at:</strong>
              <ul>
                {reviewerNotes.slice(0, 4).map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="hero-actions login-actions">
            <button className="primary-button" onClick={onApply} type="button">
              Update Application
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function DashboardQuietHold({
  applicant,
  greetingName,
  onExplore,
  onProfile
}: {
  applicant: ApplicantRecord;
  greetingName: string;
  onExplore: () => void;
  onProfile: () => void;
}) {
  return (
    <section className="summary-section dashboard-section">
      <div className="section-heading">
        <p className="eyebrow">Hi {greetingName}</p>
        <h2>{applicantStatusTitle(applicant.status)}</h2>
        <p>{applicantStatusCopy(applicant.status)}</p>
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-card dashboard-card-wide">
          <p className="eyebrow">Application</p>
          <StatusPill status={userFacingStatus(applicant.status)} />
          <h3>While you wait.</h3>
          <p className="card-explainer">
            Fondue rooms open in waves, and the team revisits the queue every cycle. There is nothing to do right now —
            you&apos;ll hear from us if a room opens that feels like yours.
          </p>
          <div className="hero-actions login-actions">
            <button className="secondary-button" onClick={onExplore} type="button">
              Browse past rooms
            </button>
            <button className="secondary-button" onClick={onProfile} type="button">
              Open Profile
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Dashboard({
  applicant,
  events,
  invitations,
  notifications,
  onApply,
  onExplore,
  onLogin,
  onMarkRead,
  onOpenEvent,
  onProfile,
  onRespondInvite,
  profile
}: {
  applicant: ApplicantRecord | null;
  events: FondueEvent[];
  invitations: Invitation[];
  notifications: AppNotification[];
  onApply: () => void;
  onExplore: () => void;
  onLogin: () => void;
  onMarkRead: (email: string) => void;
  onOpenEvent: (eventId: string) => void;
  onProfile: () => void;
  onRespondInvite: (invitationId: string, response: "accepted" | "declined") => void;
  profile: AuthProfile | null;
}) {
  if (!profile) {
    return (
      <section className="summary-section">
        <div className="section-heading">
          <p className="eyebrow">Dashboard</p>
          <h2>Log in to see your rooms.</h2>
          <p>Your dashboard shows your application, invites, attended rooms, and quiet connection follow-ups — all behind your login.</p>
          <div className="hero-actions login-actions">
            <button className="primary-button" onClick={onLogin}>
              Log in
            </button>
            <button className="secondary-button" onClick={onApply}>
              Apply
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Signed in but never applied — show a single focused "complete your application" panel,
  // not the full event dashboard with empty cards.
  if (!applicant) {
    const greetingName = profile.name?.split(" ")[0] || profile.email.split("@")[0] || "there";
    return (
      <section className="summary-section dashboard-section">
        <div className="section-heading">
          <p className="eyebrow">Welcome, {greetingName}</p>
          <h2>Your account is ready. Now complete your application.</h2>
          <p>
            Fondue rooms open only after the application is read by the team. There is nothing else to do here
            until that is in.
          </p>
        </div>
        <div className="dashboard-grid">
          <div className="dashboard-card dashboard-card-wide">
            <p className="eyebrow">Application</p>
            <h3>Take the short application.</h3>
            <p className="card-explainer">
              About five minutes. Honest answers beat polished ones. We&apos;ll come back with a status as soon as
              the team has read it.
            </p>
            <div className="hero-actions login-actions">
              <button className="primary-button" onClick={onApply} type="button">
                Start Application
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const normalizedEmail = profile.email.trim().toLowerCase();
  const myEvents = events.filter((event) =>
    event.attendees.some((attendee) => attendee.attendeeEmail.toLowerCase() === normalizedEmail)
  );
  const attended = myEvents.filter((event) => event.status === "past");
  const myInvitations = invitations.filter(
    (invite) =>
      invite.attendeeEmail.toLowerCase() === normalizedEmail &&
      (invite.status === "sent" || invite.status === "opened")
  );
  const upcomingEvents = events.filter(
    (event) => event.status === "upcoming" && myInvitations.some((invite) => invite.eventId === event.id)
  );
  const myNotifications = notifications.filter((note) => note.email === normalizedEmail);
  const unreadCount = myNotifications.filter((note) => !note.read).length;
  const greetingName = profile.name?.split(" ")[0] || profile.email.split("@")[0] || "there";

  useEffect(() => {
    if (unreadCount > 0) {
      const timer = setTimeout(() => onMarkRead(profile.email), 4000);
      return () => clearTimeout(timer);
    }
  }, [unreadCount, profile.email, onMarkRead]);

  // Branch by status. Non-accepted users see a focused status panel, not the full room dashboard.
  if (applicant && applicant.status === "needs_more_info") {
    return (
      <DashboardNeedsMoreInfo
        applicant={applicant}
        greetingName={greetingName}
        onApply={onApply}
      />
    );
  }

  if (applicant && (applicant.status === "applied" || applicant.status === "waitlisted" || applicant.status === "rejected")) {
    return (
      <DashboardQuietHold
        applicant={applicant}
        greetingName={greetingName}
        onExplore={onExplore}
        onProfile={onProfile}
      />
    );
  }

  return (
    <section className="summary-section dashboard-section">
      <div className="section-heading">
        <p className="eyebrow">Welcome back</p>
        <h2>Hi {greetingName}.</h2>
        <p>What you&apos;re seeking, is seeking you. Here is the room map since we last spoke.</p>
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-card">
          <p className="eyebrow">Application</p>
          {applicant ? (
            <>
              <StatusPill status={userFacingStatus(applicant.status)} />
              <h3>{applicantStatusTitle(applicant.status)}</h3>
              <p>{applicantStatusCopy(applicant.status)}</p>
              <div className="hero-actions login-actions">
                <button className="secondary-button" onClick={onProfile}>
                  Open Profile
                </button>
              </div>
            </>
          ) : (
            <>
              <h3>You haven&apos;t applied yet.</h3>
              <p>The application is short. Start when the moment feels honest.</p>
              <div className="hero-actions login-actions">
                <button className="primary-button" onClick={onApply}>
                  Start Application
                </button>
              </div>
            </>
          )}
        </div>

        <div className="dashboard-card">
          <p className="eyebrow">Upcoming invites</p>
          <p className="card-explainer">
            Fondue rooms are invite-only. When the team picks a room that fits you, the invite lands here. Accept and you&apos;re on the list.
          </p>
          {myInvitations.length ? (
            <div className="dashboard-event-list">
              {myInvitations.map((invite) => {
                const event = events.find((item) => item.id === invite.eventId);
                if (!event) return null;
                return (
                  <DashboardInviteRow
                    event={event}
                    invitation={invite}
                    key={invite.id}
                    onOpen={() => onOpenEvent(event.id)}
                    onRespond={(response) => onRespondInvite(invite.id, response)}
                  />
                );
              })}
            </div>
          ) : upcomingEvents.length ? (
            <div className="dashboard-event-list">
              {upcomingEvents.map((event) => (
                <DashboardEventRow event={event} key={event.id} onOpen={() => onOpenEvent(event.id)} />
              ))}
            </div>
          ) : (
            <p className="microcopy">No invites in the room yet. When a room fits, Fondue invites you in.</p>
          )}
        </div>

        <div className="dashboard-card">
          <p className="eyebrow">Events attended</p>
          <p className="card-explainer">
            Every Fondue room you&apos;ve been part of. Rooms are small, hosted, and designed before the invite — not browsed.
          </p>
          {attended.length ? (
            <div className="dashboard-event-list">
              {attended.slice(0, 5).map((event) => (
                <DashboardEventRow event={event} key={event.id} onOpen={() => onOpenEvent(event.id)} />
              ))}
            </div>
          ) : (
            <p className="microcopy">No rooms yet. Once you attend, every room you&apos;ve been part of lives here.</p>
          )}
        </div>

        <div className="dashboard-card">
          <p className="eyebrow">Connections</p>
          <p className="card-explainer">
            After a room, mark anyone you&apos;d quietly meet again. If they mark you back, both of you are told. No one sees one-sided interest.
          </p>
          {applicant?.status === "accepted" && attended.length ? (
            <DashboardConnections applicant={applicant} events={attended} profile={profile} />
          ) : (
            <>
              <h3>Open after your first room.</h3>
              <p>Connections appear after a Fondue room. We never reveal until both sides choose.</p>
              <div className="hero-actions login-actions">
                <button className="secondary-button" onClick={onExplore}>
                  Explore Rooms
                </button>
              </div>
            </>
          )}
        </div>

        <div className="dashboard-card dashboard-card-wide">
          <p className="eyebrow">Notifications {unreadCount > 0 && <span className="badge">{unreadCount}</span>}</p>
          <h3>Quiet updates</h3>
          {myNotifications.length ? (
            <ul className="notification-list">
              {myNotifications.slice(0, 8).map((note) => (
                <li className={note.read ? "notification-item" : "notification-item unread"} key={note.id}>
                  <span className="notification-category">{note.category}</span>
                  <div>
                    <strong>{note.title}</strong>
                    <p>{note.body}</p>
                  </div>
                  <span className="notification-time">{formatRelativeTime(note.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>No updates yet. Status changes, invites, and quiet matches will land here.</p>
          )}
        </div>
      </div>
    </section>
  );
}

function DashboardInviteRow({
  event,
  invitation,
  onOpen,
  onRespond
}: {
  event: FondueEvent;
  invitation: Invitation;
  onOpen: () => void;
  onRespond: (response: "accepted" | "declined") => void;
}) {
  return (
    <article className="dashboard-invite-card">
      <button className="dashboard-invite-meta" onClick={onOpen} type="button">
        <span className="dashboard-event-date">{formatDate(event.startsAt)}</span>
        <span className="dashboard-event-title">{event.title}</span>
        <span className="dashboard-event-city">{event.city} · {event.venue}</span>
      </button>
      <p className="microcopy">{invitation.personalizedCopy}</p>
      <div className="dashboard-invite-actions">
        <button className="primary-button" onClick={() => onRespond("accepted")} type="button">
          Accept
        </button>
        <button className="secondary-button" onClick={() => onRespond("declined")} type="button">
          Decline
        </button>
        <button className="secondary-button" onClick={onOpen} type="button">
          View Room
        </button>
      </div>
    </article>
  );
}

function DashboardEventRow({ event, onOpen }: { event: FondueEvent; onOpen: () => void }) {
  return (
    <button className="dashboard-event-row" onClick={onOpen} type="button">
      <span className="dashboard-event-date">{formatDate(event.startsAt)}</span>
      <span className="dashboard-event-title">{event.title}</span>
      <span className="dashboard-event-city">{event.city}</span>
    </button>
  );
}

function DashboardConnections({
  applicant,
  events,
  profile
}: {
  applicant: ApplicantRecord;
  events: FondueEvent[];
  profile: AuthProfile;
}) {
  const recent = events[0];
  if (!recent) return null;
  const myEmail = profile.email.trim().toLowerCase();
  const others = recent.attendees.filter((person) => person.attendeeEmail.toLowerCase() !== myEmail);

  if (!others.length) {
    return (
      <>
        <h3>The room was small.</h3>
        <p>No other attendees recorded for {recent.title}.</p>
      </>
    );
  }

  return (
    <>
      <h3>From {recent.title}.</h3>
      <p>Quiet follow-ups from the room you were in. Mark who you&apos;d be open to meeting again.</p>
      <ConnectionPicker applicant={applicant} event={recent} others={others} />
    </>
  );
}

function ConnectionPicker({
  applicant,
  event,
  others
}: {
  applicant: ApplicantRecord;
  event: FondueEvent;
  others: EventAttendee[];
}) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function submit() {
    setStatus("saving");
    try {
      const response = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: applicant.id,
          eventId: event.id,
          interests: others
            .filter((person) => selected[person.applicationId])
            .map((person) => ({
              applicationId: person.applicationId,
              attendeeEmail: person.attendeeEmail,
              attendeeName: person.attendeeName
            }))
        })
      });
      setStatus(response.ok ? "saved" : "error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="connection-picker">
      <ul>
        {others.map((person) => {
          const isOn = Boolean(selected[person.applicationId]);
          return (
            <li key={person.id}>
              <label className="checkbox-row compact">
                <input
                  checked={isOn}
                  onChange={(event) => setSelected((current) => ({ ...current, [person.applicationId]: event.target.checked }))}
                  type="checkbox"
                />
                <span>
                  <strong>{person.attendeeName}</strong>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="hero-actions login-actions">
        <button
          className="primary-button"
          disabled={status === "saving" || !Object.values(selected).some(Boolean)}
          onClick={submit}
        >
          {status === "saving" ? "Saving..." : "Send Quiet Interest"}
        </button>
      </div>
      {status === "saved" && <p className="microcopy">Saved. If someone marks you back, both of you will be told.</p>}
      {status === "error" && <p className="form-error">Could not save right now. Try again later.</p>}
    </div>
  );
}

function EventDetail({
  applicant,
  eventId,
  events,
  onApply,
  onBack,
  onLogin,
  profile
}: {
  applicant: ApplicantRecord | null;
  eventId: string;
  events: FondueEvent[];
  onApply: () => void;
  onBack: () => void;
  onLogin: () => void;
  profile: AuthProfile | null;
}) {
  const event = events.find((item) => item.id === eventId) ?? null;

  if (!event) {
    return (
      <section className="summary-section">
        <div className="section-heading">
          <p className="eyebrow">Room</p>
          <h2>We can&apos;t find that room.</h2>
          <p>It may have been archived. Browse the rest of the rooms instead.</p>
          <div className="hero-actions login-actions">
            <button className="primary-button" onClick={onBack}>
              Back to Experiences
            </button>
          </div>
        </div>
      </section>
    );
  }

  const normalizedEmail = profile?.email.trim().toLowerCase() || "";
  const myAttendance = event.attendees.find((person) => person.attendeeEmail.toLowerCase() === normalizedEmail);
  const isAccepted = applicant?.status === "accepted";
  const canFeedback = Boolean(profile && myAttendance && event.status === "past");

  return (
    <section className="summary-section event-detail-section">
      <button className="link-back" onClick={onBack} type="button">
        ← Back to Experiences
      </button>

      <div className="event-detail-hero">
        <div>
          <p className="eyebrow">{event.status === "past" ? "Past room" : "Upcoming room"}</p>
          <h2>{event.title}</h2>
          <p className="event-detail-theme">{event.theme}</p>
          <p>{event.summary}</p>
        </div>
        <div className="event-detail-meta">
          <span>When</span>
          <strong>{formatDate(event.startsAt)}</strong>
          <span>City</span>
          <strong>{event.city || "TBA"}</strong>
          <span>Venue</span>
          <strong>{event.venue || "Shared once invited"}</strong>
          <span>Room size</span>
          <strong>{event.attendeeCount || event.attendees.length || "Small"} people</strong>
        </div>
      </div>

      <div className="event-detail-grid">
        <article className="event-detail-card">
          <p className="eyebrow">Who this is for</p>
          <p>{event.whoThisIsFor || "People who want a small, intentional room and conversation that doesn't try too hard."}</p>
        </article>
        <article className="event-detail-card">
          <p className="eyebrow">The vibe</p>
          <p>{event.vibe || "Warm host. Low lights. No swiping, no networking, no pitching. Just people who showed up on purpose."}</p>
        </article>
        <article className="event-detail-card">
          <p className="eyebrow">House rules</p>
          <ul>
            {(event.rules && event.rules.length
              ? event.rules
              : ["Real names, no aliases.", "One conversation at a time.", "What stays in the room, stays in the room."]
            ).map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </article>
        <article className="event-detail-card">
          <p className="eyebrow">Dress</p>
          <p>{event.dressGuidance || "Come as yourself. Something you'd actually wear to dinner with thoughtful people."}</p>
        </article>
        {event.description && (
          <article className="event-detail-card span-full">
            <p className="eyebrow">About the room</p>
            <p>{event.description}</p>
          </article>
        )}
        {event.schedule && event.schedule.length > 0 && (
          <article className="event-detail-card span-full">
            <p className="eyebrow">Flow of the night</p>
            <ol className="event-schedule">
              {event.schedule.map((item) => (
                <li key={`${item.time}-${item.title}`}>
                  <span>{item.time}</span>
                  <div>
                    <strong>{item.title}</strong>
                    {item.detail && <p>{item.detail}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </article>
        )}
      </div>

      <div className="event-detail-people">
        <p className="eyebrow">{event.status === "past" ? "Who was in the room" : "Cohort forming"}</p>
        <div className="attendee-strip large" aria-label="Attendees">
          {event.attendees.slice(0, 16).map((person) => (
            <span key={person.id} title={person.attendeeName}>
              {person.attendeePhotoUrl ? <img alt="" src={person.attendeePhotoUrl} /> : initials(person.attendeeName)}
            </span>
          ))}
          {!event.attendees.length && (
            <p>
              {event.status === "past"
                ? "Attendee list is not on file for this room."
                : "Names appear once the cohort is set."}
            </p>
          )}
        </div>
      </div>

      <div className="event-detail-actions">
        {event.status === "past" ? (
          <>
            <span className="status-pill">This room has ended</span>
            {profile && myAttendance && (
              <span className="status-pill accept">You attended</span>
            )}
            {!myAttendance && profile && (
              <p className="microcopy">You were not part of this room. Browse the rest of the archive or wait for your invite.</p>
            )}
          </>
        ) : (
          <>
            {!profile && (
              <>
                <button className="primary-button" onClick={onLogin}>
                  Log in to RSVP
                </button>
                <button className="secondary-button" onClick={onApply}>
                  Apply
                </button>
              </>
            )}
            {profile && !isAccepted && (
              <p className="microcopy">
                Invites open after acceptance. You can apply once and then Fondue places you in the right room.
              </p>
            )}
            {profile && isAccepted && !myAttendance && (
              <p className="microcopy">Not invited to this room yet. Fondue places people in rooms that match.</p>
            )}
            {profile && myAttendance && (
              <span className="status-pill accept">You&apos;re on the list</span>
            )}
          </>
        )}
      </div>

      {canFeedback && applicant && (
        <PostEventFeedback applicationId={applicant.id} eventId={event.id} />
      )}
    </section>
  );
}

function PostEventFeedback({ applicationId, eventId }: { applicationId: string; eventId: string }) {
  const [rating, setRating] = useState(0);
  const [comfort, setComfort] = useState(0);
  const [energy, setEnergy] = useState(0);
  const [emotionalResponse, setEmotionalResponse] = useState("");
  const [whoLiked, setWhoLiked] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function submit() {
    setStatus("saving");
    try {
      const response = await fetch("/api/post-event-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId,
          eventId,
          rating,
          comfortLevel: comfort,
          energyLevel: energy,
          emotionalResponse,
          whoTheyLiked: whoLiked
        })
      });
      setStatus(response.ok ? "saved" : "error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="event-feedback">
      <p className="eyebrow">Room reflection</p>
      <h3>How did the room feel?</h3>
      <p>Your honest signal sharpens the next room. Only you and the Fondue team see this.</p>

      <div className="field-grid two-column">
        <ScaleField label="Overall rating" max={5} value={rating} onChange={setRating} />
        <ScaleField label="How comfortable did you feel" max={5} value={comfort} onChange={setComfort} />
        <ScaleField label="Room energy match" max={5} value={energy} onChange={setEnergy} />
      </div>
      <Textarea
        label="What emotional response stayed with you?"
        value={emotionalResponse}
        onChange={setEmotionalResponse}
      />
      <Field
        label="Anyone you'd quietly like to meet again? (first names are fine)"
        value={whoLiked}
        onChange={setWhoLiked}
      />
      <div className="hero-actions login-actions">
        <button
          className="primary-button"
          disabled={status === "saving" || !rating}
          onClick={submit}
        >
          {status === "saving" ? "Sending..." : "Send Reflection"}
        </button>
      </div>
      {status === "saved" && <p className="microcopy">Thank you. The team reads every reflection.</p>}
      {status === "error" && <p className="form-error">Could not send right now. Try again later.</p>}
    </div>
  );
}

function ScaleField({
  label,
  max,
  onChange,
  value
}: {
  label: string;
  max: number;
  onChange: (value: number) => void;
  value: number;
}) {
  return (
    <label className="scale-field">
      <span>{label}</span>
      <div className="scale-row">
        {Array.from({ length: max }, (_, index) => index + 1).map((step) => (
          <button
            className={value >= step ? "scale-dot active" : "scale-dot"}
            key={step}
            onClick={() => onChange(step)}
            type="button"
            aria-label={`${label} ${step} of ${max}`}
          >
            {step}
          </button>
        ))}
      </div>
    </label>
  );
}

function ProfilePage({
  applicant,
  onApply,
  onLogin,
  profile,
  verificationConnections
}: {
  applicant: ApplicantRecord | null;
  onApply: () => void;
  onLogin: () => void;
  profile: AuthProfile | null;
  verificationConnections: VerificationConnection[];
}) {
  if (!profile) {
    return (
      <section className="summary-section">
        <div className="section-heading">
          <p className="eyebrow">Profile</p>
          <h2>Log in to see your profile.</h2>
          <p>Your Fondue profile is built from your application. It is private to you and the Fondue team.</p>
          <div className="hero-actions login-actions">
            <button className="primary-button" onClick={onLogin}>
              Log in
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!applicant) {
    return (
      <section className="summary-section">
        <div className="section-heading">
          <p className="eyebrow">Profile</p>
          <h2>Your profile lives in the application.</h2>
          <p>Apply first. Fondue reads what you write, then builds your profile from it.</p>
          <div className="hero-actions login-actions">
            <button className="primary-button" onClick={onApply}>
              Start Application
            </button>
          </div>
        </div>
      </section>
    );
  }

  const photoUrl = applicant.form.profilePhotoDataUrl || applicant.form.authPicture || profile.picture || "";
  const ai = applicant.ai;
  const scenes = applicant.form.scenes.length ? applicant.form.scenes : ["Not provided"];
  const valuesList = ai.values?.length ? ai.values : ["Not yet inferred"];

  return (
    <section className="summary-section profile-section">
      <div className="section-heading">
        <p className="eyebrow">Profile</p>
        <h2>{applicant.form.name || profile.name || "Your Fondue profile"}</h2>
        <p>This is the picture Fondue holds of you. It is built from your application and refined as you attend rooms.</p>
      </div>

      <div className="profile-grid">
        <div className="profile-card profile-identity">
          {photoUrl ? <img alt="" className="profile-portrait" src={photoUrl} /> : <div className="profile-portrait placeholder">{initials(applicant.form.name || profile.email)}</div>}
          <div>
            <p className="eyebrow">Demographics</p>
            <h3>Who you are</h3>
            <dl className="profile-dl">
              <dt>Email</dt>
              <dd>{applicant.form.email || profile.email}</dd>
              <dt>Age</dt>
              <dd>{applicant.form.age || "Not provided"}</dd>
              <dt>Identity</dt>
              <dd>{applicant.form.identity || "Not provided"}</dd>
              <dt>Orientation</dt>
              <dd>{applicant.form.orientation || "Not provided"}</dd>
              <dt>City</dt>
              <dd>{applicant.form.cityState || "Not provided"}</dd>
              <dt>Relationship status</dt>
              <dd>{applicant.form.relationshipStatus || "Not provided"}</dd>
            </dl>
          </div>
        </div>

        <div className="profile-card">
          <p className="eyebrow">Relationship intent</p>
          <h3>What you&apos;re looking for</h3>
          <p>{applicant.form.lookingFor || "Not provided"}</p>
        </div>

        <div className="profile-card">
          <p className="eyebrow">Values</p>
          <h3>What matters to you</h3>
          <div className="tag-list">
            {valuesList.map((value) => (
              <span key={value}>{value}</span>
            ))}
          </div>
          <p className="microcopy">From your own words and our reading of them.</p>
        </div>

        <div className="profile-card">
          <p className="eyebrow">Personality traits</p>
          <h3>How you show up</h3>
          <div className="profile-meters">
            <ProfileMeter label="Intent" value={ai.intent_score} />
            <ProfileMeter label="Emotional availability" value={ai.emotional_availability} />
            <ProfileMeter label="Relationship readiness" value={ai.relationship_readiness} />
          </div>
          <p className="microcopy">Calibrated by Fondue review, not self-reported.</p>
        </div>

        <div className="profile-card">
          <p className="eyebrow">Emotional behavior</p>
          <h3>Social energy</h3>
          <p className="profile-energy">{ai.social_energy}</p>
          <p>{applicant.form.friendDescriptors || "How friends describe you is not yet captured."}</p>
        </div>

        <div className="profile-card">
          <p className="eyebrow">Lifestyle preferences</p>
          <h3>Where you spend time</h3>
          <div className="tag-list">
            {scenes.map((scene) => (
              <span key={scene}>{scene}</span>
            ))}
          </div>
          <p>{applicant.form.irlSocialActivity || "Your IRL rhythm is not yet captured."}</p>
        </div>

        <div className="profile-card">
          <p className="eyebrow">Verification</p>
          <h3>Connected profiles</h3>
          {verificationConnections.length ? (
            <ul className="profile-connections">
              {verificationConnections.map((connection) => (
                <li key={`${connection.provider}-${connection.providerId}`}>
                  <strong>{connection.provider}</strong>
                  <span>{connection.username || connection.name || connection.email}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>None connected. You can attach LinkedIn or Instagram from the application step.</p>
          )}
        </div>
      </div>

      <p className="microcopy profile-footer">
        Profile data is read-only. To update, contact the Fondue team — we keep one application per person on purpose.
      </p>
    </section>
  );
}

function ProfileMeter({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(1, value || 0)) * 100;
  return (
    <div className="profile-meter">
      <span>{label}</span>
      <div>
        <i style={{ width: `${pct}%` }} />
      </div>
      <strong>{Math.round(pct)}%</strong>
    </div>
  );
}

type AdminView = "admin" | "adminApplications" | "adminEvents" | "adminCohorts" | "adminInvitations";

function AdminShell({
  applicants,
  cohorts,
  currentView,
  events,
  invitations,
  onAddApplicantToEvent,
  onAddCohortMember,
  onCreateCohort,
  onCreateEvent,
  onNavigate,
  onRemoveCohortMember,
  onSeedDemo,
  onSelect,
  onSendInvitations,
  onStatus,
  selectedApplicant,
  selectedId,
  storageMode
}: {
  applicants: ApplicantRecord[];
  cohorts: Cohort[];
  currentView: View;
  events: FondueEvent[];
  invitations: Invitation[];
  selectedApplicant: ApplicantRecord | null;
  selectedId: string;
  onAddApplicantToEvent: (eventId: string, applicant: ApplicantRecord) => void;
  onAddCohortMember: (cohortId: string, applicant: ApplicantRecord) => void;
  onCreateCohort: (draft: Omit<Cohort, "id" | "members" | "createdAt">) => Cohort;
  onCreateEvent: (draft: EventDraft) => void;
  onNavigate: (view: AdminView) => void;
  onRemoveCohortMember: (cohortId: string, memberId: string) => void;
  onSeedDemo: () => ApplicantRecord;
  onSelect: (id: string) => void;
  onSendInvitations: (eventId: string, cohort: Cohort) => number;
  onStatus: (id: string, status: ApplicationStatus) => void;
  storageMode: "loading" | "supabase" | "local";
}) {
  const pendingApplications = applicants.filter((applicant) => applicant.status === "applied").length;
  const acceptedApplications = applicants.filter((applicant) => applicant.status === "accepted").length;
  const upcomingEvents = events.filter((event) => event.status === "upcoming").length;
  const sentInvitations = invitations.filter((invite) => invite.status !== "draft").length;

  const tabs: { view: AdminView; label: string; count?: number }[] = [
    { view: "admin", label: "Overview" },
    { view: "adminApplications", label: "Applications", count: applicants.length },
    { view: "adminEvents", label: "Events", count: events.length },
    { view: "adminCohorts", label: "Cohorts", count: cohorts.length },
    { view: "adminInvitations", label: "Invitations", count: sentInvitations }
  ];

  return (
    <section className="admin-section">
      <div className="section-heading">
        <p className="eyebrow">Operations admin</p>
        <h2>Fondue control room</h2>
        <p>Curate applications, compose cohorts, host rooms, and watch the quiet metrics. The applicant never sees this surface.</p>
      </div>

      <nav className="admin-subnav" aria-label="Admin sections">
        {tabs.map((tab) => (
          <button
            className={currentView === tab.view ? "admin-subnav-link active" : "admin-subnav-link"}
            key={tab.view}
            onClick={() => onNavigate(tab.view)}
            type="button"
          >
            {tab.label}
            {typeof tab.count === "number" && <span className="admin-subnav-count">{tab.count}</span>}
          </button>
        ))}
      </nav>

      {currentView === "admin" && (
        <AdminOverview
          acceptedApplications={acceptedApplications}
          applicants={applicants}
          cohorts={cohorts}
          events={events}
          invitations={invitations}
          onNavigate={onNavigate}
          onSeedDemo={onSeedDemo}
          pendingApplications={pendingApplications}
          sentInvitations={sentInvitations}
          upcomingEvents={upcomingEvents}
        />
      )}

      {currentView === "adminApplications" && (
        <AdminConsole
          applicants={applicants}
          onSelect={onSelect}
          onStatus={onStatus}
          selectedApplicant={selectedApplicant}
          selectedId={selectedId}
        />
      )}

      {currentView === "adminEvents" && (
        <AdminEventsPage
          applicants={applicants}
          events={events}
          onAddApplicantToEvent={onAddApplicantToEvent}
          onCreateEvent={onCreateEvent}
        />
      )}

      {currentView === "adminCohorts" && (
        <AdminCohortPanel
          applicants={applicants}
          cohorts={cohorts}
          events={events}
          invitations={invitations}
          onAddCohortMember={onAddCohortMember}
          onCreateCohort={onCreateCohort}
          onRemoveCohortMember={onRemoveCohortMember}
          onSendInvitations={onSendInvitations}
        />
      )}

      {currentView === "adminInvitations" && (
        <AdminInvitationsPage events={events} invitations={invitations} />
      )}
    </section>
  );
}

function AdminOverview({
  acceptedApplications,
  applicants,
  cohorts,
  events,
  invitations,
  onNavigate,
  onSeedDemo,
  pendingApplications,
  sentInvitations,
  upcomingEvents
}: {
  acceptedApplications: number;
  applicants: ApplicantRecord[];
  cohorts: Cohort[];
  events: FondueEvent[];
  invitations: Invitation[];
  onNavigate: (view: AdminView) => void;
  onSeedDemo: () => ApplicantRecord;
  pendingApplications: number;
  sentInvitations: number;
  upcomingEvents: number;
}) {
  const recentApplications = applicants.slice(0, 4);
  const draftInvitations = invitations.filter((invite) => invite.status === "draft").length;

  return (
    <div className="admin-overview">
      <div className="admin-demo-row">
        <button className="primary-button" onClick={onSeedDemo} type="button">
          Seed Demo Data
        </button>
        <span className="microcopy">
          Adds a realistic accepted applicant, an upcoming room, a cohort, and a sent invite — for a fast investor walkthrough.
        </span>
      </div>

      <div className="admin-overview-stats">
        <button className="admin-stat" onClick={() => onNavigate("adminApplications")} type="button">
          <span className="admin-stat-label">Applications</span>
          <strong>{applicants.length}</strong>
          <small>{pendingApplications} pending review · {acceptedApplications} accepted</small>
        </button>
        <button className="admin-stat" onClick={() => onNavigate("adminEvents")} type="button">
          <span className="admin-stat-label">Events</span>
          <strong>{events.length}</strong>
          <small>{upcomingEvents} upcoming · {events.length - upcomingEvents} past</small>
        </button>
        <button className="admin-stat" onClick={() => onNavigate("adminCohorts")} type="button">
          <span className="admin-stat-label">Cohorts</span>
          <strong>{cohorts.length}</strong>
          <small>{cohorts.reduce((sum, cohort) => sum + cohort.members.length, 0)} seats placed</small>
        </button>
        <button className="admin-stat" onClick={() => onNavigate("adminInvitations")} type="button">
          <span className="admin-stat-label">Invitations</span>
          <strong>{invitations.length}</strong>
          <small>{sentInvitations} sent · {draftInvitations} draft</small>
        </button>
      </div>

      <div className="admin-overview-grid">
        <div className="dashboard-card dashboard-card-wide">
          <p className="eyebrow">Recent applications</p>
          {recentApplications.length ? (
            <ul className="admin-recent-list">
              {recentApplications.map((applicant) => (
                <li key={applicant.id}>
                  <button onClick={() => onNavigate("adminApplications")} type="button">
                    <span>
                      <strong>{applicant.form.name || "Unnamed"}</strong>
                      <small>{applicant.form.cityState || "—"} · {applicant.form.email}</small>
                    </span>
                    <StatusPill status={applicant.status} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No applications yet.</p>
          )}
        </div>

      </div>
    </div>
  );
}

function AdminEventsPage({
  applicants,
  events,
  onAddApplicantToEvent,
  onCreateEvent
}: {
  applicants: ApplicantRecord[];
  events: FondueEvent[];
  onAddApplicantToEvent: (eventId: string, applicant: ApplicantRecord) => void;
  onCreateEvent: (draft: EventDraft) => void;
}) {
  const [acceptedOnly, setAcceptedOnly] = useState(false);
  const acceptedApplicants = applicants.filter((applicant) => applicant.status === "accepted");

  return (
    <div className="admin-section-inner">
      <div className="admin-overview-grid">
        <div className="dashboard-card dashboard-card-wide">
          <p className="eyebrow">Existing rooms</p>
          <h3>{events.length} rooms on file</h3>
          <p>Past and upcoming rooms. Use the manager below to compose new rooms or push accepted applicants into them.</p>
          <ul className="admin-event-list">
            {events.slice(0, 12).map((event) => (
              <li key={event.id}>
                <span className="dashboard-event-date">{formatDate(event.startsAt)}</span>
                <span className="dashboard-event-title">{event.title}</span>
                <span className="status-pill">{event.status}</span>
                <small>{event.city || "—"} · {event.attendeeCount || event.attendees.length || 0} attendees</small>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <label className="checkbox-row compact admin-filter">
        <input
          checked={acceptedOnly}
          onChange={(event) => setAcceptedOnly(event.target.checked)}
          type="checkbox"
        />
        <span>Restrict applicant adds to accepted applicants only</span>
      </label>

      <AdminEventManager
        applicants={acceptedOnly ? acceptedApplicants : applicants}
        events={events}
        selectedApplicant={null}
        onAddApplicantToEvent={onAddApplicantToEvent}
        onCreateEvent={onCreateEvent}
      />
    </div>
  );
}

function AdminInvitationsPage({
  events,
  invitations
}: {
  events: FondueEvent[];
  invitations: Invitation[];
}) {
  if (!invitations.length) {
    return (
      <div className="result-panel empty-state">
        <h3>No invitations yet</h3>
        <p>When you send invites from the Cohorts page, they appear here with their status.</p>
      </div>
    );
  }

  const byStatus: Record<string, number> = {};
  for (const invite of invitations) byStatus[invite.status] = (byStatus[invite.status] ?? 0) + 1;

  return (
    <div className="admin-section-inner">
      <div className="admin-overview-stats">
        {(["sent", "accepted", "declined", "draft", "opened", "expired"] as const).map((status) => (
          <div className="admin-stat" key={status}>
            <span className="admin-stat-label">{status}</span>
            <strong>{byStatus[status] ?? 0}</strong>
          </div>
        ))}
      </div>

      <table className="admin-table">
        <thead>
          <tr>
            <th>Sent</th>
            <th>To</th>
            <th>Event</th>
            <th>Channel</th>
            <th>Status</th>
            <th>Responded</th>
          </tr>
        </thead>
        <tbody>
          {invitations.map((invite) => {
            const event = events.find((item) => item.id === invite.eventId);
            return (
              <tr key={invite.id}>
                <td>{invite.sentAt ? formatRelativeTime(invite.sentAt) : "—"}</td>
                <td>
                  <strong>{invite.attendeeName}</strong>
                  <small>{invite.attendeeEmail}</small>
                </td>
                <td>{event ? event.title : invite.eventId}</td>
                <td>{invite.channel}</td>
                <td>
                  <span className={`status-pill ${invite.status === "accepted" ? "accept" : invite.status === "declined" ? "reject" : ""}`}>
                    {invite.status}
                  </span>
                </td>
                <td>{invite.respondedAt ? formatRelativeTime(invite.respondedAt) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AdminConsole({
  applicants,
  onSelect,
  onStatus,
  selectedApplicant,
  selectedId
}: {
  applicants: ApplicantRecord[];
  selectedApplicant: ApplicantRecord | null;
  selectedId: string;
  onSelect: (id: string) => void;
  onStatus: (id: string, status: ApplicationStatus) => void;
}) {
  if (!selectedApplicant) {
    return (
      <div className="result-panel empty-state">
        <h3>Waiting for the first application</h3>
        <p>Once someone applies, their AI review and a clear next action appear here. From Overview, click <strong>Seed Demo Data</strong> for a walkthrough.</p>
      </div>
    );
  }

  return (
    <div className="admin-section-inner">

      <div className="admin-grid">
        <div className="queue-panel">
          {applicants.map((applicant) => (
            <button
              className={selectedId === applicant.id ? "queue-item active" : "queue-item"}
              key={applicant.id}
              onClick={() => onSelect(applicant.id)}
            >
              <span>
                <strong>{applicant.form.name || "Unnamed applicant"}</strong>
                <small>
                  {applicant.form.cityState || "No city"} · {applicant.form.relationshipStatus || "No status"}
                </small>
              </span>
              <StatusPill status={applicant.status} />
            </button>
          ))}
        </div>

        <div className="review-panel">
          <div className="review-header">
            <div>
              <p className="eyebrow">Applicant</p>
              <h3>{selectedApplicant.form.name}</h3>
              <p>
                {selectedApplicant.form.age} · {selectedApplicant.form.identity || "No identity"} ·{" "}
                {selectedApplicant.form.cityState || "No city"}
              </p>
            </div>
            <StatusPill status={selectedApplicant.status} />
          </div>

          <div className="review-body">
            <div className="review-summary-card">
              <div className="review-summary-head">
                <span className={`status-pill ${selectedApplicant.ai.decision}`}>
                  Recommendation: {decisionCopy(selectedApplicant.ai.decision)}
                </span>
                <span className="review-confidence">
                  Confidence {Math.round(selectedApplicant.ai.confidence * 100)}%
                </span>
              </div>
              <p className="review-summary-text">{selectedApplicant.ai.summary}</p>
              {selectedApplicant.ai.safety_flags.length > 0 && (
                <div className="review-flags">
                  <strong>Flags</strong>
                  <ul>
                    {selectedApplicant.ai.safety_flags.map((flag) => (
                      <li key={flag}>{flag}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="review-group">
              <p className="eyebrow">Personality &amp; intent</p>
              <div className="metrics-grid">
                <Metric label="Intent" value={selectedApplicant.ai.intent_score} />
                <Metric label="Readiness" value={selectedApplicant.ai.relationship_readiness} />
                <Metric label="Availability" value={selectedApplicant.ai.emotional_availability} />
                <Metric label="Quality" value={selectedApplicant.ai.application_quality} />
              </div>
            </div>

            <div className="review-group">
              <p className="eyebrow">Verification &amp; safety</p>
              <FaceMatchBlock applicant={selectedApplicant} />
              <div className="metrics-grid">
                <Metric label="Photo quality" value={selectedApplicant.ai.photo_verification_score} />
                <Metric label="Face match" value={selectedApplicant.ai.face_match_score} />
                <Metric label="Name match" value={selectedApplicant.ai.profile_name_match_score} />
                <Metric label="Overall verification" value={selectedApplicant.ai.verification_score} />
                <Metric label="Risk" value={selectedApplicant.ai.verification_risk_score} />
              </div>
            </div>

            <ApplicationAnswers applicant={selectedApplicant} />

            <div className="detail-grid">
              <Detail title="Suggested next step" items={[selectedApplicant.ai.suggested_next_step || "No suggestion provided"]} />
              <Detail title="Evaluator character" items={[selectedApplicant.ai.evaluator_character]} />
              <Detail title="Evaluator agents" items={selectedApplicant.ai.evaluator_agents} />
              <Detail title="Rationale" items={[selectedApplicant.ai.decision_rationale || "No rationale provided"]} />
              <Detail title="Verification weightage" items={selectedApplicant.ai.verification_weightage} />
              <Detail title="Decision weightage" items={selectedApplicant.ai.decision_weightage} />
              <Detail title="Values" items={selectedApplicant.ai.values} />
              <Detail title="Profile check" items={selectedApplicant.ai.profile_verification_notes} />
              <Detail title="Photo check" items={selectedApplicant.ai.photo_verification_notes} />
              <Detail title="Reviewer notes" items={selectedApplicant.ai.reviewer_notes} />
            </div>

            <div className="applicant-receipt">
              <span>Instagram</span>
              <strong>
                {selectedApplicant.form.instagram ? (
                  <a href={profileUrl("instagram", selectedApplicant.form.instagram)} rel="noreferrer" target="_blank">
                    {selectedApplicant.form.instagram}
                  </a>
                ) : (
                  "Not provided"
                )}
              </strong>
              <span>LinkedIn</span>
              <strong>
                {selectedApplicant.form.linkedin ? (
                  <a href={profileUrl("linkedin", selectedApplicant.form.linkedin)} rel="noreferrer" target="_blank">
                    {selectedApplicant.form.linkedin}
                  </a>
                ) : (
                  "Not provided"
                )}
              </strong>
              <span>Login</span>
              <strong>
                {selectedApplicant.form.authProvider === "manual"
                  ? "Manual"
                  : `${selectedApplicant.form.authProvider}: ${selectedApplicant.form.authName || selectedApplicant.form.authEmail}`}
              </strong>
              <span>Connected</span>
              <strong>
                {selectedApplicant.form.verificationConnections.length
                  ? selectedApplicant.form.verificationConnections.map((connection) => connection.provider).join(", ")
                  : "No connected profiles"}
              </strong>
            </div>

            <div className="visual-review">
              <div>
                <strong>Uploaded profile photo</strong>
                {selectedApplicant.form.profilePhotoDataUrl ? (
                  <img alt="" src={selectedApplicant.form.profilePhotoDataUrl} />
                ) : (
                  <span>No uploaded profile photo</span>
                )}
              </div>
              <div>
                <strong>Camera photo</strong>
                {selectedApplicant.form.photoDataUrl ? (
                  <img alt="" src={selectedApplicant.form.photoDataUrl} />
                ) : (
                  <span>No camera photo</span>
                )}
              </div>
              <div>
                <strong>Connected profile photo</strong>
                {selectedApplicant.form.authPicture ? (
                  <img alt="" src={selectedApplicant.form.authPicture} />
                ) : (
                  <span>No connected profile photo</span>
                )}
              </div>
              <p>
                Gemini receives the uploaded profile photo and live camera photo for quality and consistency triage.
                Admin still owns the final trust decision.
              </p>
            </div>

            <div className="admin-actions">
              <button className="primary-button" onClick={() => onStatus(selectedApplicant.id, "accepted")}>
                Accept
              </button>
              <button className="secondary-button" onClick={() => onStatus(selectedApplicant.id, "waitlisted")}>
                Waitlist
              </button>
              <button className="secondary-button" onClick={() => onStatus(selectedApplicant.id, "needs_more_info")}>
                Needs Info
              </button>
              <button className="danger-button" onClick={() => onStatus(selectedApplicant.id, "rejected")}>
                Reject
              </button>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}

function AdminCohortPanel({
  applicants,
  cohorts,
  events,
  invitations,
  onAddCohortMember,
  onCreateCohort,
  onRemoveCohortMember,
  onSendInvitations
}: {
  applicants: ApplicantRecord[];
  cohorts: Cohort[];
  events: FondueEvent[];
  invitations: Invitation[];
  onAddCohortMember: (cohortId: string, applicant: ApplicantRecord) => void;
  onCreateCohort: (draft: Omit<Cohort, "id" | "members" | "createdAt">) => Cohort;
  onRemoveCohortMember: (cohortId: string, memberId: string) => void;
  onSendInvitations: (eventId: string, cohort: Cohort) => number;
}) {
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const [draftName, setDraftName] = useState("");
  const [draftTheme, setDraftTheme] = useState("");
  const [draftEnergy, setDraftEnergy] = useState("quiet");
  const [draftStyle, setDraftStyle] = useState("listening-led");
  const [draftTags, setDraftTags] = useState("calm, curious, patience");
  const [sentMessage, setSentMessage] = useState("");

  useEffect(() => {
    if (!eventId && events[0]?.id) setEventId(events[0].id);
  }, [eventId, events]);

  const eventCohorts = cohorts.filter((cohort) => cohort.eventId === eventId);
  const acceptedApplicants = applicants.filter((applicant) => applicant.status === "accepted");

  function submitCohort() {
    if (!draftName.trim() || !eventId) return;
    onCreateCohort({
      eventId,
      name: draftName.trim(),
      theme: draftTheme.trim(),
      vibeTags: draftTags.split(",").map((tag) => tag.trim()).filter(Boolean),
      emotionalEnergy: draftEnergy,
      conversationStyle: draftStyle
    });
    setDraftName("");
    setDraftTheme("");
    setDraftTags("calm, curious, patience");
  }

  function sendForCohort(cohort: Cohort) {
    if (!cohort.members.length) return;
    const sent = onSendInvitations(cohort.eventId, cohort);
    setSentMessage(sent ? `${sent} invite${sent === 1 ? "" : "s"} sent for "${cohort.name}".` : `All invites for "${cohort.name}" were already sent.`);
    setTimeout(() => setSentMessage(""), 4000);
  }

  return (
    <div className="event-admin-panel">
      <div>
        <p className="eyebrow">Cohorts</p>
        <h3>Design the room.</h3>
        <p>
          Fondue does not match individuals. It composes rooms. Build a cohort, score against the PRD compatibility
          formula, then send the invites.
        </p>
      </div>

      <div className="field-grid two-column">
        <label>
          <span>Event</span>
          <select value={eventId} onChange={(event) => setEventId(event.target.value)}>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title} · {formatDate(event.startsAt)}
              </option>
            ))}
          </select>
        </label>
        <Field label="Cohort name" value={draftName} onChange={setDraftName} />
        <Field label="Theme" value={draftTheme} onChange={setDraftTheme} />
        <label>
          <span>Emotional energy</span>
          <select value={draftEnergy} onChange={(event) => setDraftEnergy(event.target.value)}>
            <option value="quiet">Quiet</option>
            <option value="intimate">Intimate</option>
            <option value="balanced">Balanced</option>
            <option value="social">Social</option>
            <option value="playful">Playful</option>
          </select>
        </label>
        <label>
          <span>Conversation style</span>
          <select value={draftStyle} onChange={(event) => setDraftStyle(event.target.value)}>
            <option value="listening-led">Listening-led</option>
            <option value="curious-questions">Curious questions</option>
            <option value="story-trading">Story-trading</option>
            <option value="walking-talk">Walking talk</option>
          </select>
        </label>
        <Field label="Vibe tags (comma-separated)" value={draftTags} onChange={setDraftTags} />
        <button className="primary-button" disabled={!draftName.trim() || !eventId} onClick={submitCohort} type="button">
          Create Cohort
        </button>
      </div>

      <div className="cohort-list">
        {eventCohorts.length === 0 && <p className="microcopy">No cohorts for this event yet.</p>}
        {eventCohorts.map((cohort) => {
          const cohortInvitations = invitations.filter(
            (invite) => invite.eventId === cohort.eventId && cohort.members.some((member) => member.applicationId === invite.applicationId)
          );
          const sentCount = cohortInvitations.filter((invite) => invite.status !== "draft").length;
          return (
            <div className="cohort-card" key={cohort.id}>
              <div className="cohort-card-head">
                <div>
                  <h4>{cohort.name}</h4>
                  <p className="microcopy">
                    {cohort.theme || "—"} · {cohort.emotionalEnergy} · {cohort.conversationStyle}
                  </p>
                  {cohort.vibeTags.length > 0 && (
                    <div className="tag-list">
                      {cohort.vibeTags.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="cohort-card-actions">
                  <span className="status-pill">{cohort.members.length} in room</span>
                  <button
                    className="primary-button"
                    disabled={!cohort.members.length}
                    onClick={() => sendForCohort(cohort)}
                    type="button"
                  >
                    {sentCount === cohort.members.length && cohort.members.length > 0 ? "Resend Invites" : "Send Invites"}
                  </button>
                </div>
              </div>

              <div className="cohort-members">
                {cohort.members.length === 0 && (
                  <p className="microcopy">No members yet. Add accepted applicants below.</p>
                )}
                {cohort.members.map((member) => (
                  <div className="cohort-member" key={member.id}>
                    <span className="cohort-score">{Math.round(member.compatibilityScore * 100)}%</span>
                    <span>
                      <strong>{member.attendeeName}</strong>
                      <small>{member.attendeeEmail}</small>
                    </span>
                    <button
                      className="link-button"
                      onClick={() => onRemoveCohortMember(cohort.id, member.id)}
                      type="button"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <div className="cohort-suggestions">
                <p className="eyebrow">Suggested additions</p>
                <div className="cohort-suggestion-list">
                  {acceptedApplicants
                    .filter((applicant) => !cohort.members.some((member) => member.applicationId === applicant.id))
                    .map((applicant) => ({
                      applicant,
                      score: scoreApplicantForCohort(applicant, cohort)
                    }))
                    .sort((a, b) => b.score - a.score)
                    .slice(0, 6)
                    .map(({ applicant, score }) => (
                      <button
                        className="cohort-suggestion"
                        key={applicant.id}
                        onClick={() => onAddCohortMember(cohort.id, applicant)}
                        type="button"
                      >
                        <span className="cohort-score">{Math.round(score * 100)}%</span>
                        <span>
                          <strong>{applicant.form.name || applicant.form.email}</strong>
                          <small>{applicant.form.cityState || "—"} · {applicant.ai.social_energy}</small>
                        </span>
                        <span className="cohort-add">Add</span>
                      </button>
                    ))}
                  {acceptedApplicants.length === 0 && (
                    <p className="microcopy">No accepted applicants yet. Accept someone from the queue above.</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {sentMessage && <p className="login-message">{sentMessage}</p>}
    </div>
  );
}

function AdminCsvTools({ applicants, events }: { applicants: ApplicantRecord[]; events: FondueEvent[] }) {
  return (
    <div className="admin-tools">
      <div>
        <p className="eyebrow">CSV</p>
        <h3>Exports</h3>
        <p>Download submitted applications and event data for ops review.</p>
      </div>
      <div className="hero-actions">
        <button className="secondary-button" onClick={() => exportApplicationsCsv(applicants)}>
          Export Applications
        </button>
        <button className="secondary-button" onClick={() => exportEventsCsv(events)}>
          Export Events
        </button>
      </div>
    </div>
  );
}

function ApplicationAnswers({ applicant }: { applicant: ApplicantRecord }) {
  const form = applicant.form;
  const rows = [
    ["Name", form.name],
    ["Email", form.email],
    ["Age", form.age],
    ["Identity", form.identity],
    ["Orientation", form.orientation],
    ["City", form.cityState],
    ["Work / wonder", form.workWonder],
    ["Scenes", form.scenes.join(", ")],
    ["Relationship status", form.relationshipStatus],
    ["Dating experience", form.datingExperience],
    ["Looking for", form.lookingFor],
    ["Values", form.partnerValues],
    ["Friend descriptors", form.friendDescriptors],
    ["IRL rhythm", form.irlSocialActivity],
    ["Conflict style", form.conflictStyle],
    ["Referred by", form.referredBy],
    ["Referral code", form.referralCode],
    ["Profile photo", form.profilePhotoFileName || (form.profilePhotoDataUrl ? "Uploaded" : "")],
    ["Live camera photo", form.photoFileName || (form.photoDataUrl ? "Captured" : "")],
    ["Instagram", form.instagram],
    ["LinkedIn", form.linkedin],
    ["Login", form.authProvider === "manual" ? "Manual" : `${providerLabel(form.authProvider)} · ${form.authEmail}`],
    [
      "Connected profiles",
      form.verificationConnections.length
        ? form.verificationConnections.map((connection) => `${connection.provider}: ${connection.username || connection.name}`).join(", ")
        : "None"
    ],
    ["Consent", form.consent ? "Yes" : "No"]
  ];

  return (
    <div className="application-answers">
      <div>
        <p className="eyebrow">Submitted answers</p>
        <h3>What they filled</h3>
      </div>
      <div className="answers-grid">
        {rows.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value || "Not provided"}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminEventManager({
  applicants,
  events,
  onAddApplicantToEvent,
  onCreateEvent,
  selectedApplicant
}: {
  applicants: ApplicantRecord[];
  events: FondueEvent[];
  selectedApplicant: ApplicantRecord | null;
  onAddApplicantToEvent: (eventId: string, applicant: ApplicantRecord) => void;
  onCreateEvent: (draft: EventDraft) => void;
}) {
  const [chosenApplicantId, setChosenApplicantId] = useState<string>("");
  const activeApplicant =
    selectedApplicant ?? applicants.find((applicant) => applicant.id === chosenApplicantId) ?? null;
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const [csvMessage, setCsvMessage] = useState("");
  const [draft, setDraft] = useState<EventDraft>({
    title: "",
    startsAt: "",
    city: "",
    venue: "",
    theme: "",
    summary: "",
    coverTone: "green",
    status: "upcoming"
  });

  useEffect(() => {
    if (!eventId && events[0]?.id) setEventId(events[0].id);
  }, [eventId, events]);

  function updateDraft(patch: Partial<EventDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function submitEvent() {
    if (!draft.title.trim() || !draft.startsAt.trim()) return;
    onCreateEvent(draft);
    setDraft({
      title: "",
      startsAt: "",
      city: "",
      venue: "",
      theme: "",
      summary: "",
      coverTone: "green",
      status: "upcoming"
    });
  }

  function uploadAttendeeCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !eventId) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const emails = emailsFromCsv(text);
      const acceptedByEmail = new Map(
        applicants
          .filter((applicant) => applicant.status === "accepted")
          .map((applicant) => [applicant.form.email.trim().toLowerCase(), applicant])
      );
      let added = 0;
      const skipped: string[] = [];

      for (const email of emails) {
        const applicant = acceptedByEmail.get(email);
        if (!applicant) {
          skipped.push(email);
          continue;
        }
        onAddApplicantToEvent(eventId, applicant);
        added += 1;
      }

      setCsvMessage(`${added} accepted applicant${added === 1 ? "" : "s"} queued for this room. ${skipped.length ? `${skipped.length} skipped because they were not accepted or not found.` : ""}`);
      event.target.value = "";
    };
    reader.onerror = () => setCsvMessage("Could not read that CSV.");
    reader.readAsText(file);
  }

  return (
    <div className="event-admin-panel">
      <div>
        <p className="eyebrow">Events</p>
        <h3>{selectedApplicant ? "Add this applicant to a room" : "Add applicants to a room"}</h3>
        <p>
          {selectedApplicant
            ? activeApplicant?.status === "accepted"
              ? `${activeApplicant.form.name || activeApplicant.form.email} will see the room on the Past Events page after login.`
              : "Accept the application before adding this person to a room."
            : "Pick an event, choose an applicant, and add them to the room. They appear on the attendee strip after their next login."}
        </p>
      </div>

      <div className="field-grid two-column">
        <label>
          <span>Choose event</span>
          <select value={eventId} onChange={(event) => setEventId(event.target.value)}>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title} · {formatDate(event.startsAt)}
              </option>
            ))}
          </select>
        </label>
        {!selectedApplicant && (
          <label>
            <span>Choose applicant</span>
            <select value={chosenApplicantId} onChange={(event) => setChosenApplicantId(event.target.value)}>
              <option value="">Select</option>
              {applicants.map((applicant) => (
                <option key={applicant.id} value={applicant.id}>
                  {applicant.form.name || applicant.form.email} · {applicant.status}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          className="primary-button"
          disabled={!eventId || !activeApplicant || activeApplicant.status !== "accepted"}
          onClick={() => activeApplicant && onAddApplicantToEvent(eventId, activeApplicant)}
        >
          Add Applicant
        </button>
      </div>

      <div className="csv-import-panel">
        <label>
          <span>Bulk add accepted applicants by CSV email</span>
          <input accept=".csv,text/csv" onChange={uploadAttendeeCsv} type="file" />
        </label>
        <p>
          CSV can include an `email` column or a single email column. Only accepted applicants already in the review queue
          are added.
        </p>
        {csvMessage && <strong>{csvMessage}</strong>}
      </div>

      <div className="event-create-grid">
        <Field label="New event title" value={draft.title} onChange={(title) => updateDraft({ title })} />
        <Field label="Date and time" type="datetime-local" value={draft.startsAt} onChange={(startsAt) => updateDraft({ startsAt })} />
        <Field label="City" value={draft.city} onChange={(city) => updateDraft({ city })} />
        <Field label="Venue" value={draft.venue} onChange={(venue) => updateDraft({ venue })} />
        <Field label="Theme" value={draft.theme} onChange={(theme) => updateDraft({ theme })} />
        <label>
          <span>Status</span>
          <select value={draft.status} onChange={(event) => updateDraft({ status: event.target.value as EventDraft["status"] })}>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </select>
        </label>
        <Textarea label="Short event summary" value={draft.summary} onChange={(summary) => updateDraft({ summary })} />
        <button className="secondary-button" disabled={!draft.title.trim() || !draft.startsAt.trim()} onClick={submitEvent}>
          Create Event
        </button>
      </div>
    </div>
  );
}

function Field({
  label,
  onChange,
  type = "text",
  value
}: {
  label: string;
  value: string;
  type?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      <span>{label}</span>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function SelectField({
  label,
  onChange,
  options,
  value
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const visibleOptions = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Select</option>
        {visibleOptions.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function Textarea({ label, onChange, value }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label>
      <span>{label}</span>
      <textarea value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function Progress({ step, total }: { step: number; total: number }) {
  return (
    <div className="progress-wrap" aria-label={`Step ${step + 1} of ${total}`}>
      <span>
        Step {step + 1} of {total}
      </span>
      <div className="progress-track">
        <div style={{ width: `${((step + 1) / total) * 100}%` }} />
      </div>
    </div>
  );
}

function FaceMatchBlock({ applicant }: { applicant: ApplicantRecord }) {
  const verdictLabel: Record<AIReview["face_match_verdict"], string> = {
    same_person: "Same person",
    likely_same: "Likely same",
    uncertain: "Uncertain — admin review",
    likely_different: "Likely different",
    different_person: "Different person",
    insufficient_data: "Insufficient data"
  };
  const verdictTone: Record<AIReview["face_match_verdict"], string> = {
    same_person: "accept",
    likely_same: "accept",
    uncertain: "waitlist",
    likely_different: "reject",
    different_person: "reject",
    insufficient_data: ""
  };
  const profileSrc = applicant.form.profilePhotoDataUrl || applicant.form.authPicture;
  const cameraSrc = applicant.form.photoDataUrl;
  const tone = verdictTone[applicant.ai.face_match_verdict];

  return (
    <div className="face-match-card">
      <div className="face-match-pair">
        <div>
          <span className="field-label">Profile photo</span>
          {profileSrc ? <img alt="Uploaded profile" src={profileSrc} /> : <div className="face-placeholder">No photo</div>}
        </div>
        <div className="face-match-arrow" aria-hidden>↔</div>
        <div>
          <span className="field-label">Live capture</span>
          {cameraSrc ? <img alt="Live camera capture" src={cameraSrc} /> : <div className="face-placeholder">No capture</div>}
        </div>
      </div>
      <div className="face-match-readout">
        <div>
          <p className="eyebrow">Face match</p>
          <h3>{Math.round(applicant.ai.face_match_score * 100)}%</h3>
          <span className={`status-pill ${tone}`}>{verdictLabel[applicant.ai.face_match_verdict]}</span>
        </div>
        <p>{applicant.ai.face_match_notes}</p>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="metric">
      <strong>{Math.round(value * 100)}%</strong>
      <span>{label}</span>
    </div>
  );
}

function Detail({ items, title }: { title: string; items: string[] }) {
  return (
    <div className="detail-block">
      <strong>{title}</strong>
      {items.length ? items.map((item) => <span key={item}>{item}</span>) : <span>No details provided</span>}
    </div>
  );
}

function StatusPill({ status }: { status: ApplicationStatus }) {
  return <span className={`status-pill ${status}`}>{status.replaceAll("_", " ")}</span>;
}

// User-facing status mapping. Internal "rejected" is shown as "waitlisted" to applicants —
// admin sees the real status, applicant sees the kind one. Only "needs_more_info" surfaces as itself
// because the applicant has to do something.
function userFacingStatus(status: ApplicationStatus): ApplicationStatus {
  if (status === "rejected") return "waitlisted";
  return status;
}

function applicantStatusTitle(status: ApplicationStatus) {
  const titles: Record<ApplicationStatus, string> = {
    applied: "Your application is under review.",
    accepted: "You're in.",
    rejected: "You are on the waitlist.",
    waitlisted: "You are on the waitlist.",
    needs_more_info: "We need a little more from you."
  };

  return titles[userFacingStatus(status)];
}

function applicantStatusCopy(status: ApplicationStatus) {
  const copy: Record<ApplicationStatus, string> = {
    applied: "The team is reading your application. Quiet review takes a few days.",
    accepted: "Fondue can now invite you into a room when one fits.",
    rejected: "The team will revisit your application when a stronger room fit becomes available.",
    waitlisted: "The team will revisit your application when a stronger room fit becomes available.",
    needs_more_info: "Your application is in review, but a few answers need a second pass before we can move forward. Update them when you have a moment."
  };

  return copy[userFacingStatus(status)];
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function formatRelativeTime(value: string) {
  const ms = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));
}

function scoreApplicantForCohort(applicant: ApplicantRecord, cohort: Cohort) {
  // PRD §12 compatibility formula, simplified for v1 (no peer feedback signal yet).
  const ai = applicant.ai;
  const intentMatch = clamp01(ai.intent_score);
  const emotionalAlignment = clamp01(ai.emotional_availability);
  const readiness = clamp01(ai.relationship_readiness);
  const valuesOverlap = computeValuesOverlap(ai.values, cohort.vibeTags);
  const lifestyleMatch = applicant.form.scenes.length ? 0.6 : 0.4;
  const socialBalance = socialEnergyScore(ai.social_energy, cohort.emotionalEnergy);
  const feedbackSignal = readiness; // Proxy until real post-event feedback exists.

  const score =
    0.25 * intentMatch +
    0.2 * valuesOverlap +
    0.15 * emotionalAlignment +
    0.15 * lifestyleMatch +
    0.1 * socialBalance +
    0.15 * feedbackSignal;
  return Math.round(Math.max(0, Math.min(1, score)) * 100) / 100;
}

function computeValuesOverlap(values: string[], vibeTags: string[]) {
  if (!values.length || !vibeTags.length) return 0.45;
  const lowerTags = vibeTags.map((tag) => tag.toLowerCase());
  const hits = values.filter((value) =>
    lowerTags.some((tag) => tag.includes(value.toLowerCase()) || value.toLowerCase().includes(tag))
  ).length;
  return Math.min(1, 0.4 + hits * 0.18);
}

function socialEnergyScore(actual: string, target: string) {
  if (!target) return 0.55;
  const t = target.toLowerCase();
  if (t.includes("quiet") || t.includes("intimate")) {
    return actual === "introvert" ? 0.9 : actual === "balanced" ? 0.75 : 0.5;
  }
  if (t.includes("social") || t.includes("energetic") || t.includes("playful")) {
    return actual === "extrovert" ? 0.9 : actual === "balanced" ? 0.7 : 0.45;
  }
  return 0.65;
}

function clamp01(value: number) {
  if (Number.isFinite(value)) return Math.max(0, Math.min(1, value));
  return 0;
}

function initials(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "F") + (parts[1]?.[0] ?? "");
}

function providerLabel(provider: AuthProfile["provider"]) {
  const labels: Record<AuthProfile["provider"], string> = {
    email: "email",
    google: "Google",
    manual: "manual entry"
  };

  return labels[provider];
}

function decisionCopy(decision: string) {
  const labels: Record<string, string> = {
    accept: "Accept",
    reject: "Reject",
    waitlist: "Waitlist",
    needs_more_info: "Needs more info"
  };

  return labels[decision] ?? decision;
}

function exportApplicationsCsv(applicants: ApplicantRecord[]) {
  downloadCsv(
    "fondue-applications.csv",
    applicants.map((applicant) => ({
      id: applicant.id,
      submitted_at: applicant.submittedAt,
      status: applicant.status,
      decision: applicant.ai.decision,
      confidence: applicant.ai.confidence,
      verification_score: applicant.ai.verification_score,
      verification_risk_score: applicant.ai.verification_risk_score,
      name: applicant.form.name,
      email: applicant.form.email,
      age: applicant.form.age,
      identity: applicant.form.identity,
      orientation: applicant.form.orientation,
      city: applicant.form.cityState,
      relationship_status: applicant.form.relationshipStatus,
      instagram: applicant.form.instagram,
      linkedin: applicant.form.linkedin,
      values: applicant.ai.values.join("; "),
      flags: applicant.ai.safety_flags.join("; "),
      summary: applicant.ai.summary
    }))
  );
}

function exportEventsCsv(events: FondueEvent[]) {
  downloadCsv(
    "fondue-events.csv",
    events.map((event) => ({
      id: event.id,
      title: event.title,
      starts_at: event.startsAt,
      city: event.city,
      venue: event.venue,
      theme: event.theme,
      status: event.status,
      attendee_count: event.attendeeCount || event.attendees.length,
      attendees: event.attendees.map((attendee) => attendee.attendeeEmail).join("; "),
      summary: event.summary
    }))
  );
}

function emailsFromCsv(text: string) {
  const rows = text
    .split(/\r?\n/)
    .map((line) => parseCsvLine(line))
    .filter((row) => row.some((cell) => cell.trim()));
  if (!rows.length) return [];

  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const emailIndex = header.findIndex((cell) => ["email", "attendee_email", "user_email"].includes(cell));
  const dataRows = emailIndex >= 0 ? rows.slice(1) : rows;
  const index = emailIndex >= 0 ? emailIndex : 0;

  return Array.from(
    new Set(
      dataRows
        .map((row) => row[index]?.trim().toLowerCase() || "")
        .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    )
  );
}

function parseCsvLine(line: string) {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const next = line[index + 1];
    if (character === '"' && quoted && next === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      cells.push(cell);
      cell = "";
    } else {
      cell += character;
    }
  }
  cells.push(cell);
  return cells;
}

function downloadCsv(fileName: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(","))
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function csvEscape(value: unknown) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function profileUrl(provider: "instagram" | "linkedin", value: string) {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (provider === "instagram") return `https://www.instagram.com/${trimmed.replace(/^@/, "")}`;
  return `https://www.linkedin.com/in/${trimmed.replace(/^@/, "")}`;
}

function isAdminView(view: View) {
  return (
    view === "admin" ||
    view === "adminApplications" ||
    view === "adminEvents" ||
    view === "adminCohorts" ||
    view === "adminInvitations"
  );
}

function viewFromPath(pathname: string): View {
  if (pathname.startsWith("/apply")) return "apply";
  if (pathname.startsWith("/signup")) return "signup";
  if (pathname.startsWith("/login")) return "login";
  if (pathname.startsWith("/dashboard")) return "dashboard";
  if (pathname.startsWith("/profile")) return "profile";
  if (/^\/events\/[^/]+/.test(pathname)) return "eventDetail";
  if (pathname.startsWith("/events")) return "events";
  if (pathname.startsWith("/admin/applications")) return "adminApplications";
  if (pathname.startsWith("/admin/events")) return "adminEvents";
  if (pathname.startsWith("/admin/cohorts")) return "adminCohorts";
  if (pathname.startsWith("/admin/invitations")) return "adminInvitations";
  if (pathname.startsWith("/admin")) return "admin";
  if (pathname.startsWith("/status")) return "summary";
  return "landing";
}

function eventIdFromPath(pathname: string) {
  const match = pathname.match(/^\/events\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function pathFromView(view: View) {
  const paths: Record<View, string> = {
    admin: "/admin",
    adminApplications: "/admin/applications",
    adminEvents: "/admin/events",
    adminCohorts: "/admin/cohorts",
    adminInvitations: "/admin/invitations",
    apply: "/apply",
    dashboard: "/dashboard",
    events: "/events",
    eventDetail: "/events",
    landing: "/",
    login: "/login",
    profile: "/profile",
    signup: "/signup",
    summary: "/status"
  };

  return paths[view];
}
