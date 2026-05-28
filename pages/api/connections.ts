import type { NextApiRequest, NextApiResponse } from "next";
import { saveConnectionInterests } from "@/lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const body = req.body as {
    applicationId?: string;
    eventId?: string;
    interests?: { applicationId?: string; attendeeEmail?: string; attendeeName?: string }[];
  };

  const applicationId = body.applicationId?.trim();
  const eventId = body.eventId?.trim();
  const rawInterests = Array.isArray(body.interests) ? body.interests : [];

  if (!applicationId || !eventId || !rawInterests.length) {
    res.status(400).json({ error: "Application, event, and at least one interest are required." });
    return;
  }

  const interests = rawInterests
    .map((item) => ({
      applicationId: item.applicationId?.trim() || "",
      attendeeEmail: item.attendeeEmail?.trim() || "",
      attendeeName: item.attendeeName?.trim() || ""
    }))
    .filter((item) => item.applicationId);

  if (!interests.length) {
    res.status(400).json({ error: "Valid attendee IDs are required." });
    return;
  }

  try {
    const result = await saveConnectionInterests({ applicationId, eventId, interests });
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : "Could not save connections."
    });
  }
}
