import { ReactNode } from "react";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import { NavItem } from "@/lib/config/navigation";
import { PageTransition } from "./page-transition";

interface AppShellProps {
  children: ReactNode;
  navItems: NavItem[];
  candidateIdentity?: {
    fullName: string | null;
    headline: string | null;
  };
  employerIdentity?: {
    organizationName: string | null;
    organizationWebsite: string | null;
    recruiterName: string | null;
    recruiterTitle: string | null;
  };
}

export function AppShell({ children, navItems, candidateIdentity, employerIdentity }: AppShellProps) {
  return (
    <div className="flex h-dvh bg-background text-foreground overflow-hidden">
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2">
        Skip to workspace content
      </a>
      <Sidebar navItems={navItems} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header navItems={navItems} candidateIdentity={candidateIdentity} employerIdentity={employerIdentity} />
        <main id="workspace-content" tabIndex={-1} className="@container/workspace flex-1 overflow-y-auto p-4 sm:p-6 sm:max-lg:has-[#resume-toolbar]:p-4 lg:p-8">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
