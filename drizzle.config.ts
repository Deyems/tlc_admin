import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local" });
config();

// The database is shared with the registration and orientation apps. This repo
// owns only the admin account and session tables: tablesFilter keeps `db:push`
// from touching the others, and a separate migrations table keeps the three
// repos' migration histories apart.
export default defineConfig({
  schema: "./src/db/admin-schema.ts",
  out: "./drizzle",
  dialect: "turso",
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL ?? "file:../tlc.db",
    authToken: process.env.TURSO_AUTH_TOKEN,
  },
  tablesFilter: ["admin_users", "admin_sessions"],
  migrations: { table: "__drizzle_migrations_admin" },
});
