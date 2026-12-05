"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BriefcaseBusiness,
  Check,
  ChevronDown,
  Clock3,
  MapPin,
  Search,
  SlidersHorizontal,
  MoreHorizontal,
} from "lucide-react";
import { withdrawApplication } from "@/app/action/applications";
import { withdrawableApplicationStatuses } from "@/lib/validations/application";
import {
  getCandidateStatusMeta,
  normalizeApplicationStatus,
} from "@/lib/application-status";
import { formatEmploymentType } from "@/lib/job-employment-types";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { applicationEvidenceHref } from "@/lib/application-links";
import {
  ScoringStatusPill,
  useScoringSync,
  type ClientScoringState,
} from "@/components/dashboard/scoring-status";
import { cn, formatCandidateDashboardDate } from "@/lib/utils";

export interface CandidateApplication {
  id: string;
  jobId: string;
  status: string;
  matchScore: number | null;
  scoringState: ClientScoringState;
  appliedAt: string;
  createdAt: string;
  job: {
    id: string;
    title: string;
    company: string;
    location: string | null;
    employmentType: string | null;
  } | null;
}

interface ApplicationsBoardProps {
  applications: CandidateApplication[];
  focusedApplicationId: string | null;
  filters: {
    search: string;
    status: string;
    order: "newest" | "oldest";
  };
}

function formatAppliedDate(date: string) {
  return formatCandidateDashboardDate(date, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const FILTER_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "active", label: "Submitted / in review" },
  { value: "applied", label: "Submitted" },
  { value: "reviewing", label: "Reviewing" },
  { value: "interview", label: "Interview" },
  { value: "offer", label: "Offer" },
  { value: "hired", label: "Hired" },
  { value: "rejected", label: "Declined" },
] as const;

export function ApplicationsBoard({
  applications,
  filters,
  focusedApplicationId,
}: ApplicationsBoardProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [hiddenApplicationIds, setHiddenApplicationIds] = useState<Set<string>>(() => new Set());
  const applicationItems = applications.filter((application) => !hiddenApplicationIds.has(application.id));

  const scoringEntries = useMemo(
    () =>
      applicationItems.map((application) => ({
        id: application.id,
        state: application.scoringState,
        matchScore: application.matchScore,
      })),
    [applicationItems]
  );

  const { statuses } = useScoringSync(scoringEntries);

  const normalizedSearch = filters.search.toLowerCase();
  const normalizedFilterStatus = filters.status.toLowerCase();
  const filteredApplications = applicationItems
    .filter((application) => {
      const normalizedStatus = normalizeApplicationStatus(application.status);
      const matchesStatus =
        !normalizedFilterStatus ||
        (normalizedFilterStatus === "active"
          ? ["applied", "reviewing"].includes(normalizedStatus)
          : normalizedStatus === normalizeApplicationStatus(normalizedFilterStatus));
      const searchText = [
        application.job?.title,
        application.job?.company,
        application.job?.location,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return matchesStatus && (!normalizedSearch || searchText.includes(normalizedSearch));
    })
    .sort((a, b) => {
      const difference = new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime();
      return filters.order === "oldest" ? -difference : difference;
    });

  const counts = {
    all: applicationItems.length,
    active: applicationItems.filter((application) =>
      ["applied", "reviewing"].includes(normalizeApplicationStatus(application.status))
    ).length,
    interview: applicationItems.filter(
      (application) => normalizeApplicationStatus(application.status) === "interview"
    ).length,
    offer: applicationItems.filter(
      (application) => normalizeApplicationStatus(application.status) === "offer"
    ).length,
  };

  function handleWithdrawn(applicationId: string) {
    setHiddenApplicationIds((current) => new Set(current).add(applicationId));
  }

  useEffect(() => {
    if (!focusedApplicationId) return;
    const target = document.getElementById(`application-${focusedApplicationId}`);
    if (!target) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    target.focus({ preventScroll: true });
  }, [focusedApplicationId]);

  const currentQuery = searchParams.toString();
  const returnHref = currentQuery ? `${pathname}?${currentQuery}` : pathname;

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-12">
      <header className="flex flex-col gap-2 @min-[38rem]/workspace:flex-row @min-[38rem]/workspace:items-end @min-[38rem]/workspace:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
            Applications
          </h1>
          <p className="mt-1 text-sm leading-5 text-text-secondary">
            Track submitted applications and follow each employer&apos;s latest decision.
          </p>
        </div>
        <Link
          href="/engineering-lab"
          className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary underline underline-offset-4 hover:text-foreground"
        >
          Explore an example match
        </Link>
      </header>

      {applicationItems.length > 0 && (
        <ApplicationSummary counts={counts} selectedStatus={filters.status} />
      )}

      <ApplicationFilters filters={filters} />

      <section aria-labelledby="application-results-heading">
        <div className="mb-2.5 flex items-center justify-between gap-4">
          <div>
            <h2 id="application-results-heading" className="text-sm font-bold tracking-tight text-foreground">
              Application history
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary" aria-live="polite">
              {filteredApplications.length === 1
                ? "1 application"
                : `${filteredApplications.length} applications`}
            </p>
          </div>
        </div>

        {applicationItems.length === 0 ? (
          <ApplicationsEmpty />
        ) : filteredApplications.length === 0 ? (
          <NoMatches />
        ) : (
          <div className="collection">
            {filteredApplications.map((application) => (
              <ApplicationCard
                key={application.id}
                application={application}
                liveScoring={statuses.get(application.id)}
                returnHref={returnHref}
                isFocused={application.id === focusedApplicationId}
                onWithdrawn={handleWithdrawn}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ApplicationSummary({
  counts,
  selectedStatus,
}: {
  counts: Record<"all" | "active" | "interview" | "offer", number>;
  selectedStatus: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const items = [
    { label: "All", value: counts.all, status: "" },
    { label: "Submitted", value: counts.active, status: "active" },
    { label: "Interview", value: counts.interview, status: "interview" },
    { label: "Offers", value: counts.offer, status: "offer" },
  ];

  function selectStatus(status: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (status) params.set("status", status);
    else params.delete("status");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <section
      aria-label="Application summary"
      className="grid grid-cols-2 overflow-hidden rounded-lg border border-border bg-surface sm:grid-cols-4"
    >
      {items.map((item, index) => {
        const active = normalizeApplicationStatus(selectedStatus) === item.status;
        return (
          <button
            key={item.label}
            type="button"
            aria-pressed={active}
            onClick={() => selectStatus(item.status)}
            className={cn(
              "motion-interactive px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground",
              index > 0 && "border-l border-border",
              index === 2 && "max-sm:border-l-0 max-sm:border-t",
              index === 3 && "max-sm:border-t",
              active ? "bg-accent-soft/70" : "bg-surface hover:bg-background/65"
            )}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              {item.label}
            </p>
            <p className="mt-1 text-lg font-bold tracking-tight text-foreground tabular-nums">
              {item.value}
            </p>
          </button>
        );
      })}
    </section>
  );
}

function ApplicationFilters({ filters }: { filters: ApplicationsBoardProps["filters"] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(filters.search);
  const [prevPropSearch, setPrevPropSearch] = useState(filters.search);
  const [isFocused, setIsFocused] = useState(false);

  if (filters.search !== prevPropSearch) {
    setPrevPropSearch(filters.search);
    if (!isFocused) {
      setSearch(filters.search);
    }
  }

  function updateParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value) params.set(key, value);
      else params.delete(key);
    });
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (search.trim() === filters.search) {
      return;
    }
    const timer = window.setTimeout(() => {
      updateParams({ q: search.trim() });
    }, 300);
    return () => window.clearTimeout(timer);
    // The URL is read at the moment search is committed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  return (
    <section aria-label="Search and filter applications" className="filter-bar">
      <div className="grid grid-cols-2 gap-2.5 @min-[38rem]/workspace:grid-cols-[minmax(0,1fr)_11.5rem_9rem] [&>:first-child]:col-span-2 @min-[38rem]/workspace:[&>:first-child]:col-span-1">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <Input
            value={search}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search title, company, or location"
            aria-label="Search applications"
            className="h-10 border-border-strong bg-surface pl-9 shadow-none"
          />
        </div>
        <div className="relative">
          <SlidersHorizontal
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <select
            value={normalizeApplicationStatus(filters.status)}
            onChange={(event) => updateParams({ status: event.target.value })}
            aria-label="Filter by application status"
            className="motion-field h-10 w-full appearance-none rounded-md border border-border bg-surface py-2 pl-8 pr-8 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground"
          >
            {FILTER_STATUS_OPTIONS.map((option) => (
              <option key={option.value || "all"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
        </div>
        <div className="relative">
          <select
            value={filters.order}
            onChange={(event) =>
              updateParams({ sort: event.target.value === "oldest" ? "oldest" : "" })
            }
            aria-label="Sort applications"
            className="motion-field h-10 w-full appearance-none rounded-md border border-border bg-surface px-3 pr-8 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
        </div>
      </div>
    </section>
  );
}

function ApplicationCard({
  application,
  liveScoring,
  returnHref,
  isFocused,
  onWithdrawn,
}: {
  application: CandidateApplication;
  liveScoring?: { state: ClientScoringState; matchScore: number | null; justCompleted: boolean };
  returnHref: string;
  isFocused: boolean;
  onWithdrawn: (applicationId: string) => void;
}) {
  const job = application.job;
  const router = useRouter();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [withdrawNotice, setWithdrawNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const canWithdraw = (withdrawableApplicationStatuses as readonly string[]).includes(
    normalizeApplicationStatus(application.status)
  );
  const statusMeta = getCandidateStatusMeta(application.status);
  const scoringState = liveScoring?.state ?? application.scoringState;
  const matchScore = liveScoring?.matchScore ?? application.matchScore;

  function confirmWithdrawal() {
    if (isPending) return;
    startTransition(async () => {
      const result = await withdrawApplication(application.id);
      if (!result.success) {
        setIsConfirmOpen(false);
        const staleErrors = [
          "Application not found.",
          "This application can no longer be withdrawn.",
          "This application was updated and can no longer be withdrawn.",
        ];
        setWithdrawNotice(
          staleErrors.includes(result.error)
            ? "Unable to withdraw this application. Its status has changed."
            : result.error
        );
        router.refresh();
        return;
      }
      onWithdrawn(result.data.id);
      setIsConfirmOpen(false);
      router.refresh();
    });
  }

  return (
    <article
      id={`application-${application.id}`}
      tabIndex={isFocused ? -1 : undefined}
      aria-current={isFocused ? "true" : undefined}
      className={cn(
        "collection-row",
        isFocused && "border-foreground/35 bg-accent-soft/35 ring-1 ring-foreground/15"
      )}
    >
      <div className="flex flex-col gap-3 @min-[38rem]/workspace:flex-row @min-[38rem]/workspace:items-start @min-[38rem]/workspace:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-base font-bold tracking-tight text-foreground sm:text-[17px]">
              {job?.title ?? "Role no longer available"}
            </h3>

          </div>
          <p className="mt-0.5 wrap-anywhere text-sm font-medium text-foreground/80">
            {job?.company ?? "Company unavailable"}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary">
            {job?.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-text-muted" aria-hidden="true" />
                {job.location}
              </span>
            )}
            {job?.location && job.employmentType && <span className="text-text-muted">·</span>}
            {job?.employmentType && (
              <span className="inline-flex items-center gap-1">
                <BriefcaseBusiness className="h-3 w-3 text-text-muted" aria-hidden="true" />
                {formatEmploymentType(job.employmentType)}
              </span>
            )}
            {(job?.location || job?.employmentType) && <span className="text-text-muted">·</span>}
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-3 w-3 text-text-muted" aria-hidden="true" />
              Applied {formatAppliedDate(application.appliedAt)}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
            <Badge variant={statusMeta.variant} className="gap-1.5 px-2 py-0 text-xs font-medium">
              <Check className="h-3 w-3" aria-hidden="true" />
              {statusMeta.label}
            </Badge>
          <ScoringStatusPill
            state={scoringState}
            matchScore={matchScore}
            justCompleted={Boolean(liveScoring?.justCompleted)}
          />
          <Link
            href={applicationEvidenceHref(application.id, returnHref)}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}
          >
            Match evidence <span aria-hidden="true">→</span>
          </Link>
          {canWithdraw && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Application actions"
                  className="h-8 w-8"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  asChild
                  onSelect={() => {
                    setWithdrawNotice(null);
                    setIsConfirmOpen(true);
                  }}
                >
                  <button
                    type="button"
                    className="w-full text-left text-error focus:text-error"
                  >
                    Withdraw application
                  </button>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {withdrawNotice && (
        <p role="alert" className="mt-3 text-xs font-medium text-error">
          {withdrawNotice}
        </p>
      )}

      <Dialog open={isConfirmOpen} onOpenChange={(open) => !isPending && setIsConfirmOpen(open)}>
        <DialogContent className="max-w-sm" onCloseAutoFocus={event => {
          event.preventDefault();
          const row = document.getElementById(`application-${application.id}`);
          (row?.querySelector<HTMLElement>('[aria-label="Application actions"]') ?? row?.querySelector<HTMLElement>("a"))?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>Withdraw this application?</DialogTitle>
            <DialogDescription>
              You won&apos;t be considered for this position unless you apply again, if applications are still open.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsConfirmOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={confirmWithdrawal}
              disabled={isPending}
              className="bg-error text-white hover:bg-error/90"
            >
              <span className={isPending ? "motion-status" : undefined}>
                {isPending ? "Withdrawing..." : "Withdraw application"}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}

function ApplicationsEmpty() {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-surface px-5 py-7 text-center sm:py-9">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-text-secondary">
        <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-base font-bold tracking-tight text-foreground">
        No applications yet
      </h3>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-text-secondary">
        Once you apply to a verified role, its status and match score will appear here.
      </p>
      <Link
        href="/dashboard/candidate/jobs"
        className={cn(buttonVariants({ variant: "default", size: "sm" }), "mt-5 gap-2")}
      >
        Browse jobs
      </Link>
    </div>
  );
}

function NoMatches() {
  const router = useRouter();

  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-surface px-5 py-7 text-center sm:py-9">
      <h3 className="text-base font-bold tracking-tight text-foreground">
        No matching applications
      </h3>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-text-secondary">
        Try a different search term or status filter.
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => router.replace("/dashboard/candidate/applications")}
        className="mt-5"
      >
        Clear filters
      </Button>
    </div>
  );
}
