import type { Metadata } from "next";
import { KeyRound, Monitor } from "lucide-react";
import { findAccount } from "@/lib/accounts";
import { listSessions, requireAdmin } from "@/lib/auth";
import { MAX_SESSIONS, SESSION_TTL_SECONDS } from "@/lib/session";
import { ChangePasswordForm, EndOtherSessionsButton, EndSessionButton } from "./account-forms";

export const metadata: Metadata = { title: "Your account · TLC Admin" };

const timeFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });

export default async function AccountPage() {
  const session = await requireAdmin();
  const [account, sessions] = await Promise.all([findAccount(session.sub), listSessions(session.sub)]);
  const others = sessions.filter((s) => s.id !== session.sid).length;
  const hours = SESSION_TTL_SECONDS / 3600;

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Your account</h1>
      <p className="mt-1 text-sm text-muted">
        {account?.name && account.name !== session.sub ? `${account.name} · ` : ""}
        {session.sub} · {session.owner ? "Owner" : "Admin"}
      </p>

      <section className="card mt-6 overflow-hidden" aria-labelledby="sessions-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 id="sessions-heading" className="text-sm font-semibold">
              Signed-in browsers
            </h2>
            <p className="text-xs text-muted">
              {sessions.length} of {MAX_SESSIONS} allowed. Each lasts {hours} hours from sign-in; signing in on another browser
              beyond {MAX_SESSIONS} signs out the oldest.
            </p>
          </div>
          {others > 0 && <EndOtherSessionsButton count={others} />}
        </div>
        <ul className="divide-y divide-line">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-start gap-3">
                <Monitor className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                <div>
                  <p className="text-sm font-medium">
                    {s.userAgent ?? "Browser"}
                    {s.id === session.sid && (
                      <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-normal text-muted">This browser</span>
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    Signed in {timeFmt.format(s.createdAt)} · ends {timeFmt.format(s.expiresAt)}
                  </p>
                </div>
              </div>
              {s.id !== session.sid && <EndSessionButton sid={s.id} />}
            </li>
          ))}
        </ul>
      </section>

      <section className="card mt-4 overflow-hidden" aria-labelledby="password-heading">
        <h2 id="password-heading" className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-semibold">
          <KeyRound className="size-4 text-muted" aria-hidden /> Password
        </h2>
        <div className="max-w-md px-4 py-4">
          {account?.source === "team" ? (
            <ChangePasswordForm email={session.sub} />
          ) : (
            <p className="text-sm text-muted">
              Owner passwords are set in Vercel, in the <code className="font-mono text-fg">ADMIN_USERS</code> variable. To change
              yours, run <code className="font-mono text-fg">npm run hash-password</code> in the admin folder, replace your entry,
              then redeploy.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
