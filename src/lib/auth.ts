import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, lte, ne, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { adminSessions, adminUsers } from "@/db/admin-schema";
import { envAccount, findAccount, normaliseEmail, recordSignIn } from "./accounts";
import { burnPasswordCheck, verifyPassword } from "./passwords";
import {
  homeFor,
  MAX_SESSIONS,
  SESSION_COOKIE,
  SESSION_ENDED_PATH,
  SESSION_TTL_SECONDS,
  signSession,
  verifySession,
  type Role,
} from "./session";

/** A signed-in person. `owner` = listed in ADMIN_USERS (may manage the team). */
export type Session = { sub: string; role: Role; sid: string; owner: boolean };

/**
 * Reads the cookie and checks the session row: it must exist, be unexpired,
 * and its account must still exist with the same role. Cached per request,
 * so the layout, page and actions share one database lookup.
 */
const readSession = cache(async (): Promise<{ session: Session | null; hadToken: boolean }> => {
  const token = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!token) return { session: null, hadToken: false };

  const [row] = await db
    .select({ email: adminSessions.email, role: adminSessions.role, expiresAt: adminSessions.expiresAt, teamRole: adminUsers.role })
    .from(adminSessions)
    .leftJoin(adminUsers, eq(adminUsers.email, adminSessions.email))
    .where(eq(adminSessions.id, token.sid))
    .limit(1);

  const env = envAccount(token.sub);
  const accountRole = env ? env.role : row?.teamRole;
  const valid = row && row.email === token.sub && row.role === token.role && row.expiresAt > new Date() && accountRole === token.role;
  if (!valid) return { session: null, hadToken: true };
  return { session: { sub: token.sub, role: token.role, sid: token.sid, owner: env?.source === "owner" }, hadToken: true };
});

export async function getSession() {
  return (await readSession()).session;
}

/** Not signed in → sign-in page; signed out elsewhere or expired → clear the cookie first. */
async function requireSession() {
  const { session, hadToken } = await readSession();
  if (!session) redirect(hadToken ? SESSION_ENDED_PATH : "/login");
  return session;
}

/**
 * Authoritative check for admin-only pages, actions and route handlers.
 * (proxy.ts only does a fast optimistic redirect.) Scanner accounts are sent
 * to the Accreditation page.
 */
export async function requireAdmin() {
  const session = await requireSession();
  if (session.role !== "admin") redirect(homeFor(session.role));
  return session;
}

/** Any signed-in account (admin or scanner): used by the Accreditation page and its actions. */
export async function requireStaff() {
  return requireSession();
}

/** Owners only (ADMIN_USERS): the Team page and its actions. */
export async function requireOwner() {
  const session = await requireAdmin();
  if (!session.owner) redirect("/");
  return session;
}

/** The session only if it is an admin's (for route handlers that answer 401 instead of redirecting). */
export async function getAdmin() {
  const session = await getSession();
  return session?.role === "admin" ? session : null;
}

/**
 * Returns the account's role when the email and password match, otherwise null.
 * Exactly one password check runs whether or not the email exists, so neither
 * the answer nor the response time reveals which emails have accounts.
 */
export async function checkCredentials(email: string, password: string): Promise<Role | null> {
  const account = await findAccount(email);
  if (!account) {
    await burnPasswordCheck(password);
    return null;
  }
  return (await verifyPassword(account.secret, password)) ? account.role : null;
}

/** "Chrome on macOS", from the User-Agent header. Only this label is stored. */
function describeBrowser(ua: string) {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Browser";
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iPhone/iPad"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X|Macintosh/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux|CrOS/.test(ua)
            ? "Linux"
            : "unknown device";
  return `${browser} on ${os}`;
}

/**
 * Signs the person in on this browser: a new session row (4 hours), the signed
 * cookie, then at most MAX_SESSIONS rows kept for the account (oldest removed).
 */
export async function startSession(rawEmail: string, role: Role) {
  const email = normaliseEmail(rawEmail);
  const sid = randomBytes(24).toString("base64url");
  const now = new Date();
  const userAgent = describeBrowser((await headers()).get("user-agent") ?? "");

  await db.insert(adminSessions).values({
    id: sid,
    email,
    role,
    createdAt: now,
    expiresAt: new Date(now.getTime() + SESSION_TTL_SECONDS * 1000),
    userAgent,
  });
  // Expired rows (everyone's), then this account's sessions beyond the newest MAX_SESSIONS.
  await db.batch([
    db.delete(adminSessions).where(lte(adminSessions.expiresAt, now)),
    db.delete(adminSessions).where(
      and(
        eq(adminSessions.email, email),
        sql`${adminSessions.id} not in (select ${adminSessions.id} from ${adminSessions} where ${adminSessions.email} = ${email} order by ${adminSessions.createdAt} desc limit ${MAX_SESSIONS})`,
      ),
    ),
  ]);
  await recordSignIn(email);

  (await cookies()).set(SESSION_COOKIE, await signSession(email, role, sid), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** Signs out this browser. */
export async function endSession() {
  const token = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (token) await db.delete(adminSessions).where(eq(adminSessions.id, token.sid));
  (await cookies()).delete(SESSION_COOKIE);
}

/** The person's active sessions, newest first (for the Account page). */
export async function listSessions(email: string) {
  return db
    .select({ id: adminSessions.id, createdAt: adminSessions.createdAt, expiresAt: adminSessions.expiresAt, userAgent: adminSessions.userAgent })
    .from(adminSessions)
    .where(and(eq(adminSessions.email, normaliseEmail(email)), gt(adminSessions.expiresAt, new Date())))
    .orderBy(desc(adminSessions.createdAt));
}

/** Signs out one of the person's own sessions (scoped to their email). */
export async function endSessionById(email: string, sid: string) {
  await db.delete(adminSessions).where(and(eq(adminSessions.id, sid), eq(adminSessions.email, normaliseEmail(email))));
}

/** Signs out every session of the account except `keepSid` (if given). */
export async function endAllSessions(email: string, keepSid?: string) {
  const forAccount = eq(adminSessions.email, normaliseEmail(email));
  const res = await db
    .delete(adminSessions)
    .where(keepSid ? and(forAccount, ne(adminSessions.id, keepSid)) : forAccount)
    .returning({ id: adminSessions.id });
  return res.length;
}
