import { getAdmin } from "@/lib/auth";
import { exportPersonData } from "@/lib/privacy-queries";

/** Download everything held for one email as JSON, to send to the person (access / portability request). */
export async function GET(request: Request) {
  const admin = await getAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });

  const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase() ?? "";
  if (!email.includes("@")) return new Response("Missing email", { status: 400 });

  const data = await exportPersonData(email);
  console.info(`[audit] ${admin.sub} exported a person's data for a privacy request`);
  const file = `tlc-2026-data-${email.replace(/[^a-z0-9]+/g, "-").slice(0, 60)}.json`;
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    },
  });
}
