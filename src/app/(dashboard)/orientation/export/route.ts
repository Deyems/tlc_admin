import { NextResponse, type NextRequest } from "next/server";
import { getAdmin } from "@/lib/auth";
import { exportParticipants, type ParticipantFilters } from "@/lib/orientation-queries";

const COLUMNS = [
  ["code", "Pass code"],
  ["fullName", "Full name"],
  ["email", "Email"],
  ["phone", "Phone"],
  ["unit", "Preferred unit"],
  ["createdAt", "Submitted form (UTC)"],
  ["confirmedAt", "Confirmed at orientation (UTC)"],
  ["confirmedBy", "Confirmed by"],
  ["accreditedAt", "Accredited at (UTC)"],
  ["accreditedBy", "Accredited by"],
  ["consentedAt", "Agreed to privacy notice (UTC)"],
  ["privacyNoticeVersion", "Privacy notice version"],
] as const;

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString() : String(v);
  // Stop spreadsheet apps from executing user-entered text as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sp = request.nextUrl.searchParams;
  const pick = (k: string) => sp.get(k) || undefined;
  const filters: ParticipantFilters = { q: pick("q"), unit: pick("unit"), status: pick("status"), day: pick("day") };

  const rows = await exportParticipants(filters);
  // Exports are copies of personal data leaving the system: keep a trail of who took them.
  console.info(`[audit] ${admin.sub} exported ${rows.length} orientation attendee(s) to CSV`);
  const lines = [
    COLUMNS.map(([, h]) => cell(h)).join(","),
    // An unconfirmed person has no pass yet: leave the code out so it can't be used.
    ...rows.map((row) => COLUMNS.map(([k]) => cell(k === "code" && !row.confirmedAt ? "" : row[k])).join(",")),
  ];
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tlc-2026-orientation-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
