import { NextResponse, type NextRequest } from "next/server";
import { getAdmin } from "@/lib/auth";
import { exportRegistrations, type ListFilters } from "@/lib/queries";

const COLUMNS = [
  ["reference", "Reference"],
  ["createdAt", "Registered at (UTC)"],
  ["title", "Title"],
  ["fullName", "Full name"],
  ["email", "Email"],
  ["phone", "Phone"],
  ["gender", "Gender"],
  ["ageBracket", "Age bracket"],
  ["bornAgain", "Born again"],
  ["bornAgainWhen", "Born again when"],
  ["profession", "Profession"],
  ["willParticipate", "Going on outreach"],
  ["vehicleAvailable", "Vehicle available"],
  ["counsellor", "Counsellor"],
  ["followUp", "Follow-up"],
  ["moreInfoTkp", "Wants TKP info"],
  ["financialSupport", "Financial support"],
  ["supportCurrency", "Currency"],
  ["supportAmount", "Amount"],
  ["package", "Package"],
  ["center", "Centre"],
  ["centerOther", "Requested centre"],
  ["city", "City"],
  ["stateRegion", "State / region"],
  ["country", "Country"],
  ["contactAddress", "Contact address"],
  ["church", "Church"],
  ["additionalInfo", "Additional info"],
] as const;

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString() : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v);
  // Stop spreadsheet apps from executing user-entered text as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sp = request.nextUrl.searchParams;
  const pick = (k: string) => sp.get(k) || undefined;
  const filters: ListFilters = {
    q: pick("q"),
    center: pick("center"),
    country: pick("country"),
    package: pick("package"),
    gender: pick("gender"),
    age: pick("age"),
    involvement: pick("involvement"),
  };

  const rows = await exportRegistrations(filters);
  const lines = [
    COLUMNS.map(([, h]) => cell(h)).join(","),
    ...rows.map((row) => COLUMNS.map(([k]) => cell(row[k])).join(",")),
  ];
  const stamp = new Date().toISOString().slice(0, 10);
  // BOM so Excel opens UTF-8 (accents in names/centres) correctly.
  return new NextResponse("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tlc-2026-registrations-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
