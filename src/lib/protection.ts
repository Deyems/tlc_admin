import "server-only";
import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { checkBotId } from "botid/server";
import { db } from "@/db";
import { CREATE_RATE_LIMITS, rateLimits } from "@/db/rate-limits";

// This file is IDENTICAL in the registration, orientation and admin repositories.

/**
 * Client IP for rate limiting. On Vercel `x-forwarded-for` is set by the
 * platform (client-supplied values are overwritten), so it can be trusted there.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

const hash = (v: string) => createHash("sha256").update(v).digest("base64url").slice(0, 32);

async function bump(key: string, windowStart: number) {
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  return row?.count ?? 0;
}

const missingTable = (err: unknown) => {
  for (let e: unknown = err; e; e = (e as { cause?: unknown }).cause) {
    if (String((e as { message?: unknown }).message ?? "").includes("no such table: rate_limits")) return true;
  }
  return false;
};

/**
 * Fixed-window rate limit stored in the shared database (works across all
 * serverless instances; no extra service). Returns true when the request is allowed.
 * Creates the table on first use. Fails open: if the database call itself fails
 * we don't block real users.
 */
export async function rateLimit(action: string, subject: string, limit: number, windowSeconds: number) {
  const key = `${action}:${hash(subject)}`;
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSeconds);
  try {
    let count: number;
    try {
      count = await bump(key, windowStart);
    } catch (err) {
      if (!missingTable(err)) throw err;
      for (const stmt of CREATE_RATE_LIMITS) await db.run(sql.raw(stmt));
      count = await bump(key, windowStart);
    }
    if (Math.random() < 0.01) {
      // Occasional cleanup of windows older than a day.
      await db.delete(rateLimits).where(lt(rateLimits.windowStart, now - 86_400));
    }
    return count <= limit;
  } catch (err) {
    console.error("rateLimit failed", err);
    return true;
  }
}

/**
 * Vercel BotID verdict. Only consulted on Vercel, where the BotID client script
 * (src/instrumentation-client.ts) attaches its signals; elsewhere returns false.
 */
export async function isBot(): Promise<boolean> {
  if (process.env.VERCEL !== "1") return false;
  try {
    const verdict = await checkBotId();
    return verdict.isBot;
  } catch (err) {
    console.error("checkBotId failed", err);
    return false;
  }
}
