"use client";

import { CircleAlert, CircleCheck, LoaderCircle, LogOut } from "lucide-react";
import { useActionState, useTransition } from "react";
import { PasswordInput } from "@/components/password-input";
import { changePasswordAction, endOtherSessionsAction, endSessionAction, type PasswordState } from "./actions";

const btn =
  "inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm hover:bg-surface-2 disabled:opacity-60";

export function EndSessionButton({ sid }: { sid: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} className={btn} onClick={() => start(() => endSessionAction(sid))}>
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogOut className="size-4" aria-hidden />}
      Sign out
    </button>
  );
}

export function EndOtherSessionsButton({ count }: { count: number }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={btn}
      onClick={() => {
        if (confirm(`Sign out the other ${count} browser${count === 1 ? "" : "s"}?`)) start(() => endOtherSessionsAction());
      }}
    >
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogOut className="size-4" aria-hidden />}
      Sign out all other browsers
    </button>
  );
}

export function ChangePasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePasswordAction, {});
  const invalid = (field: PasswordState["field"]) => (state.field === field ? true : undefined);
  return (
    <form action={action} className="space-y-4" key={state.done ? "done" : "form"}>
      {state.done && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          <CircleCheck className="size-4 shrink-0 text-[#0a7d1c] dark:text-[#4cc764]" aria-hidden /> Password changed. Your other
          browsers were signed out.
        </p>
      )}
      {state.error && (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          <CircleAlert className="size-4 shrink-0" aria-hidden /> {state.error}
        </p>
      )}
      {/* Lets password managers file the new password under the right account. */}
      <input type="text" name="username" autoComplete="username" value={email} hidden readOnly />
      <div>
        <label htmlFor="current" className="mb-1.5 block text-sm font-medium">
          Current password
        </label>
        <PasswordInput id="current" name="current" autoComplete="current-password" required aria-invalid={invalid("current")} />
      </div>
      <div>
        <label htmlFor="next" className="mb-1.5 block text-sm font-medium">
          New password
        </label>
        <PasswordInput id="next" name="next" autoComplete="new-password" minLength={12} required aria-invalid={invalid("next")} aria-describedby="next-hint" />
        <p id="next-hint" className="mt-1.5 text-xs text-muted">
          At least 12 characters. 3–4 random words work well.
        </p>
      </div>
      <div>
        <label htmlFor="confirm" className="mb-1.5 block text-sm font-medium">
          Repeat new password
        </label>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required aria-invalid={invalid("confirm")} />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2 text-sm font-semibold text-surface transition hover:opacity-90 disabled:opacity-60"
      >
        {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
        Change password
      </button>
    </form>
  );
}
