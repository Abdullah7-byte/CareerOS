import { createClient } from "@/lib/supabase/server";
import ResumeForm from "./components/ResumeForm";
import { redirect } from "next/navigation";

export default async function ResumePage({ searchParams }: { searchParams: Promise<{ resume?: string }> }) {
    const { resume: selectedResumeId } = await searchParams;
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect("/login");

    const [{ data: resumes, error: resumeError }, { data: profile, error: profileError }] = await Promise.all([
        supabase
            .from("resumes")
            .select("*, resume_experiences(*), resume_education(*), resume_skills(*), resume_projects(*)")
            .eq("profile_id", user.id)
            .order("updated_at", { ascending: false }),
        supabase
            .from("profiles")
            .select("full_name, headline")
            .eq("id", user.id)
            .maybeSingle(),
    ]);

    if (resumeError || profileError) {
        throw new Error("We couldn't load your resume. Please try again.");
    }

    const activeResume = resumes?.find((resume) => resume.id === selectedResumeId) ?? resumes?.[0] ?? null;

    return (
            <ResumeForm
                resumes={(resumes ?? []).map(r => ({ id: r.id, title: r.title, updated_at: r.updated_at, is_default: !!r.is_default }))}
                key={activeResume?.id ?? "empty-resume"}
                resume={activeResume}
                resumeId={activeResume?.id ?? null}
                candidateName={profile?.full_name ?? null}
                profile={{
                    headline: profile?.headline ?? null,
                }}
            />
    );
}
