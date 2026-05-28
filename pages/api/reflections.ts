import type { NextApiRequest, NextApiResponse } from "next";
import { saveEventReflection } from "@/lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const body = req.body as {
    applicationId?: string;
    eventId?: string;
    message?: string;
    reply?: string;
  };

  const applicationId = body.applicationId?.trim();
  const eventId = body.eventId?.trim();
  const message = body.message?.trim();
  const reply = body.reply?.trim();

  if (!applicationId || !eventId || !message || !reply) {
    res.status(400).json({ error: "Application, event, message, and reply are required." });
    return;
  }

  try {
    const result = await saveEventReflection({ applicationId, eventId, message, reply });
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : "Could not save reflection."
    });
  }
}
