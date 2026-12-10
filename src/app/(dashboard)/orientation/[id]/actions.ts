"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { accreditById, deleteParticipant, undoAccreditation } from "@/lib/orientation-queries";

export async function accreditAction(id: string) {
  const admin = await requireAdmin();
  const res = await accreditById(id, admin.sub);
  if (res.status === "accredited") console.info(`[audit] ${admin.sub} accredited ${res.participant.code}`);
  revalidatePath(`/orientation/${id}`);
}

export async function undoAction(id: string) {
  const admin = await requireAdmin();
  await undoAccreditation(id);
  console.info(`[audit] ${admin.sub} undid accreditation ${id}`);
  revalidatePath(`/orientation/${id}`);
}

export async function deleteAction(id: string) {
  const admin = await requireAdmin();
  await deleteParticipant(id);
  console.info(`[audit] ${admin.sub} deleted orientation attendee ${id}`);
  redirect("/orientation");
}
