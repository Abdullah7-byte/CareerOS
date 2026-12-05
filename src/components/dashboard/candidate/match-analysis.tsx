import { documentedReport } from "@/app/engineering-lab/example";
import { evidenceOutcomeLabels } from "../application-evidence";
import { formatMatchScore } from "@/lib/utils";

export function MatchAnalysisPreview({ showExampleLabel }: { showExampleLabel?: boolean }) {
  return (
    <section aria-label="Example match score" className="rounded-lg border border-border bg-surface p-5 sm:p-6">
      {showExampleLabel && <p className="text-xs font-medium text-text-secondary">Example match</p>}
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Requirement coverage</h2>
        <strong className="text-3xl font-semibold tabular-nums">{formatMatchScore(documentedReport.score)}</strong>
      </div>
      <p className="mt-1 text-sm text-text-secondary">{documentedReport.requirements.filter(row => row.outcome === "supported").length} of {documentedReport.requirements.length} supported · {documentedReport.score} of 25 points</p>
      <dl className="mt-4 divide-y divide-border border-t border-border text-sm">
        {documentedReport.requirements.map(({ label: name, outcome }) => <div key={name} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2">
          <dt className="font-medium">{name}</dt><dd className="text-text-secondary">{evidenceOutcomeLabels[outcome]}</dd>
        </div>)}
      </dl>
    </section>
  );
}
