import { randomUUID } from "node:crypto";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// The admin repo OWNS these two tables (migrations in drizzle/, applied on deploy).
// Owner accounts are not stored here: they come from ADMIN_USERS in the environment.

/** Accounts added on the Team page (admins and outreach-day scanners). */
export const adminUsers = sqliteTable("admin_users", {
  id: text("id").primaryKey().$defaultFn(randomUUID),
  /** Always stored lower-cased. */
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: text("role", { enum: ["admin", "scanner"] }).notNull(),
  /** scrypt:<salt>:<hash>, never a plain password. */
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  createdBy: text("created_by").notNull(),
  lastSignInAt: integer("last_sign_in_at", { mode: "timestamp_ms" }),
});

/**
 * One row per signed-in browser. The session cookie is a signed token that
 * carries the row's id; a session is valid only while its row exists and has
 * not expired, so signing out, password resets and removed accounts take
 * effect immediately.
 */
export const adminSessions = sqliteTable(
  "admin_sessions",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    role: text("role", { enum: ["admin", "scanner"] }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    /** Shortened browser description shown on the Account page. */
    userAgent: text("user_agent"),
  },
  (t) => [index("admin_sessions_email_idx").on(t.email), index("admin_sessions_expires_idx").on(t.expiresAt)],
);

export type AdminUser = typeof adminUsers.$inferSelect;
export type AdminSession = typeof adminSessions.$inferSelect;
