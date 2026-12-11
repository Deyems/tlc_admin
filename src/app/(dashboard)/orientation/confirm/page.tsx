import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ArrowLeft, CircleCheck, Hourglass, Search } from "lucide-react";
import { fmt } from "@/components/charts";
import { requireAdmin } from "@/lib/auth";
import { listAwaiting, recentConfirmations } from "@/lib/orientation-queries";
import { ConfirmButton, UndoConfirmButton } from "./confirm-row";
import { QueueRefresh } from "./refresh";

export const metadata: Metadata = { title: "Confirm attendance · TLC Admin" };

const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
const dayTimeFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });

function ago(date: Date, now: number) {
  const mins = Math.floor((now - date.getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `at ${timeFmt.format(date)}`;
  return dayTimeFmt.format(date);
}

/** The queue, the recent confirmations, and the time they were read (for "3 min ago"). */
async function loadQueue(q: string) {
  const [{ rows, waiting }, recent] = await Promise.all([listAwaiting(q), recentConfirmations()]);
  return { rows, waiting, recent, now: Date.now() };
}

export default async function ConfirmAttendancePage({ searchParams }: PageProps<"/orientation/confirm">) {
  const session = await requireAdmin();
  const { q: rawQ } = await searchParams;
  const q = typeof rawQ === "string" ? rawQ.slice(0, 100) : "";
  const { rows, waiting, recent, now } = await loadQueue(q);

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <QueueRefresh />
      <Link href="/orientation" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> Orientation
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Confirm attendance</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        People who filled in the orientation form. Confirm someone only when you can see they&apos;re here: their QR pass then
        appears on their phone within a few seconds. This list updates on its own.
      </p>

      <Form action="/orientation/confirm" className="mt-5 flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search the waiting list</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" name="q" defaultValue={q} placeholder="Name, email or phone" autoComplete="off" className="field pl-8" />
        </label>
        <button type="submit" className="rounded-lg border border-line bg-surface px-3.5 text-sm font-medium hover:bg-surface-2">
          Search
        </button>
      </Form>

      <section className="card mt-4 overflow-hidden" aria-labelledby="waiting-heading">
        <h2 id="waiting-heading" className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-semibold">
          <Hourglass className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
          Waiting <span className="font-normal text-muted">· {fmt(waiting)}</span>
          {q && <span className="font-normal text-muted">· {fmt(rows.length)} match &ldquo;{q}&rdquo;</span>}
        </h2>
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-base font-semibold">{r.fullName}</p>
                <p className="text-sm text-muted">
                  {r.phone} · <span className="break-all">{r.email}</span>
                </p>
                <p className="text-xs text-muted">
                  {r.unit ? `${r.unit} unit` : "No unit preference"} · sent {ago(r.createdAt, now)}
                </p>
              </div>
              <ConfirmButton id={r.id} name={r.fullName} />
            </li>
          ))}
          {rows.length === 0 && (
            <li className="px-4 py-12 text-center text-sm text-muted">
              {q ? (
                <>
                  No one waiting matches &ldquo;{q}&rdquo;.{" "}
                  <Link href="/orientation/confirm" className="underline underline-offset-2">
                    Show everyone
                  </Link>
                </>
              ) : (
                "No one is waiting. New submissions appear here automatically."
              )}
            </li>
          )}
        </ul>
        {!q && waiting > rows.length && (
          <p className="border-t border-line px-4 py-2.5 text-xs text-muted">Showing the newest {rows.length}. Search to find others.</p>
        )}
      </section>

      {recent.length > 0 && (
        <section className="card mt-4 overflow-hidden" aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-semibold">
            <CircleCheck className="size-4 text-muted" aria-hidden /> Recently confirmed
          </h2>
          <ul className="divide-y divide-line">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <Link href={`/orientation/${r.id}`} className="text-sm font-medium hover:underline">
                    {r.fullName}
                  </Link>
                  <p className="text-xs text-muted">
                    {r.confirmedAt && ago(r.confirmedAt, now)} by {r.confirmedBy === session.sub ? "you" : r.confirmedBy} ·{" "}
                    <span className="font-mono">{r.code}</span>
                  </p>
                </div>
                {!r.accreditedAt && <UndoConfirmButton id={r.id} name={r.fullName} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
