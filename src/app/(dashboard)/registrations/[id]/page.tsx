import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Mail, Phone, X } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getRegistration } from "@/lib/queries";
import { DeleteButton } from "./delete-button";

const shortFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Africa/Lagos",
});

export default async function RegistrationDetail({ params }: PageProps<"/registrations/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const r = await getRegistration(id);
  if (!r) notFound();

  const flags = [
    ["Going on the outreach", r.willParticipate],
    ["Vehicle available", r.vehicleAvailable],
    ["Wants to counsel", r.counsellor],
    ["Wants to help with follow-up", r.followUp],
    ["Wants to hear about other TKP activities", r.moreInfoTkp],
    ["Will support financially", r.financialSupport],
  ] as const;

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Link href="/registrations" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> All registrations
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {r.title ? `${r.title} ` : ""}
            {r.fullName}
          </h1>
          <p className="mt-1 text-sm text-muted">
            <span className="font-mono">{r.reference}</span> · Registered {dateFmt.format(r.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`mailto:${r.email}`} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm hover:bg-surface-2">
            <Mail className="size-4" aria-hidden /> Email
          </a>
          <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm hover:bg-surface-2">
            <Phone className="size-4" aria-hidden /> Call
          </a>
          <DeleteButton id={r.id} name={r.fullName} />
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Section title="Personal">
          <Item label="Email" value={r.email} />
          <Item label="Phone" value={r.phone} />
          <Item label="Gender" value={r.gender} />
          <Item label="Age bracket" value={r.ageBracket} />
          <Item label="Profession / vocation" value={r.profession} />
          <Item label="Born again" value={r.bornAgain} />
          {r.bornAgain === "Yes" && <Item label="When" value={r.bornAgainWhen} />}
        </Section>

        <Section title="Centre & location">
          <Item label="Package" value={r.package} />
          <Item label="TLC centre" value={r.center} />
          {r.centerOther && <Item label="Requested centre" value={r.centerOther} />}
          <Item label="City" value={r.city} />
          <Item label="State / region" value={r.stateRegion} />
          <Item label="Country" value={r.country} />
          <Item label="Contact address" value={r.contactAddress} />
          <Item label="Church" value={r.church} />
        </Section>

        <Section title="Involvement">
          <ul className="space-y-2 px-4 py-3">
            {flags.map(([label, on]) => (
              <li key={label} className="flex items-center gap-2.5 text-sm">
                <span
                  className={`inline-flex size-5 items-center justify-center rounded-full ${
                    on ? "bg-series-1 text-white" : "bg-surface-2 text-muted"
                  }`}
                >
                  {on ? <Check className="size-3" strokeWidth={3} aria-label="Yes" /> : <X className="size-3" aria-label="No" />}
                </span>
                <span className={on ? "" : "text-muted"}>{label}</span>
              </li>
            ))}
          </ul>
          {r.financialSupport && (
            <Item
              label="Pledge"
              value={`${r.supportCurrency ?? ""} ${r.supportAmount ? Number(r.supportAmount).toLocaleString("en") : ""}`.trim()}
            />
          )}
        </Section>

        <Section title="Consent & privacy">
          <Item
            label="Privacy notice"
            value={
              r.consentedAt
                ? `Agreed ${shortFmt.format(r.consentedAt)}${r.privacyNoticeVersion ? ` (version ${r.privacyNoticeVersion})` : ""}`
                : "No record: registered before the privacy notice"
            }
          />
          <Item label="TKP updates" value={r.moreInfoTkp ? "Opted in" : "Not opted in: don't send TKP news"} />
          {r.isMinor && (
            <>
              <Item label="Under 18" value="Yes: a parent or guardian must agree" />
              <Item label="Parent / guardian" value={[r.guardianName, r.guardianPhone].filter(Boolean).join(" · ")} />
              <Item
                label="Guardian agreed"
                value={r.guardianConsentedAt ? shortFmt.format(r.guardianConsentedAt) : "No record: contact their parent or guardian before they take part"}
              />
            </>
          )}
          <div className="px-4 py-2.5 text-sm">
            <Link href={`/privacy?email=${encodeURIComponent(r.email)}`} className="text-muted underline decoration-line underline-offset-2 hover:text-fg">
              Privacy request for this person (copy or delete everything)
            </Link>
          </div>
        </Section>

        <Section title="Additional information">
          <p className="px-4 py-3 text-sm whitespace-pre-wrap">
            {r.additionalInfo || <span className="text-muted">Nothing added.</span>}
          </p>
        </Section>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card overflow-hidden">
      <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">{title}</h2>
      <dl className="divide-y divide-line">{children}</dl>
    </section>
  );
}

function Item({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[150px_1fr] sm:gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="break-words">{value || <span className="text-muted">—</span>}</dd>
    </div>
  );
}
