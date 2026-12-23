import Link from "next/link";

import { getSession } from "@/lib/auth/session";

const ctaPrimary =
  "inline-flex h-12 items-center rounded-[var(--radius)] bg-brand px-6 font-medium text-brand-fg transition-opacity hover:opacity-90";
const ctaSecondary =
  "inline-flex h-12 items-center rounded-[var(--radius)] border border-border-strong bg-surface px-6 font-medium transition-colors hover:bg-raised";

export default async function HomePage() {
  const session = await getSession();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-16 text-center">
      <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-fg-muted">
        Rebuilt for 2026
      </span>

      <h1 className="mt-6 max-w-2xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
        Forms people actually finish
      </h1>

      <p className="mt-4 max-w-lg text-pretty text-fg-muted">
        One question at a time, with points, streaks and badges that carry
        respondents all the way to the last answer.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {session ? (
          <Link href="/dashboard" className={ctaPrimary}>
            Go to dashboard
          </Link>
        ) : (
          <>
            <Link href="/sign-up" className={ctaPrimary}>
              Get started
            </Link>
            <Link href="/sign-in" className={ctaSecondary}>
              Sign in
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
