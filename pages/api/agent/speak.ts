import type { NextApiRequest, NextApiResponse } from "next";

const geminiEndpoint = "https://generativelanguage.googleapis.com/v1beta/models";
const elevenLabsEndpoint = "https://api.elevenlabs.io/v1/text-to-speech";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const text = (req.body as { text?: string }).text?.trim();
  if (!text) {
    res.status(400).json({ error: "Text is required." });
    return;
  }

  if (process.env.ELEVENLABS_API_KEY) {
    const audio = await speakWithElevenLabs(text);
    if (audio) {
      res.status(200).json(audio);
      return;
    }
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
  if (!apiKey) {
    res.status(500).json({ error: "GEMINI_API_KEY is not configured." });
    return;
  }

  const response = await fetch(`${geminiEndpoint}/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: process.env.GEMINI_TTS_VOICE || "Sulafat"
            }
          }
        }
      }
    })
  });

  if (!response.ok) {
    res.status(502).json({ error: "Voice response failed.", detail: (await response.text()).slice(0, 1000) });
    return;
  }

  const payload = await response.json();
  const part = payload?.candidates?.[0]?.content?.parts?.find((item: { inlineData?: { data?: string }; inline_data?: { data?: string } }) => item.inlineData?.data || item.inline_data?.data);
  const pcmBase64 = part?.inlineData?.data || part?.inline_data?.data;
  if (typeof pcmBase64 !== "string") {
    res.status(502).json({ error: "Gemini did not return audio." });
    return;
  }

  const wav = pcmToWav(Buffer.from(pcmBase64, "base64"));
  res.status(200).json({ audioDataUrl: `data:audio/wav;base64,${wav.toString("base64")}` });
}

async function speakWithElevenLabs(text: string) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb";
  const modelId = process.env.ELEVENLABS_TTS_MODEL || "eleven_multilingual_v2";
  if (!apiKey) return null;

  const response = await fetch(`${elevenLabsEndpoint}/${voiceId}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "xi-api-key": apiKey
    },
    body: JSON.stringify({
      model_id: modelId,
      text,
      voice_settings: {
        stability: 0.58,
        similarity_boost: 0.72,
        style: 0.18,
        use_speaker_boost: true
      }
    })
  });

  if (!response.ok) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  return { audioDataUrl: `data:audio/mpeg;base64,${bytes.toString("base64")}`, provider: "elevenlabs" };
}

function pcmToWav(pcm: Buffer) {
  const sampleRate = 24000;
  const channels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const blockAlign = channels * bitsPerSample / 8;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}
