import Link from "next/link";
import { Sparkles, Check, AlertTriangle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

interface IntelligenceCardProps {
  hasResume: boolean;
  completenessScore: number;
  parseabilityScore: number;
  healthPercentage: number;
  hasSummary: boolean;
  skillsCount: number;
  hasExperienceOrProjects: boolean;
}

export function IntelligenceCard({
  hasResume,
  completenessScore,
  parseabilityScore,
  healthPercentage,
  hasSummary,
  skillsCount,
  hasExperienceOrProjects,
}: IntelligenceCardProps) {
  return (
    <div className="flex flex-col justify-between space-y-4 rounded-lg border border-border-dark bg-surface-dark p-5 text-white md:p-6">
      <div className="flex items-center justify-between border-b border-border-dark pb-3">
        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/70">
            Resume check
          </span>
          <h2 className="mt-1 text-base font-bold tracking-tight text-white">
            Completeness &amp; structure
          </h2>
        </div>

        <Link
          href="/dashboard/candidate/resume"
          className={buttonVariants({ variant: "inverse", size: "sm", className: "gap-1.5" })}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Edit &amp; Polish</span>
        </Link>
      </div>

      <div className="py-0.5">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold tracking-tight text-white tabular-nums sm:text-4xl">
            {hasResume ? `${healthPercentage}%` : "—"}
          </span>
          <span className="text-xs font-medium text-white/70">
            {hasResume
              ? healthPercentage >= 75
                ? "Resume check · All core sections populated"
                : "Resume check · Missing core details"
              : "No resume"}
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-3 font-mono text-xs text-white/70">
          <span>
            Completeness: <strong className="font-medium text-white">{completenessScore}/20</strong>
          </span>
          <span className="text-white/30">·</span>
          <span>
            Structure: <strong className="font-medium text-white">{parseabilityScore}/35</strong>
          </span>
        </div>

        <p className="mt-2 text-[11px] leading-5 text-white/70">
          Reflects populated sections, date formatting, and entry consistency in your default resume.
        </p>
      </div>

      <div className="space-y-1.5 border-t border-border-dark pt-2 text-xs">
        <div className="flex items-center justify-between border-b border-white/5 py-1">
          <span className="text-white/75">Summary Section</span>
          {hasSummary ? (
            <span className="flex items-center gap-1 text-xs font-medium text-white/95">
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> Ready
            </span>
          ) : (
            <span className="flex items-center gap-1 text-xs font-medium text-white/95">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Missing
            </span>
          )}
        </div>

        <div className="flex items-center justify-between border-b border-white/5 py-1">
          <span className="text-white/75">Skills Listed</span>
          {skillsCount >= 3 ? (
            <span className="flex items-center gap-1 text-xs font-medium text-white/95">
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> {skillsCount} Listed
            </span>
          ) : (
            <span className="flex items-center gap-1 text-xs font-medium text-white/95">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {skillsCount}/3 minimum
            </span>
          )}
        </div>

        <div className="flex items-center justify-between py-1">
          <span className="text-white/75">Experience / Projects</span>
          {hasExperienceOrProjects ? (
            <span className="flex items-center gap-1 text-xs font-medium text-white/95">
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> Populated
            </span>
          ) : (
            <span className="flex items-center gap-1 text-xs font-medium text-white/95">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Incomplete
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
