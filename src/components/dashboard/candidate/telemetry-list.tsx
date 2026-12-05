import Link from "next/link";
import { ChevronRight, FileText, Send, Briefcase } from "lucide-react";

interface TelemetryListProps {
  activeResumeTitle: string | null;
  resumeCount: number;
  appliedCount: number;
  jobCount: number;
}

export function TelemetryList({
  activeResumeTitle,
  resumeCount,
  appliedCount,
  jobCount,
}: TelemetryListProps) {
  return (
    <div className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0 rounded-lg border border-border bg-surface">
      <Link
        href="/dashboard/candidate/resume"
        className="group flex items-center justify-between p-3.5 transition-colors hover:bg-background/60"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="text-text-secondary">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-text-muted">
              Resumes
            </p>
            {activeResumeTitle ? (
              <p className="mt-1 truncate text-sm font-semibold text-foreground">
                {activeResumeTitle}
              </p>
            ) : (
              <p className="mt-1 text-xs text-text-muted">No resume saved yet</p>
            )}
            <p className="mt-0.5 text-[11px] text-text-secondary">
              {resumeCount === 0
                ? "Create a resume to apply"
                : resumeCount === 1
                  ? "1 saved version"
                  : `${resumeCount} saved versions`}
            </p>
          </div>
        </div>

        <ChevronRight
          className="h-4 w-4 shrink-0 text-text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
          aria-hidden="true"
        />
      </Link>

      <Link
        href="/dashboard/candidate/applications"
        className="group flex items-center justify-between p-3.5 transition-colors hover:bg-background/60"
      >
        <div className="flex items-center gap-3">
          <div className="text-text-secondary">
            <Send className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-text-muted">
              Applications
            </p>
            {appliedCount > 0 ? (
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-base font-bold tracking-tight text-foreground tabular-nums">
                  {appliedCount}
                </span>
                <span className="text-xs text-text-secondary">
                  {appliedCount === 1 ? "submission" : "submissions"}
                </span>
              </div>
            ) : (
              <p className="mt-1 text-xs text-text-muted">No applications</p>
            )}
          </div>
        </div>

        <ChevronRight
          className="h-4 w-4 shrink-0 text-text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
          aria-hidden="true"
        />
      </Link>

      <Link
        href="/dashboard/candidate/jobs"
        className="group flex items-center justify-between p-3.5 transition-colors hover:bg-background/60"
      >
        <div className="flex items-center gap-3">
          <div className="text-text-secondary">
            <Briefcase className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-text-muted">
              Open roles
            </p>
            <p className="mt-1 text-base font-bold tracking-tight text-foreground tabular-nums">{jobCount}</p>
          </div>
        </div>

        <ChevronRight
          className="h-4 w-4 shrink-0 text-text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
          aria-hidden="true"
        />
      </Link>
    </div>
  );
}
