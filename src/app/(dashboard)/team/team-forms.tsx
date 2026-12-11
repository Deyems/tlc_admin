"use client";

import { Check, CircleAlert, CircleCheck, Copy, KeyRound, LoaderCircle, LogOut, Trash2, UserPlus, Wand2, X } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { PasswordInput } from "@/components/password-input";
import { generatePassword } from "@/lib/generate-password";
import { createAccountAction, removeAccountAction, resetPasswordAction, signOutEverywhereAction, type CreateState, type ResetState } from "./actions";

const btn =
  "inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium hover:bg-surface-2 disabled:opacity-60";
const danger = "text-[#c22d2e] hover:bg-red-50 dark:text-[#f07a7b] dark:hover:bg-red-950/30";

/**
 * Password field with a Generate button. It keeps its own value so a failed
 * submit doesn't clear it (React resets uncontrolled fields after a form action).
 */
function NewPasswordField({ id, invalid, describedBy, small }: { id: string; invalid?: boolean; describedBy?: string; small?: boolean }) {
  const [value, setValue] = useState("");
  return (
    <div className="flex gap-2">
      <div className="min-w-0 flex-1">
        <PasswordInput
          id={id}
          name="password"
          required
          autoComplete="new-password"
          minLength={12}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedBy}
        />
      </div>
      <button
        type="button"
        className={small ? btn : "inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm hover:bg-surface-2"}
        onClick={() => setValue(generatePassword())}
      >
        <Wand2 className={small ? "size-3.5" : "size-4"} aria-hidden /> Generate
      </button>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={btn}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {copied ? "Copied" : label}
    </button>
  );
}

/** Sign-in details to pass on once; the password is not stored in readable form, so it can't be shown again. */
function Credentials({ email, password, onClose }: { email: string; password: string; onClose: () => void }) {
  const details = `TLC Admin sign-in\nEmail: ${email}\nPassword: ${password}`;
  return (
    <div role="status" className="rounded-xl border border-line bg-surface-2 p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-2 font-medium">
          <CircleCheck className="size-4 shrink-0 text-[#0a7d1c] dark:text-[#4cc764]" aria-hidden /> Share these sign-in details privately
        </p>
        <button type="button" onClick={onClose} aria-label="Dismiss" className="rounded p-0.5 text-muted hover:text-fg">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted">Email</dt>
        <dd className="break-all">{email}</dd>
        <dt className="text-muted">Password</dt>
        <dd className="font-mono break-all">{password}</dd>
      </dl>
      <p className="mt-2 text-xs text-muted">This is the only time the password is shown. They can change it on their Account page.</p>
      <div className="mt-2">
        <CopyButton text={details} label="Copy details" />
      </div>
    </div>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1.5 text-xs text-red-700 dark:text-red-300">
      <CircleAlert className="size-3.5 shrink-0" aria-hidden /> {message}
    </p>
  );
}

const ROLES = [
  { value: "admin", label: "Admin", hint: "Everything except managing the team" },
  { value: "scanner", label: "Scanner", hint: "Outreach-day volunteer: Accreditation page only" },
] as const;

export function AddAccountForm() {
  // `round` counts successful additions: the form remounts (clearing it) only when one succeeds.
  const [state, action, pending] = useActionState<CreateState & { round?: number }, FormData>(async (prev, formData) => {
    const next = await createAccountAction(prev, formData);
    return { ...next, round: (prev.round ?? 0) + (next.created ? 1 : 0) };
  }, {});
  const [dismissed, setDismissed] = useState<CreateState | null>(null);
  const e = state.errors ?? {};
  const created = state.created && dismissed !== state ? state.created : null;

  return (
    <div className="space-y-4">
      {created && <Credentials email={created.email} password={created.password} onClose={() => setDismissed(state)} />}
      {/* A new key after each success clears the fields for the next person. */}
      <form action={action} key={state.round ?? 0} className="grid gap-4 sm:grid-cols-2" noValidate>
        <div>
          <label htmlFor="new-name" className="mb-1.5 block text-sm font-medium">
            Name
          </label>
          <input id="new-name" name="name" required autoComplete="off" defaultValue={state.values?.name} aria-invalid={e.name ? true : undefined} aria-describedby={e.name ? "new-name-error" : undefined} className="field" />
          <FieldError id="new-name-error" message={e.name} />
        </div>
        <div>
          <label htmlFor="new-email" className="mb-1.5 block text-sm font-medium">
            Email
          </label>
          <input id="new-email" name="email" type="email" required autoComplete="off" defaultValue={state.values?.email} aria-invalid={e.email ? true : undefined} aria-describedby={e.email ? "new-email-error" : undefined} className="field" />
          <FieldError id="new-email-error" message={e.email} />
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">Role</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {ROLES.map((r) => (
              <label key={r.value} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line px-3 py-2.5 has-checked:border-series-1 has-checked:bg-series-1/5">
                <input type="radio" name="role" value={r.value} defaultChecked={(state.values?.role ?? "admin") === r.value} className="mt-0.5 accent-series-1" />
                <span>
                  <span className="block text-sm font-medium">{r.label}</span>
                  <span className="block text-xs text-muted">{r.hint}</span>
                </span>
              </label>
            ))}
          </div>
          <FieldError id="new-role-error" message={e.role} />
        </fieldset>
        <div className="sm:col-span-2">
          <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium">
            Password
          </label>
          <NewPasswordField id="new-password" invalid={!!e.password} describedBy={e.password ? "new-password-hint new-password-error" : "new-password-hint"} />
          <p id="new-password-hint" className="mt-1.5 text-xs text-muted">
            At least 12 characters. Press the eye to see it; you&apos;ll pass it on yourself.
          </p>
          <FieldError id="new-password-error" message={e.password} />
        </div>
        {state.error && <p className="text-sm text-red-700 sm:col-span-2 dark:text-red-300">{state.error}</p>}
        <div className="sm:col-span-2">
          <button type="submit" disabled={pending} className="inline-flex items-center gap-2 rounded-lg bg-fg px-4 py-2 text-sm font-semibold text-surface transition hover:opacity-90 disabled:opacity-60">
            {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <UserPlus className="size-4" aria-hidden />}
            Add account
          </button>
        </div>
      </form>
    </div>
  );
}

/** Row actions on the Team page. Environment accounts can only be signed out. */
export function MemberActions({ id, email, name, activeSessions, isYou }: { id?: string; email: string; name: string; activeSessions: number; isYou: boolean }) {
  const [pending, start] = useTransition();
  const [resetting, setResetting] = useState(false);

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-1.5">
        {id && (
          <button type="button" className={btn} aria-expanded={resetting} onClick={() => setResetting((v) => !v)}>
            <KeyRound className="size-3.5" aria-hidden /> Reset password
          </button>
        )}
        {activeSessions > 0 && (
          <button
            type="button"
            disabled={pending}
            className={btn}
            onClick={() => {
              const msg = isYou
                ? `Sign yourself out of all ${activeSessions} browser(s), including this one?`
                : `Sign ${name} out of ${activeSessions} browser(s)?`;
              if (confirm(msg)) start(() => signOutEverywhereAction(email));
            }}
          >
            <LogOut className="size-3.5" aria-hidden /> Sign out everywhere
          </button>
        )}
        {id && (
          <button
            type="button"
            disabled={pending}
            className={`${btn} ${danger}`}
            onClick={() => {
              if (confirm(`Remove ${name} (${email})?\n\nThey are signed out immediately and can no longer sign in.`)) start(() => removeAccountAction(id));
            }}
          >
            {pending ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />} Remove
          </button>
        )}
      </div>
      {id && resetting && <ResetPasswordForm id={id} email={email} onDone={() => setResetting(false)} />}
    </div>
  );
}

function ResetPasswordForm({ id, email, onDone }: { id: string; email: string; onDone: () => void }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPasswordAction.bind(null, id), {});
  const fieldId = `reset-${id}`;

  if (state.password) return <div className="w-full max-w-sm text-left"><Credentials email={email} password={state.password} onClose={onDone} /></div>;

  return (
    <form action={action} className="w-full max-w-sm space-y-2 rounded-xl border border-line bg-surface-2 p-3 text-left" noValidate>
      <label htmlFor={fieldId} className="block text-xs font-medium">
        New password for {email}
      </label>
      <NewPasswordField id={fieldId} invalid={!!state.error} small />
      {state.error && <p className="text-xs text-red-700 dark:text-red-300">{state.error}</p>}
      <p className="text-xs text-muted">They are signed out of every browser.</p>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="inline-flex items-center gap-1.5 rounded-lg bg-fg px-3 py-1.5 text-xs font-semibold text-surface hover:opacity-90 disabled:opacity-60">
          {pending && <LoaderCircle className="size-3.5 animate-spin" aria-hidden />} Set password
        </button>
        <button type="button" className={btn} onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
