"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { updateEmployerProfile } from "@/app/action/profile";
import { AccountSettings } from "@/components/dashboard/account-settings";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/dashboard/page-header";
import { Input } from "@/components/ui/input";

interface SettingsFormProps {
  email: string;
  profile: {
    organizationName: string | null;
    organizationWebsite: string | null;
    recruiterName: string | null;
    recruiterTitle: string | null;
  };
}

export function EmployerSettingsForm({ email, profile }: SettingsFormProps) {
  const [organizationName, setOrganizationName] = useState(profile.organizationName ?? "");
  const [organizationWebsite, setOrganizationWebsite] = useState(profile.organizationWebsite ?? "");
  const [recruiterName, setRecruiterName] = useState(profile.recruiterName ?? "");
  const [recruiterTitle, setRecruiterTitle] = useState(profile.recruiterTitle ?? "");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);

    startTransition(async () => {
      const result = await updateEmployerProfile({
        organizationName,
        organizationWebsite,
        recruiterName,
        recruiterTitle,
      });
      if (!result.success) {
        setNotice({ type: "error", text: result.error });
        return;
      }

      setOrganizationName(result.data.organization_name ?? "");
      setOrganizationWebsite(result.data.organization_website ?? "");
      setRecruiterName(result.data.recruiter_name ?? "");
      setRecruiterTitle(result.data.recruiter_title ?? "");
      setNotice({ type: "success", text: "Profile saved." });
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <PageHeader title="Settings" description="Manage your organization profile, recruiter identity, and sign-in security." />

      <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <section
          aria-labelledby="profile-heading"
          className="rounded-lg border border-border bg-surface p-5 sm:p-6"
        >
          <div>
            <h2 id="profile-heading" className="text-base font-semibold tracking-tight text-foreground">
              Company information
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              Details candidates see when interacting with your organization.
            </p>
          </div>

          <form onSubmit={saveProfile} className="mt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="organization-name" label="Company name">
                <Input
                  id="organization-name"
                  value={organizationName}
                  onChange={(event) => {
                    setOrganizationName(event.target.value);
                    setNotice(null);
                  }}
                  maxLength={150}
                  autoComplete="organization"
                  className="mt-1.5 bg-background/45"
                />
              </Field>
              <div>
                <label
                  htmlFor="organization-website"
                  className="text-xs font-semibold text-foreground"
                >
                  Company website
                </label>
                <Input
                  id="organization-website"
                  type="url"
                  value={organizationWebsite}
                  onChange={(event) => {
                    setOrganizationWebsite(event.target.value);
                    setNotice(null);
                  }}
                  maxLength={200}
                  placeholder="https://example.com"
                  className="mt-1.5 bg-background/45"
                />
              </div>
            </div>

            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-bold tracking-tight text-foreground">
                Recruiter information
              </h3>
              <p className="mt-1 text-sm text-text-secondary">
                Your identity as the person managing hiring.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field id="recruiter-name" label="Full name">
                  <Input
                    id="recruiter-name"
                    value={recruiterName}
                    onChange={(event) => {
                      setRecruiterName(event.target.value);
                      setNotice(null);
                    }}
                    maxLength={120}
                    autoComplete="name"
                    className="mt-1.5 bg-background/45"
                  />
              </Field>
                <Field id="recruiter-title" label="Job title">
                  <Input
                    id="recruiter-title"
                    value={recruiterTitle}
                    onChange={(event) => {
                      setRecruiterTitle(event.target.value);
                      setNotice(null);
                    }}
                    maxLength={120}
                    placeholder="Talent Acquisition"
                    className="mt-1.5 bg-background/45"
                  />
              </Field>
              </div>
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
