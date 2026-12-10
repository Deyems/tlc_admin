"use client";

import { BadgeCheck, LoaderCircle, Trash2, Undo2 } from "lucide-react";
import { useTransition } from "react";
import { accreditAction, deleteAction, undoAction } from "./actions";

export function ParticipantActions({ id, name, accredited }: { id: string; name: string; accredited: boolean }) {
  const [pending, start] = useTransition();
  const btn = "inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm hover:bg-surface-2 disabled:opacity-60";
  return (
    <div className="flex flex-wrap gap-2">
      {accredited ? (
        <button type="button" disabled={pending} className={btn} onClick={() => start(() => undoAction(id))}>
          <Undo2 className="size-4" aria-hidden /> Undo accreditation
        </button>
      ) : (
        <button type="button" disabled={pending} className={btn} onClick={() => start(() => accreditAction(id))}>
          <BadgeCheck className="size-4" aria-hidden /> Accredit now
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (confirm(`Delete ${name}'s orientation attendance?\n\nTheir QR pass will stop working and their email can be used to mark attendance again.`)) {
            start(() => deleteAction(id));
          }
        }}
        className={`${btn} text-[#c22d2e] hover:bg-red-50 dark:text-[#f07a7b] dark:hover:bg-red-950/30`}
      >
        {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
        Delete
      </button>
    </div>
  );
}
