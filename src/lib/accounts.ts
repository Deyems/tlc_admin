import "server-only";
import { asc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminSessions, adminUsers, type AdminUser } from "@/db/admin-schema";
import type { Role } from "./session";

/**
 * Three kinds of account:
 *  - owner:   ADMIN_USERS in the environment. Full access, and the only accounts
 *             that can manage the team. Can't be removed from the app, so the
 *             organisation can never be locked out.
 *  - env:     SCANNER_USERS in the environment (outreach-day volunteers).
 *  - team:    added on the Team page by an owner (admins or scanners), stored
 *             in admin_users. No redeploy needed to add or remove one.
 * If an email appears in more than one place, the environment wins.
 */
export type AccountSource = "owner" | "env" | "team";
export type Account = { email: string; name: string; role: Role; secret: string; source: AccountSource; id?: string };

export const normaliseEmail = (email: string) => email.trim().toLowerCase();

/**
 * ADMIN_USERS and SCANNER_USERS: comma-separated "email:secret" entries. The secret is either
 *   scrypt:<salt>:<hash>   (produced by `npm run hash-password`)  ← required on Vercel
 *   <plain password>       (allowed only for local development)
 */
function parseEnv(value: string | undefined, role: Role, source: AccountSource): Account[] {
  return (value ?? "")
    .split(",")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const i = pair.indexOf(":");
      const email = normaliseEmail(pair.slice(0, i));
      return { email, name: email, secret: pair.slice(i + 1).trim(), role, source };
    })
    .filter((u) => u.email && u.secret);
}

/** Owners first: if an email is in both lists, the owner wins. */
export function envAccounts(): Account[] {
  return [...parseEnv(process.env.ADMIN_USERS, "admin", "owner"), ...parseEnv(process.env.SCANNER_USERS, "scanner", "env")];
}

export const envAccount = (email: string) => envAccounts().find((a) => a.email === normaliseEmail(email));
export const isOwner = (email: string) => envAccount(email)?.source === "owner";

const fromRow = (u: AdminUser): Account => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  secret: u.passwordHash,
  source: "team",
});

/** The account for this email, environment first, then the team table. */
export async function findAccount(email: string): Promise<Account | null> {
  const env = envAccount(email);
  if (env) return env;
  const [row] = await db.select().from(adminUsers).where(eq(adminUsers.email, normaliseEmail(email))).limit(1);
  return row ? fromRow(row) : null;
}

export type TeamMember = {
  id?: string;
  email: string;
  name: string;
  role: Role;
  source: AccountSource;
  createdAt?: Date;
  createdBy?: string;
  lastSignInAt?: Date | null;
  activeSessions: number;
};

/** Everyone who can sign in, for the Team page: environment accounts, then team accounts by name. */
export async function listTeam(): Promise<TeamMember[]> {
  const now = new Date();
  const [rows, counts] = await Promise.all([
    db.select().from(adminUsers).orderBy(asc(adminUsers.name)),
    db
      .select({ email: adminSessions.email, n: sql<number>`count(*)` })
      .from(adminSessions)
      .where(gt(adminSessions.expiresAt, now))
      .groupBy(adminSessions.email),
  ]);
  const active = new Map(counts.map((c) => [c.email, Number(c.n)]));
  const env = envAccounts();
  const envEmails = new Set(env.map((a) => a.email));
  return [
    ...env.map((a) => ({ email: a.email, name: a.name, role: a.role, source: a.source, activeSessions: active.get(a.email) ?? 0 })),
    ...rows
      .filter((u) => !envEmails.has(u.email))
      .map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        source: "team" as const,
        createdAt: u.createdAt,
        createdBy: u.createdBy,
        lastSignInAt: u.lastSignInAt,
        activeSessions: active.get(u.email) ?? 0,
      })),
  ];
}

export async function getTeamAccount(id: string) {
  const [row] = await db.select().from(adminUsers).where(eq(adminUsers.id, id)).limit(1);
  return row ?? null;
}

const uniqueViolation = (err: unknown) => {
  for (let e: unknown = err; e; e = (e as { cause?: unknown }).cause) {
    if (String((e as { message?: unknown }).message ?? "").includes("UNIQUE constraint failed: admin_users.email")) return true;
  }
  return false;
};

export async function createTeamAccount(input: { email: string; name: string; role: Role; passwordHash: string; createdBy: string }) {
  const email = normaliseEmail(input.email);
  if (envAccount(email)) return { ok: false as const, error: "exists" as const };
  try {
    const [row] = await db
      .insert(adminUsers)
      .values({ email, name: input.name.trim(), role: input.role, passwordHash: input.passwordHash, createdBy: input.createdBy })
      .returning();
    return { ok: true as const, account: row };
  } catch (err) {
    if (uniqueViolation(err)) return { ok: false as const, error: "exists" as const };
    throw err;
  }
}

export async function setTeamPassword(id: string, passwordHash: string) {
  const [row] = await db.update(adminUsers).set({ passwordHash }).where(eq(adminUsers.id, id)).returning({ email: adminUsers.email });
  return row ?? null;
}

export async function deleteTeamAccount(id: string) {
  const [row] = await db.delete(adminUsers).where(eq(adminUsers.id, id)).returning({ email: adminUsers.email });
  return row ?? null;
}

export async function recordSignIn(email: string) {
  await db.update(adminUsers).set({ lastSignInAt: new Date() }).where(eq(adminUsers.email, normaliseEmail(email)));
}
