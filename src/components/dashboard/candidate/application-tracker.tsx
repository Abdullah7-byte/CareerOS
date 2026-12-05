"use client";

import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ScoringStatusPill,
  type ClientScoringState,
  type LiveScoringStatus,
} from "@/components/dashboard/scoring-status";
import { getCandidateStatusMeta } from "@/lib/application-status";
import { applicationEvidenceHref } from "@/lib/application-links";
import { cn } from "@/lib/utils";

export interface CandidateApplicationItem {
  id: string;
  jobId: string;
  matchScore: number | null;
  scoringState: ClientScoringState;
  status: string;
  appliedAt: string;
  createdAt: string;
  job: {
    id: string;
    title: string;
    company: string;
    location: string | null;
    employmentType: string | null;
  } | null;
}

interface ApplicationTrackerProps {
  applications: CandidateApplicationItem[];
  statuses: Map<string, LiveScoringStatus>;
}

export function ApplicationTracker({ applications, statuses }: ApplicationTrackerProps) {
  const recent = applications.slice(0, 4);

  return (
    <div className="space-y-4 rounded-lg border border-border bg-surface p-5 md:p-6">
      <div className="flex items-center justify-between border-b border-border/80 pb-3">
        <div>
          <h2 className="text-base font-bold tracking-tight text-foreground">
            Recent activity
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            {applications.length > 0
              ? `${applications.length} recent ${applications.length === 1 ? "submission" : "submissions"} and updates`
              : "No recent applications yet"}
          </p>
        </div>

        <Link
          href="/dashboard/candidate/applications"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "h-7 gap-1 rounded-md px-2.5 text-xs font-semibold text-foreground hover:bg-accent-soft"
          )}
        >
          <span>Full history</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {applications.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-background/25 px-3 py-4 text-center">
          <div className="flex items-center justify-center gap-1.5 text-text-secondary">
            <Inbox className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
            <span className="text-xs font-medium text-foreground">
              No applications submitted yet
            </span>
          </div>
          <p className="mt-1 text-[11px] text-text-secondary">
            Apply to a role to track employer decisions and requirement evidence.
          </p>
          <Link
            href="/dashboard/candidate/jobs"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "mt-3 h-7 rounded-md px-2.5 text-[11px]"
            )}
          >
            Browse roles
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {recent.map((app) => {
            const statusMeta = getCandidateStatusMeta(app.status);
            const live = statuses.get(app.id);
            const scoringState = live?.state ?? app.scoringState;
            const matchScore = live?.matchScore ?? app.matchScore;

            return (
              <div
                key={app.id}
                className="flex flex-col gap-2.5 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {app.job?.title || "Role Application"}
                    </p>
                    <Badge variant={statusMeta.variant} className="px-2 py-0 text-[10px] font-medium">
                      {statusMeta.label}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-text-secondary">
                    {app.job?.company || "Company"}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  <ScoringStatusPill
                    state={scoringState}
                    matchScore={matchScore}
                    justCompleted={Boolean(live?.justCompleted)}
                  />
                  <Link
                    href={applicationEvidenceHref(app.id, "/dashboard/candidate")}
                    className="text-xs font-medium text-foreground underline underline-offset-4 hover:text-accent"
                  >
                    Match evidence
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
