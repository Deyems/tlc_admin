"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createTeamAccount, deleteTeamAccount, envAccount, getTeamAccount, normaliseEmail, setTeamPassword } from "@/lib/accounts";
import { endAllSessions, requireOwner } from "@/lib/auth";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/lib/passwords";

const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters, or press Generate.`)
  .max(200, "Use at most 200 characters.");

const accountSchema = z.object({
  name: z.string().trim().min(2, "Enter their name.").max(80, "Use at most 80 characters."),
  email: z.email("Enter a valid email address.").max(200),
  role: z.enum(["admin", "scanner"], "Choose a role."),
  password: passwordSchema,
});

type Field = keyof z.infer<typeof accountSchema>;
export type CreateState = {
  errors?: Partial<Record<Field, string>>;
  error?: string;
  values?: { name: string; email: string; role: string };
  created?: { name: string; email: string; role: "admin" | "scanner"; password: string };
};

export async function createAccountAction(_prev: CreateState, formData: FormData): Promise<CreateState> {
  const owner = await requireOwner();
  const raw = {
    name: String(formData.get("name") ?? ""),
    email: normaliseEmail(String(formData.get("email") ?? "")),
    role: String(formData.get("role") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
  const values = { name: raw.name, email: raw.email, role: raw.role };
  const parsed = accountSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: CreateState["errors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as Field;
      errors[field] ??= issue.message;
    }
    return { errors, values };
  }
  const data = parsed.data;
  if (envAccount(data.email)) {
    return { errors: { email: "This email is already an account in Vercel (ADMIN_USERS or SCANNER_USERS)." }, values };
  }
  const res = await createTeamAccount({ ...data, passwordHash: await hashPassword(data.password), createdBy: owner.sub });
  if (!res.ok) return { errors: { email: "There is already an account with this email." }, values };

  console.info(`[audit] ${owner.sub} added ${data.role} account ${data.email}`);
  revalidatePath("/team");
  return { created: { name: data.name, email: data.email, role: data.role, password: data.password } };
}

export type ResetState = { error?: string; password?: string };

/** Sets a new password for a team account and signs it out everywhere. */
export async function resetPasswordAction(id: string, _prev: ResetState, formData: FormData): Promise<ResetState> {
  const owner = await requireOwner();
  const parsed = passwordSchema.safeParse(String(formData.get("password") ?? ""));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const account = await setTeamPassword(String(id), await hashPassword(parsed.data));
  if (!account) return { error: "This account no longer exists." };
  const n = await endAllSessions(account.email);
  console.info(`[audit] ${owner.sub} reset the password of ${account.email} (${n} session(s) signed out)`);
  revalidatePath("/team");
  return { password: parsed.data };
}

/** Signs an account out of every browser (team or environment account). */
export async function signOutEverywhereAction(email: string) {
  const owner = await requireOwner();
  const target = normaliseEmail(String(email));
  const n = await endAllSessions(target);
  console.info(`[audit] ${owner.sub} signed out ${target} everywhere (${n} session(s))`);
  revalidatePath("/team");
}

export async function removeAccountAction(id: string) {
  const owner = await requireOwner();
  const account = await getTeamAccount(String(id));
  if (!account) return;
  await deleteTeamAccount(account.id);
  const n = await endAllSessions(account.email);
  console.info(`[audit] ${owner.sub} removed ${account.role} account ${account.email} (${n} session(s) signed out)`);
  revalidatePath("/team");
}
