import type { Metadata } from "next";
import Link from "next/link";

import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Sign in · Litform" };

export default function SignInPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1.5 mb-6 text-sm text-fg-muted">
        Sign in to build forms and track your progress.
      </p>

      <AuthForm mode="sign-in" />

      <p className="mt-6 text-sm text-fg-muted">
        Don&apos;t have an account?{" "}
        <Link href="/sign-up" className="font-medium text-brand hover:underline">
          Sign up
        </Link>
      </p>
    </>
  );
}
