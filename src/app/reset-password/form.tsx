"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { recover } from "./actions";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, newPasswordLengthMessage } from "@/lib/auth/password-policy";

export function RecoveryForm({ code, expired }: { code?: string; expired: boolean }) {
  const [state, action, pending] = useActionState(recover, "");

  useEffect(() => {
    // Auth can return an expired-link error in the URL fragment.
    function checkRecoveryLink() {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      if (fragment.has("error") || fragment.has("error_code")) {
        window.location.replace("/reset-password?error=expired");
      }
    }
    checkRecoveryLink();
    window.addEventListener("hashchange", checkRecoveryLink);
    return () => window.removeEventListener("hashchange", checkRecoveryLink);
  }, []);

  if (state === "sent")
    return (
      <section role="status" className="space-y-3">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Check your email</h1>
        <p className="text-sm leading-6 text-text-secondary">
          Look for the password reset email in your inbox or spam folder. Open the newest link in this browser to choose a new password.
        </p>
        <a
          className="inline-block text-sm font-medium text-foreground underline underline-offset-4 hover:text-accent"
          href="/reset-password"
        >
          Try a different email
        </a>
      </section>
    );

  return (
    <form action={action} className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {code ? "Choose a new password" : "Reset your password"}
        </h1>
        <p className="mt-1.5 text-sm text-text-secondary">
          {code
            ? newPasswordLengthMessage
            : expired
              ? "Your reset link is no longer valid. Enter your email to request another."
              : "Enter the email you use to sign in to CareerOS."}
        </p>
      </div>

      {code ? (
        <div className="space-y-4">
          <input type="hidden" name="code" value={code} />
          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-sm font-medium">
              New password
            </Label>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              required
              disabled={pending}
              className="h-10"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm" className="text-sm font-medium">
              Confirm new password
            </Label>
            <PasswordInput
              id="confirm"
              name="confirm"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              required
              disabled={pending}
              className="h-10"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-sm font-medium">
            Account email
          </Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="name@example.com"
            autoComplete="email"
            required
            disabled={pending}
            className="h-10"
          />
        </div>
      )}

      {state && (
        <p
          role="alert"
          className="rounded-lg border border-error/20 bg-error/10 px-3.5 py-2.5 text-sm font-medium text-error"
        >
          {state}{" "}
          {code && (
            <Link href="/reset-password" className="underline underline-offset-4">
              Request another link
            </Link>
          )}
        </p>
      )}

      <Button type="submit" className="h-10 w-full text-sm" disabled={pending}>
        {pending
          ? code
            ? "Updating password..."
            : "Sending link..."
          : code
            ? "Update password"
            : "Send reset link"}
      </Button>
    </form>
  );
}
