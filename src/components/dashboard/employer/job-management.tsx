"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ArrowRight, BriefcaseBusiness, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteJob } from "@/app/action/jobs";
import { formatEmploymentType } from "@/lib/job-employment-types";
import { formatCandidateDashboardDate } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

export interface EmployerJobListItem {
  id: string;
  title: string;
  company: string;
  location: string | null;
  employment_type: string | null;
  created_at: string;
  compensation?: string | null;
  applicant_count: number;
}

function formatDate(date: string) {
  return formatCandidateDashboardDate(date, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function EmployerJobsBoard({ jobs }: { jobs: EmployerJobListItem[] }) {
  const [deleted, setDeleted] = useState<string[]>([]);
  const visibleJobs = jobs.filter(job => !deleted.includes(job.id));
  const [jobToDelete, setJobToDelete] = useState<EmployerJobListItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();
  const router = useRouter();

  const lastMenu = useRef<HTMLElement | null>(null);

  function openDeleteConfirmation(job: EmployerJobListItem) {
    setDeleteError(null);
    lastMenu.current = document.getElementById(`job-menu-${job.id}`);
    setJobToDelete(job);
  }

  function closeDeleteConfirmation() {
    if (isDeleting) return;
    setDeleteError(null);
    setJobToDelete(null);
  }

  function confirmDelete() {
    if (!jobToDelete || isDeleting) return;

    startDeleteTransition(async () => {
      const result = await deleteJob(jobToDelete.id);
      if (!result.success) {
        setDeleteError(result.error || "We couldn't delete this job.");
        return;
      }

      setDeleted((current) => [...current, jobToDelete.id]);
      setJobToDelete(null);
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-12">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
            Manage jobs
          </h1>
          <p className="mt-1.5 text-sm leading-5 text-text-secondary">
            Review your open roles, track active applicant volume, and update job requirements.
          </p>
        </div>

        {visibleJobs.length > 0 && (
          <Link href="/dashboard/employer/jobs/new" className={buttonVariants({ size: "sm", className: "gap-1.5 text-xs font-medium" })}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Post a Job
          </Link>
        )}
      </header>

      <section aria-label="Posted jobs" className={visibleJobs.length ? "collection" : undefined}>
        {visibleJobs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface p-8 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-foreground">
              <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-bold tracking-tight text-foreground">
              No jobs posted yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-text-secondary">
              Create your first role to start receiving applicants and viewing evidence-backed matches.
            </p>
            <Link href="/dashboard/employer/jobs/new" className={buttonVariants({ size: "sm", className: "gap-1.5 text-xs font-medium mt-4" })}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Post your first job
            </Link>
          </div>
        ) : (
          visibleJobs.map((job) => (
            <article key={job.id} className="collection-row">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold tracking-tight text-foreground sm:text-[17px]">
                      {job.title}
                    </h2>
                    <Badge variant="secondary" className="px-2 py-0.5 text-xs font-medium">
                      Active
                    </Badge>
                  </div>

                  <p className="mt-0.5 text-sm font-medium text-foreground/80">{job.company}</p>
                  {job.compensation && <p className="mt-1 text-sm">Pay · {job.compensation}</p>}

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary">
                    {job.location && <span>{job.location}</span>}
                    {job.location && job.employment_type && <span>·</span>}
                    {job.employment_type && (
                      <span>{formatEmploymentType(job.employment_type)}</span>
                    )}
                    {(job.location || job.employment_type) && <span>·</span>}
                    <span>Posted {formatDate(job.created_at)}</span>
                  </div>
                </div>

                <div className="flex flex-col items-stretch gap-2 md:min-w-[230px] md:items-end">
                  <div className="text-xs text-text-secondary">
                    <span>
                      {job.applicant_count} active{" "}
                      {job.applicant_count === 1 ? "applicant" : "applicants"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link href={`/dashboard/employer/candidates?job=${job.id}`} className={buttonVariants({ size: "sm", className: "gap-1.5 text-xs font-medium" })}>
                      View applicants
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          id={`job-menu-${job.id}`}
                          aria-label={`More actions for ${job.title}`}
                          className="h-8 w-8"
                        >
                          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/dashboard/employer/jobs/${job.id}/edit`}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit job</span>
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          asChild
                          onSelect={() => openDeleteConfirmation(job)}
                        >
                          <button
                            type="button"
                            className="w-full text-left text-error focus:text-error"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete job</span>
                          </button>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      <Dialog
        open={Boolean(jobToDelete)}
        onOpenChange={(open) => !open && closeDeleteConfirmation()}
      >
        <DialogContent className="max-w-sm" onCloseAutoFocus={event => {
          event.preventDefault();
          const target = lastMenu.current?.isConnected ? lastMenu.current : document.querySelector<HTMLElement>('main a[href="/dashboard/employer/jobs/new"]');
          target?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>Delete this job?</DialogTitle>
            <DialogDescription>
              {jobToDelete
                ? `"${jobToDelete.title}" and its associated applications will be permanently removed. This action cannot be undone.`
                : "This action cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          {deleteError && (
            <p role="alert" className="mt-2 text-xs font-medium text-error">
              {deleteError}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={closeDeleteConfirmation}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={confirmDelete}
              disabled={isDeleting}
              className="bg-error text-white hover:bg-error/90"
            >
              {isDeleting ? "Deleting..." : "Delete job"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
