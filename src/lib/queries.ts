import "server-only";
import { and, count, desc, eq, gte, lt, or, sql, type SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { db, schema } from "@/db";

const r = schema.registrations;
export const TZ = "Africa/Lagos";

export const AGE_ORDER = ["Below 16", "16 – 21", "22 – 35", "36 – 50", "51 – 65", "66 – 75", "Above 75"];
export const RANGES = { "7d": 7, "30d": 30, all: null } as const;
export type RangeKey = keyof typeof RANGES;

export type DashboardFilters = { range: RangeKey; center?: string; country?: string };

const DAY_MS = 86_400_000;

/** Midnight (Lagos time) `daysBack` days ago, as an absolute instant. */
function lagosDayStart(daysBack: number, now = new Date()): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now); // YYYY-MM-DD
  const midnight = new Date(`${ymd}T00:00:00+01:00`); // Lagos is UTC+1 year-round
  return new Date(midnight.getTime() - daysBack * DAY_MS);
}

function scopeConditions(f: { center?: string; country?: string }): SQL[] {
  const c: SQL[] = [];
  if (f.center) c.push(eq(r.center, f.center));
  if (f.country) c.push(eq(r.country, f.country));
  return c;
}

async function groupCount(column: AnySQLiteColumn, where: SQL | undefined, limit?: number) {
  const q = db
    .select({ label: column, value: count() })
    .from(r)
    .where(where)
    .groupBy(column)
    .orderBy(desc(count()), column);
  const rows = await (limit ? q.limit(limit) : q);
  return rows.map((x) => ({ label: String(x.label ?? "—"), value: Number(x.value) }));
}

export async function getDashboard(f: DashboardFilters) {
  const days = RANGES[f.range];
  const scope = scopeConditions(f);
  const since = days ? lagosDayStart(days - 1) : null;
  const where = and(...scope, since ? gte(r.createdAt, since) : undefined);

  // Booleans are 0/1 integers in SQLite, so a sum counts the true ones.
  const flag = (col: AnySQLiteColumn) => sql<number>`coalesce(sum(${col}), 0)`;

  const [totalsRow, previousRow, weekRow, firstRow] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)`,
        participating: flag(r.willParticipate),
        vehicles: flag(r.vehicleAvailable),
        counsellors: flag(r.counsellor),
        followUp: flag(r.followUp),
        moreInfo: flag(r.moreInfoTkp),
        financial: flag(r.financialSupport),
        bornAgain: sql<number>`coalesce(sum(${r.bornAgain} = 'Yes'), 0)`,
        centers: sql<number>`count(distinct ${r.center})`,
        countries: sql<number>`count(distinct ${r.country})`,
      })
      .from(r)
      .where(where),
    days
      ? db
          .select({ n: count() })
          .from(r)
          .where(and(...scope, gte(r.createdAt, lagosDayStart(days * 2 - 1)), lt(r.createdAt, since!)))
      : Promise.resolve(null),
    db.select({ n: count() }).from(r).where(and(...scope, gte(r.createdAt, lagosDayStart(6)))),
    db.select({ first: sql<number | null>`min(${r.createdAt})` }).from(r).where(and(...scope)),
  ]);

  // created_at is milliseconds since the epoch; Lagos is UTC+1 all year (no DST).
  const dayExpr = sql<string>`strftime('%Y-%m-%d', ${r.createdAt} / 1000, 'unixepoch', '+1 hour')`;
  const [dailyRows, centers, countries, ages, genders, packages, bornAgain, pledges] = await Promise.all([
    db.select({ day: dayExpr, n: count() }).from(r).where(where).groupBy(dayExpr).orderBy(dayExpr),
    groupCount(r.center, where, 12),
    groupCount(r.country, where, 10),
    groupCount(r.ageBracket, where),
    groupCount(r.gender, where),
    groupCount(r.package, where),
    groupCount(r.bornAgain, where),
    db
      .select({
        currency: r.supportCurrency,
        total: sql<number>`coalesce(sum(${r.supportAmount}), 0)`,
        pledges: count(),
      })
      .from(r)
      .where(and(where, eq(r.financialSupport, true)))
      .groupBy(r.supportCurrency)
      .orderBy(desc(count())),
  ]);

  // Continuous daily series (zero-filled) from the window start — or the first registration — to today.
  const counts = new Map(dailyRows.map((d) => [d.day, Number(d.n)]));
  const start = since ?? (firstRow[0]?.first ? new Date(firstRow[0].first) : lagosDayStart(0));
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
  const daily: { date: string; value: number }[] = [];
  const end = new Date(`${fmt.format(new Date())}T12:00:00Z`);
  for (let d = new Date(`${fmt.format(start)}T12:00:00Z`); d <= end; d = new Date(d.getTime() + DAY_MS)) {
    const key = d.toISOString().slice(0, 10);
    daily.push({ date: key, value: counts.get(key) ?? 0 });
  }

  const totals = totalsRow[0];
  ages.sort((a, b) => AGE_ORDER.indexOf(a.label) - AGE_ORDER.indexOf(b.label));

  return {
    totals,
    previousTotal: previousRow ? Number(previousRow[0].n) : null,
    lastSevenDays: Number(weekRow[0].n),
    daily,
    centers,
    countries,
    ages,
    genders,
    packages,
    bornAgain,
    pledges: pledges.map((p) => ({ currency: p.currency ?? "—", total: Number(p.total), pledges: Number(p.pledges) })),
  };
}

export async function getFilterOptions() {
  const [centers, countries] = await Promise.all([
    db.selectDistinct({ v: r.center }).from(r).orderBy(r.center),
    db.selectDistinct({ v: r.country }).from(r).orderBy(r.country),
  ]);
  return { centers: centers.map((c) => c.v), countries: countries.map((c) => c.v) };
}

// ---------------- Registrations list ----------------

export type ListFilters = {
  q?: string;
  center?: string;
  country?: string;
  package?: string;
  gender?: string;
  age?: string;
  involvement?: string;
};

export const INVOLVEMENT = {
  participating: { label: "Going on outreach", col: r.willParticipate },
  vehicle: { label: "Vehicle available", col: r.vehicleAvailable },
  counsellor: { label: "Counsellor", col: r.counsellor },
  followUp: { label: "Follow-up", col: r.followUp },
  moreInfo: { label: "Wants TKP updates", col: r.moreInfoTkp },
  financial: { label: "Financial pledge", col: r.financialSupport },
} as const;

function listWhere(f: ListFilters) {
  const c: SQL[] = scopeConditions(f);
  if (f.package) c.push(eq(r.package, f.package));
  if (f.gender) c.push(eq(r.gender, f.gender));
  if (f.age) c.push(eq(r.ageBracket, f.age));
  if (f.involvement && f.involvement in INVOLVEMENT) {
    c.push(eq(INVOLVEMENT[f.involvement as keyof typeof INVOLVEMENT].col, true));
  }
  const q = f.q?.trim();
  if (q) {
    // SQLite LIKE is case-insensitive for ASCII; %, _ and \ are escaped (ESCAPE '\').
    const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    const has = (col: AnySQLiteColumn) => sql`${col} like ${like} escape '\\'`;
    c.push(or(has(r.fullName), has(r.email), has(r.phone), has(r.reference))!);
  }
  return c.length ? and(...c) : undefined;
}

export const PAGE_SIZE = 25;

export async function listRegistrations(f: ListFilters, page: number) {
  const where = listWhere(f);
  const [rows, [{ n }]] = await Promise.all([
    db
      .select({
        id: r.id,
        reference: r.reference,
        createdAt: r.createdAt,
        fullName: r.fullName,
        email: r.email,
        phone: r.phone,
        center: r.center,
        country: r.country,
        package: r.package,
        willParticipate: r.willParticipate,
      })
      .from(r)
      .where(where)
      .orderBy(desc(r.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(r).where(where),
  ]);
  return { rows, total: Number(n) };
}

export async function exportRegistrations(f: ListFilters) {
  return db.select().from(r).where(listWhere(f)).orderBy(desc(r.createdAt));
}

export async function getRegistration(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(r).where(eq(r.id, id)).limit(1);
  return row ?? null;
}

export async function deleteRegistration(id: string) {
  await db.delete(r).where(eq(r.id, id));
}
