"use server";

import { redirect } from "next/navigation";
import { requireAdmin, requireOwner } from "@/lib/auth";
import { deletePersonData, purgeAllPersonalData } from "@/lib/privacy-queries";
import { PURGE_PHRASE, retentionPassed } from "@/lib/retention";

/** Right to erasure: deletes the person's registration and orientation records. */
export async function deletePersonAction(email: string) {
  const admin = await requireAdmin();
  const clean = email.trim().toLowerCase();
  if (!clean.includes("@")) redirect("/privacy");
  const res = await deletePersonData(clean);
  // The audit line names counts, not the person: the point of the request is that we stop holding their data.
  console.info(`[audit] ${admin.sub} deleted a person's data on request (${res.registrations} registration(s), ${res.participants} attendee record(s))`);
  redirect(`/privacy?deleted=${res.registrations + res.participants}`);
}

export type PurgeState = { error?: string } | undefined;

/** End of retention: owners only, only after DATA_RETENTION_UNTIL, with the typed phrase. */
export async function purgeAction(_prev: PurgeState, form: FormData): Promise<PurgeState> {
  const owner = await requireOwner();
  if (!retentionPassed()) return { error: "The retention date hasn't passed yet." };
  if (String(form.get("phrase") ?? "").trim() !== PURGE_PHRASE) {
    return { error: `Type ${PURGE_PHRASE} exactly to confirm.` };
  }
  const res = await purgeAllPersonalData();
  console.info(`[audit] ${owner.sub} deleted all TLC 2026 personal data at the end of retention (${res.registrations} registration(s), ${res.participants} attendee record(s))`);
  redirect(`/privacy?purged=${res.registrations + res.participants}`);
}
