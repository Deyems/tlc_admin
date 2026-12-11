import { requireStaff } from "@/lib/auth";
import { accreditationCounts } from "@/lib/orientation-queries";
import { Scanner } from "./scanner";

export default async function AccreditPage() {
  await requireStaff();
  const counts = await accreditationCounts();
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Accreditation</h1>
        <p className="mt-1 text-sm text-muted">
          Scan the QR pass participants got when staff confirmed them at orientation. Each pass can be accredited once.
        </p>
      </div>
      <Scanner initialCounts={counts} />
    </main>
  );
}
