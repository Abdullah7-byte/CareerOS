"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import {
  MapPin,
  Clock,
  ArrowRight,
  CheckCircle2,
  Briefcase,
  Send,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import {
  ScoringStatusPill,
  useScoringSync,
  type ClientScoringState,
  type LiveScoringStatus,
  type ScoringEntry,
} from "@/components/dashboard/scoring-status";
import { formatEmploymentType } from "@/lib/job-employment-types";
import { applicationEvidenceHref } from "@/lib/application-links";
import { ApplicationDialog } from "./application-receipt";
import { cn, formatCandidateDashboardDate } from "@/lib/utils";
import { createApplication } from "@/app/action/applications";
import { useRouter } from "next/navigation";
import type { ResumeOption } from "./job-board";
import { ApplicationTracker, type CandidateApplicationItem } from "./application-tracker";

export interface JobMatchItem {
  id: string;
  title: string;
  company: string;
  compensation: string | null;
  location: string | null;
  employmentType: string | null;
  description: string | null;
  createdAt: string;
  applicationId: string | null;
  scoringState: ClientScoringState | null;
  matchScore: number | null;
}

interface JobRecommendationsProps {
  jobs: JobMatchItem[];
  hasResume: boolean;
  resumes: ResumeOption[];
}

export function CandidateDashboardActivity({
  jobs,
  resumes,
  applications,
}: Omit<JobRecommendationsProps, "hasResume"> & { applications: CandidateApplicationItem[] }) {
  const scoringEntries = useMemo(() => [
    ...applications.slice(0, 4).map((app) => ({
      id: app.id, state: app.scoringState, matchScore: app.matchScore,
    })),
    ...jobs.flatMap((job) => job.applicationId && job.scoringState
      ? [{ id: job.applicationId, state: job.scoringState, matchScore: job.matchScore }]
      : []),
  ], [applications, jobs]);
  const { statuses, trackApplication, expired } = useScoringSync(scoringEntries);

  return (
    <>
      <JobRecommendations jobs={jobs} hasResume={resumes.length > 0} resumes={resumes}
        statuses={statuses} expired={expired} trackApplication={trackApplication} />
      <ApplicationTracker applications={applications} statuses={statuses} />
    </>
  );
}

function JobRecommendations({
  jobs, hasResume, resumes, statuses, trackApplication, expired,
}: JobRecommendationsProps & {
  expired: boolean;
  statuses: Map<string, LiveScoringStatus>;
  trackApplication: (entry: ScoringEntry) => void;
}) {
  const applyingTrigger = useRef("");
  const lastAction = useRef<HTMLElement | null>(null);
  const [applyingJobId, setApplyingJobId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [resumeDialogJobId, setResumeDialogJobId] = useState<string | null>(null);
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(resumes[0]?.id ?? null);
  const [isPending, startTransition] = useTransition();
  const [submittedJobMap, setSubmittedJobMap] = useState<Record<string, string>>({});
  const [submissionConfirmed, setSubmissionConfirmed] = useState(false);
  const router = useRouter();

  function openQuickApply(jobId: string) {
    applyingTrigger.current = jobId;
    lastAction.current = document.activeElement as HTMLElement;
    if (!hasResume) {
      setApplyError("Resume required to apply. Create a resume to unlock job applications.");
      return;
    }

    setApplyError(null);
    setSubmissionConfirmed(false);
    setSelectedResumeId((current) => current ?? resumes[0]?.id ?? null);
    setResumeDialogJobId(jobId);
  }

  async function handleQuickApply() {
    if (isPending) return;
    if (!resumeDialogJobId || !selectedResumeId) {
      setApplyError("Select a resume before applying.");
      return;
    }

    const jobId = resumeDialogJobId;
    setApplyingJobId(jobId);
    setApplyError(null);

    startTransition(async () => {
      try {
        const res = await createApplication(jobId, selectedResumeId);
        if (!res.success) {
          setApplyError(res.error || "Application failed. Please try again.");
        } else {
          setApplyError(null);
          setSubmissionConfirmed(true);
          setSubmittedJobMap((prev) => ({ ...prev, [jobId]: res.data.id }));
          trackApplication({ id: res.data.id, state: "pending", matchScore: null });
          router.refresh();
        }
      } catch {
        setApplyError("We couldn't confirm submission. Check your applications before trying again.");
      } finally {
        setApplyingJobId(null);
      }
    });
  }

  const dialogJob = jobs.find((job) => job.id === resumeDialogJobId) ?? null;
  const receiptId = resumeDialogJobId ? submittedJobMap[resumeDialogJobId] : undefined;

  return (
    <div className="space-y-4 rounded-lg border border-border bg-surface p-5 md:p-6">
      <div className="flex items-center justify-between border-b border-border/80 pb-3">
        <div>
          <h2 className="text-base font-bold tracking-tight text-foreground">
            Recent openings
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Latest roles on the job board
          </p>
        </div>

        <Link
          href="/dashboard/candidate/jobs"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "h-7 gap-1 rounded-md px-2.5 text-xs font-semibold text-foreground hover:bg-accent-soft"
          )}
        >
          <span>All roles</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {submissionConfirmed && (
        <p role="status" className="text-xs text-text-secondary">
          Application submitted.
        </p>
      )}
      {applyError && !resumeDialogJobId && (
        <div role="alert" className="rounded-md border border-error/30 bg-error/10 p-2 text-xs text-error">
          {applyError}
        </div>
      )}

      {!hasResume && (
        <div className="rounded-md border border-warning/40 bg-warning/10 p-2 text-xs text-warning">
          Create a resume to unlock application submissions.
        </div>
      )}

      {jobs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-background/25 px-3 py-4 text-center">
          <div className="flex items-center justify-center gap-1.5 text-text-secondary">
            <Briefcase className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
            <span className="text-xs font-medium text-foreground">
              No active roles right now
            </span>
          </div>
          <p className="mt-1 text-xs text-text-secondary">
            Employer openings will appear here as soon as they are published.
          </p>
          <Link
            href="/dashboard/candidate/jobs"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "mt-3 h-7 rounded-md px-2.5 text-xs"
            )}
          >
            Browse all roles
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {jobs.slice(0, 4).map((job) => {
            const isApplying = applyingJobId === job.id && isPending;
            const appId = job.applicationId ?? submittedJobMap[job.id] ?? null;
            const liveStatus = appId ? statuses.get(appId) : undefined;
            const effectiveState = liveStatus?.state ?? job.scoringState;
            const effectiveScore = liveStatus?.matchScore ?? job.matchScore;

            return (
              <div key={job.id} className="py-3 first:pt-1 last:pb-1">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">{job.title}</span>
                      {job.employmentType && (
                        <span className="rounded bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-text-secondary">
                          {formatEmploymentType(job.employmentType)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-text-secondary">
                      <span className="font-semibold text-foreground/80">{job.company}</span>
                      {job.compensation && <span className="wrap-anywhere">Pay · {job.compensation}</span>}
                      {job.location && (
                        <span className="flex items-center gap-1 text-text-muted">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          <span>{job.location}</span>
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-text-muted">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {formatCandidateDashboardDate(job.createdAt, {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {appId ? (
                      <>
                        {effectiveState ? (
                          <ScoringStatusPill
                            state={effectiveState}
                            matchScore={effectiveScore}
                            justCompleted={Boolean(liveStatus?.justCompleted)}
                          />
                        ) : (
                          <Badge variant="success" className="gap-1 px-2 py-0.5 text-xs font-normal">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span>Application sent</span>
                          </Badge>
                        )}
                        <Link
                          id={`recent-evidence-${job.id}`}
                          href={applicationEvidenceHref(appId, "/dashboard/candidate")}
                          className={cn(
                            buttonVariants({ variant: "ghost", size: "sm" }),
                            "h-7 gap-1 rounded-md px-2.5 text-xs font-medium"
                          )}
                        >
                          <span>Match evidence</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </>
                    ) : !hasResume ? (
                      <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/dashboard/candidate/resume">Create resume</Link>
                    ) : (
                      <Button
                        size="sm"
                        variant="default"
                        disabled={isApplying}
                        onClick={() => openQuickApply(job.id)}
                        className="h-8 gap-1 rounded-md px-3 text-xs font-medium"
                      >
                        <Send className="h-3 w-3" aria-hidden="true" />
                        <span>{isApplying ? "Submitting..." : "Apply"}</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(resumeDialogJobId)}
        onOpenChange={(open) => !isPending && !open && setResumeDialogJobId(null)}
      >
        <ApplicationDialog title={dialogJob?.title ?? "Choose a resume"} company={dialogJob?.company ?? ""}
          resumes={resumes} selected={selectedResumeId} onSelect={setSelectedResumeId} applicationId={receiptId}
          status={receiptId ? statuses.get(receiptId) : undefined} from="/dashboard/candidate" expired={expired}
          pending={isPending} error={applyError} onApply={handleQuickApply} onDone={() => setResumeDialogJobId(null)}
          restoreFocus={() => lastAction.current?.isConnected ? lastAction.current.focus() : document.getElementById(`recent-evidence-${applyingTrigger.current}`)?.focus()} />
      </Dialog>
    </div>
  );
}
