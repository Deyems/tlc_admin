import "server-only";
import { and, count, desc, eq, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { db as odb, orientationSchema } from "@/db";

const p = orientationSchema.participants;
export type Participant = orientationSchema.Participant;

/** SQLite expression: a millisecond timestamp column as a Lagos (UTC+1) date/time string. */
const lagos = (col: typeof p.createdAt | typeof p.accreditedAt | typeof p.confirmedAt, format: string) =>
  sql<string>`strftime(${format}, ${col} / 1000, 'unixepoch', '+1 hour')`;

export const NO_UNIT = "No preference";

// ---------------- Overview ----------------

/** Confirmed by orientation staff: the people with a QR pass, expected on outreach day. */
const isConfirmed = isNotNull(p.confirmedAt);

export async function getOrientationStats() {
  const day = lagos(p.createdAt, "%Y-%m-%d");
  const hour = lagos(p.accreditedAt, "%Y-%m-%d %H:00");
  const [[totals], units, days, hours] = await Promise.all([
    odb
      .select({
        submitted: sql<number>`count(*)`,
        confirmed: sql<number>`count(${p.confirmedAt})`,
        accredited: sql<number>`count(${p.accreditedAt})`,
      })
      .from(p),
    odb
      .select({ unit: p.unit, n: count() })
      .from(p)
      .where(isConfirmed)
      .groupBy(p.unit)
      .orderBy(desc(count())),
    odb.select({ day, n: count() }).from(p).groupBy(day).orderBy(day),
    odb.select({ hour, n: count() }).from(p).where(isNotNull(p.accreditedAt)).groupBy(hour).orderBy(hour),
  ]);
  const submitted = Number(totals?.submitted ?? 0);
  const confirmed = Number(totals?.confirmed ?? 0);
  return {
    submitted,
    /** Waiting for staff to confirm they were at orientation (no QR yet). */
    awaiting: submitted - confirmed,
    confirmed,
    accredited: Number(totals?.accredited ?? 0),
    units: units.map((u) => ({ label: u.unit ?? NO_UNIT, value: Number(u.n) })),
    days: days.map((d) => ({ date: d.day, value: Number(d.n) })),
    hours: hours.map((h) => ({ hour: h.hour, value: Number(h.n) })),
  };
}

export async function getUnitOptions() {
  const rows = await odb.selectDistinct({ unit: p.unit }).from(p).where(isNotNull(p.unit)).orderBy(p.unit);
  return rows.map((r) => r.unit!);
}

// ---------------- List / search ----------------

export type ParticipantFilters = { q?: string; unit?: string; status?: string; day?: string };
export const STATUS = {
  awaiting: "Awaiting confirmation",
  confirmed: "Confirmed, not yet accredited",
  accredited: "Accredited",
} as const;
export const PAGE_SIZE = 25;

/** LIKE pattern with %, _ and \ escaped (paired with ESCAPE '\'). */
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

function searchCondition(q: string): SQL {
  const like = likePattern(q.trim());
  const digits = q.replace(/\D/g, "");
  const conds: SQL[] = [
    sql`${p.fullName} like ${like} escape '\\'`,
    sql`${p.email} like ${like} escape '\\'`,
    sql`${p.code} like ${likePattern(q.trim().toUpperCase())} escape '\\'`,
  ];
  // Phone: match on digits so "0803 123" finds "08031234567".
  if (digits.length >= 4) {
    conds.push(sql`replace(replace(replace(replace(${p.phone}, ' ', ''), '-', ''), '(', ''), ')', '') like ${`%${digits}%`}`);
  }
  return or(...conds)!;
}

function listWhere(f: ParticipantFilters) {
  const c: SQL[] = [];
  if (f.q?.trim()) c.push(searchCondition(f.q));
  if (f.unit === NO_UNIT) c.push(isNull(p.unit));
  else if (f.unit) c.push(eq(p.unit, f.unit));
  if (f.status === "awaiting") c.push(isNull(p.confirmedAt));
  if (f.status === "confirmed") c.push(isConfirmed, isNull(p.accreditedAt));
  if (f.status === "accredited") c.push(isNotNull(p.accreditedAt));
  if (f.day && /^\d{4}-\d{2}-\d{2}$/.test(f.day)) c.push(sql`${lagos(p.createdAt, "%Y-%m-%d")} = ${f.day}`);
  return c.length ? and(...c) : undefined;
}

export async function listParticipants(f: ParticipantFilters, page: number) {
  const where = listWhere(f);
  const [rows, [{ n }]] = await Promise.all([
    odb
      .select()
      .from(p)
      .where(where)
      .orderBy(desc(p.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    odb.select({ n: count() }).from(p).where(where),
  ]);
  return { rows, total: Number(n) };
}

export async function exportParticipants(f: ParticipantFilters) {
  return odb.select().from(p).where(listWhere(f)).orderBy(desc(p.createdAt));
}

export async function getParticipant(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await odb.select().from(p).where(eq(p.id, id)).limit(1);
  return row ?? null;
}

export async function deleteParticipant(id: string) {
  await odb.delete(p).where(eq(p.id, id));
}

// ---------------- Confirming orientation attendance ----------------

export type ConfirmOutcome = { status: "confirmed" | "already"; participant: Participant } | { status: "not_found" };

/** Marks the person as physically present at orientation, which issues their QR pass. First click wins. */
export async function confirmAttendance(id: string, by: string): Promise<ConfirmOutcome> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { status: "not_found" };
  const [updated] = await odb
    .update(p)
    .set({ confirmedAt: new Date(), confirmedBy: by })
    .where(and(eq(p.id, id), isNull(p.confirmedAt)))
    .returning();
  if (updated) return { status: "confirmed", participant: updated };
  const existing = await getParticipant(id);
  return existing ? { status: "already", participant: existing } : { status: "not_found" };
}

/**
 * Takes a confirmation back (e.g. confirmed the wrong person). Not allowed once
 * the person has been accredited on outreach day.
 */
export async function undoConfirmation(id: string): Promise<"undone" | "accredited" | "not_found"> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return "not_found";
  const [updated] = await odb
    .update(p)
    .set({ confirmedAt: null, confirmedBy: null })
    .where(and(eq(p.id, id), isNull(p.accreditedAt)))
    .returning({ id: p.id });
  if (updated) return "undone";
  return (await getParticipant(id)) ? "accredited" : "not_found";
}

/** The confirmation queue: people waiting, newest first, optionally searched. */
export async function listAwaiting(q?: string, limit = 50) {
  const where = q?.trim() ? and(isNull(p.confirmedAt), searchCondition(q)) : isNull(p.confirmedAt);
  const [rows, [{ n }]] = await Promise.all([
    odb.select().from(p).where(where).orderBy(desc(p.createdAt)).limit(limit),
    odb.select({ n: count() }).from(p).where(isNull(p.confirmedAt)),
  ]);
  return { rows, waiting: Number(n) };
}

/** Most recent confirmations, so a mis-tap can be undone from the queue. */
export async function recentConfirmations(limit = 8) {
  return odb
    .select()
    .from(p)
    .where(and(isConfirmed, sql`${p.confirmedBy} <> 'before-confirmation-step'`))
    .orderBy(desc(p.confirmedAt))
    .limit(limit);
}

// ---------------- Accreditation ----------------

/**
 * Turns whatever the scanner read or a volunteer typed into a pass code:
 * "tlc-7kq4-m2xp", "TLC7KQ4M2XP", "7KQ4 M2XP" or a URL ending in the code.
 * Also forgives look-alike letters (O→0, I/L→1), which the code alphabet never uses.
 */
export function normalisePassCode(raw: string): string | null {
  let s = raw.trim().toUpperCase();
  s = s.slice(s.lastIndexOf("/") + 1).replace(/[\s-]/g, "");
  if (s.startsWith("TLC")) s = s.slice(3);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (!/^[0-9A-HJKMNP-TV-Z]{8}$/.test(s)) return null;
  return `TLC-${s.slice(0, 4)}-${s.slice(4)}`;
}

export type AccreditOutcome =
  | { status: "accredited"; participant: Participant }
  | { status: "already"; participant: Participant }
  | { status: "not_confirmed"; participant: Participant }
  | { status: "not_found"; code: string };

/**
 * Atomically accredits a pass (first scan wins); repeated scans report "already".
 * Only passes confirmed at orientation can be accredited.
 */
export async function accreditByCode(rawCode: string, by: string): Promise<AccreditOutcome> {
  const code = normalisePassCode(rawCode);
  if (!code) return { status: "not_found", code: rawCode.trim().slice(0, 40) };
  return accreditWhere(eq(p.code, code), by, code);
}

export async function accreditById(id: string, by: string): Promise<AccreditOutcome> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { status: "not_found", code: "" };
  return accreditWhere(eq(p.id, id), by, "");
}

async function accreditWhere(match: SQL, by: string, code: string): Promise<AccreditOutcome> {
  const [updated] = await odb
    .update(p)
    .set({ accreditedAt: new Date(), accreditedBy: by })
    .where(and(match, isConfirmed, isNull(p.accreditedAt)))
    .returning();
  if (updated) return { status: "accredited", participant: updated };
  const [existing] = await odb.select().from(p).where(match).limit(1);
  if (!existing) return { status: "not_found", code };
  return existing.confirmedAt ? { status: "already", participant: existing } : { status: "not_confirmed", participant: existing };
}

export async function undoAccreditation(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await odb.update(p).set({ accreditedAt: null, accreditedBy: null }).where(eq(p.id, id));
}

/** Accredited out of everyone confirmed at orientation. */
export async function accreditationCounts() {
  const [row] = await odb
    .select({ total: sql<number>`count(*)`, accredited: sql<number>`count(${p.accreditedAt})` })
    .from(p)
    .where(isConfirmed);
  return { total: Number(row?.total ?? 0), accredited: Number(row?.accredited ?? 0) };
}

/** Quick lookup for people without their QR: name, phone, email or code (unconfirmed people included, flagged). */
export async function searchForAccreditation(q: string) {
  if (q.trim().length < 2) return [];
  return odb.select().from(p).where(searchCondition(q)).orderBy(p.fullName).limit(8);
}
