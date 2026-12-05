export type PortalRole = "candidate" | "employer";

export function getPortalPath(role: unknown) {
  return role === "employer" ? "/dashboard/employer" : "/dashboard/candidate";
}

export function getPostAuthPath(next: string | null, role: unknown) {
  if (next?.startsWith("/")) {
    const origin = "https://workspace.invalid";
    try {
      const target = new URL(next, origin);
      if (target.origin === origin &&
          (target.pathname === "/dashboard" || target.pathname.startsWith("/dashboard/"))) {
        return target.pathname + target.search + target.hash;
      }
    } catch {
      // Fall back to the signed-in user's workspace.
    }
  }
  return getPortalPath(role);
}
