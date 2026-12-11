import { LogOut, TreePine } from "lucide-react";
import { logout } from "../login/actions";
import { Suspense } from "react";
import { getSession } from "@/lib/auth";
import { NavLinks, NavLinksFallback } from "./nav-links";

export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-line bg-surface px-4 py-3 lg:h-screen lg:flex-col lg:items-stretch lg:justify-start lg:border-r lg:border-b-0 lg:px-3 lg:py-5">
        <div className="flex items-center gap-2.5 lg:px-2">
          <span className="inline-flex size-8 items-center justify-center rounded-lg bg-[#14332a] text-[#f0d08a]">
            <TreePine className="size-4" aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">TLC 2026</p>
            <Suspense fallback={<p className="text-xs text-muted">Admin</p>}>
              <RoleLabel />
            </Suspense>
          </div>
        </div>
        <Suspense fallback={<NavLinksFallback />}>
          <Nav />
        </Suspense>
        <form action={logout} className="lg:mt-auto">
          <button
            type="submit"
            className="inline-flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted transition hover:bg-surface-2 hover:text-fg"
          >
            <LogOut className="size-4" aria-hidden />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </form>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Links for the signed-in role (scanners only see Accreditation; owners also see Team). */
async function Nav() {
  const session = await getSession();
  return session ? <NavLinks role={session.role} owner={session.owner} /> : <NavLinksFallback />;
}

async function RoleLabel() {
  const session = await getSession();
  const label = session?.role === "scanner" ? "Accreditation" : session?.owner ? "Owner" : "Admin";
  return <p className="text-xs text-muted">{label}</p>;
}
