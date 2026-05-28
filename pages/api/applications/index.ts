import type { NextApiRequest, NextApiResponse } from "next";
import type { ApplicantRecord } from "@/lib/types";
import { insertApplication, listApplications } from "@/lib/supabase";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "8mb"
    }
  }
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const email = typeof req.query.email === "string" ? req.query.email : undefined;
      const result = await listApplications(email);
      res.status(200).json(result);
      return;
    }

    if (req.method === "POST") {
      const record = (req.body as { record?: ApplicantRecord })?.record;
      if (!record) {
        res.status(400).json({ error: "Missing application record." });
        return;
      }

      const result = await insertApplication(record);
      res.status(200).json(result);
      return;
    }

    res.setHeader("Allow", "GET, POST");
    res.status(405).json({ error: "Method not allowed." });
  } catch (error) {
    res.status(500).json({
      error: "Application database operation failed.",
      detail: error instanceof Error ? error.message : "Unknown error"
    });
  }
}
