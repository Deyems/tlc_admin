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
function makeClient(): Client {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url && process.env.VERCEL === "1") throw new Error("TURSO_DATABASE_URL is not set (the Turso database URL)");
  return createClient({ url: url ?? "file:../tlc.db", authToken: process.env.TURSO_AUTH_TOKEN });
}

const client = globalForDb.libsql ?? makeClient();
if (!globalForDb.libsql) globalForDb.libsql = client;

export const db = drizzle(client, { schema: { ...schema, ...orientationSchema, ...adminSchema } });
export { adminSchema, orientationSchema, schema };
