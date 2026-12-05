import { ChevronDown } from "lucide-react";
import type { EvidenceReport, inventory } from "@/lib/scoring/job-relevance";
import { cn, formatMatchScore } from "@/lib/utils";

type Finding = EvidenceReport["requirements"][number];
type EvidenceProps =
  | { report: EvidenceReport; incomplete?: never }
  | { report?: never; incomplete: { requirements: ReturnType<typeof inventory>; missingIds: string[] } };

export const evidenceOutcomeLabels: Record<Finding["outcome"], string> = {
  supported: "Supported",
  "not evidenced": "No supporting evidence",
  negated: "Experience ruled out",
  ambiguous: "Unclear evidence",
};

const explanations: Record<Finding["outcome"], string> = {
  supported: "The resume describes experience with this requirement.",
  "not evidenced": "No resume excerpt was verified for this requirement.",
  negated: "The resume explicitly rules out this experience.",
  ambiguous:
    "The resume mentions this requirement, but the wording leaves the applicant’s own experience unclear.",
};

function resumeSection(path: string) {
  switch (path.split(".")[0]) {
    case "summary":
      return "Resume summary";
    case "skills":
      return "Resume skills";
    case "projects":
      return "Resume project";
    case "experience":
      return "Work experience";
    case "education":
      return "Education";
    default:
      return "Submitted resume";
  }
}

export function ApplicationEvidence({ report, incomplete }: EvidenceProps) {
  const rows = report ? report.requirements : incomplete.requirements;
  const value = report?.score == null ? "—" : formatMatchScore(report.score);
  const supportedCount = report?.requirements.filter((item) => item.outcome === "supported").length;
  const summary = incomplete
    ? "The score is on hold until the review covers every requirement."
    : report.score === null
      ? "The job description gives too little detail to calculate a score."
      : `${supportedCount} of ${rows.length} requirements supported · ${report.score} of 25 points`;

  return (
    <section aria-label="Evidence calculation" className="@container min-w-0 rounded-lg border border-border bg-surface">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b border-border px-4 py-4 sm:px-6">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Requirement coverage</h2>
          <p className="mt-1 min-h-10 max-w-prose text-sm leading-5 sm:min-h-5 text-text-secondary">
            {summary}
          </p>
        </div>
        <strong className="text-2xl font-semibold tabular-nums">{value}</strong>
      </header>
      <div className="divide-y divide-border px-4 sm:px-6">
        {rows.map((item) => {
          const finding = "outcome" in item ? (item as Finding) : undefined;
          const label = finding
            ? evidenceOutcomeLabels[finding.outcome]
            : incomplete?.missingIds.includes(item.id)
              ? "Missed in review"
              : "Awaiting score";
          return (
            <details key={item.id} className="evidence-disclosure group text-sm">
              <summary className="grid min-h-12 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 @min-[28rem]:grid-cols-[minmax(0,1fr)_auto_auto] py-3 focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1 break-words font-semibold">{item.label}</span>
                <span className="col-start-1 row-start-2 text-text-secondary @min-[28rem]:col-start-2 @min-[28rem]:row-start-1">{label}</span>
                <ChevronDown
                  aria-hidden="true"
                  className="col-start-2 row-start-1 size-4 shrink-0 text-text-secondary @min-[28rem]:col-start-3 group-open:rotate-180"
                />
              </summary>
              <div className="space-y-3 pb-4">
                <p className="text-text-secondary">
                  {finding
                    ? explanations[finding.outcome]
                    : "The job lists this requirement. Scoring will resume after a complete review."}
                </p>
                <p className="text-xs text-text-secondary">
                  <span className="capitalize">{item.priority}</span> requirement ·{" "}
                  {finding
                    ? `${finding.outcome === "supported" ? item.weight : 0} of ${item.weight} weighted points`
                    : `Weight ${item.weight}`}
                </p>
                <dl className={cn("grid gap-4", Boolean(finding?.evidence.length) && "@min-[40rem]:grid-cols-2")}>
                  <div className="min-w-0 border-l-2 border-border pl-3">
                    <dt className="text-xs font-medium text-text-secondary">Job description</dt>
                    <dd className="mt-1 max-w-prose whitespace-pre-wrap wrap-anywhere">{item.job.quote}</dd>
                  </div>
                  {finding?.evidence.map((span) => (
                    <div key={`${span.path}:${span.start}:${span.end}`} className="min-w-0 border-l-2 border-border pl-3 @min-[40rem]:col-start-2">
                      <dt className="text-xs font-medium text-text-secondary">{resumeSection(span.path)}</dt>
                      <dd className="mt-1 max-w-prose whitespace-pre-wrap wrap-anywhere">{span.quote}</dd>
                    </div>
                  ))}
                </dl>
                <details className="text-xs text-text-secondary">
                  <summary className="w-fit cursor-pointer py-2">Source references</summary>
                  <ul className="space-y-1">
                    {[item.job, ...(finding?.evidence ?? [])].map((span) => (
                      <li key={`${span.path}:${span.start}:${span.end}`}>
                        <code className="break-all">{span.path}</code> · characters {span.start}–{span.end}{" "}
                        (end exclusive)
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            </details>
          );
        })}
      </div>
      {report && report.score !== null && (
        <details className="border-t border-border px-4 text-sm sm:px-6">
          <summary className="cursor-pointer py-3 font-medium">How the score is calculated</summary>
          <p className="pb-4 leading-6 text-text-secondary">
            Required items count twice. Other requirements count once. Only supported items earn their weight.{" "}
            {report.supportedWeight} ÷ {report.totalWeight} × 25 = {report.score} points after rounding.{" "}
            Scoring version {report.rubricVersion}.
          </p>
        </details>
      )}
      {incomplete && (
        <p className="border-t border-border px-4 py-3 text-sm text-text-secondary sm:px-6">
          The first review missed{" "}
          {rows
            .filter((r) => incomplete.missingIds.includes(r.id))
            .map((r) => r.label)
            .join(", ")}
          .
        </p>
      )}
    </section>
  );
}
