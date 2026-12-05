import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { EmployerJobsBoard } from "@/components/dashboard/employer/job-management";

export const dynamic = "force-dynamic";

export default async function EmployerJobsPage() {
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

  const { data: jobs, error } = await supabase
    .from("jobs")
    .select("*")
    .eq("profile_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error("We couldn't load your jobs. Please try again.");
  }

  const jobList = jobs ?? [];
  let countRows: Array<{ job_id: string }> = [];

  if (jobList.length > 0) {
    const applicantCounts = await supabase
      .from("applications")
      .select("job_id")
      .not("status", "in", "(withdrawn,hired,rejected)")
      .in(
        "job_id",
        jobList.map((job) => job.id)
      );

    if (applicantCounts.error) {
      throw new Error("We couldn't load applicant counts. Please try again.");
    }
    countRows = applicantCounts.data ?? [];
  }

  const activeByJob = new Map<string, number>();
  for (const { job_id } of countRows) activeByJob.set(job_id, (activeByJob.get(job_id) ?? 0) + 1);

  const jobsWithCounts = jobList.map((job) => ({
    ...job,
    applicant_count: activeByJob.get(job.id) ?? 0,
  }));

  return <EmployerJobsBoard jobs={jobsWithCounts} />;
}
