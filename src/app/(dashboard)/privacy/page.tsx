import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { CalendarClock, CircleCheck, Download, Search, ShieldCheck, TriangleAlert } from "lucide-react";
import { fmt } from "@/components/charts";
import { requireAdmin } from "@/lib/auth";
import { findPersonData, privacyCounts } from "@/lib/privacy-queries";
import { PURGE_PHRASE, retentionPassed, retentionUntil } from "@/lib/retention";
import { DeletePersonButton, PurgeForm } from "./privacy-forms";

export const metadata: Metadata = { title: "Privacy · TLC Admin" };

const dayFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Africa/Lagos" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

/** "Agreed 12 Dec 2026, 10:04 (notice 2026-12-12)" or why there's no record. */
function consentText(at: Date | null, version: string | null) {
  return at ? `Agreed ${dateTimeFmt.format(at)}${version ? ` (notice ${version})` : ""}` : "No consent record (submitted before the privacy notice)";
}

/** Retention date, its days-left figure and the database counts, read together. */
async function loadOverview() {
  const counts = await privacyCounts();
  const until = retentionUntil();
  return { counts, until, passed: retentionPassed(), daysLeft: Math.ceil((until.getTime() - Date.now()) / 86_400_000) };
}

export default async function PrivacyPage({ searchParams }: PageProps<"/privacy">) {
  const session = await requireAdmin();
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email.trim().toLowerCase().slice(0, 200) : "";
  const deleted = typeof sp.deleted === "string" ? Number(sp.deleted) : null;
  const purged = typeof sp.purged === "string" ? Number(sp.purged) : null;

  const [{ counts, until, passed, daysLeft }, person] = await Promise.all([
    loadOverview(),
    email.includes("@") ? findPersonData(email) : Promise.resolve(null),
  ]);
  const records = person ? person.registrations.length + person.participants.length : 0;

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Privacy</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Handle requests from people about their data, and delete TLC 2026 data when the retention period ends (Nigeria Data
        Protection Act 2023). The step-by-step process is in DATA-PROTECTION.md.
      </p>

      {deleted !== null && (
        <Notice>Deleted {fmt(deleted)} record(s). Tell the person their data has been deleted.</Notice>
      )}
      {purged !== null && <Notice>Deleted {fmt(purged)} registration and attendee record(s). TLC 2026 personal data is gone.</Notice>}

      {/* ---------- Requests from a person ---------- */}
      <section className="card mt-6 overflow-hidden" aria-labelledby="request-heading">
        <div className="border-b border-line px-4 py-3">
          <h2 id="request-heading" className="text-sm font-semibold">
            A person asks about their data
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Search the email they registered or marked attendance with. Check it&apos;s really them first (e.g. reply to that
            email address, or call the phone number on the record), and answer within one month.
          </p>
        </div>
        <div className="space-y-4 px-4 py-4">
          <Form action="/privacy" className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Email address</span>
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input type="email" name="email" defaultValue={email} placeholder="name@example.com" autoComplete="off" className="field pl-8" />
            </label>
            <button type="submit" className="rounded-lg border border-line bg-surface px-3.5 text-sm font-medium hover:bg-surface-2">
              Find
            </button>
          </Form>

          {person && records === 0 && <p className="text-sm text-muted">Nothing is stored for {email}.</p>}

          {person && records > 0 && (
            <div className="space-y-4">
              <ul className="divide-y divide-line rounded-lg border border-line">
                {person.registrations.map((r) => (
                  <li key={r.id} className="px-3 py-2.5 text-sm">
                    <p>
                      <span className="font-medium">Registration</span>{" "}
                      <Link href={`/registrations/${r.id}`} className="font-mono underline decoration-line underline-offset-2 hover:decoration-fg">
                        {r.reference}
                      </Link>{" "}
                      · {r.fullName} · {dayFmt.format(r.createdAt)}
                    </p>
                    <p className="text-muted">{consentText(r.consentedAt, r.privacyNoticeVersion)}</p>
                    {r.isMinor && (
                      <p className="text-muted">
                        Under 18 ·{" "}
                        {r.guardianConsentedAt ? `parent/guardian ${r.guardianName ?? ""} agreed` : "no parent/guardian agreement recorded"}
                      </p>
                    )}
                  </li>
                ))}
                {person.participants.map((p) => (
                  <li key={p.id} className="px-3 py-2.5 text-sm">
                    <p>
                      <span className="font-medium">Orientation attendance</span>{" "}
                      <Link href={`/orientation/${p.id}`} className="underline decoration-line underline-offset-2 hover:decoration-fg">
                        {p.fullName}
                      </Link>{" "}
                      · {dayFmt.format(p.createdAt)}
                      {p.accreditedAt ? " · accredited" : p.confirmedAt ? " · confirmed" : " · awaiting confirmation"}
                    </p>
                    <p className="text-muted">{consentText(p.consentedAt, p.privacyNoticeVersion)}</p>
                  </li>
                ))}
              </ul>

              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <Request title="Copy of their data" body="Download the file and send it to them (it's machine-readable, so it also covers portability).">
                  <a
                    href={`/privacy/export?email=${encodeURIComponent(email)}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm hover:bg-surface-2"
                  >
                    <Download className="size-4" aria-hidden /> Download (JSON)
                  </a>
                </Request>
                <Request
                  title="Correct something"
                  body="There's no edit screen yet. Delete the record and ask them to submit the form again, or ask the developer to correct it in the database."
                />
                <Request title="Delete / withdraw consent" body="Removes their registration and attendance. A QR pass stops working.">
                  <DeletePersonButton email={email} records={records} />
                </Request>
              </dl>
            </div>
          )}
        </div>
      </section>

      {/* ---------- What's held, and retention ---------- */}
      <section className="card mt-6 overflow-hidden" aria-labelledby="retention-heading">
        <div className="border-b border-line px-4 py-3">
          <h2 id="retention-heading" className="flex items-center gap-2 text-sm font-semibold">
            <CalendarClock className="size-4 text-muted" aria-hidden /> Retention
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            The privacy notice promises to delete TLC 2026 registration and orientation records by{" "}
            <span className="font-medium text-fg">{dayFmt.format(until)}</span>
            {passed ? " — that date has passed." : ` (${fmt(daysLeft)} day${daysLeft === 1 ? "" : "s"} from now).`}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
          <Stat label="Registrations" value={counts.registrations} />
          <Stat label="…with no consent record" value={counts.registrationsWithoutConsent} />
          <Stat label="Under 18, no guardian agreement" value={counts.minorsWithoutGuardianConsent} warn />
          <Stat label="Orientation attendees" value={counts.participants} detail={`${fmt(counts.participantsWithoutConsent)} with no consent record`} />
        </dl>
        <div className="space-y-3 border-t border-line px-4 py-4 text-sm">
          {counts.minorsWithoutGuardianConsent > 0 && (
            <p className="flex items-start gap-2 text-amber-700 dark:text-amber-400">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Some registrants under 18 registered before parent/guardian agreement was asked for. Contact their parent or
                guardian (via the registrant or their centre) before they take part, or delete the registration.
              </span>
            </p>
          )}
          {!passed ? (
            <p className="text-muted">
              After the retention date, an owner deletes all registrations and attendees here. Before then, export anything
              you are allowed to keep (for example, the TKP-updates opt-ins: Registrations → filter by involvement).
            </p>
          ) : session.owner ? (
            <>
              <p className="flex items-start gap-2 text-amber-700 dark:text-amber-400">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  The retention date has passed. Export anything you&apos;re allowed to keep, then delete everything. This
                  removes every registration and attendee and cannot be undone. Admin and scanner accounts are kept: remove
                  those you no longer need on the Team page.
                </span>
              </p>
              <PurgeForm phrase={PURGE_PHRASE} />
            </>
          ) : (
            <p className="text-amber-700 dark:text-amber-400">The retention date has passed. Ask an owner to delete the TLC 2026 data on this page.</p>
          )}
        </div>
      </section>
    </main>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm">
      <CircleCheck className="mt-0.5 size-4 shrink-0 text-series-1" aria-hidden />
      {children}
    </p>
  );
}

function Request({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
      <dt className="flex items-center gap-1.5 font-medium">
        <ShieldCheck className="size-4 text-muted" aria-hidden /> {title}
      </dt>
      <dd className="flex flex-1 flex-col justify-between gap-3 text-muted">
        <span>{body}</span>
        {children && <span>{children}</span>}
      </dd>
    </div>
  );
}

function Stat({ label, value, detail, warn }: { label: string; value: number; detail?: string; warn?: boolean }) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 text-xl font-semibold tabular-nums ${warn && value > 0 ? "text-amber-700 dark:text-amber-400" : ""}`}>{fmt(value)}</dd>
      {detail && <dd className="text-xs text-muted">{detail}</dd>}
    </div>
  );
}
