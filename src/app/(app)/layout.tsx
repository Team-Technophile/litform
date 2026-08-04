import Link from "next/link";

import { requireSession } from "@/lib/auth/session";

import { SignOutButton } from "./sign-out-button";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 font-semibold tracking-tight"
          >
            <span
              aria-hidden
              className="grid size-6 place-items-center rounded-md bg-brand text-xs text-brand-fg"
            >
              L
            </span>
            Litform
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-fg-muted sm:inline">
              {session.user.name}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        {children}
      </main>
    </div>
  );
}
