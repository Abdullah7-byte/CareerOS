"use client";

import {
  Menu,
  User,
  X,
  LayoutDashboard,
  FileText,
  Briefcase,
  Users,
  FileCheck,
  Settings,
  LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@radix-ui/react-dialog";
import { NavItem, IconKey, getModeLabel, getWorkspaceLabel } from "@/lib/config/navigation";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useState } from "react";
import LogoutButton from "@/app/dashboard/LogoutButton";

const ICON_MAP: Record<IconKey, LucideIcon> = {
  LayoutDashboard,
  FileText,
  Briefcase,
  Users,
  FileCheck,
  Settings,
};

interface HeaderProps {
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

function AccountPopover({
  identity,
  settingsHref,
  initials,
}: {
  identity: { name: string; detail: string; context: string; organization?: string };
  settingsHref: string;
  initials: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Open account menu"
          className="motion-interactive flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white/85 text-[11px] font-semibold text-foreground shadow-[0_1px_0_rgba(20,24,21,0.02)] hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2"
        >
          {initials}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Account" className="w-60">
        <p className="truncate text-sm font-semibold text-foreground">{identity.name}</p>
        <p className="truncate text-xs text-text-secondary">{identity.detail}</p>
        <p className="mt-2 truncate border-t border-border pt-2 text-xs font-medium text-text-muted">
          {identity.organization ?? identity.context}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <PopoverClose asChild>
            <Link
              href={settingsHref}
              className="text-xs font-medium text-text-secondary hover:text-foreground focus-visible:outline-none focus-visible:underline"
            >
              Settings
            </Link>
          </PopoverClose>
          <LogoutButton
            label="Sign out"
            className="text-xs font-medium text-text-secondary hover:text-foreground focus-visible:outline-none focus-visible:underline"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function Header({ navItems, candidateIdentity, employerIdentity }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const settingsHref = navItems.some((item) => item.href.startsWith("/dashboard/candidate"))
    ? "/dashboard/candidate/settings"
    : "/dashboard/employer/settings";
  const workspaceLabel = getWorkspaceLabel(navItems);
  const modeLabel = getModeLabel(navItems);
  const recruiterInitials = (
    employerIdentity?.recruiterName ||
    employerIdentity?.organizationName ||
    "Employer"
  )
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const candidateInitials = (candidateIdentity?.fullName || "Candidate")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
      <header className="sticky top-0 z-30 flex h-14 w-full shrink-0 items-center justify-between border-b border-border bg-[#f8f6f3]/95 px-4 backdrop-blur-[2px] sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 xl:hidden">
          <DialogTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="Open navigation menu"
              className="h-9 w-9 text-foreground">
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>
          </DialogTrigger>
          <span className="flex items-center gap-1.5 text-base font-bold tracking-tight text-foreground">
            <Image
              src="/careeros-logo.png"
              alt="CareerOS"
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 object-contain"
              priority
            />
            <span className="leading-none opacity-[0.98]">CareerOS</span>
          </span>
        </div>

        <div className="hidden flex-1 items-center gap-2 xl:flex">
          <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-text-muted">
            {workspaceLabel}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {employerIdentity ? (
            <AccountPopover
              initials={recruiterInitials}
              settingsHref={settingsHref}
              identity={{
                name: employerIdentity.recruiterName || "Recruiter",
                detail: employerIdentity.recruiterTitle || "Hiring team",
                context: "Employer",
                organization: employerIdentity.organizationName || "Your organization",
              }}
            />
          ) : candidateIdentity ? (
            <AccountPopover
              initials={candidateInitials}
              settingsHref={settingsHref}
              identity={{
                name: candidateIdentity.fullName || "Candidate",
                detail: candidateIdentity.headline || "Career profile",
                context: "Candidate",
              }}
            />
          ) : (
            <Link
              href={settingsHref}
              aria-label="Open account settings"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white/80 text-xs font-semibold text-foreground shadow-[0_1px_0_rgba(20,24,21,0.02)] transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2"
            >
              <User className="h-4 w-4 text-text-secondary" aria-hidden="true" />
            </Link>
          )}
        </div>
      </header>

        <DialogPortal>
          <DialogOverlay className="motion-dialog-overlay fixed inset-0 z-50 bg-black/50 xl:hidden" />
          <DialogContent
            aria-describedby={undefined}
            className="motion-drawer fixed inset-y-0 left-0 z-50 flex h-full w-full max-w-xs flex-col border-r border-white/10 bg-[#1d2926] text-white outline-none xl:hidden"
          >
            <DialogTitle className="sr-only">Workspace navigation</DialogTitle>
            <div className="flex h-14 items-center justify-between border-b border-white/10 px-5">
              <span className="flex items-center gap-1.5 text-base font-bold tracking-tight text-white">
                <Image
                  src="/careeros-logo.png"
                  alt="CareerOS"
                  width={32}
                  height={32}
                  className="h-8 w-8 shrink-0 object-contain invert"
                  priority
                />
                <span className="leading-none opacity-[0.98]">CareerOS</span>
              </span>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Close navigation menu"
                  className="h-9 w-9 text-white/75 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </Button>
              </DialogClose>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
              {navItems.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/dashboard/candidate" &&
                    item.href !== "/dashboard/employer" &&
                    pathname.startsWith(`${item.href}/`));
                const Icon = ICON_MAP[item.icon];

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "motion-interactive flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80",
                      isActive
                        ? "bg-white/10 text-white ring-1 ring-inset ring-white/15"
                        : "text-white/65 hover:bg-white/[0.06] hover:text-white"
                    )}
                  >
                    <Icon
                      className={cn("h-4 w-4", isActive ? "text-white" : "text-white/55")}
                      aria-hidden="true"
                    />
                    <span>{item.title}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="flex items-center gap-2 border-t border-white/10 px-4 py-3 text-[11px] text-white/65">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400/80" />
              <span className="font-medium text-white/75">{modeLabel}</span>
            </div>
          </DialogContent>
        </DialogPortal>
    </Dialog>
  );
}
