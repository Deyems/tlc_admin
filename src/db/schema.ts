/**
 * COPY of registration/src/db/schema.ts (the source of truth, owned by the tlc_user repo).
 * Keep the two files identical apart from this header.
 */
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const flag = (name: string) => integer(name, { mode: "boolean" }).notNull().default(false);

export const registrations = sqliteTable(
  "registrations",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    reference: text("reference").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),

    // Section 1 — personal
    title: text("title"),
    fullName: text("full_name").notNull(),
    // Stored trimmed + lower-cased (validation.ts), so this unique constraint is
    // case-insensitive in practice. It is the hard guarantee of one registration
    // per email: even two simultaneous submissions cannot both succeed.
    email: text("email").notNull().unique(),
    phone: text("phone").notNull(),
    gender: text("gender").notNull(),
    ageBracket: text("age_bracket").notNull(),
    bornAgain: text("born_again").notNull(),
    bornAgainWhen: text("born_again_when"),
    profession: text("profession"),

    // Section 2 — involvement
    willParticipate: flag("will_participate"),
    vehicleAvailable: flag("vehicle_available"),
    counsellor: flag("counsellor"),
    followUp: flag("follow_up"),
    moreInfoTkp: flag("more_info_tkp"),
    financialSupport: flag("financial_support"),
    supportCurrency: text("support_currency"),
    supportAmount: real("support_amount"),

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
    index("registrations_created_at_idx").on(t.createdAt),
    index("registrations_center_idx").on(t.center),
    index("registrations_country_idx").on(t.country),
  ],
);

export type Registration = typeof registrations.$inferSelect;
export type NewRegistration = typeof registrations.$inferInsert;
