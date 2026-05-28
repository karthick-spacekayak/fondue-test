import type { NextApiRequest, NextApiResponse } from "next";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "8mb"
    }
  }
};

const geminiEndpoint = "https://generativelanguage.googleapis.com/v1beta/models";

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

  const audio = parseDataUrl((req.body as { audioDataUrl?: string }).audioDataUrl ?? "");
  if (!audio) {
    res.status(400).json({ error: "Audio data URL is required." });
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
          parts: [
            { text: "Transcribe this voice note exactly. Return only the words spoken." },
            { inline_data: { mime_type: audio.mimeType, data: audio.data } }
          ]
        }
      ],
      generationConfig: {
        temperature: 0
      }
    })
  });

  if (!response.ok) {
    res.status(502).json({ error: "Voice transcription failed.", detail: (await response.text()).slice(0, 1000) });
    return;
  }

  const payload = await response.json();
  const transcript = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  res.status(200).json({ transcript: typeof transcript === "string" ? transcript.trim() : "" });
}

function parseDataUrl(value: string) {
  const match = value.match(/^data:(audio\/[a-z0-9.+-]+(?:;codecs=[^;,]+)?);base64,(.+)$/i);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}
