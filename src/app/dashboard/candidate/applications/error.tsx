"use client";

import { WorkspaceError } from "@/components/dashboard/workspace-state";

export default function CandidateApplicationsError() {
  return <WorkspaceError title="Applications are temporarily unavailable">We couldn&apos;t retrieve your application history just now. Your submissions are unchanged.</WorkspaceError>;
}
