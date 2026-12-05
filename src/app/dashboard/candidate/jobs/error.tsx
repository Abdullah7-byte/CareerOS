"use client";

import { WorkspaceError } from "@/components/dashboard/workspace-state";

export default function CandidateJobsError() {
  return <WorkspaceError title="The job board is temporarily unavailable">We couldn&apos;t retrieve open positions just now. Your application data is unchanged.</WorkspaceError>;
}
