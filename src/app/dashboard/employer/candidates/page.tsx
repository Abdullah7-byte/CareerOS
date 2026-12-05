import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { EmployerCandidatesBoard } from "@/components/dashboard/employer/candidate-review";
import { getApplicationsForJob } from "@/app/action/applications";
import { readScoringStates } from "@/lib/scoring/read-submission";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  job?: string;
  q?: string;
  status?: string;
}>;

export default async function EmployerCandidatesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { job: requestedJobId, q, status } = await searchParams;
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

  const { data: jobs, error: jobsError } = await supabase
    .from("jobs")
    .select("id, title, company")
    .eq("profile_id", user.id)
    .order("created_at", { ascending: false });

  if (jobsError) {
    throw new Error("We couldn't load candidates. Please try again.");
  }

  const ownedJobs = jobs ?? [];
  const selectedJob =
    requestedJobId && ownedJobs.some((job) => job.id === requestedJobId)
      ? ownedJobs.find((job) => job.id === requestedJobId)!
      : null;

  const targetJobIds = selectedJob
    ? [selectedJob.id]
    : ownedJobs.map((job) => job.id);

  const applicationResults = await Promise.all(
    targetJobIds.map(async (jobId) => {
      const result = await getApplicationsForJob(jobId);
      if (!result.success) {
        throw new Error(result.error || "We couldn't load candidate applications.");
      }
      return result.data;
    })
  );

  const flattened = applicationResults
    .flat()
    .sort((left, right) => {
      const scoreDiff = (right.match_score ?? -1) - (left.match_score ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(right.applied_at).getTime() - new Date(left.applied_at).getTime();
    });

  const scoringStates = await readScoringStates(flattened.map((app) => app.id), { db: supabase });

  const applicants = flattened.map((application) => {
    const stateSummary = scoringStates.get(application.id);
    return {
      id: application.id,
      job_id: application.job_id,
      profile_id: application.profile?.id ?? "",
      status: application.status,
      match_score: stateSummary ? stateSummary.matchScore : application.match_score,
      scoring_state:
        stateSummary?.state ??
        (application.match_score !== null ? "scored" : "unavailable"),
      applied_at: application.applied_at,
      full_name: application.profile?.full_name ?? null,
      headline: application.profile?.headline ?? null,
      resume_title: application.resume?.title ?? null,
      resume_recorded: application.resume?.recorded ?? false,
      job_title: application.job?.title ?? "Role",
      company: application.job?.company ?? "Company",
      location: application.job?.location ?? application.profile?.location ?? null,
    };
  });

  return (
    <EmployerCandidatesBoard
      applicants={applicants}
      ownedJobs={ownedJobs}
      selectedJobId={selectedJob?.id ?? ""}
      initialQuery={q?.trim() ?? ""}
      initialStatus={status?.trim() ?? ""}
    />
  );
}
