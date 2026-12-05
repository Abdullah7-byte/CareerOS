"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BriefcaseBusiness,
  Check,
  ChevronDown,
  Clock3,
  ArrowRight,
  MapPin,
  Search,
  Send,
  SlidersHorizontal,
} from "lucide-react";
import { createApplication } from "@/app/action/applications";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/dashboard/page-header";
import { Input } from "@/components/ui/input";
import {
  ScoringStatusPill,
  useScoringSync,
  type ClientScoringState,
} from "@/components/dashboard/scoring-status";
import { getCandidateStatusMeta } from "@/lib/application-status";
import { applicationEvidenceHref } from "@/lib/application-links";
import { ApplicationDialog, type ResumeOption } from "./application-receipt";
import { formatEmploymentType } from "@/lib/job-employment-types";
import { formatCandidateDashboardDate } from "@/lib/utils";

export type { ResumeOption } from "./application-receipt";

export interface JobBoardItem {
  id: string;
  title: string;
  company: string;
  compensation: string | null;
  location: string | null;
  description: string | null;
  employmentType: string | null;
  createdAt: string;
  application: {
    id: string;
    status: string;
    matchScore: number | null;
    scoringState: ClientScoringState;
    appliedAt: string;
  } | null;
}

interface JobBoardProps {
  jobs: JobBoardItem[];
  employmentTypes: string[];
  hasResume: boolean;
  resumes?: ResumeOption[];
  filters: {
    search: string;
    employmentType: string;
    order: "newest" | "oldest";
  };
}

function formatDate(date: string) {
  return `Posted ${formatCandidateDashboardDate(date, { month: "short", day: "numeric" })}`;
}

function formatSubmissionDate(date: string) {
  return `Submitted ${formatCandidateDashboardDate(date, { month: "short", day: "numeric" })}`;
}

export function JobBoard({
  jobs,
  employmentTypes,
  hasResume,
  resumes = [],
  filters,
}: JobBoardProps) {
  const query = useSearchParams().toString();
  const returnHref = query ? `/dashboard/candidate/jobs?${query}` : "/dashboard/candidate/jobs";
  const scoringEntries = useMemo(
    () =>
      jobs
        .filter((job) => job.application !== null)
        .map((job) => ({
          id: job.application!.id,
          state: job.application!.scoringState,
          matchScore: job.application!.matchScore,
        })),
    [jobs]
  );

  const { statuses, trackApplication, expired } = useScoringSync(scoringEntries);

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-12">
      <PageHeader title="Explore jobs" description="Browse open roles and see evidence-backed match results after applying." />

      <JobBoardFilters employmentTypes={employmentTypes} filters={filters} />

      <section aria-labelledby="job-results-heading">
        <div className="mb-2.5 flex items-center justify-between gap-4">
          <div>
            <h2 id="job-results-heading" className="text-sm font-bold tracking-tight text-foreground">
              Open positions
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary" aria-live="polite">
              {jobs.length === 1 ? "1 matching position" : `${jobs.length} matching positions`}
            </p>
          </div>
        </div>

        {jobs.length === 0 ? (
          <JobBoardEmpty hasFilters={Boolean(filters.search || filters.employmentType)} />
        ) : (
          <div className="collection">
            {jobs.map((job) => {
              const liveStatus = job.application ? statuses.get(job.application.id) : undefined;
              return (
                <JobCard
                  key={job.id}
                  job={job}
                  returnHref={returnHref}
                  liveScoring={liveStatus}
                  liveStatuses={statuses}
                  expired={expired}
                  onSubmitted={trackApplication}
                  hasResume={hasResume}
                  resumes={resumes}
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function JobBoardFilters({
  employmentTypes,
  filters,
}: Pick<JobBoardProps, "employmentTypes" | "filters">) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(filters.search);
  const [prevPropSearch, setPrevPropSearch] = useState(filters.search);
  const [isFocused, setIsFocused] = useState(false);

  if (filters.search !== prevPropSearch) {
    setPrevPropSearch(filters.search);
    if (!isFocused) {
      setSearch(filters.search);
    }
  }

  function updateParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value) params.set(key, value);
      else params.delete(key);
    });
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (search.trim() === filters.search) {
      return;
    }
    const timer = window.setTimeout(() => {
      updateParams({ q: search.trim() });
    }, 300);
    return () => window.clearTimeout(timer);
    // updateParams reads the current URL when committing debounced search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  return (
    <section aria-label="Search and filter jobs" className="filter-bar">
      <div className="grid grid-cols-2 gap-2.5 @min-[38rem]/workspace:grid-cols-[minmax(0,1fr)_11rem_9rem] [&>:first-child]:col-span-2 @min-[38rem]/workspace:[&>:first-child]:col-span-1">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <Input
            value={search}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by title, company, or keyword"
            aria-label="Search jobs"
            className="h-10 border-border-strong bg-surface pl-9 shadow-none"
          />
        </div>
        <div className="relative">
          <SlidersHorizontal
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <select
            value={filters.employmentType}
            onChange={(event) => updateParams({ type: event.target.value })}
            aria-label="Filter by employment type"
            className="motion-field h-10 w-full appearance-none rounded-md border border-border bg-surface py-2 pl-8 pr-8 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground"
          >
            <option value="">All types</option>
            {employmentTypes.map((employmentType) => (
              <option key={employmentType} value={employmentType}>
                {formatEmploymentType(employmentType)}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
        </div>
        <div className="relative">
          <select
            value={filters.order}
            onChange={(event) =>
              updateParams({ sort: event.target.value === "oldest" ? "oldest" : "" })
            }
            aria-label="Sort jobs"
            className="motion-field h-10 w-full appearance-none rounded-md border border-border bg-surface px-3 pr-8 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
        </div>
      </div>
    </section>
  );
}

function JobCard({
  job,
  returnHref,
  liveScoring,
  liveStatuses,
  expired,
  onSubmitted,
  hasResume,
  resumes,
}: {
  job: JobBoardItem;
  returnHref: string;
  liveScoring?: { state: ClientScoringState; matchScore: number | null; justCompleted: boolean };
  expired: boolean;
  liveStatuses: Map<string, { state: ClientScoringState; matchScore: number | null; justCompleted: boolean }>;
  onSubmitted: (entry: { id: string; state: ClientScoringState; matchScore: number | null }) => void;
  hasResume: boolean;
  resumes: ResumeOption[];
}) {
  const router = useRouter();
  const actionRef = useRef<HTMLDivElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [resumeDialogOpen, setResumeDialogOpen] = useState(false);
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(
    resumes[0]?.id ?? null
  );
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const defaultSelectedResume =
    resumes.find((r) => r.id === selectedResumeId) ?? resumes[0] ?? null;

  function openApplyDialog() {
    if (!hasResume) {
      router.push("/dashboard/candidate/resume");
      return;
    }

    if (!selectedResumeId && resumes.length > 0) {
      setSelectedResumeId(resumes[0].id);
    }

    setError(null);
    setSubmittedId(null);
    setResumeDialogOpen(true);
  }

  function apply() {
    if (isPending) return;
    if (!hasResume || resumes.length === 0) {
      setError("Resume required to apply. Create a resume to unlock job applications.");
      return;
    }

    const resumeToSubmit = defaultSelectedResume?.id;
    if (!resumeToSubmit) {
      setError("Choose a resume before applying.");
      return;
    }

    setError(null);
    startTransition(async () => {
      try {
        const result = await createApplication(job.id, resumeToSubmit);
        if (result.success) {
          setSubmittedId(result.data.id);
          onSubmitted({
            id: result.data.id,
            state: "pending",
            matchScore: null,
          });
          router.refresh();
        } else {
          setError(result.error);
        }
      } catch {
        setError("We couldn't confirm submission. Check your applications before trying again.");
      }
    });
  }

  const [expanded, setExpanded] = useState(false);
  const preview = job.description?.replace(/\s+/g, " ").trim();
  const effectiveApplicationId = job.application?.id ?? submittedId;
  const submittedStatus = submittedId ? liveStatuses.get(submittedId) : undefined;
  const effectiveScoringState: ClientScoringState | null = job.application
    ? (liveScoring?.state ?? job.application.scoringState)
    : submittedId
      ? (submittedStatus?.state ?? "pending")
      : null;
  const effectiveScore: number | null = job.application
    ? (liveScoring?.matchScore ?? job.application.matchScore)
    : submittedId
      ? (submittedStatus?.matchScore ?? null)
      : null;
  const justCompleted = job.application
    ? Boolean(liveScoring?.justCompleted)
    : Boolean(submittedStatus?.justCompleted);

  return (
    <article className="collection-row">
      <div className="flex flex-col gap-4 @min-[38rem]/workspace:flex-row @min-[38rem]/workspace:items-start @min-[38rem]/workspace:justify-between">
        <div className="min-w-0 flex-1">
          <div className="min-w-0">
            <h3 className="text-base font-bold tracking-tight text-foreground sm:text-[17px]">
              {job.title}
            </h3>
            <p className="mt-0.5 text-sm font-medium text-foreground/80">{job.company}</p>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary">
            {job.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-text-muted" aria-hidden="true" />
                {job.location}
              </span>
            )}
            {job.location && (job.employmentType || job.createdAt) && (
              <span className="text-text-muted">·</span>
            )}
            {job.employmentType && (
              <span className="inline-flex items-center gap-1">
                <BriefcaseBusiness className="h-3 w-3 text-text-muted" aria-hidden="true" />
                {formatEmploymentType(job.employmentType)}
              </span>
            )}
            {job.employmentType && <span className="text-text-muted">·</span>}
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-3 w-3 text-text-muted" aria-hidden="true" />
              {formatDate(job.createdAt)}
            </span>
          </div>

          {preview && (
            <div className="mt-3 max-w-prose text-sm leading-6 text-text-secondary">
              <p id={`posting-${job.id}`} className={expanded ? "whitespace-pre-wrap" : "line-clamp-2"}>{expanded ? job.description : preview}</p>
              <button type="button" aria-expanded={expanded} aria-controls={`posting-${job.id}`}
                onClick={() => setExpanded(!expanded)} className="motion-interactive mt-1 min-h-8 font-medium text-foreground underline underline-offset-4">
                {expanded ? "Hide details" : "View details"}
              </button>
            </div>
          )}

          {job.compensation && <p className="mt-2 wrap-anywhere text-sm font-medium">Pay · {job.compensation}</p>}
          {(job.application || submittedId) && effectiveScoringState && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
              <ScoringStatusPill
                state={effectiveScoringState}
                matchScore={effectiveScore}
                justCompleted={justCompleted}
              />
              {job.application && <span>{formatSubmissionDate(job.application.appliedAt)}</span>}
            </div>
          )}

          {!hasResume && !job.application && (
            <p className="mt-2.5 text-xs font-medium text-warning">
              Resume required to apply. Create a resume to unlock job applications.
            </p>
          )}
          {submittedId && (
            <p role="status" className="mt-2 text-xs text-text-secondary">
              Application submitted.
            </p>
          )}
          {error && !resumeDialogOpen && (
            <p role="alert" className="mt-2.5 text-xs font-medium text-error">
              {error}
            </p>
          )}
        </div>

        <div ref={actionRef} className="flex min-w-0 flex-wrap items-center gap-2 @min-[38rem]/workspace:shrink-0 @min-[38rem]/workspace:justify-end @min-[38rem]/workspace:pt-1">
          {effectiveApplicationId ? (
            <>
              {job.application && (
                <div className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-accent-soft/70 px-2.5 text-xs font-medium text-foreground/85">
                  <Check className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
                  <span>{getCandidateStatusMeta(job.application.status).jobBoardLabel}</span>
                </div>
              )}
              <Link
                href={applicationEvidenceHref(effectiveApplicationId, returnHref)}
                className="motion-interactive inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-foreground hover:border-border-strong hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2"
              >
                Match evidence
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <Button
              size="sm"
              onClick={hasResume ? openApplyDialog : () => router.push("/dashboard/candidate/resume")}
              disabled={isPending}
              className="min-w-[7.25rem] justify-center gap-1.5"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span
                key={isPending ? "applying" : "ready"}
                className={isPending ? "motion-status" : undefined}
              >
                {isPending ? "Submitting..." : hasResume ? "Apply" : "Create resume"}
              </span>
            </Button>
          )}
        </div>
      </div>

      <Dialog open={resumeDialogOpen} onOpenChange={(open) => !isPending && setResumeDialogOpen(open)}>
        <ApplicationDialog title={job.title} company={[job.company, job.location, job.compensation].filter(Boolean).join(" · ")}
          resumes={resumes} selected={defaultSelectedResume?.id ?? null} onSelect={setSelectedResumeId}
          applicationId={submittedId} status={submittedStatus} from={returnHref} expired={expired}
          pending={isPending} error={error} onApply={apply} onDone={() => setResumeDialogOpen(false)}
          restoreFocus={() => actionRef.current?.querySelector<HTMLElement>("a,button")?.focus()} />
      </Dialog>
    </article>
  );
}

function JobBoardEmpty({ hasFilters }: { hasFilters: boolean }) {
  const router = useRouter();

  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-surface px-5 py-7 text-center sm:py-9">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-text-secondary">
        <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-base font-bold tracking-tight text-foreground">
        {hasFilters ? "No matching positions" : "No open positions yet"}
      </h3>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-text-secondary">
        {hasFilters
          ? "Try broadening your search or choosing a different employment type."
          : "New verified opportunities will appear here as soon as employers publish them."}
      </p>
      {hasFilters && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.replace("/dashboard/candidate/jobs")}
          className="mt-5"
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}
