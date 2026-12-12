/**
 * COPY of orientation/src/db/schema.ts (the source of truth, owned by the tlc_orientation repo).
 * Keep the two files identical apart from this header.
 */
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
    /**
     * Set when an orientation staff member (an admin) confirms the person is
     * physically present. Null = waiting: the pass page shows no QR and the
     * outreach-day scanner refuses the pass.
     */
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    /** Email of the admin who confirmed attendance. */
    confirmedBy: text("confirmed_by"),
    /** Set when the participant is scanned/accredited on TLC outreach day. */
    accreditedAt: integer("accredited_at", { mode: "timestamp_ms" }),
    accreditedBy: text("accredited_by"),
    /**
     * Data protection (NDPA 2023): when the person ticked the consent box and which
     * privacy notice version it was. Null = marked attendance before the notice existed.
     */
    consentedAt: integer("consented_at", { mode: "timestamp_ms" }),
    privacyNoticeVersion: text("privacy_notice_version"),
  },
  (t) => [
    index("participants_created_at_idx").on(t.createdAt),
    index("participants_unit_idx").on(t.unit),
    index("participants_confirmed_at_idx").on(t.confirmedAt),
  ],
);

export type Participant = typeof participants.$inferSelect;
