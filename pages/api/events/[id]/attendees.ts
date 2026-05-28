import type { NextApiRequest, NextApiResponse } from "next";
import { isAdminEmail } from "@/lib/admin";
import { addApplicantToEvent } from "@/lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res.status(405).json({ error: "Method not allowed." });
      return;
    }

    const eventId = typeof req.query.id === "string" ? req.query.id : "";
    const body = req.body as { adminEmail?: string; applicationId?: string };
    const applicationId = body.applicationId;
    if (!eventId || !applicationId) {
      res.status(400).json({ error: "Event id and application id are required." });
      return;
    }

    if (!isAdminEmail(body.adminEmail)) {
      res.status(403).json({ error: "Admin email is not allowed." });
      return;
    }

    const result = await addApplicantToEvent(eventId, applicationId);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: "Event attendee operation failed.",
      detail: error instanceof Error ? error.message : "Unknown error"
    });
  }
}
