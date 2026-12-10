/**
 * Shared `rate_limits` table, used by all three TLC apps (registration,
 * orientation, admin). This file is IDENTICAL in the three repositories.
 *
 * No repository "owns" it: lib/protection.ts creates it on first use with
 * CREATE TABLE IF NOT EXISTS, so it is deliberately outside drizzle-kit's schema.
 * `key` is "<action>:<sha256 of client IP or email>" — raw IPs are never stored.
 */
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const rateLimits = sqliteTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    /** Unix seconds at the start of the window. */
    windowStart: integer("window_start").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] }), index("rate_limits_window_idx").on(t.windowStart)],
);

export const CREATE_RATE_LIMITS = [
  `CREATE TABLE IF NOT EXISTS rate_limits (
     key TEXT NOT NULL,
     window_start INTEGER NOT NULL,
     count INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (key, window_start)
   )`,
  `CREATE INDEX IF NOT EXISTS rate_limits_window_idx ON rate_limits (window_start)`,
];
