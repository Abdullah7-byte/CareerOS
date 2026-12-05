import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { analyzeSubmission, ProviderError } from "@/lib/ai/job-matcher";
import { ScoringInputError } from "./job-relevance";
import { resumeContentSchema } from "@/lib/validations/resume";
import type { Database, Json } from "@/lib/database.types";

type Completion = Database["public"]["Functions"]["finish_scoring_job"]["Args"];
type Decision = Pick<Completion, "p_outcome" | "p_score" | "p_report" | "p_error_code">;

async function decision(resumeDoc: Json, jobDoc: Json): Promise<Decision> {
  const resume = resumeContentSchema.safeParse(resumeDoc);
  const job = z.object({ description: z.string() }).safeParse(jobDoc);
  if (!resume.success || !job.success)
    return { p_outcome: "terminal", p_score: null, p_report: null, p_error_code: "invalid_snapshot" };
  try {
    const report = await analyzeSubmission(resume.data, job.data.description);
    return {
      p_outcome: report.status,
      p_score: report.score,
      p_report: JSON.parse(JSON.stringify(report)),
      p_error_code: null,
    };
  } catch (error) {
    if (!(error instanceof ScoringInputError || error instanceof ProviderError)) throw error;
    const terminal =
      error.code === "unsupported_description" ||
      error.code === "input_too_large" ||
      error.code === "configuration";
    return {
      p_outcome: terminal ? "terminal" : "retryable",
      p_score: null,
      p_report: null,
      p_error_code: error.code,
    };
  }
}

export async function processApplicationScoring(applicationId: string | null = null) {
  let stage = "claim";
  try {
    const admin = createAdminClient();
    const claimed = await admin.rpc("claim_scoring_job", { p_application_id: applicationId });
    if (claimed.error) throw new Error("claim");
    const claim = claimed.data?.[0];
    if (!claim) return "idle";
    stage = "evaluate";
    const result = await decision(claim.resume_snapshot, claim.job_snapshot);
    stage = "finish";
    const done = await admin.rpc("finish_scoring_job", {
      p_application_id: claim.application_id,
      p_claim_token: claim.claim_token,
      ...result,
    });
    if (done.error) throw new Error("finish");
    return done.data ? "committed" : "stale";
  } catch {
    // No source data, identities, credentials or provider payloads in operational logs.
    console.error("application_scoring_worker_unavailable", { stage });
    return "unavailable";
  }
}
