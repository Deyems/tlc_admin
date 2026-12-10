/**
 * COPY of orientation/src/db/schema.ts (the source of truth, owned by the tlc_orientation repo).
 * Keep the two files identical when the orientation schema changes.
 */
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const participants = sqliteTable(
  "participants",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    /** Short, human-readable pass code encoded in the QR, e.g. TLC-7KQ4-M2XP. */
    code: text("code").notNull().unique(),
    /** Long random secret in the pass URL (/pass/<token>). Not guessable, not the QR content. */
    token: text("token").notNull().unique(),
    fullName: text("full_name").notNull(),
    /** Always stored trimmed and lower-cased; one attendance per email. */
    email: text("email").notNull().unique(),
    phone: text("phone").notNull(),
    /** Preferred unit on outreach day; null = no preference. */
    unit: text("unit"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    /** Set when the participant is scanned/accredited on TLC outreach day. */
    accreditedAt: integer("accredited_at", { mode: "timestamp_ms" }),
    accreditedBy: text("accredited_by"),
  },
  (t) => [index("participants_created_at_idx").on(t.createdAt), index("participants_unit_idx").on(t.unit)],
);

/** Fixed-window counters for rate limiting (shared by all serverless instances). */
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

export type Participant = typeof participants.$inferSelect;
