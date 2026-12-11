import "server-only";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as adminSchema from "./admin-schema";
import * as orientationSchema from "./orientation-schema";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { libsql?: Client };

/**
 * The one SQLite database shared with the registration and orientation apps:
 *  - locally a file next to the app folders ("file:../tlc.db"),
 *  - in production a Turso database ("libsql://…" + TURSO_AUTH_TOKEN).
 * Tables: `registrations` (schema.ts) and `participants` (orientation-schema.ts),
 * plus the shared `rate_limits` (rate-limits.ts), and this repo's own
 * `admin_users` / `admin_sessions` (admin-schema.ts).
 */
function databaseUrl(): string {
  const url = process.env.TURSO_DATABASE_URL;
  // On Vercel there is no local file to fall back to: fail with the real cause.
  if (!url) {
    if (process.env.VERCEL === "1") throw new Error("TURSO_DATABASE_URL is not set (the Turso database URL)");
    return "file:../tlc.db";
  }
  // `npm run dev` uses the local file. A production URL left in .env.local would
  // otherwise send test data to the live database, and run new code against a
  // schema that only gets migrated on deploy. Opt in explicitly if you mean it.
  if (process.env.NODE_ENV === "development" && !url.startsWith("file:") && process.env.ALLOW_REMOTE_DB_IN_DEV !== "1") {
    let host = "a remote database";
    try {
      host = new URL(url).host;
    } catch {}
    throw new Error(
      `npm run dev is pointed at ${host}, not the local tlc.db. Set TURSO_DATABASE_URL=file:../tlc.db in .env.local ` +
        `(then restart npm run dev), or add ALLOW_REMOTE_DB_IN_DEV=1 if you really mean to use that database.`,
    );
  }
  return url;
}

function makeClient(): Client {
  return createClient({ url: databaseUrl(), authToken: process.env.TURSO_AUTH_TOKEN });
}

const client = globalForDb.libsql ?? makeClient();
if (!globalForDb.libsql) globalForDb.libsql = client;

export const db = drizzle(client, { schema: { ...schema, ...orientationSchema, ...adminSchema } });
export { adminSchema, orientationSchema, schema };
