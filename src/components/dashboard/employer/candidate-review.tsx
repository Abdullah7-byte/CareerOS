"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowRight, CheckCheck, ChevronDown, FileText, Search, Users } from "lucide-react";
import { updateApplicationStatus } from "@/app/action/applications";
import {
  EMPLOYER_APPLICATION_STATUSES,
  getEmployerStatusMeta,
  normalizeApplicationStatus,
  type EmployerApplicationStatus,
} from "@/lib/application-status";
import { formatEmploymentType } from "@/lib/job-employment-types";
import {
  ScoringStatusPill,
  useScoringSync,
  type ClientScoringState,
} from "@/components/dashboard/scoring-status";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCandidateDashboardDate } from "@/lib/utils";

export interface EmployerApplicant {
  id: string;
  job_id: string;
  profile_id: string;
  status: string;
  match_score: number | null;
  scoring_state: ClientScoringState;
  applied_at: string;
  full_name: string | null;
  headline: string | null;
  resume_title: string | null;
  resume_recorded: boolean;
  job_title: string;
  company: string;
  location: string | null;
}

export function EmployerCandidatesBoard({
  applicants,
  ownedJobs,
  selectedJobId,
  initialQuery,
  initialStatus,
}: {
  applicants: EmployerApplicant[];
  ownedJobs: Array<{ id: string; title: string; company: string }>;
  selectedJobId: string;
  initialQuery: string;
  initialStatus: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const intendedFilters = useRef(new URLSearchParams(searchParams.toString()));
  const searchTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    function restoreFilters() {
      window.clearTimeout(searchTimer.current);
      const restored = new URLSearchParams(window.location.search);
      intendedFilters.current = restored;
      setQuery(restored.get("q") ?? "");
      setStatusFilter(restored.get("status") ?? "");
    }
    window.addEventListener("popstate", restoreFilters);
    return () => {
      window.clearTimeout(searchTimer.current);
      window.removeEventListener("popstate", restoreFilters);
    };
  }, []);

  const scoringEntries = useMemo(
    () =>
      applicants.map((applicant) => ({
        id: applicant.id,
        state: applicant.scoring_state,
        matchScore: applicant.match_score,
      })),
    [applicants]
  );

  const { statuses } = useScoringSync(scoringEntries);

  const selectedJob = ownedJobs.find((job) => job.id === selectedJobId) ?? null;

  const visibleApplicants = useMemo(() => {
    const q = query.trim().toLowerCase();
    const targetStatus = statusFilter ? normalizeApplicationStatus(statusFilter) : "";
    return applicants.filter((applicant) => {
      const matchesQuery =
        !q ||
        applicant.full_name?.toLowerCase().includes(q) ||
        applicant.job_title.toLowerCase().includes(q) ||
        applicant.company.toLowerCase().includes(q);

      const matchesStatus =
        !targetStatus || normalizeApplicationStatus(applicant.status) === targetStatus;
      return matchesQuery && matchesStatus;
    });
  }, [applicants, query, statusFilter]);

  function replaceUrl(updates: { q?: string; status?: string; job?: string }, debounce = false) {
    window.clearTimeout(searchTimer.current);
    const params = intendedFilters.current;
    for (const [name, value] of Object.entries(updates)) {
      if (value.trim()) params.set(name, value.trim());
      else params.delete(name);
    }
    function navigate() {
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
    if (debounce) searchTimer.current = window.setTimeout(navigate, 280);
    else navigate();
  }

  const currentQs = searchParams.toString();
  const returnHref = currentQs ? `${pathname}?${currentQs}` : pathname;

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-12">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
            Candidates
          </h1>
          <p className="mt-1.5 text-sm leading-5 text-text-secondary">
            {selectedJob
              ? `Showing applicants for ${selectedJob.title} (${selectedJob.company}).`
              : "Review applicants across your roles and move each candidate through the hiring pipeline."}
          </p>
        </div>
        {selectedJob && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => replaceUrl({ job: "" })}
          >
            Show all jobs
          </Button>
        )}
      </header>

      <section aria-label="Filter candidates" className="filter-bar">
        <div
          className={`grid gap-2.5 ${
            ownedJobs.length > 1
              ? "md:grid-cols-[minmax(0,1fr)_14rem_12rem]"
              : "md:grid-cols-[minmax(0,1fr)_13rem]"
          }`}
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                replaceUrl({ q: event.target.value }, true);
              }}
              placeholder="Search candidates or roles"
              aria-label="Search candidates"
              className="h-10 border-border-strong bg-surface pl-9 shadow-none"
            />
          </div>

          {ownedJobs.length > 1 && (
            <div className="relative">
              <select
                value={selectedJobId}
                onChange={(event) => replaceUrl({ job: event.target.value })}
                aria-label="Filter by job"
                className="motion-field h-10 w-full appearance-none rounded-md border border-border bg-surface px-3 pr-8 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground"
              >
                <option value="">All jobs</option>
                {ownedJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
            </div>
          )}

          <div className="relative">
            <select
              value={statusFilter}
              onChange={(event) => {
                const value = event.target.value;
                setStatusFilter(value);
                replaceUrl({ status: value });
              }}
              className="motion-field h-10 w-full appearance-none rounded-md border border-border bg-surface px-3 pr-8 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground"
              aria-label="Filter candidates by status"
            >
              <option value="">All statuses</option>
              {EMPLOYER_APPLICATION_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {getEmployerStatusMeta(option).label}
                </option>
              ))}
              <option value="withdrawn">Withdrawn</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
          </div>
        </div>
      </section>

      <div className="flex items-center justify-between">
        <p className="text-xs text-text-secondary" aria-live="polite">
          {visibleApplicants.length === 1
            ? "1 application"
            : `${visibleApplicants.length} applications`}
        </p>
      </div>

      {visibleApplicants.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface p-8 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-foreground">
            <Users className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-bold tracking-tight text-foreground">
            {applicants.length === 0 && !selectedJob
              ? "No candidates to review"
              : "No matching candidates"}
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-text-secondary">
            {applicants.length === 0 && !selectedJob
              ? "New applicants will appear here as soon as candidates apply to your roles."
              : "Try adjusting your job, status, or search filter."}
          </p>
          {(query || statusFilter || selectedJob) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setQuery("");
                setStatusFilter("");
                replaceUrl({ q: "", status: "", job: "" });
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <div className="collection">
          {visibleApplicants.map((applicant) => {
            const statusMeta = getEmployerStatusMeta(applicant.status);
            const live = statuses.get(applicant.id);
            const scoringState = live?.state ?? applicant.scoring_state;
            const matchScore = live?.matchScore ?? applicant.match_score;
            const detailHref =
              returnHref === pathname
                ? `/dashboard/employer/candidates/${applicant.id}`
                : `/dashboard/employer/candidates/${applicant.id}?from=${encodeURIComponent(returnHref)}`;

            return (
              <article key={applicant.id} className="collection-row">
                <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold tracking-tight text-foreground">
                        {applicant.full_name ?? "Candidate name not provided"}
                      </h2>
                      <ScoringStatusPill
                        state={scoringState}
                        matchScore={matchScore}
                        justCompleted={Boolean(live?.justCompleted)}
                      />
                    </div>

                    {applicant.headline && (
                      <p className="mt-1 text-sm text-text-secondary">{applicant.headline}</p>
                    )}

                    {applicant.resume_title && (
                      <p className="mt-1.5 text-xs font-medium text-foreground/80">
                        {applicant.resume_recorded ? "Submitted resume" : "Current linked resume"} ·{" "}
                        {applicant.resume_title}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary">
                      <span>{applicant.job_title}</span>
                      <span>·</span>
                      <span>{applicant.company}</span>
                      {applicant.location && (
                        <>
                          <span>·</span>
                          <span>{applicant.location}</span>
                        </>
                      )}
                      <span>·</span>
                      <span>
                        Applied{" "}
                        {formatCandidateDashboardDate(applicant.applied_at, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
                    <Badge
                      variant={statusMeta.variant}
                      className="px-2 py-0.5 text-xs font-medium"
                    >
                      {statusMeta.label}
                    </Badge>

                    <Link href={detailHref} className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5 text-xs font-medium" })}>
                      Review
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function EmployerCandidateDetail({
  application,
  candidate,
  backHref = "/dashboard/employer/candidates",
}: {
  application: {
    id: string;
    status: string;
    match_score: number | null;
    scoring_state: ClientScoringState;
    applied_at: string;
    resume_id: string | null;
    currentLinkedResume: boolean;
    resume: { id: string; title: string; summary: string | null } | null;
    job: {
      id: string;
      title: string;
      company: string;
      location: string | null;
      employment_type: string | null;
    } | null;
  };
  candidate: {
    id: string;
    full_name: string | null;
    headline: string | null;
    location: string | null;
    phone: string | null;
  } | null;
  backHref?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState(normalizeApplicationStatus(application.status));
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const scoringEntries = useMemo(
    () => [
      {
        id: application.id,
        state: application.scoring_state,
        matchScore: application.match_score,
      },
    ],
    [application.id, application.scoring_state, application.match_score]
  );

  const { statuses } = useScoringSync(scoringEntries);
  const live = statuses.get(application.id);
  const scoringState = live?.state ?? application.scoring_state;
  const matchScore = live?.matchScore ?? application.match_score;

  const statusMeta = getEmployerStatusMeta(status);
  const isWithdrawn = statusMeta.isWithdrawn;

  async function handleStatusChange(nextStatus: EmployerApplicationStatus) {
    if (isWithdrawn) return;
    setError(null);
    setSavedNotice(null);
    startTransition(async () => {
      const result = await updateApplicationStatus({
        applicationId: application.id,
        status: nextStatus,
      });
      if (!result.success) {
        setError(result.error || "We couldn't update this application.");
        return;
      }
      setStatus(nextStatus);
      setSavedNotice(`Updated to ${getEmployerStatusMeta(nextStatus).label}.`);
      router.refresh();
    });
  }

  const resumeHref =
    backHref === "/dashboard/employer/candidates"
      ? `/dashboard/employer/candidates/${application.id}/resume`
      : `/dashboard/employer/candidates/${application.id}/resume?from=${encodeURIComponent(backHref)}`;

  return (
    <div className="mx-auto w-full max-w-[70rem] space-y-5 pb-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-text-muted">
            Candidate review
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
            {candidate?.full_name ?? "Candidate name not provided"}
          </h1>
          {candidate?.headline && (
            <p className="mt-1 text-sm text-text-secondary">{candidate.headline}</p>
          )}
        </div>
        <Link href={backHref} className={buttonVariants({ variant: "outline", size: "sm", className: "text-xs font-medium" })}>
          Back to candidates
        </Link>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <h2 className="text-base font-bold tracking-tight text-foreground">
              Application summary
            </h2>
            <ScoringStatusPill
              state={scoringState}
              matchScore={matchScore}
              justCompleted={Boolean(live?.justCompleted)}
            />
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 wrap-anywhere">
            <div>
              <dt className="text-xs font-medium text-text-muted">
                Role
              </dt>
              <dd className="mt-1 text-sm font-semibold text-foreground">
                {application.job?.title ?? "Role"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-text-muted">
                Company
              </dt>
              <dd className="mt-1 text-sm font-semibold text-foreground">
                {application.job?.company ?? "Company"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-text-muted">
                Location
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                {candidate?.location ?? application.job?.location ?? "Not specified"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-text-muted">
                Employment type
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                {application.job?.employment_type
                  ? formatEmploymentType(application.job.employment_type)
                  : "Not specified"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-text-muted">
                Applied
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                {formatCandidateDashboardDate(application.applied_at, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </dd>
            </div>
            {candidate?.phone && (
              <div>
                <dt className="text-xs font-medium text-text-muted">
                  Phone
                </dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{candidate.phone}</dd>
              </div>
            )}
          </dl>

          <div className="mt-5 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-text-muted">
                  {application.currentLinkedResume ? "Current linked resume" : "Submitted resume"}
                </p>
                {application.resume_id ? (
                  <>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      {application.resume?.title ?? "Submitted resume unavailable"}
                    </p>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {application.currentLinkedResume
                        ? "This historical application has no saved resume snapshot."
                        : application.resume
                          ? "Immutable snapshot captured at submission"
                          : "The referenced resume is no longer attached."}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-text-secondary">
                    No resume is attached to this application.
                  </p>
                )}
              </div>
              {application.resume && (
                <Link href={resumeHref} className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5 text-xs font-medium" })}>
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  View full resume
                </Link>
              )}
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-text-muted">
                Pipeline stage
              </p>
              <h2 className="mt-1 text-base font-bold tracking-tight text-foreground">Status</h2>
            </div>
            <Badge variant={statusMeta.variant} className="px-2 py-0.5 text-xs font-medium">
              {statusMeta.label}
            </Badge>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="application-status" className="text-xs font-semibold text-foreground">
                Current status
              </label>
              <select
                id="application-status"
                value={status}
                onChange={(event) =>
                  handleStatusChange(event.target.value as EmployerApplicationStatus)
                }
                disabled={isPending || isWithdrawn}
                aria-disabled={isWithdrawn}
                className="motion-field mt-1.5 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground disabled:cursor-not-allowed disabled:bg-accent-soft/60 disabled:text-text-secondary"
              >
                {isWithdrawn ? (
                  <option value="withdrawn">Withdrawn</option>
                ) : (
                  EMPLOYER_APPLICATION_STATUSES.map((option) => (
                    <option key={option} value={option}>
                      {getEmployerStatusMeta(option).label}
                    </option>
                  ))
                )}
              </select>
            </div>

            {isWithdrawn ? (
              <p role="status" className="text-xs leading-5 text-text-secondary">
                This application was withdrawn by the candidate and cannot be reactivated.
              </p>
            ) : (
              <p className="flex items-center gap-1.5 text-xs text-text-secondary">
                <CheckCheck className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
                <span>
                  {savedNotice ?? `${statusMeta.label} is the current application stage.`}
                </span>
              </p>
            )}
          </div>

          {error && (
            <p role="alert" className="mt-3 text-xs font-medium text-error">
              {error}
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
