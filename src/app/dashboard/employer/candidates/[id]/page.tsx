import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import { EmployerCandidateDetail } from "@/components/dashboard/employer/candidate-review";
import { describeScoringFailure, readSubmission, stateLabels } from "@/lib/scoring/read-submission";
import { ApplicationEvidence } from "@/components/dashboard/application-evidence";

export const dynamic = "force-dynamic";

function safeBackHref(from?: string) {
  if (from && from.startsWith("/dashboard/employer/candidates") && !from.startsWith("//")) {
    return from;
  }
  return "/dashboard/employer/candidates";
}

export default async function EmployerCandidateDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const [{ id }, { from }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile || profile.role !== "employer") {
    redirect("/dashboard/candidate");
  }

  const { data: application, error } = await supabase
    .from("applications")
    .select(
      "id, profile_id, status, match_score, applied_at, resume_id, job:jobs(id, title, company, location, employment_type, profile_id)"
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !application) {
    redirect("/dashboard/employer/candidates");
  }

  if (application.job?.profile_id !== user.id) {
    redirect("/dashboard/employer/candidates");
  }

  let submittedResume: { id: string; title: string; summary: string | null } | null = null;

  const submission = await readSubmission(id);
  if (!submission) redirect("/dashboard/employer/candidates");
  const admin = createAdminClient();
  if (application.resume_id && submission.resume) {
    submittedResume = {
      id: application.resume_id,
      title: submission.resume.title,
      summary: submission.resume.summary ?? null,
    };
  } else if (application.resume_id && submission.state === "legacy") {
    const { data: resumeData, error: resumeError } = await admin
      .from("resumes")
      .select("id, title, summary")
      .eq("id", application.resume_id)
      .eq("profile_id", application.profile_id)
      .maybeSingle();

    if (resumeError) {
      throw new Error("We couldn't load the submitted resume for this application.");
    }

    submittedResume = resumeData
      ? {
          id: resumeData.id,
          title: resumeData.title,
          summary: resumeData.summary,
        }
      : null;
  }

  const { data: candidate, error: candidateError } = await admin
    .from("profiles")
    .select("id, full_name, headline, location, phone")
    .eq("id", application.profile_id)
    .maybeSingle();
  if (candidateError) {
    throw new Error("We couldn't load the candidate profile for this application.");
  }

  const evidenceNotice =
    submission.state === "failed"
      ? describeScoringFailure(submission.errorCode)
      : stateLabels[submission.state];

  return (
    <>
      <EmployerCandidateDetail
        backHref={safeBackHref(from)}
        application={{
          id: application.id,
          status: application.status,
          match_score: submission.report?.score ?? application.match_score,
          scoring_state: submission.state,
          applied_at: application.applied_at,
          resume_id: application.resume_id,
          currentLinkedResume: Boolean(
            application.resume_id && !submission.resume && submission.state === "legacy"
          ),
          resume: submittedResume,
          job: application.job
            ? {
                id: application.job.id,
                title: submission.job?.title ?? application.job.title,
                company: submission.job?.company ?? application.job.company,
                location: application.job.location,
                employment_type: application.job.employment_type,
              }
            : null,
        }}
        candidate={candidate}
      />
      <section aria-label="Match evidence" className="mx-auto max-w-5xl pb-12">
        {submission.report?.status === "scored" ? (
          <ApplicationEvidence report={submission.report} />
        ) : (
          <div className="rounded-lg border border-border bg-surface p-5">
            <h2 className="text-sm font-bold tracking-tight text-foreground">
              Match evidence
            </h2>
            <p role="status" className="mt-1.5 text-sm text-text-secondary">
              {evidenceNotice}
            </p>
          </div>
        )}
      </section>
    </>
  );
}
