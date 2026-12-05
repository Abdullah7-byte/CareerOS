import { evaluateEvidence, inventory } from "@/lib/scoring/job-relevance";
import type { ResumeContent } from "@/lib/validations/resume";

export const description = "Required: PostgreSQL and TypeScript.\nPreferred: Kubernetes and Redis.";
const statements = {
  documented: "Built a reporting service with Postgres.",
  indirect: "Observed a teammate working with Postgres.",
  negated: "No Postgres experience.",
};
export type Scenario = keyof typeof statements | "omitted";

export function example(scenario: Scenario) {
  const resume: ResumeContent = {
    title: "Platform engineer",
    summary: statements[scenario === "omitted" ? "documented" : scenario],
    experience: [],
    education: [],
    skills: [{ skill: "No Kubernetes experience" }],
    projects: [{ title: "Team project", description: "My teammate implemented TypeScript." }],
  };
  const references = {
    postgresql: [{ path: "summary", quote: resume.summary! }],
    typescript: [{ path: "projects.0.description", quote: resume.projects[0].description! }],
    kubernetes: [{ path: "skills.0.skill", quote: resume.skills[0].skill }],
    redis: [],
  };
  const jobRequirements = inventory(description);
  const requirements = jobRequirements
    .filter((r) => scenario !== "omitted" || r.id !== "redis")
    .map((r) => ({ id: r.id, jobQuote: r.job.quote, evidence: references[r.id as keyof typeof references] }));
  return { resume, jobRequirements, proposal: { requirements } };
}

export const documented = example("documented");
export const documentedReport = evaluateEvidence(documented.resume, description, documented.proposal);
