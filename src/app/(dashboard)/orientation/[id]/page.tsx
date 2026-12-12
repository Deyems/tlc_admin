import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { ArrowLeft, BadgeCheck, CircleCheck, CircleDashed, Hourglass, Mail, Phone } from "lucide-react";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getParticipant } from "@/lib/orientation-queries";
import { ParticipantActions } from "./participant-actions";

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Lagos" });
const shortFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

/** The same person's TLC 2026 registration (PostgreSQL), matched by email. Null if none or unreachable. */
async function findRegistration(email: string) {
  try {
    const r = schema.registrations;
    const [row] = await db
      .select({ id: r.id, reference: r.reference, center: r.center, package: r.package })
      .from(r)
      .where(sql`lower(${r.email}) = ${email.toLowerCase()}`)
      .limit(1);
    return row ?? null;
  } catch (err) {
    console.error("registration lookup failed", err instanceof Error ? err.message.split("\nparams:")[0] : err);
    return null;
  }
}

export default async function OrientationAttendee({ params }: PageProps<"/orientation/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const p = await getParticipant(id);
  if (!p) notFound();
  const registration = await findRegistration(p.email);

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Link href="/orientation" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> All attendees
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{p.fullName}</h1>
          <p className="mt-1 text-sm text-muted">
            {p.confirmedAt ? <span className="font-mono">{p.code}</span> : "Awaiting confirmation"} · Submitted the orientation form{" "}
            {dateFmt.format(p.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`mailto:${p.email}`} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm hover:bg-surface-2">
            <Mail className="size-4" aria-hidden /> Email
          </a>
          <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm hover:bg-surface-2">
            <Phone className="size-4" aria-hidden /> Call
          </a>
        </div>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Details</h2>
          <dl className="divide-y divide-line">
            <Item label="Email" value={p.email} />
            <Item label="Phone" value={p.phone} />
            <Item label="Preferred unit" value={p.unit ?? "No preference"} />
            <Item label="Pass code" value={p.confirmedAt ? p.code : "Issued when attendance is confirmed"} mono={!!p.confirmedAt} />
            <Item
              label="Privacy notice"
              value={
                p.consentedAt
                  ? `Agreed ${shortFmt.format(p.consentedAt)}${p.privacyNoticeVersion ? ` (version ${p.privacyNoticeVersion})` : ""}`
                  : "No record: submitted before the privacy notice"
              }
            />
          </dl>
          <p className="border-t border-line px-4 py-2.5 text-sm">
            <Link href={`/privacy?email=${encodeURIComponent(p.email)}`} className="text-muted underline decoration-line underline-offset-2 hover:text-fg">
              Privacy request for this person (copy or delete everything)
            </Link>
          </p>
        </section>

        <section className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Status</h2>
          <div className="space-y-4 px-4 py-4">
            {p.confirmedAt ? (
              <p className="flex items-start gap-2.5 text-sm">
                <CircleCheck className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
                <span>
                  <span className="font-medium">Confirmed at orientation</span> {dateFmt.format(p.confirmedAt)}
                  {p.confirmedBy && p.confirmedBy !== "before-confirmation-step" && <span className="block text-muted">by {p.confirmedBy}</span>}
                  {p.confirmedBy === "before-confirmation-step" && <span className="block text-muted">recorded before staff confirmation was required</span>}
                </span>
              </p>
            ) : (
              <p className="flex items-start gap-2.5 text-sm text-amber-700 dark:text-amber-400">
                <Hourglass className="mt-0.5 size-5 shrink-0" aria-hidden />
                <span>
                  <span className="font-medium">Awaiting confirmation.</span>{" "}
                  <span className="text-muted">Confirm only when you can see the person is at orientation. This issues their QR pass.</span>
                </span>
              </p>
            )}
            {p.accreditedAt ? (
              <p className="flex items-start gap-2.5 text-sm">
                <BadgeCheck className="mt-0.5 size-5 shrink-0 text-series-1" aria-hidden />
                <span>
                  <span className="font-medium">Accredited</span> {dateFmt.format(p.accreditedAt)}
                  {p.accreditedBy && <span className="block text-muted">by {p.accreditedBy}</span>}
                </span>
              </p>
            ) : (
              <p className="flex items-center gap-2.5 text-sm text-muted">
                <CircleDashed className="size-5" aria-hidden /> Not accredited on outreach day yet
              </p>
            )}
            <ParticipantActions id={p.id} name={p.fullName} confirmed={!!p.confirmedAt} accredited={!!p.accreditedAt} />
          </div>
        </section>

        <section className="card overflow-hidden md:col-span-2">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">TLC 2026 registration</h2>
          {registration ? (
            <dl className="divide-y divide-line">
              <div className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[150px_1fr] sm:gap-4">
                <dt className="text-muted">Reference</dt>
                <dd>
                  <Link href={`/registrations/${registration.id}`} className="font-mono underline decoration-line underline-offset-2 hover:decoration-fg">
                    {registration.reference}
                  </Link>
                </dd>
              </div>
              <Item label="Centre" value={registration.center} />
              <Item label="Package" value={registration.package} />
            </dl>
          ) : (
            <p className="px-4 py-3 text-sm text-muted">No TLC 2026 registration uses {p.email}.</p>
          )}
        </section>
      </div>
    </main>
  );
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[150px_1fr] sm:gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className={`break-words ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}
