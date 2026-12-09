/**
 * COPY of registration/src/db/schema.ts — that file is the source of truth and
 * owns migrations (`npm run db:push` / `db:migrate` in the registration folder). Keep in sync.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const registrations = pgTable(
  "registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),

    // Section 1 — personal
    title: text("title"),
    fullName: text("full_name").notNull(),
    email: text("email").notNull(), // stored trimmed + lowercased
    phone: text("phone").notNull(),
    gender: text("gender").notNull(),
    ageBracket: text("age_bracket").notNull(),
    bornAgain: text("born_again").notNull(),
    bornAgainWhen: text("born_again_when"),
    profession: text("profession"),

    // Section 2 — involvement
    willParticipate: boolean("will_participate").notNull().default(false),
    vehicleAvailable: boolean("vehicle_available").notNull().default(false),
    counsellor: boolean("counsellor").notNull().default(false),
    followUp: boolean("follow_up").notNull().default(false),
    moreInfoTkp: boolean("more_info_tkp").notNull().default(false),
    financialSupport: boolean("financial_support").notNull().default(false),
    supportCurrency: text("support_currency"),
    supportAmount: numeric("support_amount", { precision: 14, scale: 2 }),

    // Section 3 — centre & location
    package: text("package").notNull(),
    center: text("center").notNull(),
    centerOther: text("center_other"),
    city: text("city").notNull(),
    stateRegion: text("state_region").notNull(),
    country: text("country").notNull(),
    contactAddress: text("contact_address").notNull(),
    church: text("church").notNull(),
    additionalInfo: text("additional_info"),
  },
  (t) => [
    // One registration per email address, case-insensitive. This is the hard
    // guarantee: even two simultaneous submissions cannot both succeed.
    uniqueIndex("registrations_email_lower_unique").on(sql`lower(${t.email})`),
    index("registrations_created_at_idx").on(t.createdAt),
    index("registrations_center_idx").on(t.center),
    index("registrations_country_idx").on(t.country),
  ],
);

/**
 * Fixed-window request counters used for rate limiting (both apps).
 * `key` is "<action>:<sha256 of client IP or email>" — raw IPs are never stored.
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] }), index("rate_limits_window_idx").on(t.windowStart)],
);

export type Registration = typeof registrations.$inferSelect;
export type NewRegistration = typeof registrations.$inferInsert;
