import type { Metadata } from "next";
import { listTeam, type TeamMember } from "@/lib/accounts";
import { requireOwner } from "@/lib/auth";
import { MAX_SESSIONS } from "@/lib/session";
import { AddAccountForm, MemberActions } from "./team-forms";

export const metadata: Metadata = { title: "Team · TLC Admin" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });

function RoleBadge({ member }: { member: TeamMember }) {
  const label = member.source === "owner" ? "Owner" : member.role === "admin" ? "Admin" : "Scanner";
  const tone =
    member.source === "owner"
      ? "bg-[#14332a] text-[#f0d08a]"
      : member.role === "admin"
        ? "bg-series-1/10 text-series-1"
        : "bg-surface-2 text-muted";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span>;
}

export default async function TeamPage() {
  const session = await requireOwner();
  const team = await listTeam();
  const counts = {
    admins: team.filter((m) => m.role === "admin").length,
    scanners: team.filter((m) => m.role === "scanner").length,
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
      <p className="mt-1 text-sm text-muted">
        {counts.admins} admin{counts.admins === 1 ? "" : "s"} · {counts.scanners} scanner{counts.scanners === 1 ? "" : "s"}. Owners
        come from <code className="font-mono">ADMIN_USERS</code> in Vercel and are the only ones who can manage this page.
      </p>

      <section className="card mt-6 p-4 sm:p-5" aria-labelledby="add-heading">
        <h2 id="add-heading" className="mb-4 text-sm font-semibold">
          Add an account
        </h2>
        <AddAccountForm />
      </section>

      <section className="card mt-4 overflow-hidden" aria-labelledby="members-heading">
        <h2 id="members-heading" className="border-b border-line px-4 py-3 text-sm font-semibold">
          Accounts
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line bg-surface-2 text-xs text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium">Last sign-in</th>
                <th className="px-4 py-2.5 font-medium">Signed-in browsers</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {team.map((m) => {
                const isYou = m.email === session.sub;
                return (
                  <tr key={m.email} className="align-top">
                    <td className="px-4 py-3">
                      <div className="font-medium">
                        {m.name}
                        {isYou && <span className="ml-2 text-xs font-normal text-muted">(you)</span>}
                      </div>
                      {m.name !== m.email && <div className="text-xs text-muted">{m.email}</div>}
                      {m.source !== "team" ? (
                        <div className="text-xs text-muted">Set in Vercel</div>
                      ) : (
                        m.createdBy && <div className="text-xs text-muted">Added by {m.createdBy}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <RoleBadge member={m} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {m.lastSignInAt ? dateFmt.format(m.lastSignInAt) : m.source === "team" ? "Never" : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                      {m.activeSessions} <span className="text-muted">/ {MAX_SESSIONS}</span>
                    </td>
                    <td className="px-4 py-3">
                      <MemberActions id={m.source === "team" ? m.id : undefined} email={m.email} name={m.name} activeSessions={m.activeSessions} isYou={isYou} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
