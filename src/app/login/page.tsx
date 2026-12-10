import type { Metadata } from "next";
import { Suspense } from "react";
import { TreePine } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · TLC Admin" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-2 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-7 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[#14332a] text-[#f0d08a]">
            <TreePine className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="font-semibold">TLC 2026 Admin</h1>
            <p className="text-sm text-muted">Sign in to continue</p>
          </div>
        </div>
        <Suspense fallback={<LoginForm />}>
          <LoginFormWithNext searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function LoginFormWithNext({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next, ended } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : undefined} ended={ended === "1"} />;
}
