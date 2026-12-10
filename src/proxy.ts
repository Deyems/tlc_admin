import { NextResponse, type NextRequest } from "next/server";
import { homeFor, scannerMayOpen, SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Optimistic gate: bounce visitors without a valid session to /login, and keep
 * scanner accounts on the Accreditation page. Pages/actions re-check (lib/auth.ts).
 */
export async function proxy(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  const { pathname, search } = request.nextUrl;

  if (!session && pathname !== "/login") {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (session && pathname === "/login") {
    return NextResponse.redirect(new URL(homeFor(session.role), request.url));
  }
  if (session?.role === "scanner" && !scannerMayOpen(pathname)) {
    return NextResponse.redirect(new URL(homeFor("scanner"), request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
