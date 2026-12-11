import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

/**
 * Where pages send a browser whose session was ended elsewhere (signed out on
 * the Account page, removed from the team, password reset) or has expired.
 * Pages can't change cookies while rendering, so this route clears it, then
 * shows the sign-in page with a short explanation.
 */
export async function GET(request: NextRequest) {
  (await cookies()).delete(SESSION_COOKIE);
  return NextResponse.redirect(new URL("/login?ended=1", request.url));
}
