"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { signIn, signUp } from "@/lib/auth/client";

type Mode = "sign-in" | "sign-up";

/** better-auth's minPasswordLength; kept in sync with src/lib/auth/index.ts. */
const MIN_PASSWORD_LENGTH = 8;

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const isSignUp = mode === "sign-up";

  const [pending, setPending] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {},
  );

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    // Validate before the round trip so the message lands on the field.
    const errors: Record<string, string> = {};
    if (isSignUp && name.length < 2) {
      errors.name = "Please enter your name.";
    }
    if (!email.includes("@")) {
      errors.email = "Please enter a valid email address.";
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setPending(true);
    const { error } = isSignUp
      ? await signUp.email({ name, email, password })
      : await signIn.email({ email, password });
    setPending(false);

    if (error) {
      // Sign-in failures stay deliberately vague — naming which of email or
      // password was wrong tells an attacker which accounts exist.
      setFormError(
        isSignUp
          ? (error.message ?? "Could not create your account.")
          : "That email and password combination doesn't match an account.",
      );
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {isSignUp ? (
        <Field label="Name" htmlFor="name" error={fieldErrors.name}>
          <Input
            id="name"
            name="name"
            autoComplete="name"
            required
            aria-invalid={Boolean(fieldErrors.name)}
          />
        </Field>
      ) : null}

      <Field label="Email" htmlFor="email" error={fieldErrors.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={Boolean(fieldErrors.email)}
        />
      </Field>

      <Field
        label="Password"
        htmlFor="password"
        hint={isSignUp ? `At least ${MIN_PASSWORD_LENGTH} characters.` : undefined}
        error={fieldErrors.password}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={isSignUp ? "new-password" : "current-password"}
          required
          aria-invalid={Boolean(fieldErrors.password)}
        />
      </Field>

      {formError ? (
        <p
          role="alert"
          className="rounded-[var(--radius)] border border-danger/30 bg-danger/8 px-3 py-2 text-sm text-danger"
        >
          {formError}
        </p>
      ) : null}

      <Button type="submit" size="lg" disabled={pending} className="mt-1">
        {pending
          ? isSignUp
            ? "Creating account…"
            : "Signing in…"
          : isSignUp
            ? "Create account"
            : "Sign in"}
      </Button>
    </form>
  );
}
