import crypto from "node:crypto";
import { isUserActive } from "./store.ts";

export const SESSION_COOKIE_NAME = "bill_adjuster_session";
export const SUPERADMIN_COOKIE_NAME = "bill_adjuster_superadmin";

function getSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.GROQ_API_KEY ||
    "fallback-dev-session-secret"
  );
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyCredentials(username: string, password: string): boolean {
  const expectedUser = process.env.AUTH_USERNAME || "";
  const expectedPass = process.env.AUTH_PASSWORD || "";
  if (!expectedUser || !expectedPass) return false;
  return safeEqual(username, expectedUser) && safeEqual(password, expectedPass);
}

export function verifySuperAdminCredentials(
  username: string,
  password: string
): boolean {
  const expectedUser = process.env.SUPERADMIN_USERNAME || "";
  const expectedPass = process.env.SUPERADMIN_PASSWORD || "";
  if (!expectedUser || !expectedPass) return false;
  return safeEqual(username, expectedUser) && safeEqual(password, expectedPass);
}

function signPayload(payloadObj: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(payloadObj), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function parseSignedToken(
  token: string | undefined
): { u?: string; role?: string; exp?: number } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");

  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { u?: string; role?: string; exp?: number };
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function createSessionToken(username: string): string {
  return signPayload({
    u: username,
    role: "user",
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  });
}

export function verifySessionToken(token: string | undefined): boolean {
  const decoded = parseSignedToken(token);
  if (!decoded || decoded.role !== "user" || !decoded.u) return false;
  return true;
}

export function createSuperAdminToken(username: string): string {
  return signPayload({
    u: username,
    role: "superadmin",
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  });
}

export function verifySuperAdminToken(token: string | undefined): boolean {
  const decoded = parseSignedToken(token);
  if (!decoded || decoded.role !== "superadmin" || !decoded.u) return false;
  return decoded.u === (process.env.SUPERADMIN_USERNAME || "");
}

export async function getAuthenticatedUser(): Promise<string | null> {
  const { connection } = await import("next/server");
  await connection();
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const decoded = parseSignedToken(token);
  if (!decoded || decoded.role !== "user" || !decoded.u) return null;
  if (!(await isUserActive(decoded.u))) return null;
  return decoded.u;
}

export async function isAuthenticated(): Promise<boolean> {
  return (await getAuthenticatedUser()) !== null;
}

export async function isSuperAdminAuthenticated(): Promise<boolean> {
  const { connection } = await import("next/server");
  await connection();
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  const token = cookieStore.get(SUPERADMIN_COOKIE_NAME)?.value;
  return verifySuperAdminToken(token);
}
