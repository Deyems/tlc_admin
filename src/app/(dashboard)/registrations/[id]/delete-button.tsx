"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useTransition } from "react";
import { deleteRegistrationAction } from "./actions";

export function DeleteButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (
          confirm(
            `Delete the registration for ${name}?\n\nThis cannot be undone. Their email address will be free to register again.`,
          )
        ) {
          start(() => deleteRegistrationAction(id));
        }
      }}
      className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-[#c22d2e] hover:bg-red-50 disabled:opacity-60 dark:text-[#f07a7b] dark:hover:bg-red-950/30"
    >
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
      Delete
    </button>
  );
}
