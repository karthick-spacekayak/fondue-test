import type { NextApiRequest, NextApiResponse } from "next";
import { getBaseUrl, redirectHomeWithError, setVerificationConnectionCookie, verifyOAuthState } from "@/lib/auth";
import type { VerificationConnection } from "@/lib/types";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const redirectUri = process.env.LINKEDIN_REDIRECT_URI || `${getBaseUrl(req)}/api/auth/linkedin/callback`;

  if (!code || !verifyOAuthState(req, "linkedin", state)) {
    redirectHomeWithError(req, res, "LinkedIn login failed state validation.");
    return;
  }

  try {
    const tokenResponse = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.LINKEDIN_CLIENT_ID || "",
        client_secret: process.env.LINKEDIN_CLIENT_SECRET || "",
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri
      })
    });

    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) throw new Error(token.error_description || "Token exchange failed.");

    const profileResponse = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` }
    });
    const linkedinProfile = await profileResponse.json();
    if (!profileResponse.ok) throw new Error("Unable to fetch LinkedIn profile.");

    const profile: VerificationConnection = {
      provider: "linkedin",
      providerId: String(linkedinProfile.sub || ""),
      username: "",
      name: String(linkedinProfile.name || ""),
      email: String(linkedinProfile.email || ""),
      picture: typeof linkedinProfile.picture === "string" ? linkedinProfile.picture : undefined,
      connectedAt: new Date().toISOString()
    };

    setVerificationConnectionCookie(req, res, profile);
    res.redirect(`${getBaseUrl(req)}/signup?connected=linkedin`);
  } catch (error) {
    redirectHomeWithError(req, res, error instanceof Error ? error.message : "LinkedIn verification failed.");
  }
}
