"use client";

import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { cn } from "@/lib/utils";
import { Briefcase, User, CheckCircle2 } from "lucide-react";
import { AuthShell } from "@/app/components/AuthShell";
import { getPostAuthPath } from "@/lib/auth/portal-route";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, newPasswordLengthMessage } from "@/lib/auth/password-policy";

export default function RegisterPage() {
  const supabase = createClient();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<"candidate" | "employer">("candidate");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      setError(newPasswordLengthMessage);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    const { error: signUpError, data } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { role },
        emailRedirectTo: new URL("/auth/confirm", window.location.origin).href,
      },
    });

    if (signUpError) {
      if (
        signUpError.message.toLowerCase().includes("already registered") ||
        signUpError.message.toLowerCase().includes("already exists")
      ) {
        setError("An account with this email already exists.");
      } else if (signUpError.message.toLowerCase().includes("password")) {
        setError("Choose a stronger password.");
      } else {
        setError("Unable to create your account. Please try again.");
      }
      setLoading(false);
      return;
    }

    if (data?.session && data.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

      const searchParams = new URLSearchParams(window.location.search);
      window.location.replace(getPostAuthPath(searchParams.get("next"), profile?.role ?? role));
    } else {
      setMessage(
        "Open the confirmation email in this browser, then sign in with the password you just chose."
      );
      setLoading(false);
    }
  }

  return (
    <AuthShell context="register">
      <div>
        <h1 className="text-2xl font-bold tracking-[-0.04em] text-foreground sm:text-3xl">
          Create your account
        </h1>
        <p className="mt-1.5 text-sm text-text-secondary">Choose how you&apos;ll use CareerOS.</p>
      </div>

      {message ? (
        <div role="status" className="mt-6 border-t border-border pt-6 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-success/10">
            <CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-foreground">Check your email</h2>
          <p className="mt-2 text-sm leading-6 text-text-secondary">{message}</p>
          <Button
            onClick={() => router.push("/login")}
            className="mt-6 h-10 w-full"
            variant="outline"
          >
            Return to Login
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2 text-left">
                <Label className="text-sm font-medium">How will you use CareerOS?</Label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { value: "candidate", title: "Candidate", action: "Find a job", icon: User },
                      { value: "employer", title: "Employer", action: "Hire talent", icon: Briefcase },
                    ] as const
                  ).map(({ value, title, action, icon: Icon }) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={role === value}
                      onClick={() => setRole(value)}
                      className={cn(
                        "motion-interactive flex items-center gap-2 rounded-md border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground",
                        role === value
                          ? "border-foreground bg-accent-soft"
                          : "border-border hover:border-border-strong"
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      <span>
                        <span className="block text-sm font-semibold">{title}</span>
                        <span className="block text-xs text-text-secondary">{action}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3.5">
                <div className="space-y-1.5 text-left">
                  <Label htmlFor="email" className="text-sm font-medium">
                    Email
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    disabled={loading}
                    className="h-10"
                  />
                </div>

                <div className="space-y-1.5 text-left">
                  <Label htmlFor="password" className="text-sm font-medium">
                    Password
                  </Label>
                  <PasswordInput
                    id="password"
                    placeholder={newPasswordLengthMessage}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={MAX_PASSWORD_LENGTH}
                    required
                    autoComplete="new-password"
                    disabled={loading}
                    className="h-10"
                  />
                </div>

                <div className="space-y-1.5 text-left">
                  <Label htmlFor="confirm-password" className="text-sm font-medium">
                    Confirm password
                  </Label>
                  <PasswordInput
                    id="confirm-password"
                    placeholder="Re-enter password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={MAX_PASSWORD_LENGTH}
                    required
                    autoComplete="new-password"
                    disabled={loading}
                    className="h-10"
                  />
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-error/20 bg-error/10 px-3.5 py-2.5 text-sm font-medium text-error"
                >
                  {error}
                </p>
              )}

              <Button type="submit" className="h-10 w-full text-sm" disabled={loading}>
                {loading ? "Creating account..." : "Create account"}
              </Button>
            </form>
          </div>

          <div className="mt-6 text-center text-sm text-text-secondary">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Sign In
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
