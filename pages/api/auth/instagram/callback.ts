import type { NextApiRequest, NextApiResponse } from "next";
import { getBaseUrl, redirectHomeWithError, setVerificationConnectionCookie, verifyOAuthState } from "@/lib/auth";
import type { VerificationConnection } from "@/lib/types";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const redirectUri = process.env.INSTAGRAM_REDIRECT_URI || `${getBaseUrl(req)}/api/auth/instagram/callback`;

  if (!code || !verifyOAuthState(req, "instagram", state)) {
    redirectHomeWithError(req, res, "Instagram verification failed state validation.");
    return;
  }

  try {
    const tokenResponse = await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: process.env.INSTAGRAM_CLIENT_ID || "",
        client_secret: process.env.INSTAGRAM_CLIENT_SECRET || "",
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri
      })
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) throw new Error(token.error_message || "Token exchange failed.");

    const profileResponse = await fetch(
      `https://graph.instagram.com/me?fields=id,username,profile_picture_url&access_token=${encodeURIComponent(token.access_token)}`
    );
    const profileData = await profileResponse.json();
    if (!profileResponse.ok) throw new Error(profileData.error?.message || "Unable to fetch Instagram profile.");

    const connection: VerificationConnection = {
      provider: "instagram",
      providerId: String(profileData.id || ""),
      username: String(profileData.username || ""),
      name: String(profileData.username || ""),
      picture: typeof profileData.profile_picture_url === "string" ? profileData.profile_picture_url : undefined,
      connectedAt: new Date().toISOString()
    };

    setVerificationConnectionCookie(req, res, connection);
    res.redirect(`${getBaseUrl(req)}/signup?connected=instagram`);
  } catch (error) {
    redirectHomeWithError(req, res, error instanceof Error ? error.message : "Instagram verification failed.");
  }
}
