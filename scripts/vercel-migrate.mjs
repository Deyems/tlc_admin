/**
 * Runs before `next build` on Vercel (package.json "vercel-build"), so a
 * production deploy creates or updates this repo's tables (admin accounts and sessions) in Turso first.
 * If the migration fails, the build fails and the old deployment stays live.
 *
 * Preview and local builds skip it, so a branch can never change the
 * production schema before it is merged.
 */
import { spawnSync } from "node:child_process";

if (process.env.VERCEL_ENV !== "production") {
  console.log(`[migrate] skipped (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"})`);
  process.exit(0);
}

const url = process.env.TURSO_DATABASE_URL ?? "";
if (!url.startsWith("libsql://") && !url.startsWith("https://")) {
  console.error("[migrate] TURSO_DATABASE_URL is not set to a Turso URL for Production. Add it (and TURSO_AUTH_TOKEN) in Vercel → Settings → Environment Variables.");
  process.exit(1);
}
if (!process.env.TURSO_AUTH_TOKEN) {
  console.error("[migrate] TURSO_AUTH_TOKEN is not set for Production.");
  process.exit(1);
}

console.log(`[migrate] applying migrations to ${new URL(url).host}`);
const run = spawnSync("npx", ["drizzle-kit", "migrate"], { stdio: "inherit" });
process.exit(run.status ?? 1);
