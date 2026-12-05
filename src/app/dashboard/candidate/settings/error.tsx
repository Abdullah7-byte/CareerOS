"use client";

import { WorkspaceError } from "@/components/dashboard/workspace-state";

export default function CandidateSettingsError() {
  return <WorkspaceError title="Settings are temporarily unavailable">We couldn&apos;t load your account settings. Please try again.</WorkspaceError>;
}
