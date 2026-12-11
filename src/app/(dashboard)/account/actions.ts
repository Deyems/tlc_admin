"use server";

import { revalidatePath } from "next/cache";
import { endAllSessions, endSessionById, requireAdmin } from "@/lib/auth";
import { findAccount, setTeamPassword } from "@/lib/accounts";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "@/lib/passwords";
import { rateLimit } from "@/lib/protection";

export async function endSessionAction(sid: string) {
  const session = await requireAdmin();
  if (sid === session.sid) return; // "Sign out" in the menu handles this browser
  await endSessionById(session.sub, String(sid));
  console.info(`[audit] ${session.sub} signed out one of their sessions`);
  revalidatePath("/account");
}

export async function endOtherSessionsAction() {
  const session = await requireAdmin();
  const n = await endAllSessions(session.sub, session.sid);
  console.info(`[audit] ${session.sub} signed out ${n} other session(s)`);
  revalidatePath("/account");
}

export type PasswordState = { error?: string; field?: "current" | "next" | "confirm"; done?: boolean };

/** Team accounts change their own password; owners' passwords live in ADMIN_USERS. */
export async function changePasswordAction(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const session = await requireAdmin();
  const current = String(formData.get("current") ?? "").slice(0, 200);
  const next = String(formData.get("next") ?? "").slice(0, 200);
  const confirm = String(formData.get("confirm") ?? "").slice(0, 200);

  const account = await findAccount(session.sub);
  if (!account || account.source !== "team" || !account.id) {
    return { error: "This account's password is set in Vercel (ADMIN_USERS), not here." };
  }
  if (!(await rateLimit("password-change", session.sub, 10, 900))) {
    return { error: "Too many attempts. Wait 15 minutes and try again." };
  }
  if (!(await verifyPassword(account.secret, current))) {
    return { error: "Your current password is incorrect.", field: "current" };
  }
  if (next.length < MIN_PASSWORD_LENGTH) {
    return { error: `Use at least ${MIN_PASSWORD_LENGTH} characters (3–4 random words work well).`, field: "next" };
  }
  if (next === current) return { error: "Choose a password different from the current one.", field: "next" };
  if (next !== confirm) return { error: "The new passwords don't match.", field: "confirm" };

  await setTeamPassword(account.id, await hashPassword(next));
  const n = await endAllSessions(session.sub, session.sid);
  console.info(`[audit] ${session.sub} changed their password (${n} other session(s) signed out)`);
  revalidatePath("/account");
  return { done: true };
}
