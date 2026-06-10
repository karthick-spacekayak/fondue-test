export type ApplicationStatus =
  | "applied"
  | "accepted"
  | "rejected"
  | "waitlisted"
  | "needs_more_info";

export type Decision = "accept" | "reject" | "waitlist" | "needs_more_info";

export type SocialEnergy = "introvert" | "balanced" | "extrovert";

export type AuthProvider = "manual" | "email" | "google";

export type VerificationProvider = "linkedin" | "instagram";

export type VerificationConnection = {
  provider: VerificationProvider;
  providerId: string;
  username: string;
  name: string;
  email?: string;
  picture?: string;
  connectedAt: string;
};

export type AuthProfile = {
  provider: AuthProvider;
  providerId: string;
  name: string;
  email: string;
  picture?: string;
  emailVerified?: boolean;
};

export type ApplicantForm = {
  name: string;
  email: string;
  birthday: string;
  age: string;
  identity: string;
  orientation: string;
  cityState: string;
  workWonder: string;
  scenes: string[];
  relationshipStatus: string;
  datingExperience: string;
  lookingFor: string;
  partnerValues: string;
  friendDescriptors: string;
  irlSocialActivity: string;
  conflictStyle: string;
  referredBy: string;
  referralCode: string;
  profilePhotoDataUrl: string;
  profilePhotoFileName: string;
  photoDataUrl: string;
  photoFileName: string;
  instagram: string;
  linkedin: string;
  verificationConnections: VerificationConnection[];
  authProvider: AuthProvider;
  authName: string;
  authEmail: string;
  authEmailVerified: boolean;
  authPicture: string;
  consent: boolean;
};

export type AIReview = {
  intent_score: number;
  emotional_availability: number;
  relationship_readiness: number;
  application_quality: number;
  social_energy: SocialEnergy;
  profile_name_match_score: number;
  photo_verification_score: number;
  face_match_score: number;
  face_match_verdict: "same_person" | "likely_same" | "uncertain" | "likely_different" | "different_person" | "insufficient_data";
  face_match_notes: string;
  verification_score: number;
  verification_risk_score: number;
  values: string[];
  decision: Decision;
  confidence: number;
  summary: string;
  decision_rationale: string;
  evaluator_character: string;
  evaluator_agents: string[];
  suggested_next_step: string;
  profile_verification_notes: string[];
  photo_verification_notes: string[];
  verification_weightage: string[];
  decision_weightage: string[];
  safety_flags: string[];
  reviewer_notes: string[];
};

export type ApplicantRecord = {
  id: string;
  submittedAt: string;
  status: ApplicationStatus;
  form: ApplicantForm;
  ai: AIReview;
};

export type EventStatus = "past" | "upcoming";

export type EventAttendee = {
  id: string;
  eventId: string;
  applicationId: string;
  attendeeEmail: string;
  attendeeName: string;
  attendeePhotoUrl?: string;
  status: "invited" | "attended" | "no_show" | "cancelled";
  addedAt: string;
};

export type FondueEvent = {
  id: string;
  title: string;
  startsAt: string;
  city: string;
  venue: string;
  theme: string;
  summary: string;
  coverTone: string;
  status: EventStatus;
  attendeeCount: number;
  attendees: EventAttendee[];
  description?: string;
  vibe?: string;
  schedule?: EventScheduleItem[];
  rules?: string[];
  whoThisIsFor?: string;
  dressGuidance?: string;
  energyLevel?: string;
  capacity?: number;
  spotsRemaining?: number;
};

export type EventScheduleItem = {
  time: string;
  title: string;
  detail?: string;
};

export type EventDraft = {
  title: string;
  startsAt: string;
  city: string;
  venue: string;
  theme: string;
  summary: string;
  coverTone: string;
  status: EventStatus;
  description?: string;
  vibe?: string;
  schedule?: EventScheduleItem[];
  rules?: string[];
  whoThisIsFor?: string;
  dressGuidance?: string;
  energyLevel?: string;
  capacity?: number;
};

export type Cohort = {
  id: string;
  eventId: string;
  name: string;
  theme: string;
  vibeTags: string[];
  emotionalEnergy: string;
  conversationStyle: string;
  members: CohortMember[];
  createdAt: string;
};

export type CohortMember = {
  id: string;
  cohortId: string;
  applicationId: string;
  attendeeName: string;
  attendeeEmail: string;
  compatibilityScore: number;
  addedAt: string;
};

export type Invitation = {
  id: string;
  eventId: string;
  applicationId: string;
  attendeeEmail: string;
  attendeeName: string;
  channel: "email" | "sms" | "whatsapp" | "push";
  status: "draft" | "sent" | "opened" | "accepted" | "declined" | "expired";
  personalizedCopy: string;
  sentAt?: string;
  respondedAt?: string;
};

export type AppNotification = {
  id: string;
  email: string;
  title: string;
  body: string;
  createdAt: string;
  read?: boolean;
  category: "status" | "invite" | "connection" | "event" | "system";
  eventId?: string;
};
