"use client";

import { WorkspaceError } from "@/components/dashboard/workspace-state";

export default function CandidateDashboardError() {
  return <WorkspaceError title="Dashboard is temporarily unavailable">We couldn&apos;t load your candidate data. Please try again.</WorkspaceError>;
}
