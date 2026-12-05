const applicationsPath = "/dashboard/candidate/applications";
const evidenceOrigins = new Map([
  ["/dashboard/candidate", "Back to dashboard"],
  ["/dashboard/candidate/jobs", "Back to job board"],
  [applicationsPath, "Back to applications"],
]);

export function applicationEvidenceHref(id: string, from: string) {
  const path = `${applicationsPath}/${id}/evidence`;
  return from === applicationsPath ? path : `${path}?from=${encodeURIComponent(from)}`;
}

export function evidenceReturnLink(from?: string) {
  if (typeof from === "string") {
    const label = evidenceOrigins.get(from.split("?")[0]);
    if (label) return { href: from, label };
  }
  return { href: applicationsPath, label: "Back to applications" };
}
