import Link from "next/link";
import { BadgeCheck, ChevronLeft, ChevronRight, CircleCheck, ClipboardCheck, Download, Hourglass, ScanLine, Search } from "lucide-react";
import { BarList, Card, fmt, StatTile } from "@/components/charts";
import { FilterForm, FilterSelect } from "@/components/filter-form";
import { requireAdmin } from "@/lib/auth";
import {
  getOrientationStats,
  getUnitOptions,
  listParticipants,
  NO_UNIT,
  PAGE_SIZE,
  STATUS,
  type ParticipantFilters,
} from "@/lib/orientation-queries";

const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
const dayLabel = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const hourLabel = (ymdh: string) => `${dayLabel(ymdh.slice(0, 10))}, ${ymdh.slice(11)}`;
const pct = (n: number, d: number, of = "of confirmed") => (d ? `${Math.round((n / d) * 100)}% ${of}` : "—");

export default async function OrientationPage({ searchParams }: PageProps<"/orientation">) {
  await requireAdmin();
  const sp = await searchParams;
  const filters: ParticipantFilters = { q: one(sp.q), unit: one(sp.unit), status: one(sp.status), day: one(sp.day) };
  const page = Math.max(1, Number.parseInt(one(sp.page) ?? "1", 10) || 1);

  const [stats, units, { rows, total }] = await Promise.all([
    getOrientationStats(),
    getUnitOptions(),
    listParticipants(filters, page),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]);
  const pageHref = (p: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(p));
    return `/orientation?${next}`;
  };
  const active = params.size > 0;
  const withUnit = stats.confirmed - (stats.units.find((u) => u.label === NO_UNIT)?.value ?? 0);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Orientation</h1>
          <p className="mt-1 text-sm text-muted">
            People who marked attendance at orientation, staff confirmation that they were there, and outreach-day accreditation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/orientation/confirm"
            className="inline-flex items-center gap-2 rounded-lg bg-fg px-3.5 py-2 text-sm font-medium text-surface hover:opacity-90"
          >
            <ClipboardCheck className="size-4" aria-hidden /> Confirm attendance
            {stats.awaiting > 0 && <span className="rounded-full bg-surface/20 px-1.5 text-xs tabular-nums">{fmt(stats.awaiting)}</span>}
          </Link>
          <Link
            href="/accredit"
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium hover:bg-surface-2"
          >
            <ScanLine className="size-4" aria-hidden /> Open scanner
          </Link>
        </div>
      </div>

      <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Awaiting confirmation" value={stats.awaiting} detail={`${fmt(stats.submitted)} submitted the form`} />
        <StatTile label="Confirmed at orientation" value={stats.confirmed} detail="Have a QR pass · expected on outreach day" />
        <StatTile label="Accredited" value={stats.accredited} detail={pct(stats.accredited, stats.confirmed)} />
        <StatTile label="Chose a unit" value={withUnit} detail={pct(withUnit, stats.confirmed)} />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Preferred unit" subtitle="Confirmed attendees: where they would like to serve">
          <BarList data={stats.units} total={stats.confirmed} labelWidth="7.5rem" emptyText="No one confirmed yet" />
        </Card>
        <Card title="Forms submitted by day" subtitle="West Africa Time">
          <BarList data={stats.days.map((d) => ({ label: dayLabel(d.date), value: d.value }))} total={stats.submitted} labelWidth="7.5rem" emptyText="No attendance yet" />
        </Card>
        <Card title="Accreditation by hour" subtitle="Outreach-day check-ins, West Africa Time">
          <BarList
            data={stats.hours.map((h) => ({ label: hourLabel(h.hour), value: h.value }))}
            total={stats.accredited}
            labelWidth="9rem"
            emptyText="No one accredited yet"
          />
        </Card>
      </div>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Attendees <span className="text-sm font-normal text-muted">· {fmt(total)}{active ? " match" : ""}</span>
        </h2>
        <a
          href={`/orientation/export${params.size ? `?${params}` : ""}`}
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium hover:bg-surface-2"
        >
          <Download className="size-4" aria-hidden /> Export {active ? "filtered" : "all"} to CSV
        </a>
      </div>

      <FilterForm action="/orientation" className="card mt-3 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted">Search</span>
          <span className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" name="q" defaultValue={filters.q} placeholder="Name, email, phone, code" className="field pl-8" />
          </span>
        </label>
        <FilterSelect name="unit" label="Unit" value={filters.unit} allLabel="All units" options={[...units, NO_UNIT]} />
        <FilterSelect
          name="status"
          label="Status"
          value={filters.status}
          allLabel="Everyone"
          options={Object.entries(STATUS).map(([value, label]) => ({ value, label }))}
        />
        <FilterSelect
          name="day"
          label="Orientation day"
          value={filters.day}
          allLabel="All days"
          options={stats.days.map((d) => ({ value: d.date, label: dayLabel(d.date) }))}
        />
        <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
          <button type="submit" className="rounded-lg bg-fg px-3.5 py-2 text-sm font-medium text-surface hover:opacity-90">
            Apply
          </button>
          {active && (
            <Link href="/orientation" className="text-sm text-muted hover:text-fg">
              Clear filters
            </Link>
          )}
        </div>
      </FilterForm>

      <div className="card mt-4 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line bg-surface-2 text-xs text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Contact</th>
                <th className="px-4 py-2.5 font-medium">Unit</th>
                <th className="px-4 py-2.5 font-medium">Pass code</th>
                <th className="px-4 py-2.5 font-medium">Submitted</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.id} className="group relative hover:bg-surface-2">
                  <td className="px-4 py-3">
                    <Link href={`/orientation/${row.id}`} className="font-medium after:absolute after:inset-0 group-hover:underline">
                      {row.fullName}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <div className="max-w-[220px] truncate">{row.email}</div>
                    <div className="text-xs text-muted">{row.phone}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{row.unit ?? <span className="text-muted">No preference</span>}</td>
                  <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{row.confirmedAt ? row.code : <span className="text-muted">—</span>}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted">{dateFmt.format(row.createdAt)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {row.accreditedAt ? (
                      <span className="inline-flex items-center gap-1.5">
                        <BadgeCheck className="size-4 text-series-1" aria-hidden />
                        Accredited {dateFmt.format(row.accreditedAt)}
                      </span>
                    ) : row.confirmedAt ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CircleCheck className="size-4 text-muted" aria-hidden /> Confirmed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                        <Hourglass className="size-4" aria-hidden /> Awaiting confirmation
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center text-muted">
                    {active ? "No attendees match these filters." : "No one has marked orientation attendance yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <nav className="flex items-center justify-between border-t border-line px-4 py-3 text-sm" aria-label="Pagination">
            <span className="text-muted">
              Page {page} of {pages}
            </span>
            <span className="flex gap-2">
              {page > 1 && (
                <Link href={pageHref(page - 1)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 hover:bg-surface-2">
                  <ChevronLeft className="size-4" aria-hidden /> Previous
                </Link>
              )}
              {page < pages && (
                <Link href={pageHref(page + 1)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 hover:bg-surface-2">
                  Next <ChevronRight className="size-4" aria-hidden />
                </Link>
              )}
            </span>
          </nav>
        )}
      </div>
    </main>
  );
}
