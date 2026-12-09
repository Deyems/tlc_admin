import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { fmt } from "@/components/charts";
import { FilterForm, FilterSelect } from "@/components/filter-form";
import { requireAdmin } from "@/lib/auth";
import { AGE_ORDER, getFilterOptions, INVOLVEMENT, listRegistrations, PAGE_SIZE, type ListFilters } from "@/lib/queries";

const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});

export default async function RegistrationsPage({ searchParams }: PageProps<"/registrations">) {
  await requireAdmin();
  const sp = await searchParams;
  const filters: ListFilters = {
    q: one(sp.q),
    center: one(sp.center),
    country: one(sp.country),
    package: one(sp.package),
    gender: one(sp.gender),
    age: one(sp.age),
    involvement: one(sp.involvement),
  };
  const page = Math.max(1, Number.parseInt(one(sp.page) ?? "1", 10) || 1);

  const [{ rows, total }, options] = await Promise.all([listRegistrations(filters, page), getFilterOptions()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const params = new URLSearchParams(
    Object.entries(filters).filter(([, v]) => v) as [string, string][],
  );
  const pageHref = (p: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(p));
    return `/registrations?${next}`;
  };
  const active = params.toString().length > 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Registrations</h1>
          <p className="mt-1 text-sm text-muted">
            {fmt(total)} {total === 1 ? "person" : "people"}
            {active ? " match these filters" : " registered"}
          </p>
        </div>
        <a
          href={`/registrations/export${params.size ? `?${params}` : ""}`}
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium hover:bg-surface-2"
        >
          <Download className="size-4" aria-hidden /> Export {active ? "filtered" : "all"} to CSV
        </a>
      </div>

      <FilterForm action="/registrations" className="card mt-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-4 xl:col-span-1">
          <span className="text-xs font-medium text-muted">Search</span>
          <span className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              name="q"
              defaultValue={filters.q}
              placeholder="Name, email, phone, ref"
              className="field pl-8"
            />
          </span>
        </label>
        <FilterSelect name="center" label="Centre" value={filters.center} allLabel="All centres" options={options.centers} />
        <FilterSelect name="country" label="Country" value={filters.country} allLabel="All countries" options={options.countries} />
        <FilterSelect name="package" label="Package" value={filters.package} allLabel="All packages" options={["TLC MACRO", "TLC MIDI", "TLC Mini"]} />
        <FilterSelect name="gender" label="Gender" value={filters.gender} allLabel="All" options={["Male", "Female"]} />
        <FilterSelect name="age" label="Age" value={filters.age} allLabel="All ages" options={AGE_ORDER} />
        <FilterSelect
          name="involvement"
          label="Involvement"
          value={filters.involvement}
          allLabel="Any"
          options={Object.entries(INVOLVEMENT).map(([value, { label }]) => ({ value, label }))}
        />
        <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4 xl:col-span-7">
          <button type="submit" className="rounded-lg bg-fg px-3.5 py-2 text-sm font-medium text-surface hover:opacity-90">
            Apply
          </button>
          {active && (
            <Link href="/registrations" className="text-sm text-muted hover:text-fg">
              Clear filters
            </Link>
          )}
        </div>
      </FilterForm>

      <div className="card mt-4 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-line bg-surface-2 text-xs text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Contact</th>
                <th className="px-4 py-2.5 font-medium">Centre</th>
                <th className="px-4 py-2.5 font-medium">Package</th>
                <th className="px-4 py-2.5 font-medium">Reference</th>
                <th className="px-4 py-2.5 font-medium">Registered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.id} className="group relative hover:bg-surface-2">
                  <td className="px-4 py-3">
                    <Link href={`/registrations/${row.id}`} className="font-medium after:absolute after:inset-0 group-hover:underline">
                      {row.fullName}
                    </Link>
                    {!row.willParticipate && <span className="ml-2 text-xs text-muted">(not attending)</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="max-w-[220px] truncate">{row.email}</div>
                    <div className="text-xs text-muted">{row.phone}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="max-w-[220px] truncate">{row.center}</div>
                    <div className="text-xs text-muted">{row.country}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{row.package}</td>
                  <td className="px-4 py-3 font-mono text-xs">{row.reference}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted">{dateFmt.format(row.createdAt)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center text-muted">
                    No registrations match these filters.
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
              {page > 1 ? (
                <Link href={pageHref(page - 1)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 hover:bg-surface-2">
                  <ChevronLeft className="size-4" aria-hidden /> Previous
                </Link>
              ) : null}
              {page < pages ? (
                <Link href={pageHref(page + 1)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 hover:bg-surface-2">
                  Next <ChevronRight className="size-4" aria-hidden />
                </Link>
              ) : null}
            </span>
          </nav>
        )}
      </div>
    </main>
  );
}
