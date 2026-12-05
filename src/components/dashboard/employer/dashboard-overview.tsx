import { PageHeader } from "@/components/dashboard/page-header";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  ScoringStatusPill,
  type ClientScoringState,
} from "@/components/dashboard/scoring-status";
import { getEmployerStatusMeta, normalizeApplicationStatus } from "@/lib/application-status";
import { formatEmploymentType } from "@/lib/job-employment-types";

export interface EmployerDashboardJob {
  id: string;
  title: string;
  company: string;
  location: string | null;
  employment_type: string | null;
  created_at: string;
}

export interface EmployerDashboardApplication {
  id: string;
  profile_id: string;
  status: string;
  match_score: number | null;
  scoring_state: ClientScoringState;
  applied_at: string;
  profile: {
    id: string;
    full_name: string | null;
    headline: string | null;
  } | null;
  job: {
    id: string;
    title: string;
    company: string;
  } | null;
  resume: { id: string; title: string } | null;
}

export function EmployerDashboardOverview({
  jobs,
  applications,
  organizationName,
  recruiterName,
}: {
  jobs: EmployerDashboardJob[];
  applications: EmployerDashboardApplication[];
  organizationName: string | null;
  recruiterName: string | null;
}) {
  const openRoles = jobs.length;
  const activeApplications = applications.filter((app) =>
    ["applied", "reviewing", "interview", "offer"].includes(normalizeApplicationStatus(app.status))
  );
  const withdrawnCount = applications.filter((app) => normalizeApplicationStatus(app.status) === "withdrawn").length;
  const uniqueActiveCandidates = new Set(activeApplications.map((app) => app.profile_id)).size;
  const needsReview = activeApplications.filter((app) =>
    ["applied", "reviewing"].includes(normalizeApplicationStatus(app.status))
  ).length;
  const recentJobs = jobs.slice(0, 3);
  const recentApplications = applications.slice(0, 4);

  const hasJobs = openRoles > 0;
  const hasApplications = applications.length > 0;

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-12">
      <PageHeader title="Hiring activity" description="Track open roles, active submissions, and applications waiting for review.">
        {(organizationName || recruiterName) && (
          <p className="mt-1.5 text-xs font-medium text-text-muted">
            {[organizationName, recruiterName].filter(Boolean).join(" · ")}
          </p>
        )}
      </PageHeader>

      <dl className="grid grid-cols-1 divide-y divide-border rounded-lg border border-border bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3.5 sm:px-5">
          <dt className="text-xs font-medium text-text-secondary">Open roles</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{openRoles}</dd>
        </div>
        <div className="px-4 py-3.5 sm:px-5">
          <dt className="text-xs font-medium text-text-secondary">Active applications</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {activeApplications.length}
          {(uniqueActiveCandidates !== activeApplications.length || applications.length !== activeApplications.length) && (
            <span className="block mt-0.5 text-xs font-normal text-text-muted">
              {[
                uniqueActiveCandidates > 0
                  ? `${uniqueActiveCandidates} unique ${
                      uniqueActiveCandidates === 1 ? "candidate" : "candidates"
                    }`
                  : null,
                applications.length !== activeApplications.length ? `${applications.length} total` : null,
                withdrawnCount > 0 ? `${withdrawnCount} withdrawn` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
          </dd>
        </div>
        <div className="px-4 py-3.5 sm:px-5">
          <dt className="text-xs font-medium text-text-secondary">Needs review</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{needsReview}</dd>
        </div>
      </dl>

      <div className="grid items-start gap-5 lg:grid-cols-[1.35fr_0.95fr]">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-foreground">Open roles</h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                {hasJobs ? "Most recently published openings." : "Publish a role to begin receiving applications."}
              </p>
            </div>
            {hasJobs && (
              <Link href="/dashboard/employer/jobs" className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5 text-xs font-medium" })}>
                Manage jobs
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          <div className="mt-4 divide-y divide-border border-t border-border">
            {recentJobs.length > 0 ? (
              recentJobs.map((job) => (
                <div key={job.id} className="py-3 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/employer/candidates?job=${job.id}`}
                        className="text-sm font-semibold text-foreground hover:underline underline-offset-4"
                      >
                        {job.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-text-secondary">{job.company}</p>
                    </div>
                    <Badge variant="secondary" className="px-2 py-0.5 text-xs font-medium">
                      Active
                    </Badge>
                  </div>
                  {(job.location || job.employment_type) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                      {job.location && <span>{job.location}</span>}
                      {job.location && job.employment_type && <span>·</span>}
                      {job.employment_type && (
                        <span>{formatEmploymentType(job.employment_type)}</span>
                      )}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="pt-4">
                <div className="rounded-lg border border-dashed border-border bg-background/45 p-4 text-sm text-text-secondary">
                  No open roles yet. Post your first job to begin receiving candidates.
                </div>
              </div>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
              Next action
            </p>
            <h2 className="mt-1.5 text-lg font-bold tracking-tight text-foreground">
              {!hasJobs
                ? "Post your first job"
                : needsReview > 0
                  ? "Review applicants"
                  : !hasApplications
                    ? "Manage active openings"
                    : "Pipeline up to date"}
            </h2>
          </div>

          <p className="mt-2.5 text-sm leading-6 text-text-secondary">
            {!hasJobs
              ? "Publish an opening with clear required and preferred skills so candidates can apply and receive evidence-backed match reports."
              : needsReview > 0
                ? needsReview === 1
                  ? "1 active application is waiting for your review. Inspect the submitted resume and evidence breakdown."
                  : `${needsReview} active applications are waiting for your review. Inspect submitted resumes and evidence breakdowns.`
                : !hasApplications
                  ? "Your roles are live and visible on the candidate job board. Applicants will appear here as soon as they apply."
                  : "No active submissions are waiting in initial review. Check candidate progress or publish another role."}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {!hasJobs ? (
              <Link href="/dashboard/employer/jobs/new" className={buttonVariants({ size: "sm", className: "gap-1.5 text-xs font-medium" })}>
                Post a job
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : needsReview > 0 ? (
              <>
                <Link href="/dashboard/employer/candidates" className={buttonVariants({ size: "sm", className: "gap-1.5 text-xs font-medium" })}>
                  Review candidates
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link href="/dashboard/employer/jobs/new" className={buttonVariants({ variant: "outline", size: "sm", className: "text-xs font-medium" })}>
                  Post a job
                </Link>
              </>
            ) : !hasApplications ? (
              <>
                <Link href="/dashboard/employer/jobs" className={buttonVariants({ size: "sm", className: "gap-1.5 text-xs font-medium" })}>
                  Manage jobs
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link href="/dashboard/employer/jobs/new" className={buttonVariants({ variant: "outline", size: "sm", className: "text-xs font-medium" })}>
                  Post a job
                </Link>
              </>
            ) : (
              <>
                <Link href="/dashboard/employer/candidates" className={buttonVariants({ size: "sm", className: "gap-1.5 text-xs font-medium" })}>
                  View candidates
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link href="/dashboard/employer/jobs/new" className={buttonVariants({ variant: "outline", size: "sm", className: "text-xs font-medium" })}>
                  Post a job
                </Link>
              </>
            )}
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight text-foreground">Recent submissions</h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Latest candidate activity across your roles.
            </p>
          </div>
          {hasApplications && (
            <Link
              href="/dashboard/employer/candidates"
              className="text-xs font-medium text-foreground underline-offset-4 hover:underline"
            >
              View all
            </Link>
          )}
        </div>

        <div className="mt-4 divide-y divide-border border-t border-border">
          {recentApplications.length > 0 ? (
            recentApplications.map((application) => {
              const statusMeta = getEmployerStatusMeta(application.status);
              return (
                <Link
                  key={application.id}
                  href={`/dashboard/employer/candidates/${application.id}`}
                  className="flex flex-col gap-2.5 py-3 transition-colors hover:bg-background/50 md:flex-row md:items-center md:justify-between md:px-2 md:-mx-2 rounded-md"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {application.profile?.full_name ?? "Candidate name not provided"}
                    </p>
                    {application.resume?.title && (
                      <p className="mt-0.5 text-xs font-medium text-foreground/80">
                        {application.resume.title}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {application.job?.title ?? "Role"} · {application.job?.company ?? "Company"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    <ScoringStatusPill
                      state={application.scoring_state}
                      matchScore={application.match_score}
                    />
                    <Badge variant={statusMeta.variant} className="px-2 py-0.5 text-xs font-medium">
                      {statusMeta.label}
                    </Badge>
                  </div>
                </Link>
              );
            })
          ) : (
            <div className="pt-4">
              <div className="rounded-lg border border-dashed border-border bg-background/45 p-4 text-sm text-text-secondary">
                No applications yet. Once candidates apply to your roles, they will appear here.
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
