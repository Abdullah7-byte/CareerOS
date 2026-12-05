"use client";

import { useState } from "react";
import { ApplicationEvidence } from "@/components/dashboard/application-evidence";
import { evaluateEvidence, ScoringInputError } from "@/lib/scoring/job-relevance";
import { description, example, type Scenario } from "./example";

export function EvidenceLab() {
  const [scenario, setScenario] = useState<Scenario>("documented");
  const { resume, jobRequirements, proposal } = example(scenario);
  let report;
  try {
    report = evaluateEvidence(resume, description, proposal);
  } catch (e) {
    if (!(e instanceof ScoringInputError) || e.code !== "extraction_incomplete") throw e;
  }
  return (
    <section aria-label="Match example" className="space-y-4">
      <p className="text-sm text-text-secondary">
        Interactive demo · Example data
      </p>
      <div className="grid overflow-hidden rounded-lg border border-border bg-surface sm:grid-cols-2">
        <div className="border-b border-border p-4 sm:border-r sm:border-b-0 sm:p-6">
          <h2 className="font-semibold">Job description</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-6">{description}</p>
        </div>
        <div className="min-w-0 p-4 sm:p-6">
          <label className="block font-semibold" htmlFor="scenario">
            Resume example
          </label>
          <select
            id="scenario"
            value={scenario}
            onChange={(e) => setScenario(e.target.value as Scenario)}
            className="mt-2 h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-sm focus-visible:outline-2"
          >
            <option value="documented">Used PostgreSQL on a project</option>
            <option value="indirect">Observed a teammate using PostgreSQL</option>
            <option value="negated">No PostgreSQL experience</option>
            <option value="omitted">Review missed a requirement</option>
          </select>
          <p className="mt-3 min-h-10 text-sm leading-5 text-text-secondary">{resume.summary}</p>
        </div>
      </div>
      <div aria-live="polite">
        {report ? (
          <ApplicationEvidence report={report} />
        ) : (
          <ApplicationEvidence
            incomplete={{
              requirements: jobRequirements,
              missingIds: jobRequirements
                .filter((r) => !proposal.requirements.some((p) => p.id === r.id))
                .map((r) => r.id),
            }}
          />
        )}
      </div>
    </section>
  );
}
