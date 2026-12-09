import type { ReactNode } from "react";

const nf = new Intl.NumberFormat("en");
export const fmt = (n: number) => nf.format(n);

export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card p-5 ${className}`}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function StatTile({
  label,
  value,
  detail,
  delta,
}: {
  label: string;
  value: number;
  detail?: ReactNode;
  delta?: { value: number; period: string } | null;
}) {
  return (
    <div className="card p-4">
      <p className="text-[13px] text-muted">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tabular-nums">{fmt(value)}</p>
      {delta && (
        <p className="mt-1 text-xs text-muted">
          <span className={delta.value > 0 ? "text-[#0a7d1c] dark:text-[#3fbf55]" : delta.value < 0 ? "text-[#c22d2e] dark:text-[#f07a7b]" : ""}>
            {delta.value > 0 ? "▲" : delta.value < 0 ? "▼" : "•"} {delta.value > 0 ? "+" : ""}
            {fmt(delta.value)}
          </span>{" "}
          vs {delta.period}
        </p>
      )}
      {detail && !delta && <p className="mt-1 text-xs text-muted">{detail}</p>}
    </div>
  );
}

/**
 * Horizontal bars for one series (ranked categories). Bars: 20px thick, square at
 * the baseline, 4px rounded at the data end, value at the tip, hover/focus tooltip.
 */
export function BarList({
  data,
  total,
  emptyText = "No data yet",
  labelWidth = "9.5rem",
}: {
  data: { label: string; value: number }[];
  total: number;
  emptyText?: string;
  labelWidth?: string;
}) {
  if (!data.length || total === 0) return <p className="py-8 text-center text-sm text-muted">{emptyText}</p>;
  const max = Math.max(...data.map((d) => d.value));
  return (
    <ul className="space-y-1.5" role="list">
      {data.map((d) => {
        const share = total ? (d.value / total) * 100 : 0;
        return (
          <li
            key={d.label}
            tabIndex={0}
            className="group relative grid items-center gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-series-1/40"
            style={{ gridTemplateColumns: `minmax(0, ${labelWidth}) 1fr` }}
          >
            <span className="truncate text-[13px] text-muted" title={d.label}>
              {d.label}
            </span>
            <span className="flex h-6 items-center">
              <span
                className="block h-5 rounded-r-[4px] bg-series-1 transition-opacity group-hover:opacity-85"
                style={{ width: `calc((100% - 3.25rem) * ${max ? d.value / max : 0})`, minWidth: d.value ? 2 : 0 }}
              />
              <span className="ml-2 text-[13px] font-medium tabular-nums">{fmt(d.value)}</span>
            </span>
            <span
              role="tooltip"
              className="pointer-events-none absolute -top-9 left-1/3 z-10 hidden rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg group-hover:block group-focus-visible:block"
            >
              <span className="font-medium">{d.label}</span> · {fmt(d.value)}{" "}
              <span className="text-muted">({share.toFixed(1)}%)</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Compact proportion list for 2–3 category splits (gender, born again). */
export function SplitList({ data, total }: { data: { label: string; value: number }[]; total: number }) {
  if (!total) return <p className="py-6 text-center text-sm text-muted">No data yet</p>;
  return (
    <dl className="space-y-3">
      {data.map((d) => {
        const pct = (d.value / total) * 100;
        return (
          <div key={d.label}>
            <div className="mb-1 flex items-baseline justify-between text-[13px]">
              <dt className="text-muted">{d.label}</dt>
              <dd className="tabular-nums">
                <span className="font-medium">{fmt(d.value)}</span>{" "}
                <span className="text-muted">· {pct.toFixed(0)}%</span>
              </dd>
            </div>
            <div className="h-2 rounded-full bg-surface-2" aria-hidden>
              <div className="h-2 rounded-full bg-series-1" style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </dl>
  );
}
