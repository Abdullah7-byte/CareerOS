"use client";

import { WorkspaceError } from "@/components/dashboard/workspace-state";

export default function EmployerError() {
  return <WorkspaceError title="Unable to load this employer workspace.">Please try again. Your applications and submitted resumes are unchanged.</WorkspaceError>;
}
