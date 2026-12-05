import type { ReactNode } from "react";
import { MatchAnalysisPreview } from "@/components/dashboard/candidate/match-analysis";
import Logo from "./Logo";

export function AuthShell({
  children,
  context,
}: {
  children: ReactNode;
  context: "login" | "register" | "reset";
}) {
  return (
    <main className="flex min-h-dvh items-start sm:items-center justify-center bg-surface px-4 py-8 sm:bg-background sm:p-8">
      <div
        className={
          context === "reset"
            ? "w-full max-w-md bg-surface p-2 sm:rounded-xl sm:border sm:border-border sm:p-8"
            : "grid w-full max-w-4xl overflow-hidden bg-surface sm:max-lg:max-w-md sm:rounded-xl sm:border sm:border-border lg:grid-cols-[1.08fr_1fr]"
        }
      >
        <section className={context === "reset" ? "min-w-0" : "min-w-0 p-2 sm:p-8 lg:p-10"}>
          <Logo />
          <div className="mt-7">{children}</div>
        </section>
        {context !== "reset" && (
          <aside className="hidden flex-col justify-center gap-6 border-l border-border bg-surface-elevated p-8 lg:flex">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                {context === "login" ? "Resume, jobs, applications." : "Choose your workspace"}
              </h2>
              {context === "register" && (
                <dl className="mt-4 space-y-3 text-sm leading-5">
                  <div>
                    <dt className="font-semibold text-foreground">Candidate</dt>
                    <dd className="text-text-secondary">
                      Build a resume, apply to roles, and inspect match evidence.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-foreground">Employer</dt>
                    <dd className="text-text-secondary">
                      Publish roles and review submitted applicant snapshots.
                    </dd>
                  </div>
                </dl>
              )}
            </div>
            <MatchAnalysisPreview showExampleLabel />
          </aside>
        )}
      </div>
    </main>
  );
}
