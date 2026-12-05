"use client";

import { WorkspaceError } from "@/components/dashboard/workspace-state";

export default function ResumeError() {
  return <WorkspaceError title="Resume is temporarily unavailable">We couldn&apos;t load your resume. Your saved data is unchanged.</WorkspaceError>;
}
