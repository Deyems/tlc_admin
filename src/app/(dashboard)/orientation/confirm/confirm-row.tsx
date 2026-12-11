"use client";

import { ClipboardCheck, LoaderCircle, Undo2 } from "lucide-react";
import { useState, useTransition } from "react";
import { confirmFromQueue, undoFromQueue, type QueueResult } from "./actions";

function useQueueAction(action: (id: string) => Promise<QueueResult>, id: string) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = () =>
    start(async () => {
      setError(null);
      try {
        const res = await action(id);
        if (!res.ok) setError(res.message);
      } catch {
        setError("Couldn't reach the server. Try again.");
      }
    });
  return { pending, error, run };
}

export function ConfirmButton({ id, name }: { id: string; name: string }) {
  const { pending, error, run } = useQueueAction(confirmFromQueue, id);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={run}
        aria-label={`Confirm ${name} is here`}
        className="inline-flex items-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-sm font-semibold text-surface transition hover:opacity-90 disabled:opacity-60"
      >
        {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ClipboardCheck className="size-4" aria-hidden />}
        Confirm
      </button>
      {error && <p className="text-xs text-[#c22d2e] dark:text-[#f07a7b]">{error}</p>}
    </div>
  );
}

export function UndoConfirmButton({ id, name }: { id: string; name: string }) {
  const { pending, error, run } = useQueueAction(undoFromQueue, id);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm(`Undo ${name}'s confirmation? Their QR pass stops working until they're confirmed again.`)) run();
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium hover:bg-surface-2 disabled:opacity-60"
      >
        {pending ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <Undo2 className="size-3.5" aria-hidden />} Undo
      </button>
      {error && <p className="max-w-[220px] text-right text-xs text-[#c22d2e] dark:text-[#f07a7b]">{error}</p>}
    </div>
  );
}
