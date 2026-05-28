import type { NextApiRequest, NextApiResponse } from "next";

const geminiEndpoint = "https://generativelanguage.googleapis.com/v1beta/models";

type ReturningAgentContext = {
  email?: string;
  name?: string;
  applicationStatus?: string;
  applicationSummary?: string;
  attendedEvents?: string[];
  profileSignals?: {
    socialEnergy?: string;
    values?: string[];
    relationshipReadiness?: number;
    emotionalAvailability?: number;
  };
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  if (!apiKey) {
    res.status(500).json({ error: "GEMINI_API_KEY is not configured." });
    return;
  }

  const body = req.body as { message?: string; context?: ReturningAgentContext };
  const message = body.message?.trim();
  if (!message) {
    res.status(400).json({ error: "Message is required." });
    return;
  }

  const response = await fetch(`${geminiEndpoint}/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: buildPrompt(message, body.context ?? {}) }]
        }
      ],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 360
      }
    })
  });

  if (!response.ok) {
    res.status(502).json({ error: "Returning user guide failed.", detail: (await response.text()).slice(0, 1000) });
    return;
  }

  const payload = await response.json();
  const reply = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  res.status(200).json({ reply: typeof reply === "string" ? reply.trim() : "I could not find the right words for that yet." });
}

function buildPrompt(message: string, context: ReturningAgentContext) {
  return `You are Fondue's post-room reflection guide for accepted members.

Tone:
- Warm, calm, intentional, concise.
- No hype, no clinical product language, no "users", "funnel", "engagement", or "algorithm" in user-facing copy.
- Help the person reflect after a Fondue room and gently refine how Fondue understands their rhythm, presence, and fit.
- Do not expose private admin scores, hidden recommendations, or other attendee personal details.
- Ask one thoughtful event-based question at a time when useful.
- Prefer questions about how the room felt, what kind of conversation stayed with them, what pace felt natural, what felt energizing or draining, and what they would want more or less of next time.
- Do not give romantic guarantees. Do not ask for private details about other attendees.
- If they have not attended a room, say this reflection opens after a Fondue room and keep the reply short.

Known context:
${JSON.stringify(context, null, 2)}

Question:
${message}`;
}
