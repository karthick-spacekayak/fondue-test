import type { NextApiRequest, NextApiResponse } from "next";
import { getBaseUrl, makeOAuthState, redirectHomeWithError, setOAuthStateCookie } from "@/lib/auth";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const clientId = process.env.INSTAGRAM_CLIENT_ID;
  const redirectUri = process.env.INSTAGRAM_REDIRECT_URI || `${getBaseUrl(req)}/api/auth/instagram/callback`;

  if (!clientId || !process.env.INSTAGRAM_CLIENT_SECRET) {
    redirectHomeWithError(req, res, "Instagram verification is not configured. Add INSTAGRAM_CLIENT_ID and INSTAGRAM_CLIENT_SECRET.");
    return;
  }

  const state = makeOAuthState("instagram");
  setOAuthStateCookie(res, state);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: process.env.INSTAGRAM_SCOPES || "instagram_business_basic",
    state
  });

  res.redirect(`https://www.instagram.com/oauth/authorize?${params.toString()}`);
}
