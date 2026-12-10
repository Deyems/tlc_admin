import { NextResponse, type NextRequest } from "next/server";
import { homeFor, scannerMayOpen, SESSION_COOKIE, SESSION_ENDED_PATH, verifySession } from "@/lib/session";

/**
 * Optimistic gate: bounce visitors without a valid session to /login, and keep
 * scanner accounts on the Accreditation page. This only checks the cookie's
 * signature; pages and actions also check the session is still active (lib/auth.ts).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // Clears the cookie of a session that ended elsewhere; must always be reachable.
  if (pathname === SESSION_ENDED_PATH) return NextResponse.next();
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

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
