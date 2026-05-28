import type { NextApiRequest, NextApiResponse } from "next";
import type { ApplicationStatus } from "@/lib/types";
import { isAdminEmail } from "@/lib/admin";
import { updateApplicationStatus } from "@/lib/supabase";

const statuses: ApplicationStatus[] = ["applied", "accepted", "rejected", "waitlisted", "needs_more_info"];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "PATCH") {
    res.setHeader("Allow", "PATCH");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const id = typeof req.query.id === "string" ? req.query.id : "";
  const body = req.body as { adminEmail?: string; status?: ApplicationStatus };
  const status = body.status;

  if (!id || !status || !statuses.includes(status)) {
    res.status(400).json({ error: "Valid application id and status are required." });
    return;
  }

  if (!isAdminEmail(body.adminEmail)) {
    res.status(403).json({ error: "Admin email is not allowed." });
    return;
  }

  try {
    const result = await updateApplicationStatus(id, status);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: "Status update failed.",
      detail: error instanceof Error ? error.message : "Unknown error"
    });
  }
}
