import type { BadgeProps } from "@/components/ui/badge";

export const EMPLOYER_APPLICATION_STATUSES = [
  "applied",
  "reviewing",
  "interview",
  "offer",
  "rejected",
  "hired",
] as const;

export type EmployerApplicationStatus = (typeof EMPLOYER_APPLICATION_STATUSES)[number];
export type CanonicalApplicationStatus = EmployerApplicationStatus | "withdrawn";

/** Normalizes legacy status synonyms ("interviewing", "offered") into canonical values. */
export function normalizeApplicationStatus(status: string): CanonicalApplicationStatus | string {
  const normalized = status.trim().toLowerCase();
  if (normalized === "interviewing") return "interview";
  if (normalized === "offered") return "offer";
  return normalized;
}

const CANDIDATE_STATUS_META: Record<
  CanonicalApplicationStatus,
  { label: string; jobBoardLabel: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  applied: { label: "Submitted", jobBoardLabel: "Application sent", variant: "secondary" },
  reviewing: { label: "Reviewing", jobBoardLabel: "Under review", variant: "warning" },
  interview: { label: "Interview", jobBoardLabel: "Interview stage", variant: "ai" },
  offer: { label: "Offer", jobBoardLabel: "Offer received", variant: "success" },
  rejected: { label: "Declined", jobBoardLabel: "Not selected", variant: "error" },
  hired: { label: "Hired", jobBoardLabel: "Hired", variant: "success" },
  withdrawn: { label: "Withdrawn", jobBoardLabel: "Withdrawn", variant: "outline" },
};

const EMPLOYER_STATUS_META: Record<
  CanonicalApplicationStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  applied: { label: "Applied", variant: "secondary" },
  reviewing: { label: "Under review", variant: "warning" },
  interview: { label: "Interview", variant: "ai" },
  offer: { label: "Offer", variant: "success" },
  rejected: { label: "Rejected", variant: "error" },
  hired: { label: "Hired", variant: "success" },
  withdrawn: { label: "Withdrawn", variant: "outline" },
};

export function getCandidateStatusMeta(status: string) {
  const key = normalizeApplicationStatus(status) as CanonicalApplicationStatus;
  return (
    CANDIDATE_STATUS_META[key] ?? {
      label: status,
      jobBoardLabel: status,
      variant: "secondary" as const,
    }
  );
}

export function getEmployerStatusMeta(status: string) {
  const key = normalizeApplicationStatus(status) as CanonicalApplicationStatus;
  const meta = EMPLOYER_STATUS_META[key] ?? {
    label: status,
    variant: "secondary" as const,
  };
  return {
    key,
    isWithdrawn: key === "withdrawn",
    ...meta,
  };
}
