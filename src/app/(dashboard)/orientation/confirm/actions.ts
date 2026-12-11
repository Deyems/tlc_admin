"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { confirmAttendance, undoConfirmation } from "@/lib/orientation-queries";

export type QueueResult = { ok: true } | { ok: false; message: string };

/** Admins only: confirms the person is physically at orientation, which issues their QR pass. */
export async function confirmFromQueue(id: string): Promise<QueueResult> {
  const admin = await requireAdmin();
  const res = await confirmAttendance(String(id), admin.sub);
  revalidatePath("/orientation/confirm");
  if (res.status === "not_found") return { ok: false, message: "This person's record was deleted." };
  if (res.status === "confirmed") console.info(`[audit] ${admin.sub} confirmed orientation attendance of ${res.participant.code}`);
  return { ok: true }; // "already": someone else confirmed them a moment ago; same end result
}

export async function undoFromQueue(id: string): Promise<QueueResult> {
  const admin = await requireAdmin();
  const res = await undoConfirmation(String(id));
  revalidatePath("/orientation/confirm");
  if (res === "accredited") return { ok: false, message: "Already accredited on outreach day, so the confirmation can't be undone." };
  if (res === "undone") console.info(`[audit] ${admin.sub} undid orientation confirmation ${id}`);
  return { ok: true };
}
