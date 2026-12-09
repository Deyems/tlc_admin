"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { deleteRegistration } from "@/lib/queries";

export async function deleteRegistrationAction(id: string) {
  const admin = await requireAdmin();
  await deleteRegistration(id);
  console.info(`[audit] ${admin.sub} deleted registration ${id}`);
  redirect("/registrations");
}
