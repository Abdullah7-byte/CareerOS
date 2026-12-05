import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

interface CandidateHeroProps {
  fullName: string | null;
  headline: string | null;
  profileIncomplete: boolean;
  hasResume: boolean;
  skillsCount: number;
  hasSummary: boolean;
  appliedCount: number;
  openRoles: number;
}

export function CandidateHero({
  fullName,
  headline,
  profileIncomplete,
  hasResume,
  skillsCount,
  hasSummary,
  appliedCount,
  openRoles,
}: CandidateHeroProps) {
  const firstName = fullName?.trim() ? fullName.trim().split(/\s+/)[0] : null;

  let nextAction = {
    title: "Create your first resume",
    description: "Add your background, summary, and skills to unlock job applications.",
    cta: "Build Resume",
    href: "/dashboard/candidate/resume",
  };

  if (hasResume) {
    if (!hasSummary) {
      nextAction = {
        title: "Add a summary to your resume",
        description: "A concise summary gives employers immediate context when reviewing your submission.",
        cta: "Add Summary",
        href: "/dashboard/candidate/resume#resume-summary",
      };
    } else if (skillsCount < 3) {
      nextAction = {
        title: "List at least 3 core skills",
        description: "Explicit skills make evidence-backed requirement matching more informative.",
        cta: "Update Resume",
        href: "/dashboard/candidate/resume#resume-skills",
      };
    } else if (appliedCount === 0) {
      nextAction = {
        title: "Submit your first application",
        description: "Your resume is ready. Apply directly to open roles and inspect your requirement match.",
        cta: "Browse Jobs",
        href: "/dashboard/candidate/jobs",
      };
    } else {
      nextAction = {
        title: "Explore open roles",
        description:
          openRoles > 0
            ? `${openRoles} verified ${openRoles === 1 ? "role is" : "roles are"} open on the job board.`
            : "Check back soon for new openings.",
        cta: "Browse Jobs",
        href: "/dashboard/candidate/jobs",
      };
    }
  }

  return (
    <section
      aria-labelledby="overview-heading"
      className="grid gap-5 rounded-lg border border-border bg-surface p-5 lg:grid-cols-[1.2fr_1fr]"
    >
      <div className="min-w-0">
        <h1 id="overview-heading" className="text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
          {firstName ? `Welcome back, ${firstName}` : "Candidate workspace"}
        </h1>
        {headline ? (
          <p className="mt-1 text-sm text-text-secondary">{headline}</p>
        ) : (
          <p className="mt-1 text-sm text-text-secondary">
            Manage your resumes, applications, and requirement evidence in one place.
          </p>
        )}
        {profileIncomplete && (
          <p className="mt-2.5 text-xs text-text-secondary">
            Your profile details are incomplete.{" "}
            <Link
              href="/dashboard/candidate/settings"
              className="font-medium text-foreground underline underline-offset-4 hover:text-accent"
            >
              Complete profile in Settings
            </Link>
          </p>
        )}
      </div>

      <div className="border-t border-border pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
        <p className="text-xs font-medium text-text-muted">
          Next action
        </p>
        <h2 className="mt-1 text-base font-semibold text-foreground">{nextAction.title}</h2>
        <p className="mt-1 max-w-md text-sm leading-5 text-text-secondary">
          {nextAction.description}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link href={nextAction.href} className={buttonVariants({ size: "sm", className: "gap-1.5" })}>
            {nextAction.cta} <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
          {hasResume && !nextAction.href.startsWith("/dashboard/candidate/resume") && (
            <Link
              href="/dashboard/candidate/resume"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Open resume
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
