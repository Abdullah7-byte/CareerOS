"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { jobIdSchema } from "@/lib/validations/job";
import type { Tables } from "@/lib/database.types";
import { after } from "next/server";
import { processApplicationScoring } from "@/lib/scoring/application-scoring";

type Application = Tables<"applications">;
type Job = Tables<"jobs">;
type Profile = Tables<"profiles">;

export type ApplicationWithRelations = Application & {
    job: Job | null;
    profile: Pick<Profile, "id" | "full_name" | "headline" | "location"> | null;
    resume: (Pick<Tables<"resumes">, "id" | "title"> & { recorded: boolean }) | null;
};

export type ApplicationWithJobDetails = Application & {
    job: {
        title: string;
        company: string;
        location: string | null;
        employment_type: string | null;
    } | null;
};

type ApplicationActionResult<T> =
    | { success: true; data: T }
    | { success: false; error: string };

import { applicationIdSchema, updateApplicationStatusSchema, withdrawableApplicationStatuses, withdrawnApplicationStatus } from "@/lib/validations/application";

export async function createApplication(
    jobId: string,
    resumeId: string
): Promise<ApplicationActionResult<Application & { scoring_state: "pending" }>> {
    if (!jobIdSchema.safeParse(jobId).success || !applicationIdSchema.safeParse(resumeId).success) {
        return { success: false, error: "Choose a valid job and resume." };
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("submit_scoring_application", {
        p_job_id: jobId, p_resume_id: resumeId,
    }).single();
    if (error || !data) {
        if (error?.code === "PGRST202") return { success: false, error: "Applications are unavailable until this database is upgraded. Your application was not submitted." };
        if (error?.code === "23505") return { success: false, error: "You already have an active application for this job." };
        if (error?.code === "42501") return { success: false, error: "Sign in as a candidate to apply." };
        if (error?.code === "P0002") return { success: false, error: "The selected job or resume is unavailable." };
        console.error("application_submission_failed");
        return { success: false, error: "Unable to submit your application. Please try again." };
    }

    // Dispatch this receipt's job, then give older eligible work a turn.
    try {
        after(async () => {
            const first = await processApplicationScoring(data.id);
            if (first !== "unavailable") {
                await processApplicationScoring();
            }
        });
    } catch {
        console.error("application_scoring_dispatch_deferred");
    }
    return { success: true, data: { ...data, scoring_state: "pending" } };
}

export async function checkApplicationScore(applicationId: string) {
    if (!jobIdSchema.safeParse(applicationId).success) return "unavailable";
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return "unavailable";
    const { data } = await db.from("applications").select("id")
        .eq("id", applicationId).eq("profile_id", user.id).maybeSingle();
    if (!data) return "unavailable";
    // The worker claim enforces backoff, attempt limits and exclusive ownership.
    return processApplicationScoring(data.id);
}

export async function getApplicationsForJob(
    jobId: string
): Promise<ApplicationActionResult<ApplicationWithRelations[]>> {
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return { success: false, error: "Not authenticated" };
    }

    const idValidation = jobIdSchema.safeParse(jobId);
    if (!idValidation.success) {
        return { success: false, error: "Invalid job ID" };
    }

    const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError) {
        console.error("getApplicationsForJob: profile fetch failed");
        return { success: false, error: "Unable to load candidate applications." };
    }

    if (profile?.role !== "employer") {
        return { success: false, error: "Not authorized to view applications for this job." };
    }

    let admin;
    try {
        admin = createAdminClient();
    } catch {
        return { success: false, error: "Unable to load candidate applications." };
    }

    const { data: job, error: jobError } = await admin
        .from("jobs")
        .select("id, profile_id")
        .eq("id", idValidation.data)
        .eq("profile_id", user.id)
        .maybeSingle();

    if (jobError) {
        console.error("getApplicationsForJob: job ownership check failed");
        return { success: false, error: "Unable to load candidate applications." };
    }

    if (!job) {
        return { success: false, error: "Job not found." };
    }

    if (job.profile_id !== user.id) {
        return { success: false, error: "Not authorized to view applications for this job." };
    }

    const [applications, titles] = await Promise.all([
        admin.from("applications")
        .select(`
            id, profile_id, job_id, resume_id, status, match_score, applied_at, created_at, updated_at,
            job:jobs(*),
            profile:profiles(id, full_name, headline, location)
        `)
        .eq("job_id", idValidation.data)
        .order("match_score", { ascending: false }),
        supabase.rpc("submitted_resume_titles", { p_job_id: idValidation.data }),
    ]);

    if (applications.error || (titles.error && titles.error.code !== "PGRST202")) {
        console.error("getApplicationsForJob: applications fetch failed");
        return { success: false, error: "Unable to load candidate applications." };
    }

    const byApplication = new Map((titles.data ?? []).map(row => [row.application_id, row]));
    const data = applications.data.map(application => {
        const linked = byApplication.get(application.id);
        const resume = application.resume_id && linked?.title != null
            ? { id: application.resume_id, title: linked.title, recorded: linked.recorded }
            : null;
        return { ...application, resume };
    });
    return { success: true, data };
}

export async function getUserApplications(): Promise<ApplicationActionResult<ApplicationWithJobDetails[]>> {
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return { success: false, error: "Not authenticated" };
    }

    const { data, error } = await supabase
        .from("applications")
        .select(`
            id, profile_id, job_id, resume_id, status, match_score, applied_at, created_at, updated_at,
            job:jobs(title, company, location, employment_type)
        `)
        .eq("profile_id", user.id)
        .neq("status", withdrawnApplicationStatus)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("getUserApplications: fetch failed");
        return { success: false, error: "Unable to load your applications. Please try again." };
    }

    return { success: true, data };
}

export async function updateApplicationStatus(
    input: unknown
): Promise<ApplicationActionResult<Application>> {
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return { success: false, error: "Not authenticated" };
    }

    const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

    if (profileError || profile?.role !== "employer") {
        return { success: false, error: "Not authorized to update application status." };
    }

    const validation = updateApplicationStatusSchema.safeParse(input);
    if (!validation.success) {
        return { success: false, error: "Invalid application status update data" };
    }

    const { applicationId, status } = validation.data;

    const { data: application, error: applicationError } = await supabase
        .from("applications")
        .select("id, job_id, status")
        .eq("id", applicationId)
        .maybeSingle();

    if (applicationError) {
        console.error("updateApplicationStatus: application fetch failed");
        return { success: false, error: "Unable to update the application status. Please try again." };
    }

    if (!application) {
        return { success: false, error: "Application not found or not authorized." };
    }

    const { data: job, error: jobError } = await supabase
        .from("jobs")
        .select("id")
        .eq("id", application.job_id)
        .eq("profile_id", user.id)
        .maybeSingle();

    if (jobError) {
        console.error("updateApplicationStatus: job ownership check failed");
        return { success: false, error: "Unable to update the application status. Please try again." };
    }

    if (!job) {
        return { success: false, error: "Application not found or not authorized." };
    }

    // Withdrawal is terminal for this record; a reapplication creates a new one.
    if (application.status === withdrawnApplicationStatus) {
        return { success: false, error: "Withdrawn applications cannot be updated." };
    }

    const { data, error } = await supabase
        .from("applications")
        .update({ status })
        .eq("id", applicationId)
        .neq("status", withdrawnApplicationStatus)
        .select("id, profile_id, job_id, resume_id, status, match_score, applied_at, created_at, updated_at")
        .single();

    if (error) {
        console.error("updateApplicationStatus: status update failed");
        return { success: false, error: "Unable to update the application status. Please try again." };
    }

    return { success: true, data };
}

export async function withdrawApplication(
    applicationId: string
): Promise<ApplicationActionResult<Application>> {
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return { success: false, error: "Not authenticated" };
    }

    const validation = applicationIdSchema.safeParse(applicationId);
    if (!validation.success) {
        return { success: false, error: "Invalid application ID" };
    }

    const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

    if (profileError) {
        console.error("withdrawApplication: profile fetch failed");
        return { success: false, error: "Unable to withdraw the application. Please try again." };
    }

    if (profile?.role !== "candidate") {
        return { success: false, error: "Only candidates can withdraw applications." };
    }

    const { data: application, error: applicationError } = await supabase
        .from("applications")
        .select("id, status")
        .eq("id", validation.data)
        .eq("profile_id", user.id)
        .maybeSingle();

    if (applicationError) {
        console.error("withdrawApplication: application fetch failed");
        return { success: false, error: "Unable to withdraw the application. Please try again." };
    }

    if (!application) {
        return { success: false, error: "Application not found." };
    }

    if (!(withdrawableApplicationStatuses as readonly string[]).includes(application.status.toLowerCase())) {
        return { success: false, error: "This application can no longer be withdrawn." };
    }

    const { data, error } = await supabase
        .from("applications")
        .update({ status: withdrawnApplicationStatus })
        .eq("id", validation.data)
        .eq("profile_id", user.id)
        .in("status", withdrawableApplicationStatuses)
        .select("id, profile_id, job_id, resume_id, status, match_score, applied_at, created_at, updated_at")
        .maybeSingle();

    if (error) {
        console.error("withdrawApplication: update failed");
        return { success: false, error: "Unable to withdraw the application. Please try again." };
    }

    if (!data) {
        return { success: false, error: "This application was updated and can no longer be withdrawn." };
    }

    return { success: true, data };
}
