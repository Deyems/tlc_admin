"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useActionState, useTransition } from "react";
import { deletePersonAction, purgeAction } from "./actions";

export function DeletePersonButton({ email, records }: { email: string; records: number }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (
          confirm(
            `Delete all ${records} record(s) for ${email}?\n\nTheir registration and orientation attendance are removed, and any QR pass stops working. This cannot be undone.`,
          )
        ) {
          start(() => deletePersonAction(email));
        }
      }}
      className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-[#c22d2e] hover:bg-red-50 disabled:opacity-60 dark:text-[#f07a7b] dark:hover:bg-red-950/30"
    >
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
      Delete all their data
    </button>
  );
}

export function PurgeForm({ phrase }: { phrase: string }) {
  const [state, action, pending] = useActionState(purgeAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="phrase" className="block text-sm">
        Type <span className="font-mono font-semibold">{phrase}</span> to confirm
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="phrase"
          name="phrase"
          autoComplete="off"
          spellCheck={false}
          className="field max-w-xs font-mono"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-lg bg-[#c22d2e] px-3 py-2 text-sm font-medium text-white hover:bg-[#a52627] disabled:opacity-60"
        >
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
          Delete all registrations and attendees
        </button>
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-[#c22d2e] dark:text-[#f07a7b]">
          {state.error}
        </p>
      )}
    </form>
  );
}
