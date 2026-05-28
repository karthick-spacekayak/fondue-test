import type { NextApiRequest, NextApiResponse } from "next";
import { savePostEventFeedback } from "@/lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const body = req.body as {
    applicationId?: string;
    eventId?: string;
    rating?: number;
    comfortLevel?: number;
    energyLevel?: number;
    emotionalResponse?: string;
    whoTheyLiked?: string;
  };

  const applicationId = body.applicationId?.trim();
  const eventId = body.eventId?.trim();
  const rating = clampScale(body.rating);
  const comfortLevel = clampScale(body.comfortLevel);
  const energyLevel = clampScale(body.energyLevel);

  if (!applicationId || !eventId || !rating) {
    res.status(400).json({ error: "Application, event, and a rating are required." });
    return;
  }

  try {
    const result = await savePostEventFeedback({
      applicationId,
      eventId,
      rating,
      comfortLevel,
      energyLevel,
      emotionalResponse: body.emotionalResponse?.trim() || "",
      whoTheyLiked: body.whoTheyLiked?.trim() || ""
    });
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : "Could not save feedback."
    });
  }
}

function clampScale(value: unknown) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(5, Math.max(0, Math.round(numeric)));
}
