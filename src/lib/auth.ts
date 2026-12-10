import "server-only";
import { scrypt as scryptCb, timingSafeEqual, type BinaryLike, type ScryptOptions } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { homeFor, SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession, type Role } from "./session";

const scrypt = (password: BinaryLike, salt: BinaryLike, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );

/** Must match scripts/hash-password.mjs */
export const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 } as const;

/**
 * Authoritative check for admin-only pages, actions and route handlers.
 * (proxy.ts only does a fast optimistic redirect.) Scanner accounts are sent
 * to the Accreditation page.
 */
export async function requireAdmin() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect(homeFor(session.role));
  return session;
}

/** Any signed-in account (admin or scanner): used by the Accreditation page and its actions. */
export async function requireStaff() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token);
}

/** The session only if it is an admin's (for route handlers that answer 401 instead of redirecting). */
export async function getAdmin() {
  const session = await getSession();
  return session?.role === "admin" ? session : null;
}

function safeEqual(a: Buffer, b: Buffer) {
  // Compare against itself when lengths differ so timing doesn't leak the length.
  return a.length === b.length ? timingSafeEqual(a, b) : (timingSafeEqual(a, a), false);
}

type Account = { email: string; secret: string; role: Role };

/**
 * ADMIN_USERS and SCANNER_USERS: comma-separated "email:secret" entries. The secret is either
 *   scrypt:<salt>:<hash>   (produced by `npm run hash-password`)  ← required on Vercel
 *   <plain password>       (allowed only for local development)
 * SCANNER_USERS are outreach-day volunteers who may only use the Accreditation page.
 */
function parseAccounts(value: string | undefined, role: Role): Account[] {
  return (value ?? "")
    .split(",")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const i = pair.indexOf(":");
      return { email: pair.slice(0, i).trim().toLowerCase(), secret: pair.slice(i + 1).trim(), role };
    })
    .filter((u) => u.email && u.secret);
}

function accounts(): Account[] {
  // Admins first: if an email is in both lists, the admin role wins.
  return [...parseAccounts(process.env.ADMIN_USERS, "admin"), ...parseAccounts(process.env.SCANNER_USERS, "scanner")];
}

async function matches(secret: string, password: string): Promise<boolean> {
  if (secret.startsWith("scrypt:")) {
    const [, salt, hash] = secret.split(":");
    if (!salt || !hash) return false;
    const expected = Buffer.from(hash, "base64url");
    const actual = await scrypt(password, Buffer.from(salt, "base64url"), expected.length, SCRYPT);
    return safeEqual(actual, expected);
  }
  if (process.env.VERCEL === "1") {
    console.error("ADMIN_USERS/SCANNER_USERS contain a plain-text password; only scrypt hashes are accepted on Vercel.");
    return false;
  }
  return safeEqual(Buffer.from(secret), Buffer.from(password));
}

/** Returns the account's role when the email and password match, otherwise null. */
export async function checkCredentials(email: string, password: string): Promise<Role | null> {
  const wanted = Buffer.from(email.trim().toLowerCase());
  let role: Role | null = null;
  // Check every entry so response time doesn't reveal which emails exist.
  for (const u of accounts()) {
    const emailMatch = safeEqual(Buffer.from(u.email), wanted);
    const passwordMatch = await matches(u.secret, password);
    if (emailMatch && passwordMatch && !role) role = u.role;
  }
  return role;
}

export async function startSession(email: string, role: Role) {
  const token = await signSession(email.trim().toLowerCase(), role);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
