import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pgPool?: Pool };

// Serverless-friendly pool: few connections per function instance, idle ones
// closed quickly. In production use your provider's *pooled* connection string
// (e.g. Neon's "-pooler" host) so many instances can share a small server pool.
const pool =
  globalForDb.pgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  });

if (!globalForDb.pgPool) {
  globalForDb.pgPool = pool;
  // On Vercel (Fluid compute) keeps the instance alive just long enough to
  // release idle connections before it is suspended. No-op elsewhere.
  attachDatabasePool(pool);
}

export const db = drizzle(pool, { schema });
export { schema };
