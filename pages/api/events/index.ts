import type { NextApiRequest, NextApiResponse } from "next";
import type { EventDraft } from "@/lib/types";
import { isAdminEmail } from "@/lib/admin";
import { createEvent, listEvents } from "@/lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const email = typeof req.query.email === "string" ? req.query.email : undefined;
      const result = await listEvents(email);
      res.status(200).json(result);
      return;
    }

    if (req.method === "POST") {
      const body = req.body as { adminEmail?: string; event?: EventDraft };
      if (!isAdminEmail(body.adminEmail)) {
        res.status(403).json({ error: "Admin email is not allowed." });
        return;
      }

      const draft = body.event;
      if (!draft?.title?.trim() || !draft?.startsAt?.trim()) {
        res.status(400).json({ error: "Event title and date are required." });
        return;
      }

      const result = await createEvent(draft);
      res.status(200).json(result);
      return;
    }

    res.setHeader("Allow", "GET, POST");
    res.status(405).json({ error: "Method not allowed." });
  } catch (error) {
    res.status(500).json({
      error: "Event database operation failed.",
      detail: error instanceof Error ? error.message : "Unknown error"
    });
  }
}
