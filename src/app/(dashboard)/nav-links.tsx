"use client";

import { LayoutDashboard, ScanLine, Table2, UserCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/session";

const LINKS = [
  { href: "/", label: "Overview", icon: LayoutDashboard, roles: ["admin"] },
  { href: "/registrations", label: "Registrations", icon: Table2, roles: ["admin"] },
  { href: "/orientation", label: "Orientation", icon: UserCheck, roles: ["admin"] },
  { href: "/accredit", label: "Accreditation", icon: ScanLine, roles: ["admin", "scanner"] },
] as const;

export function NavLinks({ role }: { role: Role }) {
  return <NavList pathname={usePathname()} role={role} />;
}

/** Placeholder with the same footprint, shown until the session and pathname are known. */
export function NavLinksFallback() {
  return <nav className="flex gap-1 lg:mt-8 lg:flex-col" aria-hidden />;
}

function NavList({ pathname, role }: { pathname: string; role: Role }) {
  return (
    <nav className="flex gap-1 lg:mt-8 lg:flex-col">
      {LINKS.filter((l) => (l.roles as readonly Role[]).includes(role)).map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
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
