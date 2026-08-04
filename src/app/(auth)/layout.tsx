import Link from "next/link";

import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Nobody signed in needs to see a sign-in page.
  if (await getSession()) redirect("/dashboard");

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-lg font-semibold tracking-tight"
        >
          <span
            aria-hidden
            className="grid size-7 place-items-center rounded-lg bg-brand text-sm text-brand-fg"
          >
            L
          </span>
          Litform
        </Link>
        {children}
      </div>
    </main>
  );
}
