import { createClient } from "@/lib/supabase/server";
import { withdrawnApplicationStatus } from "@/lib/validations/application";
import { redirect } from "next/navigation";
import {
  ApplicationsBoard,
  type CandidateApplication,
} from "@/components/dashboard/candidate/applications-board";
import { readScoringStates } from "@/lib/scoring/read-submission";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  q?: string;
  status?: string;
  sort?: string;
  application?: string;
}>;

export default async function CandidateApplicationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { q, status, sort, application } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data, error } = await supabase
    .from("applications")
    .select(
      "id, job_id, status, match_score, applied_at, created_at, job:jobs(id, title, company, location, employment_type)"
    )
    .eq("profile_id", user.id)
    .neq("status", withdrawnApplicationStatus)
    .order("applied_at", { ascending: false });

  if (error) {
    throw new Error("We couldn't load your applications. Please try again.");
  }

  const rows = data ?? [];
  const scoringStates = await readScoringStates(rows.map((row) => row.id), { db: supabase, candidateView: true });

  const applications: CandidateApplication[] = rows.map((row) => {
    const stateSummary = scoringStates.get(row.id);
    return {
      id: row.id,
      jobId: row.job_id,
      status: row.status,
      matchScore: stateSummary ? stateSummary.matchScore : row.match_score,
      scoringState:
        stateSummary?.state ?? (row.match_score !== null ? "scored" : "unavailable"),
      appliedAt: row.applied_at,
      createdAt: row.created_at,
      job: row.job
        ? {
            id: row.job.id,
            title: row.job.title,
            company: row.job.company,
            location: row.job.location,
            employmentType: row.job.employment_type,
          }
        : null,
    };
  });

  return (
    <ApplicationsBoard
      applications={applications}
      filters={{
        search: q?.trim() ?? "",
        status: status?.trim() ?? "",
        order: sort === "oldest" ? "oldest" : "newest",
      }}
      focusedApplicationId={application?.trim() || null}
    />
  );
}
