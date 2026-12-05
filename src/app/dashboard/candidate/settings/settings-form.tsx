"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { updateCandidateProfile } from "@/app/action/profile";
import { AccountSettings } from "@/components/dashboard/account-settings";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/dashboard/page-header";
import { Input } from "@/components/ui/input";

interface SettingsFormProps {
  email: string;
  profile: {
    fullName: string | null;
    headline: string | null;
    location: string | null;
    phone: string | null;
  };
}

export function SettingsForm({ email, profile }: SettingsFormProps) {
  const [fullName, setFullName] = useState(profile.fullName ?? "");
  const [headline, setHeadline] = useState(profile.headline ?? "");
  const [location, setLocation] = useState(profile.location ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);

    startTransition(async () => {
      const result = await updateCandidateProfile({ fullName, headline, location, phone });
      if (!result.success) {
        setNotice({ type: "error", text: result.error });
        return;
      }

      setFullName(result.data.full_name ?? "");
      setHeadline(result.data.headline ?? "");
      setLocation(result.data.location ?? "");
      setPhone(result.data.phone ?? "");
      setNotice({ type: "success", text: "Profile saved." });
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <PageHeader title="Settings" description="Manage your profile details, account, and sign-in security." />

      <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <section
          aria-labelledby="profile-heading"
          className="rounded-lg border border-border bg-surface p-5 sm:p-6"
        >
          <div>
            <h2 id="profile-heading" className="text-base font-semibold tracking-tight text-foreground">
              Profile information
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              Details shown on your workspace and shared with employers when you apply.
            </p>
          </div>

          <form onSubmit={saveProfile} className="mt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="full-name" label="Full name">
                <Input
                  id="full-name"
                  value={fullName}
                  onChange={(event) => {
                    setFullName(event.target.value);
                    setNotice(null);
                  }}
                  maxLength={120}
                  autoComplete="name"
                  placeholder="Your full name"
                  className="mt-1.5 bg-background/45"
                />
              </Field>
              <Field id="headline" label="Headline">
                <Input
                  id="headline"
                  value={headline}
                  onChange={(event) => {
                    setHeadline(event.target.value);
                    setNotice(null);
                  }}
                  maxLength={120}
                  placeholder="Backend Software Engineer"
                  className="mt-1.5 bg-background/45"
                />
              </Field>
              <Field id="location" label="Location">
                <Input
                  id="location"
                  value={location}
                  onChange={(event) => {
                    setLocation(event.target.value);
                    setNotice(null);
                  }}
                  maxLength={150}
                  autoComplete="address-level2"
                  placeholder="City, State or Remote"
                  className="mt-1.5 bg-background/45"
                />
              </Field>
              <Field id="phone" label="Phone">
                <Input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => {
                    setPhone(event.target.value);
                    setNotice(null);
                  }}
                  maxLength={20}
                  autoComplete="tel"
                  placeholder="Optional contact number"
                  className="mt-1.5 bg-background/45"
                />
              </Field>
            </div>

            <div className="mt-5 flex min-h-8 flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
              {notice?.type === "error" && (
                <p role="alert" className="text-xs font-medium text-error">
                  {notice.text}
                </p>
              )}
              <Button type="submit" size="sm" disabled={isPending} className="min-w-28">
                <span
                  className={
                    isPending || notice?.type === "success"
                      ? "motion-status inline-flex items-center gap-1.5"
                      : undefined
                  }
                >
                  {notice?.type === "success" && !isPending && (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isPending ? "Saving..." : notice?.type === "success" ? "Saved" : "Save changes"}
                </span>
              </Button>
            </div>
          </form>
        </section>

        <AccountSettings email={email} />
      </div>
    </div>
  );
}
