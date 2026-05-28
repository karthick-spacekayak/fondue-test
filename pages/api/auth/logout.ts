import type { NextApiRequest, NextApiResponse } from "next";
import { clearAuthCookie, getBaseUrl } from "@/lib/auth";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  clearAuthCookie(res);
  res.redirect(getBaseUrl(req));
}
