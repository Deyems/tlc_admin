import "server-only";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { db, orientationSchema, schema } from "@/db";

const r = schema.registrations;
const p = orientationSchema.participants;

const byRegistrationEmail = (email: string) => sql`lower(${r.email}) = ${email.trim().toLowerCase()}`;
const byParticipantEmail = (email: string) => sql`lower(${p.email}) = ${email.trim().toLowerCase()}`;

/**
 * Everything the TLC database holds about one email address, for a privacy
 * request (access, portability, erasure). Both tables key people by email.
 */
export async function findPersonData(email: string) {
  const [registrations, participants] = await Promise.all([
    db.select().from(r).where(byRegistrationEmail(email)),
    db.select().from(p).where(byParticipantEmail(email)),
  ]);
  return { registrations, participants };
}

/**
 * The copy given to the person (NDPA right of access and portability): every
 * stored field, minus the pass-link secret, which is a credential rather than
 * information about them.
 */
export async function exportPersonData(email: string) {
  const { registrations, participants } = await findPersonData(email);
  return {
    about:
      "Personal data held by The Kingdom Projects (TKP) for Touching Lives at Christmas (TLC) 2026, for one email address. Times are UTC (ISO 8601).",
    email: email.trim().toLowerCase(),
    generatedAt: new Date().toISOString(),
    registration: registrations,
    orientationAttendance: participants.map((row) => {
      const copy: Partial<typeof row> = { ...row };
      delete copy.token;
      return copy;
    }),
  };
}

/** Deletes every registration and attendance record for the email (right to erasure). */
export async function deletePersonData(email: string) {
  const [regs, parts] = await db.batch([
    db.delete(r).where(byRegistrationEmail(email)).returning({ id: r.id }),
    db.delete(p).where(byParticipantEmail(email)).returning({ id: p.id }),
  ]);
  return { registrations: regs.length, participants: parts.length };
}

/** Counts for the Privacy page: how much is held, and what lacks a consent record. */
export async function privacyCounts() {
  const [[regs], [regsNoConsent], [minorsNoGuardian], [parts], [partsNoConsent]] = await Promise.all([
    db.select({ n: count() }).from(r),
    db.select({ n: count() }).from(r).where(isNull(r.consentedAt)),
    db.select({ n: count() }).from(r).where(and(eq(r.isMinor, true), isNull(r.guardianConsentedAt))),
    db.select({ n: count() }).from(p),
    db.select({ n: count() }).from(p).where(isNull(p.consentedAt)),
  ]);
  return {
    registrations: regs.n,
    registrationsWithoutConsent: regsNoConsent.n,
    minorsWithoutGuardianConsent: minorsNoGuardian.n,
    participants: parts.n,
    participantsWithoutConsent: partsNoConsent.n,
  };
}

/** End of retention: deletes every registration and attendee. Owners only, after the retention date. */
export async function purgeAllPersonalData() {
  const [regs, parts] = await db.batch([
    db.delete(r).returning({ id: r.id }),
    db.delete(p).returning({ id: p.id }),
  ]);
  return { registrations: regs.length, participants: parts.length };
}
