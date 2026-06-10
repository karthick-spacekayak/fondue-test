import type { NextApiRequest, NextApiResponse } from "next";
import { getRubricConfig, weightPercent } from "@/lib/rubric";
import type { AIReview, ApplicantForm, Decision, SocialEnergy } from "@/lib/types";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "8mb"
    }
  }
};

const geminiEndpoint = "https://generativelanguage.googleapis.com/v1beta/models";

const reviewSchema = {
  type: "OBJECT",
  properties: {
    intent_score: { type: "NUMBER" },
    emotional_availability: { type: "NUMBER" },
    relationship_readiness: { type: "NUMBER" },
    application_quality: { type: "NUMBER" },
    social_energy: { type: "STRING", enum: ["introvert", "balanced", "extrovert"] },
    profile_name_match_score: { type: "NUMBER" },
    photo_verification_score: { type: "NUMBER" },
    face_match_score: { type: "NUMBER" },
    face_match_verdict: {
      type: "STRING",
      enum: ["same_person", "likely_same", "uncertain", "likely_different", "different_person", "insufficient_data"]
    },
    face_match_notes: { type: "STRING" },
    verification_score: { type: "NUMBER" },
    verification_risk_score: { type: "NUMBER" },
    values: { type: "ARRAY", items: { type: "STRING" } },
    decision: { type: "STRING", enum: ["accept", "reject", "waitlist", "needs_more_info"] },
    confidence: { type: "NUMBER" },
    summary: { type: "STRING" },
    decision_rationale: { type: "STRING" },
    evaluator_character: { type: "STRING" },
    evaluator_agents: { type: "ARRAY", items: { type: "STRING" } },
    suggested_next_step: { type: "STRING" },
    profile_verification_notes: { type: "ARRAY", items: { type: "STRING" } },
    photo_verification_notes: { type: "ARRAY", items: { type: "STRING" } },
    verification_weightage: { type: "ARRAY", items: { type: "STRING" } },
    decision_weightage: { type: "ARRAY", items: { type: "STRING" } },
    safety_flags: { type: "ARRAY", items: { type: "STRING" } },
    reviewer_notes: { type: "ARRAY", items: { type: "STRING" } }
  },
  required: [
    "intent_score",
    "emotional_availability",
    "relationship_readiness",
    "application_quality",
    "social_energy",
    "profile_name_match_score",
    "photo_verification_score",
    "face_match_score",
    "face_match_verdict",
    "face_match_notes",
    "verification_score",
    "verification_risk_score",
    "values",
    "decision",
    "confidence",
    "summary",
    "decision_rationale",
    "evaluator_character",
    "evaluator_agents",
    "suggested_next_step",
    "profile_verification_notes",
    "photo_verification_notes",
    "verification_weightage",
    "decision_weightage",
    "safety_flags",
    "reviewer_notes"
  ]
};

type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  const form = (req.body as { form?: ApplicantForm })?.form;
  if (!form) {
    res.status(400).json({ error: "Missing application form." });
    return;
  }

  const validationError = validateApplication(form);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  if (!apiKey) {
    const review = normalizeReview({}, form);
    res.status(200).json({ review, model: "local-rubric", provider: "local" });
    return;
  }

  const parts = buildGeminiParts(form);
  const response = await fetch(`${geminiEndpoint}/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.15,
        responseMimeType: "application/json",
        responseSchema: reviewSchema
      }
    })
  });

  if (!response.ok) {
    const review = normalizeReview({}, form);
    res.status(200).json({ review, model: "local-rubric-fallback", provider: "local", note: `Gemini returned ${response.status}; fell back to local rubric.` });
    return;
  }

  const payload = await response.json();
  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (typeof text !== "string" || !text.trim()) {
    const review = normalizeReview({}, form);
    res.status(200).json({ review, model: "local-rubric-fallback", provider: "local", note: "Gemini returned empty body; fell back to local rubric." });
    return;
  }

  try {
    const review = normalizeReview(JSON.parse(text), form);
    res.status(200).json({ review, model, provider: "gemini" });
  } catch {
    const review = normalizeReview({}, form);
    res.status(200).json({ review, model: "local-rubric-fallback", provider: "local", note: "Gemini JSON did not parse; fell back to local rubric." });
  }
}

function validateApplication(form: ApplicantForm) {
  if (!form.name?.trim()) return "Name is required.";
  if (!form.email?.trim()) return "Email is required.";
  if (!form.age?.trim()) return "Age is required.";
  if (!form.datingExperience?.trim()) return "Dating experience answer is required.";
  if (!form.lookingFor?.trim()) return "Fondue intent answer is required.";
  if (!form.partnerValues?.trim()) return "Values answer is required.";
  if (!form.profilePhotoDataUrl?.trim()) return "Profile photo upload is required.";
  if (!form.photoDataUrl?.trim()) return "Live camera photo is required.";
  if (!form.consent) return "AI processing consent is required.";
  return "";
}

function buildGeminiParts(form: ApplicantForm): GeminiPart[] {
  const parts: GeminiPart[] = [{ text: buildReviewPrompt(form) }];
  const profileImage = parseDataUrl(form.profilePhotoDataUrl);
  const cameraImage = parseDataUrl(form.photoDataUrl);
  if (profileImage) parts.push({ inline_data: { mime_type: profileImage.mimeType, data: profileImage.data } });
  if (cameraImage) parts.push({ inline_data: { mime_type: cameraImage.mimeType, data: cameraImage.data } });
  return parts;
}

function parseDataUrl(value: string) {
  const match = value.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1] === "image/jpg" ? "image/jpeg" : match[1], data: match[2] };
}

function buildReviewPrompt(form: ApplicantForm) {
  const withoutImage = {
    ...form,
    profilePhotoDataUrl: form.profilePhotoDataUrl ? "[uploaded profile image attached first]" : "",
    photoDataUrl: form.photoDataUrl ? "[live camera image attached second]" : ""
  };

  const rubric = getRubricConfig();

  return `You are Fondue's AI application review assistant for a curated, real-world dating community.

Return only the JSON object requested by the schema. This is an admin recommendation only. The applicant must not see these scores.

Base founder-taste prompt:
${rubric.base_prompt}

Evaluator config:
${JSON.stringify(rubric, null, 2)}

Use the configured agents as separate internal evaluator personas, not generic scoring labels. Each agent has a personality, taste, skepticism, and approval question. Let those personas critique the same applicant from their own angle, then synthesize one final recommendation using the founder taste profile as the top-level taste model.

When filling evaluator_agents, return one compact verdict per agent in this form:
"Agent Name (Personality): verdict - key reason".

Verification:
- If images are attached, the FIRST image is the uploaded profile picture and the SECOND image is the live camera capture. Assess whether each image is clear, current-looking, real-looking, and suitable for review.
- FACE MATCH (REQUIRED): Visually compare the FIRST image (uploaded profile) with the SECOND image (live camera). Decide whether they appear to be the same person, using ordinary visual cues a careful human reviewer would use — face shape, eyes, nose, mouth, hair, ears, skin tone, distinctive features, age range. Return:
  - face_match_score: 0.0 to 1.0 where 1.0 means strongly the same person and 0.0 means strongly a different person. 0.5 means truly uncertain.
  - face_match_verdict: one of "same_person" (>= 0.85), "likely_same" (0.65-0.85), "uncertain" (0.35-0.65), "likely_different" (0.15-0.35), "different_person" (< 0.15), or "insufficient_data" if either image is missing/unclear/obstructed/non-face/group photo.
  - face_match_notes: one short sentence stating the specific visual cues you used (e.g., "Face shape, hair, and eyes consistent across both images; lighting differs but features align.")
- Do NOT make a legal biometric identity claim. Frame this as visual consistency review for human admin, not a same-person biometric ID. If you cannot see a face clearly in either image, return "insufficient_data" with score 0.0.
- Compare the applicant's name with Google/LinkedIn login name, email name, LinkedIn URL, and Instagram handle. "Somewhat correct" is enough for a medium/high score.
- Do not claim web scraping or external profile lookup. You only have the submitted profile strings, OAuth profile, and optional OAuth profile picture URL.
- If an OAuth profile picture URL exists, note whether admin should compare it against the uploaded profile picture and live camera capture.
- Build a verification-risk triage using face match + name match + photo quality + account signals.

Application:
${JSON.stringify(withoutImage, null, 2)}`;
}

type FaceMatchVerdict = AIReview["face_match_verdict"];
const faceMatchVerdicts: FaceMatchVerdict[] = [
  "same_person",
  "likely_same",
  "uncertain",
  "likely_different",
  "different_person",
  "insufficient_data"
];

const REFERRAL_BONUS = 0.08;
const REFERRAL_CODE_PATTERN = /^[A-Z0-9-]{6,32}$/;

function hasValidReferralCode(form: ApplicantForm): boolean {
  const code = form.referralCode?.trim().toUpperCase() ?? "";
  return REFERRAL_CODE_PATTERN.test(code);
}

function normalizeReview(raw: Partial<AIReview>, form: ApplicantForm): AIReview {
  const rubric = evaluateApplication(form);
  const socialEnergy = enumValue<SocialEnergy>(raw.social_energy, ["introvert", "balanced", "extrovert"], rubric.socialEnergy);
  const profileNotes = mergeNotes(raw.profile_verification_notes, rubric.profileNotes);
  const photoNotes = mergeNotes(raw.photo_verification_notes, rubric.photoNotes);
  const safetyFlags = Array.from(new Set([...rubric.flags, ...stringArray(raw.safety_flags)]));
  const decision = guardedDecision(raw.decision, rubric);
  const confidence = guardedConfidence(raw.confidence, rubric);
  const profileScore = guardedScore(raw.profile_name_match_score, rubric.profileNameMatchScore);
  const photoScore = guardedScore(raw.photo_verification_score, rubric.photoVerificationScore);

  const hasBothPhotos = Boolean(form.profilePhotoDataUrl?.trim() && form.photoDataUrl?.trim());
  const rawFaceScore = score(raw.face_match_score);
  const faceVerdict: FaceMatchVerdict = !hasBothPhotos
    ? "insufficient_data"
    : enumValue<FaceMatchVerdict>(raw.face_match_verdict, faceMatchVerdicts, deriveFaceVerdict(rawFaceScore));
  const faceScore = !hasBothPhotos ? 0 : roundScore(rawFaceScore);
  const faceNotes = !hasBothPhotos
    ? "Both an uploaded profile photo and a live camera photo are required to run face match."
    : stringValue(raw.face_match_notes, faceMatchFallbackNote(faceVerdict));

  const verification = buildVerificationScore(form, profileScore, photoScore, faceScore, faceVerdict);
  const faceFlags = buildFaceMatchFlags(faceVerdict, hasBothPhotos);

  const referralValid = hasValidReferralCode(form);
  const referralBonus = referralValid ? REFERRAL_BONUS : 0;
  const referralNote = referralValid
    ? `Referred via community code "${form.referralCode.trim().toUpperCase()}" — bonus applied.`
    : "";

  const combinedFlags = Array.from(new Set([...safetyFlags, ...faceFlags]));
  const reviewerNotes = buildReviewerNotes(raw.reviewer_notes, decision, rubric);
  if (referralNote) reviewerNotes.unshift(referralNote);

  return {
    intent_score: roundScore(Math.min(1, guardedScore(raw.intent_score, rubric.intentScore) + referralBonus)),
    emotional_availability: guardedScore(raw.emotional_availability, rubric.emotionalAvailability),
    relationship_readiness: guardedScore(raw.relationship_readiness, rubric.relationshipReadiness),
    application_quality: rubric.applicationQuality,
    social_energy: socialEnergy,
    profile_name_match_score: profileScore,
    photo_verification_score: photoScore,
    face_match_score: faceScore,
    face_match_verdict: faceVerdict,
    face_match_notes: faceNotes,
    verification_score: roundScore(Math.min(1, verification.score + referralBonus * 0.5)),
    verification_risk_score: roundScore(Math.max(0, verification.risk - referralBonus * 0.5)),
    values: deriveValues(raw.values, form),
    decision,
    confidence,
    summary: buildSummary(raw.summary, decision, rubric),
    decision_rationale: buildRationale(raw.decision_rationale, decision, rubric),
    evaluator_character: buildEvaluatorCharacter(raw.evaluator_character, decision, rubric),
    evaluator_agents: buildEvaluatorAgents(raw.evaluator_agents),
    suggested_next_step: buildSuggestedNextStep(raw.suggested_next_step, decision, rubric),
    profile_verification_notes: profileNotes,
    photo_verification_notes: photoNotes,
    verification_weightage: verification.weightage,
    decision_weightage: buildDecisionWeightage(rubric, verification.score),
    safety_flags: combinedFlags,
    reviewer_notes: reviewerNotes
  };
}

function deriveFaceVerdict(faceScore: number): FaceMatchVerdict {
  if (faceScore >= 0.85) return "same_person";
  if (faceScore >= 0.65) return "likely_same";
  if (faceScore >= 0.35) return "uncertain";
  if (faceScore >= 0.15) return "likely_different";
  return "different_person";
}

function faceMatchFallbackNote(verdict: FaceMatchVerdict) {
  const map: Record<FaceMatchVerdict, string> = {
    same_person: "Visual features align consistently across both images.",
    likely_same: "Most visual features align; minor variation in lighting or angle.",
    uncertain: "Visual features partially align; admin should review manually.",
    likely_different: "Visual features differ enough to warrant a closer admin look.",
    different_person: "Visual features differ substantially across the two images.",
    insufficient_data: "Could not perform face match reliably from the provided images."
  };
  return map[verdict];
}

function buildFaceMatchFlags(verdict: FaceMatchVerdict, hasBothPhotos: boolean): string[] {
  if (!hasBothPhotos) return ["Face match skipped: profile photo or live capture missing"];
  if (verdict === "different_person") return ["Face match indicates different person"];
  if (verdict === "likely_different") return ["Face match leans toward different person"];
  if (verdict === "insufficient_data") return ["Face match inconclusive: face not clearly visible"];
  return [];
}

function evaluateApplication(form: ApplicantForm) {
  const age = Number.parseInt(form.age, 10);
  const textQualities = [
    answerQuality(form.workWonder),
    answerQuality(form.datingExperience),
    answerQuality(form.lookingFor),
    answerQuality(form.partnerValues),
    answerQuality(form.friendDescriptors),
    answerQuality(form.irlSocialActivity)
  ];
  const importantQualities = textQualities.slice(1, 4);
  const longAnswerQuality = average(textQualities.map((quality) => quality.score));
  const coreAnswerQuality = average(importantQualities.map((quality) => quality.score));
  const gibberishCount = textQualities.filter((quality) => quality.isGibberish).length;
  const hasGibberish = gibberishCount >= 2 || importantQualities.some((quality) => quality.isGibberish);
  const completeness = completionScore(form);
  const socialEnergy = inferSocialEnergy(form.irlSocialActivity, form.scenes);
  const profileNameMatchScore = profileNameMatch(form);
  const profilePhotoScore = form.profilePhotoDataUrl || form.authPicture ? 0.68 : 0.12;
  const liveCameraScore = form.photoDataUrl ? 0.72 : 0.12;
  const photoVerificationScore = roundScore(clamp(profilePhotoScore * 0.45 + liveCameraScore * 0.55, 0, 1));
  const verificationScore = buildVerificationScore(form, profileNameMatchScore, photoVerificationScore).score;
  const strongIntent = keywordScore(`${form.lookingFor} ${form.partnerValues}`, [
    "intentional",
    "serious",
    "long-term",
    "relationship",
    "commitment",
    "partner",
    "marriage",
    "values",
    "growth",
    "in-person",
    "real life"
  ]);
  const casualIntent = keywordScore(`${form.lookingFor} ${form.datingExperience}`, [
    "casual",
    "hookup",
    "bored",
    "random",
    "party",
    "timepass",
    "nothing serious"
  ]);
  const valuesDepth = answerQuality(form.partnerValues).score;
  const selfAwareness = answerQuality(`${form.datingExperience} ${form.friendDescriptors}`).score;
  const profileCompleteness = Math.max(profileNameMatchScore, form.instagram.trim() || form.linkedin.trim() ? 0.52 : 0.2);
  const scoreWeights = getRubricConfig().local_score_weights;

  const applicationQuality = roundScore(
    hasGibberish
      ? Math.min(0.28, coreAnswerQuality)
      : coreAnswerQuality * scoreWeights.application_quality.core_answers +
        longAnswerQuality * scoreWeights.application_quality.all_long_answers +
        completeness * scoreWeights.application_quality.completeness +
        profileCompleteness * scoreWeights.application_quality.profile_completeness +
        photoVerificationScore * scoreWeights.application_quality.photo_quality
  );
  const intentScore = roundScore(
    clamp(
      coreAnswerQuality * scoreWeights.intent_score.core_answers +
        strongIntent * scoreWeights.intent_score.strong_intent_keywords +
        valuesDepth * scoreWeights.intent_score.values_depth -
        casualIntent * scoreWeights.intent_score.casual_intent_penalty,
      0,
      1
    )
  );
  const emotionalAvailability = roundScore(
    clamp(
      selfAwareness * scoreWeights.emotional_availability.self_awareness +
        valuesDepth * scoreWeights.emotional_availability.values_depth +
        keywordScore(form.friendDescriptors, ["kind", "warm", "honest", "curious", "sincere", "open", "empathetic"]) *
          scoreWeights.emotional_availability.friend_descriptor_keywords,
      0,
      1
    )
  );
  const relationshipReadiness = roundScore(
    clamp(
      intentScore * scoreWeights.relationship_readiness.intent +
        valuesDepth * scoreWeights.relationship_readiness.values_depth +
        coreAnswerQuality * scoreWeights.relationship_readiness.core_answers -
        casualIntent * scoreWeights.relationship_readiness.casual_intent_penalty,
      0,
      1
    )
  );
  const confidence = roundScore(
    hasGibberish ? Math.min(0.24, applicationQuality) : clamp(applicationQuality * 0.68 + completeness * 0.2 + Math.max(profileNameMatchScore, photoVerificationScore) * 0.12, 0, 0.95)
  );
  const flags: string[] = [];
  const profileNotes: string[] = [];
  const photoNotes: string[] = [];

  if (!Number.isFinite(age) || age < 18) flags.push("18+ eligibility failure");
  if (hasGibberish) flags.push("Core answers appear to be gibberish or non-answers");
  if (coreAnswerQuality < 0.42 && !hasGibberish) flags.push("Core answers are too thin for a confident decision");
  if (completionScore(form) < 0.7) flags.push("Application is missing important context");
  if (casualIntent > 0.34) flags.push("Intent language appears low-commitment");
  if (!form.profilePhotoDataUrl && !form.authPicture) {
    flags.push("No uploaded or connected profile photo provided");
    photoNotes.push("No profile photo was submitted, so admin cannot compare the intended profile image with the live capture.");
  } else {
    photoNotes.push("Applicant has an uploaded or connected profile photo available for review.");
  }
  if (!form.photoDataUrl) {
    flags.push("No live camera photo provided");
    photoNotes.push("No live camera photo was submitted, so admin cannot visually review the applicant.");
  } else {
    photoNotes.push("Applicant submitted a live camera capture for Gemini quality check and manual admin review.");
  }
  const connectedPictures = form.verificationConnections.filter((connection) => connection.picture).length;
  if (form.authPicture || connectedPictures > 0) {
    photoNotes.push("OAuth or connected profile photo is available for manual side-by-side admin review.");
  }
  if (!form.instagram.trim() && !form.linkedin.trim() && !form.authName.trim() && !form.verificationConnections.length) {
    flags.push("No social or connected profile signal provided");
    profileNotes.push("No Instagram, LinkedIn, Google login, or connected verification profile is available for name matching.");
  } else if (profileNameMatchScore < 0.34) {
    flags.push("Submitted social/OAuth names do not strongly resemble applicant name");
    profileNotes.push("The available profile strings have weak similarity to the applicant name.");
  } else {
    profileNotes.push("At least one submitted profile signal resembles the applicant name.");
  }
  if (verificationScore < 0.45) flags.push("Verification risk is high enough to require more information");

  return {
    age,
    applicationQuality,
    confidence,
    emotionalAvailability,
    flags,
    hasGibberish,
    intentScore,
    photoNotes,
    photoVerificationScore,
    profileNameMatchScore,
    profileNotes,
    relationshipReadiness,
    socialEnergy,
    verificationScore
  };
}

function guardedDecision(rawDecision: unknown, rubric: ReturnType<typeof evaluateApplication>): Decision {
  const thresholds = getRubricConfig().thresholds;
  if (!Number.isFinite(rubric.age) || rubric.age < 18) return "reject";
  if (rubric.hasGibberish) return "reject";
  if (rubric.applicationQuality < thresholds.reject.quality_below) return "reject";
  if (
    rubric.photoVerificationScore < thresholds.needs_more_info.photo_below ||
    rubric.profileNameMatchScore < thresholds.needs_more_info.profile_match_below ||
    rubric.verificationScore < thresholds.needs_more_info.verification_below
  ) {
    return "needs_more_info";
  }
  if (
    rubric.applicationQuality < thresholds.needs_more_info.quality_below ||
    rubric.confidence < thresholds.needs_more_info.confidence_below
  ) {
    return "needs_more_info";
  }
  if (
    rubric.intentScore >= thresholds.accept.intent_min &&
    rubric.relationshipReadiness >= thresholds.accept.readiness_min &&
    rubric.applicationQuality >= thresholds.accept.quality_min &&
    rubric.verificationScore >= thresholds.accept.verification_min
  ) {
    return "accept";
  }
  if (
    rubric.intentScore >= thresholds.waitlist.intent_min &&
    rubric.applicationQuality >= thresholds.waitlist.quality_min
  ) {
    return "waitlist";
  }
  return enumValue<Decision>(rawDecision, ["accept", "reject", "waitlist", "needs_more_info"], "needs_more_info");
}

function guardedConfidence(rawConfidence: unknown, rubric: ReturnType<typeof evaluateApplication>) {
  if (rubric.hasGibberish) return Math.min(0.24, score(rawConfidence), rubric.confidence);
  if (rubric.applicationQuality < 0.45) return Math.min(0.44, score(rawConfidence), rubric.confidence);
  return roundScore(clamp(score(rawConfidence) * 0.3 + rubric.confidence * 0.7, 0, 0.95));
}

function guardedScore(rawValue: unknown, rubricValue: number) {
  return roundScore(clamp(score(rawValue) * 0.35 + rubricValue * 0.65, 0, 1));
}

function buildSummary(rawSummary: unknown, decision: Decision, rubric: ReturnType<typeof evaluateApplication>) {
  if (rubric.hasGibberish) return "The application contains non-human or unusable answers, so it should not progress.";
  const fallback = {
    accept: "The application is coherent, complete, and intentional enough for admin approval.",
    reject: "The application does not meet Fondue's intake bar.",
    waitlist: "The applicant seems real and reasonable but is not a strong immediate room fit.",
    needs_more_info: "The application needs more verification or clearer context before a reliable decision."
  };
  return stringValue(rawSummary, fallback[decision]);
}

function buildRationale(rawRationale: unknown, decision: Decision, rubric: ReturnType<typeof evaluateApplication>) {
  if (rubric.hasGibberish) return "Rejected because core answers look like gibberish, repeated filler, or non-answers.";
  return stringValue(
    rawRationale,
    `Decision ${decision} based on quality ${percent(rubric.applicationQuality)}, intent ${percent(rubric.intentScore)}, readiness ${percent(rubric.relationshipReadiness)}, profile match ${percent(rubric.profileNameMatchScore)}, photo signal ${percent(rubric.photoVerificationScore)}, verification ${percent(rubric.verificationScore)}, and confidence ${percent(rubric.confidence)}.`
  );
}

function buildEvaluatorCharacter(rawCharacter: unknown, decision: Decision, rubric: ReturnType<typeof evaluateApplication>) {
  const config = getRubricConfig();
  const stance = {
    accept: `${config.evaluator_character.name}: warm-selective approval. The applicant reads as real, intentional, reflective, and ready enough for a Fondue room.`,
    reject: `${config.evaluator_character.name}: protective rejection. The application fails the configured bar for safety, coherence, age, or usable human signal.`,
    waitlist: `${config.evaluator_character.name}: selective waitlist. The applicant seems real, but the signal is not vivid or aligned enough for an early room.`,
    needs_more_info: `${config.evaluator_character.name}: verification-first hold. The applicant may be viable, but the profile/photo/intent evidence is incomplete.`
  };

  if (rubric.hasGibberish) {
    return "Protective rejection: the evaluator treats gibberish and non-answers as below the Fondue intake bar.";
  }

  return stringValue(rawCharacter, stance[decision]);
}

function buildEvaluatorAgents(rawAgents: unknown) {
  const configured = getRubricConfig().agents.map((agent) => {
    return `${agent.name} (${agent.personality}): ${agent.approval_question} Focus: ${agent.focus}`;
  });
  const raw = stringArray(rawAgents);
  return raw.length ? raw.slice(0, 8) : configured;
}

function buildSuggestedNextStep(rawSuggestion: unknown, decision: Decision, rubric: ReturnType<typeof evaluateApplication>) {
  if (rubric.hasGibberish) return "Reject or ask the applicant to resubmit with meaningful answers.";
  if (rubric.photoVerificationScore < 0.25) return "Ask for both a clear profile photo and a live camera capture before final approval.";
  if (rubric.profileNameMatchScore < 0.34) return "Ask the applicant to confirm LinkedIn or Instagram profile details.";
  const fallback = {
    accept: "Approve, then complete manual social/photo review before inviting to a relevant room.",
    reject: "Reject the application and keep the decision note for audit.",
    waitlist: "Waitlist and revisit when there is a stronger room fit.",
    needs_more_info: "Ask for clearer intent, values, or verification details."
  };
  return stringValue(rawSuggestion, fallback[decision]);
}

function buildReviewerNotes(rawNotes: unknown, decision: Decision, rubric: ReturnType<typeof evaluateApplication>) {
  const required = [
    `Local rubric: quality ${percent(rubric.applicationQuality)}, confidence ${percent(rubric.confidence)}.`,
    `Verification triage: ${percent(rubric.verificationScore)}.`,
    `Guardrailed decision: ${decision}.`
  ];
  if (rubric.flags.length) required.push(`Flags: ${rubric.flags.join("; ")}.`);
  return Array.from(new Set([...required, ...stringArray(rawNotes)])).slice(0, 9);
}

function buildVerificationScore(
  form: ApplicantForm,
  profileScore: number,
  photoScore: number,
  faceMatchScore: number = 0,
  faceMatchVerdict: FaceMatchVerdict = "insufficient_data"
) {
  const weights = getRubricConfig().verification_weights;
  const oauthScore = form.authProvider === "google" && (form.authName.trim() || form.authEmail.trim()) ? 1 : 0.25;
  const connectedProviders = new Set(form.verificationConnections.map((connection) => connection.provider));
  const connectedScore = connectedProviders.has("linkedin") && connectedProviders.has("instagram")
    ? 1
    : connectedProviders.has("linkedin") || connectedProviders.has("instagram")
      ? 0.72
      : 0;
  const socialScore = form.instagram.trim() && form.linkedin.trim() ? 1 : form.instagram.trim() || form.linkedin.trim() ? 0.65 : 0;
  const oauthPictureScore =
    form.profilePhotoDataUrl?.trim() || form.authPicture.trim() || form.verificationConnections.some((connection) => connection.picture)
      ? 1
      : 0;
  const emailScore = form.authEmailVerified ? 1 : form.authProvider === "google" ? 0.75 : 0.35;

  // Reallocate the previously-unused face_match weight (default 0.18 if configured, else 0.15).
  const faceWeight = Number.isFinite(weights.automatic_face_match) && weights.automatic_face_match > 0
    ? weights.automatic_face_match
    : 0.15;

  const weighted =
    photoScore * weights.live_camera_photo +
    oauthScore * weights.google_login +
    connectedScore * weights.connected_linkedin_instagram +
    profileScore * weights.name_match +
    socialScore * weights.typed_social_links +
    emailScore * weights.google_email_verification +
    oauthPictureScore * weights.profile_photo_available +
    faceMatchScore * faceWeight;
  const scoreValue = roundScore(clamp(weighted, 0, 1));

  return {
    risk: roundScore(1 - scoreValue),
    score: scoreValue,
    weightage: [
      `${weightPercent(weights.live_camera_photo)} live camera photo quality/presence: ${percent(photoScore)}.`,
      `${weightPercent(weights.google_login)} Google login/account signal: ${percent(oauthScore)}.`,
      `${weightPercent(weights.connected_linkedin_instagram)} connected LinkedIn/Instagram verification profiles: ${percent(connectedScore)}.`,
      `${weightPercent(weights.name_match)} name match across Google/email/social/connected profiles: ${percent(profileScore)}.`,
      `${weightPercent(weights.typed_social_links)} typed Instagram/LinkedIn link coverage: ${percent(socialScore)}.`,
      `${weightPercent(weights.google_email_verification)} Google email verification/account signal: ${percent(emailScore)}.`,
      `${weightPercent(weights.profile_photo_available)} uploaded/OAuth profile photo available for comparison: ${percent(oauthPictureScore)}.`,
      `${weightPercent(faceWeight)} face match (Gemini visual consistency): ${percent(faceMatchScore)} — verdict: ${faceMatchVerdict.replaceAll("_", " ")}.`
    ]
  };
}

function buildDecisionWeightage(rubric: ReturnType<typeof evaluateApplication>, verificationScore: number) {
  const weights = getRubricConfig().decision_weights;
  return [
    `${weightPercent(weights.answer_quality)} answer quality and specificity: ${percent(rubric.applicationQuality)}.`,
    `${weightPercent(weights.intent)} relationship intent: ${percent(rubric.intentScore)}.`,
    `${weightPercent(weights.relationship_readiness)} relationship readiness: ${percent(rubric.relationshipReadiness)}.`,
    `${weightPercent(weights.emotional_availability)} emotional availability: ${percent(rubric.emotionalAvailability)}.`,
    `${weightPercent(weights.verification)} verification triage: ${percent(verificationScore)}.`,
    `${weightPercent(weights.completeness_consistency)} completeness and consistency already included through local guardrails.`,
    "Hard gates override weights: under 18, gibberish, unsafe intent, or high verification risk can reject or require more info."
  ];
}

function completionScore(form: ApplicantForm) {
  const fields = [
    form.name,
    form.email,
    form.age,
    form.identity,
    form.orientation,
    form.cityState,
    form.workWonder,
    form.scenes.length ? "scenes" : "",
    form.relationshipStatus,
    form.datingExperience,
    form.lookingFor,
    form.partnerValues,
    form.friendDescriptors,
    form.irlSocialActivity,
    form.profilePhotoDataUrl || form.authPicture,
    form.photoDataUrl,
    form.instagram || form.linkedin || form.authName
  ];
  return fields.filter((field) => String(field ?? "").trim().length > 1).length / fields.length;
}

function answerQuality(text: string) {
  const cleaned = text.trim().toLowerCase();
  const words = cleaned.match(/[a-zA-Z][a-zA-Z'-]*/g) ?? [];
  const uniqueWords = new Set(words);
  const letters = cleaned.match(/[a-z]/g) ?? [];
  const vowels = cleaned.match(/[aeiou]/g) ?? [];
  const gibberishWords = words.filter((word) => isGibberishWord(word));
  const repeatedTokenRatio = words.length ? 1 - uniqueWords.size / words.length : 1;
  const lengthScore = clamp(words.length / 24, 0, 1);
  const uniqueScore = words.length ? clamp(uniqueWords.size / Math.max(words.length * 0.72, 1), 0, 1) : 0;
  const vowelRatio = letters.length ? vowels.length / letters.length : 0;
  const vowelScore = clamp((vowelRatio - 0.18) / 0.18, 0, 1);
  const gibberishRatio = words.length ? gibberishWords.length / words.length : 1;
  const isGibberish =
    cleaned.length > 0 &&
    (words.length < 3 ||
      gibberishRatio > 0.32 ||
      repeatedTokenRatio > 0.58 ||
      /(.)\1{4,}/.test(cleaned) ||
      /\b(asdf|qwer|zxcv|jkl|lorem ipsum|test test|blah blah)\b/.test(cleaned));

  return {
    isGibberish,
    score: roundScore(isGibberish ? Math.min(0.22, lengthScore * uniqueScore * vowelScore) : lengthScore * 0.44 + uniqueScore * 0.32 + vowelScore * 0.24)
  };
}

function isGibberishWord(word: string) {
  if (word.length <= 3) return false;
  if (/(.)\1{3,}/.test(word)) return true;
  if (!/[aeiou]/.test(word) && word.length >= 5) return true;
  if (/^(asdf|qwer|zxcv|hjkl|sdfg|dfgh|test)+$/.test(word)) return true;
  return false;
}

function inferSocialEnergy(answer: string, scenes: string[]): SocialEnergy {
  const text = `${answer} ${scenes.join(" ")}`.toLowerCase();
  const introvert = keywordScore(text, ["quiet", "cozy", "book", "book club", "cafe", "one-on-one", "small group"]);
  const extrovert = keywordScore(text, ["bar", "cocktail", "party", "open mic", "fitness", "running", "community", "events"]);
  if (introvert > extrovert + 0.2) return "introvert";
  if (extrovert > introvert + 0.2) return "extrovert";
  return "balanced";
}

function profileNameMatch(form: ApplicantForm) {
  const nameTokens = tokenizeName(form.name);
  if (!nameTokens.length) return 0;
  const connectedCandidates = form.verificationConnections.flatMap((connection) => [
    connection.name,
    connection.username,
    connection.email ?? ""
  ]);
  const candidates = [form.authName, form.authEmail, form.email, form.linkedin, form.instagram, ...connectedCandidates].filter(Boolean);
  if (!candidates.length) return 0.18;

  const best = Math.max(
    ...candidates.map((candidate) => {
      const candidateTokens = tokenizeName(candidate);
      if (!candidateTokens.length) return 0;
      const hits = nameTokens.filter((token) =>
        candidateTokens.some((candidateToken) => candidateToken.includes(token) || token.includes(candidateToken))
      ).length;
      return hits / nameTokens.length;
    })
  );

  return roundScore(clamp(best, 0, 1));
}

function tokenizeName(value: string) {
  return value
    .toLowerCase()
    .replace(/https?:\/\/|www\.|linkedin\.com|instagram\.com|in\//g, " ")
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !["com", "utm", "source", "share", "campaign", "igsh"].includes(token));
}

function deriveValues(rawValues: unknown, form: ApplicantForm) {
  const values = stringArray(rawValues);
  if (values.length) return values.slice(0, 8);
  return form.partnerValues
    .split(/[,.;\n]+/)
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 6);
}

function mergeNotes(raw: unknown, fallback: string[]) {
  return Array.from(new Set([...fallback, ...stringArray(raw)])).slice(0, 6);
}

function keywordScore(text: string, words: string[]) {
  const normalized = text.toLowerCase();
  const hits = words.filter((word) => normalized.includes(word)).length;
  return clamp(hits / 4, 0, 1);
}

function average(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function roundScore(value: number) {
  return Math.round(value * 100) / 100;
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function score(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(Math.min(1, Math.max(0, parsed)) * 100) / 100;
}

function stringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function stringValue(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function enumValue<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && allowed.includes(value as T) ? (value as T) : fallback;
}
