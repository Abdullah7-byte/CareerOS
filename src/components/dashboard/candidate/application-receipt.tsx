"use client";

import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isActiveScoringState, ScoringStatusPill, type ScoringEntry } from "@/components/dashboard/scoring-status";
import { ScoreCheck } from "@/components/dashboard/score-check";
import { applicationEvidenceHref } from "@/lib/application-links";
import { formatCandidateDashboardDate, formatMatchScore } from "@/lib/utils";

export interface ResumeOption {
  id: string;
  title: string;
  updated_at: string;
  isDefault?: boolean;
}

interface ApplicationDialogProps {
  title: string;
  company: string;
  resumes: ResumeOption[];
  selected: string | null;
  onSelect: (id: string) => void;
  pending: boolean;
  onApply: () => void;
  onDone: () => void;
  error: string | null;
  applicationId?: string | null;
  status?: Pick<ScoringEntry, "state" | "matchScore" | "errorCode">;
  from: string;
  expired?: boolean;
  restoreFocus: () => void;
}

export function ApplicationDialog({ title, company, resumes, selected, onSelect, pending, onApply, onDone, error,
  applicationId, status, from, expired, restoreFocus }: ApplicationDialogProps) {
  const name = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const resume = resumes.find(option => option.id === selected);
  const state = status?.state ?? "pending";
  const score = status?.matchScore;
  useEffect(() => {
    if (applicationId) heading.current?.focus();
  }, [applicationId]);

  return (
    <DialogContent showCloseButton={!pending || Boolean(applicationId)} onCloseAutoFocus={event => {
      event.preventDefault();
      restoreFocus();
    }}>
      <DialogHeader>
        <DialogTitle ref={heading} tabIndex={-1} className="flex items-start gap-2 text-lg focus:outline-none">
          {applicationId && <CheckCircle2 className="mt-1 size-5 shrink-0 text-success" aria-hidden="true" />}
          {applicationId ? "Application submitted." : title}
        </DialogTitle>
        <DialogDescription>{applicationId ? [title, resume?.title].filter(Boolean).join(" · ") : company}</DialogDescription>
      </DialogHeader>
      <DialogBody className="mt-4">
        {applicationId ? (
          <div className="space-y-2 rounded-lg border border-border bg-surface-elevated p-4">
            <p className="text-sm font-medium">Job match</p>
            <div className="min-h-9">
              {state === "scored" && typeof score === "number"
                ? <strong role="status" aria-label={`Job match ${formatMatchScore(score)}`} className="motion-score-complete block text-3xl font-semibold tabular-nums">{formatMatchScore(score)}</strong>
                : state === "processing" && !expired
                  ? <span role="status" className="inline-flex items-center gap-2 text-sm"><Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />Scoring match</span>
                  : <ScoringStatusPill state={state} matchScore={score ?? null} />}
            </div>
            {state === "failed" && <p className="text-sm text-text-secondary">{status?.errorCode === "unsupported_description"
              ? "The submitted description could not be evaluated." : "See match evidence for the recorded scoring outcome."}</p>}
            {isActiveScoringState(state) && <ScoreCheck applicationId={applicationId} expired={expired} hint={state === "retry_wait"
              ? "Your application is saved. Scoring will retry when eligible."
              : state === "processing" ? "Your application is saved. You can close this receipt while scoring finishes."
              : "Your application is saved. Check again when scoring is available."} />}
          </div>
        ) : (
          <fieldset disabled={pending} className="min-w-0">
            <legend className="mb-2 text-sm font-semibold">Choose a resume</legend>
            <div className="collection">
              {resumes.map(option => (
                <label key={option.id} className="motion-field flex cursor-pointer items-center gap-3 px-3 py-2.5 has-checked:bg-accent-soft">
                  <input type="radio" name={name} value={option.id} checked={selected === option.id}
                    onChange={() => onSelect(option.id)} className="size-4 shrink-0 accent-primary" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{option.title}</span>
                    <span className="block text-xs text-text-secondary">
                      {option.isDefault && "Default · "}Updated {formatCandidateDashboardDate(option.updated_at, { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-error">{error}</p>}
      </DialogBody>
      <DialogFooter>
        {applicationId ? <>
          <Link href={applicationEvidenceHref(applicationId, from)} className={buttonVariants({ variant: "outline", size: "sm" })}>Match evidence</Link>
          <Button size="sm" onClick={onDone}>Done</Button>
        </> : <>
          <Button size="sm" variant="outline" onClick={onDone} disabled={pending}>Cancel</Button>
          <Button size="sm" onClick={onApply} disabled={pending || !resume}>
            {pending && <Loader2 aria-hidden="true" className="mr-1 size-4 motion-safe:animate-spin" />}
            {pending ? "Submitting..." : "Apply"}
          </Button>
        </>}
      </DialogFooter>
    </DialogContent>
  );
}
