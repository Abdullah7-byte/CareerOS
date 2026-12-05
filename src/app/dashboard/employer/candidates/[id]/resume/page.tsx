import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import PDFDownload from "@/app/dashboard/candidate/resume/components/PDFDownload";
import ResumePreview from "@/app/dashboard/candidate/resume/components/ResumePreview";
import type { ResumeContent } from "@/lib/validations/resume";
import { readSubmission } from "@/lib/scoring/read-submission";

async function readLegacyResume(resumeId: string, profileId: string): Promise<ResumeContent> {
  const admin = createAdminClient();
  const { data: resume, error: resumeError } = await admin
    .from("resumes")
    .select("title, summary, custom_section_heading, custom_section_body, resume_experiences(*), resume_education(*), resume_skills(*), resume_projects(*)")
    .eq("id", resumeId)
    .eq("profile_id", profileId)
    .maybeSingle();

  if (resumeError || !resume) {
    throw new Error("We couldn't load the submitted resume for this application.");
  }

  return {
    title: resume.title,
    summary: resume.summary ?? undefined,
    customSection: resume.custom_section_body
      ? { heading: resume.custom_section_heading ?? "", body: resume.custom_section_body }
      : undefined,
    experience: (resume.resume_experiences ?? []).map((exp) => ({
      company: exp.company,
      position: exp.position,
      location: exp.location ?? undefined,
      startDate: exp.start_date,
      endDate: exp.end_date ?? undefined,
      isCurrent: exp.is_current,
      description: exp.description ?? undefined,
    })),
    education: (resume.resume_education ?? []).map((edu) => ({
      institution: edu.institution,
      degree: edu.degree,
      fieldOfStudy: edu.field_of_study ?? undefined,
      grade: edu.grade ?? undefined,
      startDate: edu.start_date ?? undefined,
      endDate: edu.end_date ?? undefined,
    })),
    skills: (resume.resume_skills ?? []).map((skill) => ({ skill: skill.skill })),
    projects: (resume.resume_projects ?? []).map((project) => ({
      title: project.title,
      description: project.description ?? undefined,
      technologies: project.technologies ?? undefined,
      githubUrl: project.github_url ?? undefined,
      liveUrl: project.live_url ?? undefined,
    })),
  };
}

export const dynamic = "force-dynamic";

export default async function EmployerSubmittedResumePage({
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

  const { data: application, error: applicationError } = await supabase
    .from("applications")
    .select(
      "id, profile_id, resume_id, status, match_score, applied_at, job:jobs(id, title, company, location, employment_type, profile_id)"
    )
    .eq("id", id)
    .maybeSingle();

  if (applicationError || !application) {
    redirect("/dashboard/employer/candidates");
  }

  if (application.job?.profile_id !== user.id) {
    redirect("/dashboard/employer/candidates");
  }

  const reviewHref =
    from && from.startsWith("/dashboard/employer/candidates") && !from.startsWith("//")
      ? `/dashboard/employer/candidates/${application.id}?from=${encodeURIComponent(from)}`
      : `/dashboard/employer/candidates/${application.id}`;

  if (!application.resume_id) {
    return (
      <div className="mx-auto max-w-5xl pb-12">
        <header className="mb-6 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-text-muted">
              Submitted resume
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
              No submitted resume on file
            </h1>
          </div>
          <Link href={reviewHref} className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5 text-xs font-medium" })}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to review
          </Link>
        </header>

        <div className="rounded-lg border border-dashed border-border bg-surface p-6 text-sm text-text-secondary">
          This application does not have a resume attached to it.
        </div>
      </div>
    );
  }

  const submission = await readSubmission(id);
  if (!submission) redirect("/dashboard/employer/candidates");
  if (submission.state === "unavailable") {
    return (
      <p role="status" className="mx-auto max-w-5xl py-6 text-sm text-text-secondary">
        The submitted resume snapshot is unavailable until the connected database is upgraded.
      </p>
    );
  }
  const resumeContent =
    submission.resume ??
    (submission.state === "legacy"
      ? await readLegacyResume(application.resume_id, application.profile_id)
      : null);
  if (!resumeContent) throw new Error("The submitted resume is unavailable.");

  let displayName: string | null | undefined = submission.resume?.candidateName;
  if (!displayName) {
    const { data: candidate, error } = await createAdminClient()
      .from("profiles")
      .select("full_name")
      .eq("id", application.profile_id)
      .maybeSingle();
    if (error) throw new Error("We couldn't load the candidate profile for this application.");
    displayName = candidate?.full_name;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-12">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium text-text-muted">
            {submission.resume ? "Submitted resume · Snapshot" : "Current linked resume"}
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
            {displayName ?? "Submitted resume"}
          </h1>
          <p className="mt-1 text-sm font-medium text-text-secondary">{resumeContent.title}</p>
          {!submission.resume && (
            <p className="mt-1 text-xs text-text-secondary">
              Historical application · Current linked resume. No submitted snapshot was recorded.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <PDFDownload resume={resumeContent} candidateName={displayName ?? undefined} />
          <Link href={reviewHref} className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5 text-xs font-medium" })}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to review
          </Link>
        </div>
      </header>

      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <ResumePreview resume={resumeContent} candidateName={displayName ?? null} />
      </div>
    </div>
  );
}
