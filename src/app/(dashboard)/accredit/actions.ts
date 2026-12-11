"use server";

import { requireStaff } from "@/lib/auth";
import {
  accreditById,
  accreditByCode,
  accreditationCounts,
  searchForAccreditation,
  undoAccreditation,
  type AccreditOutcome,
  type Participant,
} from "@/lib/orientation-queries";

/** Only what the scanner screen needs: no email or phone on volunteers' phones. */
export type PassSummary = {
  id: string;
  code: string;
  fullName: string;
  unit: string | null;
  accreditedAt: string | null;
  accreditedBy: string | null;
  /** False = never confirmed at orientation: no valid pass, can't be accredited. */
  confirmed: boolean;
};

export type ScanResult =
  | { status: "accredited"; participant: PassSummary; counts: Counts }
  | { status: "already"; participant: PassSummary; counts: Counts }
  | { status: "not_confirmed"; participant: PassSummary; counts: Counts }
  | { status: "not_found"; code: string; counts: Counts };
export type Counts = { total: number; accredited: number };

const summary = (p: Participant): PassSummary => ({
  id: p.id,
  code: p.code,
  fullName: p.fullName,
  unit: p.unit,
  accreditedAt: p.accreditedAt?.toISOString() ?? null,
  accreditedBy: p.accreditedBy,
  confirmed: p.confirmedAt !== null,
});

async function respond(outcome: AccreditOutcome, by: string): Promise<ScanResult> {
  const counts = await accreditationCounts();
  switch (outcome.status) {
    case "not_found":
      return { status: "not_found", code: outcome.code, counts };
    case "accredited":
      console.info(`[audit] ${by} accredited ${outcome.participant.code}`);
      return { status: "accredited", participant: summary(outcome.participant), counts };
    case "already":
      return { status: "already", participant: summary(outcome.participant), counts };
    case "not_confirmed":
      return { status: "not_confirmed", participant: summary(outcome.participant), counts };
  }
}

export async function accreditCodeAction(code: string): Promise<ScanResult> {
  const session = await requireStaff();
  return respond(await accreditByCode(String(code).slice(0, 200), session.sub), session.sub);
}

export async function accreditIdAction(id: string): Promise<ScanResult> {
  const session = await requireStaff();
  return respond(await accreditById(String(id), session.sub), session.sub);
}

export async function undoAccreditationAction(id: string): Promise<Counts> {
  const session = await requireStaff();
  await undoAccreditation(String(id));
  console.info(`[audit] ${session.sub} undid accreditation ${id}`);
  return accreditationCounts();
}

export async function searchAction(q: string): Promise<PassSummary[]> {
  await requireStaff();
  const rows = await searchForAccreditation(String(q).slice(0, 100));
  return rows.map(summary);
}
