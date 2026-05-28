import type { NextApiRequest, NextApiResponse } from "next";
import { readAuthProfile, readVerificationConnections } from "@/lib/auth";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.status(200).json({
    profile: readAuthProfile(req),
    verificationConnections: readVerificationConnections(req)
  });
}
