"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Point = { date: string; value: number };

const H = 220;
const M = { top: 14, right: 14, bottom: 26, left: 36 };

const dateLabel = (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });

function niceTicks(max: number, count = 4) {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

/** Single-series daily line + area wash, with a crosshair tooltip and a table view. */
export function TimeSeries({ data, label }: { data: Point[]; label: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { ticks, x, y, line, area } = useMemo(() => {
    const ticks = niceTicks(Math.max(...data.map((d) => d.value), 0));
    const top = ticks[ticks.length - 1];
    const innerW = width - M.left - M.right;
    const innerH = H - M.top - M.bottom;
    const x = (i: number) => M.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
    const y = (v: number) => M.top + innerH - (v / top) * innerH;
    const pts = data.map((d, i) => `${x(i).toFixed(1)},${y(d.value).toFixed(1)}`);
    const line = `M${pts.join("L")}`;
    const area = data.length ? `${line}L${x(data.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z` : "";
    return { ticks, x, y, line, area };
  }, [data, width]);

  if (!data.length) return <p className="py-16 text-center text-sm text-muted">No registrations in this period</p>;

  const last = data.length - 1;
  const xLabelIdx = data.length <= 2 ? [0, last] : [0, Math.floor(last / 2), last];
  const h = hover ?? null;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * (width - M.left - M.right);
    const idx = data.length <= 1 ? 0 : Math.round((px / (width - M.left - M.right)) * last);
    setHover(Math.min(last, Math.max(0, idx)));
  };

  return (
    <div>
      <div ref={wrapRef} className="relative">
        <svg width={width} height={H} role="img" aria-label={`${label}: daily line chart`} className="block overflow-visible">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
              <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--muted)" className="tabular-nums">
                {t.toLocaleString("en")}
              </text>
            </g>
          ))}
          {xLabelIdx.map((i, k) => (
            <text
              key={i}
              x={x(i)}
              y={H - 6}
              fontSize={11}
              fill="var(--muted)"
              textAnchor={k === 0 ? "start" : k === xLabelIdx.length - 1 ? "end" : "middle"}
            >
              {dateLabel(data[i].date)}
            </text>
          ))}
          <path d={area} fill="var(--series-1-wash)" />
          <path d={line} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {/* end marker */}
          <circle cx={x(last)} cy={y(data[last].value)} r={4} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
          {h !== null && (
            <g pointerEvents="none">
              <line x1={x(h)} x2={x(h)} y1={M.top} y2={H - M.bottom} stroke="var(--muted)" strokeOpacity={0.5} strokeWidth={1} />
              <circle cx={x(h)} cy={y(data[h].value)} r={5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
            </g>
          )}
          <rect
            x={M.left}
            y={M.top}
            width={Math.max(0, width - M.left - M.right)}
            height={H - M.top - M.bottom}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {h !== null && (
          <div
            role="tooltip"
            className="pointer-events-none absolute top-1 z-10 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg"
            style={{
              left: Math.min(Math.max(x(h), 70), width - 70),
              transform: "translateX(-50%)",
            }}
          >
            <span className="text-muted">{dateLabel(data[h].date, { weekday: "short", day: "numeric", month: "short" })}</span>
            <span className="ml-2 font-semibold tabular-nums">{data[h].value.toLocaleString("en")}</span>
          </div>
        )}
      </div>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-muted hover:text-fg">View as table</summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-line">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-surface-2">
              <tr>
                <th className="px-3 py-1.5 font-medium">Date</th>
                <th className="px-3 py-1.5 text-right font-medium">{label}</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.date} className="border-t border-line">
                  <td className="px-3 py-1.5">{dateLabel(d.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{d.value.toLocaleString("en")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
