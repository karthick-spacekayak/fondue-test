import type { NextApiRequest, NextApiResponse } from "next";
import { getBaseUrl, makeOAuthState, redirectHomeWithError, setOAuthStateCookie } from "@/lib/auth";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const redirectUri = process.env.LINKEDIN_REDIRECT_URI || `${getBaseUrl(req)}/api/auth/linkedin/callback`;

  if (!clientId || !process.env.LINKEDIN_CLIENT_SECRET) {
    redirectHomeWithError(req, res, "LinkedIn verification is not configured. Add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET.");
    return;
  }

  const state = makeOAuthState("linkedin");
  setOAuthStateCookie(res, state);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid profile email",
    state
  });

  res.redirect(`https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`);
}
