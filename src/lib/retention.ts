import "server-only";

/** Default if DATA_RETENTION_UNTIL isn't set: about six months after the outreach. Same as the public apps. */
const DEFAULT_RETENTION_UNTIL = "2027-06-30";

/**
 * The date by which TLC 2026 registration and orientation records must be
 * deleted (DATA_RETENTION_UNTIL, YYYY-MM-DD, end of that day in Lagos). The
 * public privacy notice promises this date (registration/orientation
 * src/lib/privacy.ts read the same variable), so keep it the same in all three
 * Vercel projects.
 */
export function retentionUntil(): Date {
  const raw = process.env.DATA_RETENTION_UNTIL?.trim() || DEFAULT_RETENTION_UNTIL;
  const date = new Date(`${raw}T23:59:59+01:00`);
  return Number.isNaN(date.getTime()) ? new Date(`${DEFAULT_RETENTION_UNTIL}T23:59:59+01:00`) : date;
}

export function retentionPassed(now = new Date()) {
  return now > retentionUntil();
}

/** What an owner types to confirm deleting every registration and attendee. */
export const PURGE_PHRASE = "DELETE TLC 2026 DATA";
