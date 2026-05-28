import type { NextApiRequest, NextApiResponse } from "next";
import { getBaseUrl, redirectHomeWithError, setAuthCookie, verifyOAuthState } from "@/lib/auth";
import type { AuthProfile } from "@/lib/types";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${getBaseUrl(req)}/api/auth/google/callback`;

  if (!code || !verifyOAuthState(req, "google", state)) {
    redirectHomeWithError(req, res, "Google login failed state validation.");
    return;
  }

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri
      })
    });

    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) throw new Error(token.error_description || "Token exchange failed.");

    const profileResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` }
    });
    const googleProfile = await profileResponse.json();
    if (!profileResponse.ok) throw new Error("Unable to fetch Google profile.");

    const profile: AuthProfile = {
      provider: "google",
      providerId: String(googleProfile.sub || ""),
      name: String(googleProfile.name || ""),
      email: String(googleProfile.email || ""),
      picture: typeof googleProfile.picture === "string" ? googleProfile.picture : undefined,
      emailVerified: Boolean(googleProfile.email_verified)
    };

    setAuthCookie(res, profile);
    res.redirect(`${getBaseUrl(req)}/?auth=google`);
  } catch (error) {
    redirectHomeWithError(req, res, error instanceof Error ? error.message : "Google login failed.");
  }
}
