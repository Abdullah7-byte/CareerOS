import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { resumeContentSchema } from "@/lib/validations/resume";
import { RUBRIC, EXTRACTOR_VERSIONS, VALIDATOR, directProposal, evaluateEvidence, inventory, ScoringInputError } from "./job-relevance";

export type ScoringState =
  | "unavailable"
  | "pending"
  | "processing"
  | "retry_wait"
  | "failed"
  | "insufficient"
  | "legacy"
  | "recalculated"
  | "scored";

export type ScoringStateSummary = {
  state: ScoringState;
  errorCode: string | null;
  matchScore: number | null;
};

const VALID_SCORING_STATES = new Set<ScoringState>([
  "unavailable",
  "pending",
  "processing",
  "retry_wait",
  "failed",
  "insufficient",
  "legacy",
  "scored",
]);

function normalizeScoringState(value: string): ScoringState {
  return VALID_SCORING_STATES.has(value as ScoringState) ? (value as ScoringState) : "unavailable";
}

const source = z.object({
  path: z.string(),
  start: z.number().int(),
  end: z.number().int(),
  quote: z.string(),
});
const report = z.object({
  rubricVersion: z.literal(RUBRIC),
  extractorVersion: z.enum(EXTRACTOR_VERSIONS),
  validatorVersion: z.enum(["resume-context/1", VALIDATOR]),
  status: z.enum(["insufficient", "scored"]),
  score: z.number().min(0).max(25).nullable(),
  totalWeight: z.number(),
  supportedWeight: z.number(),
  requirements: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      priority: z.enum(["required", "preferred", "stated"]),
      weight: z.number(),
      outcome: z.enum(["supported", "not evidenced", "negated", "ambiguous"]),
      reason: z.string(),
      job: source,
      evidence: z.array(source),
    })
  ),
});

type ScoringClient = Awaited<ReturnType<typeof createClient>>;

// A candidate can see what today's rubric verifies from the original documents
// even when an earlier worker failed. Never overwrite the historical outcome.
function currentSnapshotReport(resumeSnapshot: unknown, jobSnapshot: unknown) {
  const resume = resumeContentSchema.safeParse(resumeSnapshot);
  const job = z.object({ description: z.string() }).safeParse(jobSnapshot);
  if (!resume.success || !job.success) return null;
  try {
    const requirements = inventory(job.data.description);
    const proposal = directProposal(requirements, resume.data);
    return proposal ? evaluateEvidence(resume.data, job.data.description, proposal) : null;
  } catch (error) {
    if (error instanceof ScoringInputError) return null;
    throw error;
  }
}

// Older databases expose the same authorized state one application at a time.
// Project only the state so polling never fetches a resume or evidence report.
async function readIndividualStates(db: ScoringClient, ids: string[]) {
  const states = new Map<string, ScoringStateSummary>();
  const scoredIds: string[] = [];
  for (let offset = 0; offset < ids.length; offset += 5) {
    await Promise.all(ids.slice(offset, offset + 5).map(async (id) => {
      const { data, error } = await db.rpc("read_application_scoring", { p_application_id: id })
        .select("scoring_state").maybeSingle();
      if (error) throw error;
      if (!data) return;
      const state = normalizeScoringState(data.scoring_state);
      states.set(id, { state, errorCode: null, matchScore: null });
      if (state === "scored" || state === "legacy") scoredIds.push(id);
    }));
  }
  if (scoredIds.length) {
    // Read scores after observing completion, including legitimate zero scores.
    const { data, error } = await db.from("applications").select("id,match_score").in("id", scoredIds);
    if (error) throw error;
    for (const row of data) {
      const result = states.get(row.id);
      if (result) result.matchScore = row.match_score;
    }
  }
  return states;
}

export async function readScoringStates(
  applicationIds: string[],
  { db, requireAvailable = false, candidateView = false }: {
    db?: ScoringClient; requireAvailable?: boolean; candidateView?: boolean;
  } = {}
): Promise<Map<string, ScoringStateSummary>> {
  const uniqueIds = Array.from(new Set(applicationIds.filter((id) => z.uuid().safeParse(id).success)));
  const map = new Map<string, ScoringStateSummary>();
  if (uniqueIds.length === 0) return map;

  const client = db ?? await createClient();
  let useIndividualReads = false;
  try {
    for (let offset = 0; offset < uniqueIds.length; offset += 50) {
      const ids = uniqueIds.slice(offset, offset + 50);
      if (!useIndividualReads) {
        const { data, error } = await client.rpc("read_application_scoring_states", { p_application_ids: ids });
        if (!error) {
          for (const row of data) {
            map.set(row.application_id, {
              state: normalizeScoringState(row.scoring_state),
              errorCode: row.error_code,
              matchScore: row.match_score,
            });
          }
          continue;
        }
        if (error.code !== "PGRST202") throw error;
        useIndividualReads = true;
      }
      for (const [id, result] of await readIndividualStates(client, ids)) map.set(id, result);
    }
    if (candidateView) {
      const failed = Array.from(map).filter(([, entry]) => entry.state === "failed" && entry.matchScore === null);
      for (let i = 0; i < failed.length; i += 5) {
        await Promise.all(failed.slice(i, i + 5).map(async ([id]) => {
          const { data } = await client.rpc("read_application_scoring", { p_application_id: id })
            .select("resume_snapshot,job_snapshot").maybeSingle();
          const report = data && currentSnapshotReport(data.resume_snapshot, data.job_snapshot);
          if (report && report.score !== null) {
            map.set(id, { state: "recalculated", matchScore: report.score, errorCode: null });
          }
        }));
      }
    }
  } catch {
    console.error("readScoringStates: failed");
    if (requireAvailable) throw new Error("Scoring status is temporarily unavailable.");
  }
  return map;
}

export async function readSubmission(id: string, { candidateView = false } = {}) {
  if (!z.uuid().safeParse(id).success) return null;
  const db = await createClient();
  const result = await db.rpc("read_application_scoring", { p_application_id: id }).maybeSingle();
  if (result.error?.code === "PGRST202" || result.data?.scoring_state === "legacy") {
    const visible = await db.from("applications").select("match_score,status,job:jobs(title,company)").eq("id", id).maybeSingle();
    if (visible.error) throw new Error("Could not load the application.");
    return visible.data ? {
      state: result.data ? "legacy" as const : "unavailable" as const,
      application: visible.data,
      errorCode: null, report: null, currentReport: null, resume: null, job: null,
    } : null;
  }
  if (result.error) throw new Error("Could not load the application evidence.");
  if (!result.data) return null;
  const row = result.data;
  const savedReport = report.nullable().safeParse(row.report);
  const resume = resumeContentSchema
    .extend({ candidateName: z.string().optional() })
    .nullable()
    .safeParse(row.resume_snapshot);
  const job = z
    .object({ title: z.string().optional(), company: z.string().optional(), description: z.string().optional() })
    .nullable()
    .safeParse(row.job_snapshot);
  if (!savedReport.success || !resume.success || !job.success)
    throw new Error("The recorded submission could not be read.");
  // Older workers recorded role-only postings as failed. Explain the saved
  // source without altering historical reports or retrying a terminal job.
  let state = normalizeScoringState(row.scoring_state);
  let errorCode: string | null = null;
  if (state === "failed") {
    const { data } = await db.rpc("read_application_scoring_states", { p_application_ids: [id] }).maybeSingle();
    errorCode = data?.error_code ?? null;
  }
  if (state === "failed" && typeof job.data?.description === "string") {
    try {
      if (!inventory(job.data.description).length) {
        state = "insufficient";
        errorCode = null;
      }
    } catch (error) {
      if (error instanceof ScoringInputError) {
        errorCode = errorCode ?? error.code;
      } else {
        throw error;
      }
    }
  }
  return {
    state,
    application: null,
    errorCode,
    report: savedReport.data,
    currentReport: candidateView && state === "failed" && !savedReport.data
      ? currentSnapshotReport(row.resume_snapshot, row.job_snapshot) : null,
    resume: resume.data,
    job: job.data,
  };
}

export const stateLabels: Record<string, string> = {
  unavailable: "Match evidence is unavailable until the connected database is upgraded.",
  pending: "Match analysis is queued and will begin shortly.",
  processing: "Match analysis is currently in progress.",
  retry_wait: "Match analysis is waiting for another scheduled attempt.",
  failed: "Scoring ended without a match score. Your application was submitted.",
  insufficient: "The posting gives no specific requirements to compare with your resume. There is no match score for this application.",
  legacy: "Historical application. Source-level evidence is unavailable for this scoring version.",
  scored: "Evidence is unavailable for this attachment.",
};

export function describeScoringFailure(errorCode: string | null | undefined): string {
  if (errorCode === "unsupported_description") {
    return "The scoring version used for this submission could not interpret the posting’s requirements. No automated match score was calculated.";
  }
  if (errorCode === "input_too_large") {
    return "The submitted job description or resume exceeded the maximum analysis size, so no match score was calculated.";
  }
  return stateLabels.failed;
}
