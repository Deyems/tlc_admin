import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "tlc_admin_session";
/** A session lasts 4 hours from sign-in, then the person signs in again. */
export const SESSION_TTL_SECONDS = 60 * 60 * 4;
/** Signed-in browsers per account. Signing in on an 8th signs out the oldest. */
export const MAX_SESSIONS = 7;
/** Route that clears an ended session's cookie and shows the sign-in page. */
export const SESSION_ENDED_PATH = "/session-ended";

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

/**
 * admin:   everything (owners, from ADMIN_USERS, can also manage the team).
 * scanner: outreach-day volunteers; only the Accreditation page (/accredit).
 */
export type Role = "admin" | "scanner";
/** What the signed cookie carries. lib/auth.ts also checks the session row in the database. */
export type TokenPayload = { sub: string; role: Role; sid: string };

/** Where each role lands after signing in, and the only area a scanner may open. */
export const SCANNER_HOME = "/accredit";
export const homeFor = (role: Role) => (role === "scanner" ? SCANNER_HOME : "/");
export const scannerMayOpen = (pathname: string) => pathname === SCANNER_HOME || pathname.startsWith(`${SCANNER_HOME}/`);

export async function signSession(email: string, role: Role, sid: string) {
  return new SignJWT({ role, sid })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(email)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

/**
 * Checks the cookie's signature and expiry only (fast; used by proxy.ts).
 * Whether the session is still active is decided by getSession() in lib/auth.ts.
 */
export async function verifySession(token: string | undefined): Promise<TokenPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    const { role, sid } = payload;
    if ((role !== "admin" && role !== "scanner") || typeof payload.sub !== "string" || typeof sid !== "string") return null;
    return { sub: payload.sub, role, sid };
  } catch {
    return null;
  }
}
