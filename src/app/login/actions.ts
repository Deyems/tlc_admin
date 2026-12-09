"use server";

import { redirect } from "next/navigation";
import { checkCredentials, endSession, startSession } from "@/lib/auth";
import { clientIp, isBot, rateLimit } from "@/lib/protection";

export type LoginState = { error?: string; email?: string };

/** Only same-site relative paths; rejects "//host", "/\host" and anything absolute. */
function safeNext(next: FormDataEntryValue | null) {
  const v = typeof next === "string" ? next : "";
  if (!v.startsWith("/") || v.startsWith("//") || v.includes("\\")) return "/";
  try {
    const url = new URL(v, "http://admin.local");
    return url.origin === "http://admin.local" ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 200);

  if (await isBot()) {
    return { error: "We couldn't verify your browser. Refresh the page and try again.", email };
  }

  // Brute-force protection: per network and per account, 15-minute windows.
  const ip = await clientIp();
  const [ipOk, accountOk] = await Promise.all([
    rateLimit("login-ip", ip, 10, 900),
    rateLimit("login-email", email.trim().toLowerCase(), 10, 900),
  ]);
  if (!ipOk || !accountOk) {
    return { error: "Too many sign-in attempts. Wait 15 minutes and try again.", email };
  }

  if (!(await checkCredentials(email, password))) {
    await new Promise((r) => setTimeout(r, 400)); // slow down guessing
    return { error: "Incorrect email or password.", email };
  }
  await startSession(email);
  console.info(`[audit] admin sign-in ${email.trim().toLowerCase()}`);
  redirect(safeNext(formData.get("next")));
}

export async function logout() {
  await endSession();
  redirect("/login");
}
