import "server-only";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as orientationSchema from "./orientation-schema";

/**
 * The orientation app's database (SQLite locally, Turso in production).
 * Separate from the PostgreSQL registration database in ./index.ts.
 */
function makeClient(): Client {
  const url = process.env.ORIENTATION_DATABASE_URL;
  if (!url && process.env.VERCEL === "1") {
    throw new Error("ORIENTATION_DATABASE_URL is not set (the orientation app's Turso database URL)");
  }
  return createClient({
    // Local default: the orientation app's SQLite file, when both folders sit side by side.
    url: url ?? "file:../orientation/local.db",
    authToken: process.env.ORIENTATION_DATABASE_AUTH_TOKEN,
  });
}

const globalForDb = globalThis as unknown as { orientationClient?: Client };
const client = globalForDb.orientationClient ?? makeClient();
if (!globalForDb.orientationClient) globalForDb.orientationClient = client;

export const odb = drizzle(client, { schema: orientationSchema });
export { orientationSchema };
