# Fondue AI Rubric

## What The Agents Are

The app sends one Gemini request, but the prompt asks Gemini to evaluate through five internal personas:

- Intent Evaluator: relationship intent and Fondue fit.
- Readiness Evaluator: emotional availability, values, and accountability.
- Room Fit Evaluator: real-life social energy and contribution to a curated room.
- Verification Evaluator: Google, LinkedIn, Instagram, name, and photo triage.
- Safety Evaluator: underage, unsafe, spam, gibberish, or fake-looking applications.

They are not separate API calls yet. They are separate prompt personas inside the same structured review. This keeps the MVP fast and cheaper, while making the review logic visible in the admin console.

## Founder Taste Prompt

The base founder-taste prompt lives in `config/rubric.json` as `base_prompt` and `founder_taste_profile`.

It currently projects this taste:

- Approve applicants who feel real, specific, reflective, warm, values-driven, and serious about in-person dating.
- Hold applicants who may be real but need more identity, intent, photo, or social-context signal.
- Reject applicants who are underage, unsafe, hostile, incoherent, spammy, fake-looking, or low effort.

The source is the recoverable text patterns from `Fondue Data - Model Training.numbers`. It is not a trained model yet. To make it more founder-accurate, export the Numbers sheet to CSV and add approved/rejected labels; then the rubric can be calibrated against actual examples.

## What 0.35 Means

Scores and weights use decimal percentages:

- `0.35` means 35%.
- `0.2` means 20%.
- `1` means 100%.
- `0` means 0%.

Example from `decision_weights`:

```json
"answer_quality": 0.35
```

That means answer quality and specificity contribute 35% of the decision score before hard gates are applied.

## What Is Configurable

Edit `config/rubric.json` to change:

- `base_prompt`: the founder taste the AI should project.
- `founder_taste_profile`: approval, weak, and rejection signals.
- `agents`: each evaluator persona, focus, skepticism, and output fields.
- `verification_weights`: how much identity/account/photo signals matter.
- `decision_weights`: how much answers, intent, readiness, emotion, and verification matter.
- `thresholds`: when to accept, waitlist, ask for more info, or reject.
- `hard_gates`: rules that override weighted scores.

After editing, restart the dev server so Next picks up the config cleanly.

## Why Face Matching Is 0

`automatic_face_match` is set to `0` because this MVP should not automatically decide whether two faces are the same person.

The current flow does this instead:

- Applicant takes a live camera photo.
- Google, LinkedIn, and Instagram can provide account/name/profile-photo signals.
- Gemini checks photo quality and profile consistency.
- Admin can manually compare photos in the review console.

That gives a strong verification signal without making an automatic biometric identity decision.
