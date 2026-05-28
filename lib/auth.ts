import crypto from "crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import type { AuthProfile, AuthProvider, VerificationConnection, VerificationProvider } from "./types";

const authCookie = "fondue_auth";
const stateCookie = "fondue_oauth_state";
const verificationCookie = "fondue_verifications";

function secret() {
  return process.env.AUTH_STATE_SECRET || process.env.GEMINI_API_KEY || "fondue-dev-secret";
}

function base64url(value: string) {
  return Buffer.from(value).toString("base64url");
}

function fromBase64url(value: string) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(value: string) {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

function pack<T>(payload: T) {
  const encoded = base64url(JSON.stringify(payload));
  return `${encoded}.${sign(encoded)}`;
}

function unpack<T>(packed?: string): T | null {
  if (!packed) return null;
  const [encoded, signature] = packed.split(".");
  if (!encoded || !signature || sign(encoded) !== signature) return null;

  try {
    return JSON.parse(fromBase64url(encoded)) as T;
  } catch {
    return null;
  }
}

export function readCookie(req: NextApiRequest, name: string) {
  const cookies = req.headers.cookie?.split(";") ?? [];
  const prefix = `${name}=`;
  const found = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix));
  return found ? decodeURIComponent(found.slice(prefix.length)) : "";
}

export function getBaseUrl(req: NextApiRequest) {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (configured) return configured;

  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = req.headers["x-forwarded-proto"] || "http";
  return `${proto}://${Array.isArray(host) ? host[0] : host}`;
}

export function makeOAuthState(provider: AuthProvider | VerificationProvider) {
  return pack({
    provider,
    nonce: crypto.randomBytes(12).toString("hex"),
    createdAt: Date.now()
  });
}

export function verifyOAuthState(req: NextApiRequest, provider: AuthProvider | VerificationProvider, state: string) {
  if (!state || readCookie(req, stateCookie) !== state) return false;
  const parsed = unpack<{ provider: AuthProvider | VerificationProvider; createdAt: number }>(state);
  if (!parsed || parsed.provider !== provider) return false;
  return Date.now() - parsed.createdAt < 10 * 60 * 1000;
}

export function setOAuthStateCookie(res: NextApiResponse, state: string) {
  res.setHeader("Set-Cookie", `${stateCookie}=${encodeURIComponent(state)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=600`);
}

export function setAuthCookie(res: NextApiResponse, profile: AuthProfile) {
  const packed = pack(profile);
  res.setHeader("Set-Cookie", [
    `${authCookie}=${encodeURIComponent(packed)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`,
    `${stateCookie}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
  ]);
}

export function clearAuthCookie(res: NextApiResponse) {
  res.setHeader("Set-Cookie", `${authCookie}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}

export function readAuthProfile(req: NextApiRequest) {
  return unpack<AuthProfile>(readCookie(req, authCookie));
}

export function readVerificationConnections(req: NextApiRequest) {
  return unpack<VerificationConnection[]>(readCookie(req, verificationCookie)) ?? [];
}

export function setVerificationConnectionCookie(
  req: NextApiRequest,
  res: NextApiResponse,
  connection: VerificationConnection
) {
  const existing = readVerificationConnections(req).filter((item) => item.provider !== connection.provider);
  const packed = pack([...existing, connection]);
  res.setHeader("Set-Cookie", [
    `${verificationCookie}=${encodeURIComponent(packed)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`,
    `${stateCookie}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
  ]);
}

export function redirectHomeWithError(req: NextApiRequest, res: NextApiResponse, message: string) {
  res.redirect(`${getBaseUrl(req)}/?auth_error=${encodeURIComponent(message)}`);
}
