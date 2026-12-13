"use client";

import { CircleUser, ClipboardCheck, LayoutDashboard, ScanLine, ShieldCheck, Table2, UserCheck, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/session";

const LINKS = [
  { href: "/", label: "Overview", icon: LayoutDashboard, roles: ["admin"] },
  { href: "/registrations", label: "Registrations", icon: Table2, roles: ["admin"] },
  { href: "/orientation", label: "Orientation", icon: UserCheck, roles: ["admin"] },
  { href: "/orientation/confirm", label: "Confirm attendance", icon: ClipboardCheck, roles: ["admin"] },
  { href: "/accredit", label: "Accreditation", icon: ScanLine, roles: ["admin", "scanner"] },
  { href: "/privacy", label: "Privacy", icon: ShieldCheck, roles: ["admin"] },
  { href: "/team", label: "Team", icon: UsersRound, roles: ["owner"] },
  { href: "/account", label: "Account", icon: CircleUser, roles: ["admin"] },
] as const;

/** "owner" = an admin listed in ADMIN_USERS (sees the Team page as well). */
type Audience = Role | "owner";

export function NavLinks({ role, owner }: { role: Role; owner: boolean }) {
  return <NavList pathname={usePathname()} audience={owner ? ["admin", "owner"] : [role]} />;
}

/** Placeholder with the same footprint, shown until the session and pathname are known. */
export function NavLinksFallback() {
  return <nav className="flex gap-1 lg:mt-8 lg:flex-col" aria-hidden />;
}

const matches = (href: string, pathname: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

function NavList({ pathname, audience }: { pathname: string; audience: Audience[] }) {
  const links = LINKS.filter((l) => (l.roles as readonly Audience[]).some((r) => audience.includes(r)));
  // The most specific match wins: /orientation/confirm highlights "Confirm attendance", not "Orientation".
  const current = links.filter((l) => matches(l.href, pathname)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="flex gap-1 lg:mt-8 lg:flex-col">
      {links.map(({ href, label, icon: Icon }) => {
        const active = href === current;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active ? "bg-surface-2 text-fg" : "text-muted hover:bg-surface-2 hover:text-fg"
            }`}
          >
            <Icon className="size-4" aria-hidden />
            <span className="hidden sm:inline">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
