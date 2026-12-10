import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "tlc_admin_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

/**
 * admin:   everything.
 * scanner: outreach-day volunteers; only the Accreditation page (/accredit).
 */
export type Role = "admin" | "scanner";
export type SessionPayload = { sub: string; role: Role };

/** Where each role lands after signing in, and the only area a scanner may open. */
export const SCANNER_HOME = "/accredit";
export const homeFor = (role: Role) => (role === "scanner" ? SCANNER_HOME : "/");
export const scannerMayOpen = (pathname: string) => pathname === SCANNER_HOME || pathname.startsWith(`${SCANNER_HOME}/`);

export async function signSession(email: string, role: Role) {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(email)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** Returns the session if the token is valid and unexpired, otherwise null. */
export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    const role = payload.role;
    if ((role !== "admin" && role !== "scanner") || typeof payload.sub !== "string") return null;
    return { sub: payload.sub, role };
  } catch {
    return null;
  }
}
