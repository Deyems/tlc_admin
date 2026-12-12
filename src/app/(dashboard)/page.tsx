import Link from "next/link";
import { ArrowRight, Download, TriangleAlert } from "lucide-react";
import { BarList, Card, fmt, SplitList, StatTile } from "@/components/charts";
import { FilterForm, FilterSelect } from "@/components/filter-form";
import { TimeSeries } from "@/components/time-series";
import { requireAdmin } from "@/lib/auth";
import { getDashboard, getFilterOptions, RANGES, type RangeKey } from "@/lib/queries";
import { retentionPassed } from "@/lib/retention";

const RANGE_LABELS: Record<RangeKey, string> = { "7d": "Last 7 days", "30d": "Last 30 days", all: "All time" };
const CURRENCY_LABEL: Record<string, string> = { NGN: "₦", GHS: "GH₵", USD: "$", XOF: "CFA " };

const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}% of registrants` : "—");

export default async function OverviewPage({ searchParams }: PageProps<"/">) {
  const session = await requireAdmin();
  const sp = await searchParams;
  const range = (one(sp.range) && one(sp.range)! in RANGES ? one(sp.range) : "all") as RangeKey;
  const filters = { range, center: one(sp.center), country: one(sp.country) };

  const [d, options] = await Promise.all([getDashboard(filters), getFilterOptions()]);
  const t = d.totals;
  const qs = new URLSearchParams(
    Object.entries({ center: filters.center, country: filters.country }).filter(([, v]) => v) as [string, string][],
  ).toString();

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="mt-1 text-sm text-muted">
            {filters.center ?? filters.country ?? "All centres"} · {RANGE_LABELS[range]}
          </p>
        </div>
        <FilterForm action="/" className="grid w-full grid-cols-1 gap-3 sm:w-auto sm:grid-cols-3">
          <FilterSelect
            name="range"
            label="Period"
            value={range === "all" ? "" : range}
            allLabel="All time"
            options={[
              { value: "7d", label: "Last 7 days" },
              { value: "30d", label: "Last 30 days" },
            ]}
          />
          <FilterSelect name="center" label="Centre" value={filters.center} allLabel="All centres" options={options.centers} />
          <FilterSelect name="country" label="Country" value={filters.country} allLabel="All countries" options={options.countries} />
        </FilterForm>
      </div>

      {session.owner && retentionPassed() && (
        <p role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            The data retention date has passed. The privacy notice promises TLC 2026 data is deleted by then:{" "}
            <Link href="/privacy" className="font-medium underline underline-offset-2">
              go to Privacy
            </Link>
            .
          </span>
        </p>
      )}

      <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile
          label="Registrations"
          value={t.total}
          delta={d.previousTotal !== null ? { value: t.total - d.previousTotal, period: "previous period" } : null}
          detail={`${fmt(d.lastSevenDays)} in the last 7 days`}
        />
        <StatTile label="Going on outreach" value={t.participating} detail={pct(t.participating, t.total)} />
        <StatTile label="Vehicles offered" value={t.vehicles} detail={pct(t.vehicles, t.total)} />
        <StatTile label="Counsellors" value={t.counsellors} detail={pct(t.counsellors, t.total)} />
        <StatTile label="Follow-up volunteers" value={t.followUp} detail={pct(t.followUp, t.total)} />
        <StatTile label="Financial pledges" value={t.financial} detail={pct(t.financial, t.total)} />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card
          title="Registrations per day"
          subtitle="West Africa Time"
          className="lg:col-span-2"
          action={
            <Link
              href={`/registrations${qs ? `?${qs}` : ""}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-fg"
            >
              View all <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          }
        >
          <TimeSeries data={d.daily} label="Registrations" />
        </Card>

        <Card title="Pledged support" subtitle="Totals by currency, as entered">
          {d.pledges.length ? (
            <ul className="divide-y divide-line">
              {d.pledges.map((p) => (
                <li key={p.currency} className="flex items-baseline justify-between py-2.5">
                  <span className="text-sm text-muted">
                    {p.currency} · {fmt(p.pledges)} {p.pledges === 1 ? "pledge" : "pledges"}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {CURRENCY_LABEL[p.currency] ?? ""}
                    {fmt(p.total)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-muted">No pledges yet</p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
            <div>
              <p className="text-xs text-muted">Centres represented</p>
              <p className="mt-0.5 font-semibold tabular-nums">{fmt(t.centers)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Countries</p>
              <p className="mt-0.5 font-semibold tabular-nums">{fmt(t.countries)}</p>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Top centres" subtitle={`Registrations by TLC centre · top ${d.centers.length}`}>
          <BarList data={d.centers} total={t.total} labelWidth="11rem" />
        </Card>
        <Card title="Countries" subtitle="Where registrants will participate">
          <BarList data={d.countries} total={t.total} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card title="Age bracket">
          <BarList data={d.ages} total={t.total} labelWidth="5.5rem" />
        </Card>
        <Card title="Package">
          <BarList data={d.packages} total={t.total} labelWidth="5.5rem" />
        </Card>
        <Card title="Gender">
          <SplitList data={d.genders} total={t.total} />
        </Card>
        <Card title="Born again">
          <SplitList data={d.bornAgain} total={t.total} />
        </Card>
      </div>

      <div className="mt-6 flex justify-end">
        <a
          href={`/registrations/export${qs ? `?${qs}` : ""}`}
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium hover:bg-surface-2"
        >
          <Download className="size-4" aria-hidden /> Export CSV
        </a>
      </div>
    </main>
  );
}
