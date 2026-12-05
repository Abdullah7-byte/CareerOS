import { RefreshEvidence } from "./refresh-evidence";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ApplicationEvidence } from "@/components/dashboard/application-evidence";
import { describeScoringFailure, readSubmission, stateLabels } from "@/lib/scoring/read-submission";
import { formatMatchScore } from "@/lib/utils";
import { getCandidateStatusMeta } from "@/lib/application-status";
import { evidenceReturnLink } from "@/lib/application-links";

export const dynamic = "force-dynamic";

export default async function CandidateEvidence({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const [{ id }, { from }] = await Promise.all([params, searchParams]);
  const data = await readSubmission(id, { candidateView: true });
  if (!data) notFound();

  const back = evidenceReturnLink(from);
  const job = data.job ?? data.application?.job;
  const evidence = data.report ?? data.currentReport;
  const statusNotice =
    data.state === "failed" ? describeScoringFailure(data.errorCode) : stateLabels[data.state];

  return (
    <div className="mx-auto w-full max-w-[70rem] space-y-5 pb-12">
      <Link
        className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-foreground hover:underline underline-offset-4"
        href={back.href}
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        {back.label}
      </Link>
      <header className="space-y-1">
        <h1 className="wrap-anywhere text-2xl font-bold tracking-tight text-foreground">
          {job?.title ?? "Application"} · Match evidence
        </h1>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-secondary">
          {job?.company && <p className="wrap-anywhere">{job.company}</p>}
          {data.resume && <p className="wrap-anywhere">Submitted resume · {data.resume.title}</p>}
          {data.application && <p>Application stage · {getCandidateStatusMeta(data.application.status).label}</p>}
        </div>
      </header>
      {evidence?.status === "scored" ? (
        <>
          {data.currentReport && <p className="max-w-prose text-sm leading-6 text-text-secondary">
            Recalculated match. The original scoring attempt ended without a score. This report uses the submitted job and resume with the current scoring rules.
          </p>}
          <ApplicationEvidence report={evidence} />
        </>
      ) : data.state === "legacy" && data.application ? (
        <section className="rounded-lg border border-border bg-surface p-4 sm:p-6">
          <h2 className="text-base font-semibold">Historical match score</h2>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {data.application.match_score === null ? "No saved score" : formatMatchScore(data.application.match_score)}
          </p>
          <p className="mt-2 max-w-prose text-sm leading-6 text-text-secondary">
            This application used an earlier scoring version. Requirement-by-requirement evidence was not recorded.
          </p>
        </section>
      ) : (
        <section className="space-y-4 rounded-lg border border-border bg-surface p-5">
          <p role="status" className="max-w-prose text-sm font-medium text-foreground">
            {statusNotice}
          </p>
          {data.job?.description && (
            <div className="border-t border-border pt-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Job description at submission
              </h2>
              <p className="mt-2 max-w-prose whitespace-pre-wrap wrap-anywhere text-sm leading-6 text-text-secondary">
                {data.job.description}
              </p>
            </div>
          )}
          {["pending", "processing", "retry_wait"].includes(data.state) && (
            <div className="border-t border-border pt-3">
              <RefreshEvidence applicationId={id} initialState={data.state} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
