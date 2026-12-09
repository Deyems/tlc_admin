import "server-only";
import { scrypt as scryptCb, timingSafeEqual, type BinaryLike, type ScryptOptions } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession } from "./session";

const scrypt = (password: BinaryLike, salt: BinaryLike, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );

/** Must match scripts/hash-password.mjs */
export const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 } as const;

/**
 * Authoritative check, called by every admin page, action and route handler.
 * (proxy.ts only does a fast optimistic redirect.)
 */
export async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session) redirect("/login");
  return session;
}

export async function getAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token);
}

function safeEqual(a: Buffer, b: Buffer) {
  // Compare against itself when lengths differ so timing doesn't leak the length.
  return a.length === b.length ? timingSafeEqual(a, b) : (timingSafeEqual(a, a), false);
}

type AdminUser = { email: string; secret: string };

/**
 * ADMIN_USERS: comma-separated "email:secret" entries. The secret is either
 *   scrypt:<salt>:<hash>   (produced by `npm run hash-password`)  ← required on Vercel
 *   <plain password>       (allowed only for local development)
 */
function adminUsers(): AdminUser[] {
  return (process.env.ADMIN_USERS ?? "")
    .split(",")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const i = pair.indexOf(":");
      return { email: pair.slice(0, i).trim().toLowerCase(), secret: pair.slice(i + 1).trim() };
    })
    .filter((u) => u.email && u.secret);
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
    console.error("ADMIN_USERS contains a plain-text password; only scrypt hashes are accepted on Vercel.");
    return false;
  }
  return safeEqual(Buffer.from(secret), Buffer.from(password));
}

export async function checkCredentials(email: string, password: string): Promise<boolean> {
  const wanted = Buffer.from(email.trim().toLowerCase());
  let ok = false;
  // Check every entry so response time doesn't reveal which emails exist.
  for (const u of adminUsers()) {
    const emailMatch = safeEqual(Buffer.from(u.email), wanted);
    const passwordMatch = await matches(u.secret, password);
    ok = ok || (emailMatch && passwordMatch);
  }
  return ok;
}

export async function startSession(email: string) {
  const token = await signSession(email.trim().toLowerCase());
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
