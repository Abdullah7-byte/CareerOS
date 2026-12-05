"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { AuthShell } from "@/app/components/AuthShell";
import { getPostAuthPath } from "@/lib/auth/portal-route";

export default function LoginForm({ notice }: { notice?: string }) {
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setErrorMessage("");
    setLoading(true);

    const supabase = createClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(fields.get("email") ?? "").trim(),
      password: String(fields.get("password") ?? ""),
    });

    if (error) {
      if (error.code === "invalid_credentials" || error.message === "Invalid login credentials") {
        setErrorMessage("Email or password is incorrect.");
      } else if (error.code === "email_not_confirmed") {
        setErrorMessage("Confirm your email before signing in.");
      } else if (error.status === 429) {
        setErrorMessage("Too many attempts. Please wait a moment and try again.");
      } else {
        setErrorMessage("We couldn't complete sign in. Please try again.");
      }
      setLoading(false);
      return;
    }

    if (!data.user) {
      setErrorMessage("We couldn't complete sign in. Please try again.");
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle();

    const searchParams = new URLSearchParams(window.location.search);
    window.location.replace(getPostAuthPath(searchParams.get("next"), profile?.role));
  }

  return (
    <AuthShell context="login">
      <div>
        <h1 className="text-2xl font-bold tracking-[-0.04em] text-foreground sm:text-3xl">
          Welcome back
        </h1>
        <p role={notice ? "status" : undefined} className="mt-1.5 text-sm text-text-secondary">
          {notice ?? "Sign in to continue to your workspace."}
        </p>
      </div>
      <div className="mt-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5 text-left">
            <Label htmlFor="email" className="text-sm font-medium">
              Email
            </Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="name@example.com"
              required
              autoComplete="username"
              disabled={loading}
              className="h-10"
            />
          </div>

          <div className="space-y-1.5 text-left">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="password" className="text-sm font-medium">
                Password
              </Label>
              <Link
                href="/reset-password"
                className="text-xs font-medium text-text-secondary underline underline-offset-4 hover:text-foreground"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="password"
              name="password"
              placeholder="••••••••"
              required
              autoComplete="current-password"
              disabled={loading}
              className="h-10"
            />
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-lg border border-error/20 bg-error/10 px-3.5 py-2.5 text-sm font-medium text-error"
            >
              {errorMessage}
            </p>
          )}

          <Button type="submit" className="h-10 w-full text-sm" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </Button>
        </form>
      </div>
      <div className="mt-6 text-center text-sm text-text-secondary">
        Don&apos;t have an account?{" "}
        <Link
          href="/register"
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          Create account
        </Link>
      </div>
    </AuthShell>
  );
}
