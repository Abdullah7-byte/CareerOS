"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createResume, deleteResume, renameResume, setResumeAsDefault } from "@/app/action/resume";
import { ChevronDown, MoreHorizontal } from "lucide-react";
import { formatCandidateDashboardDate } from "@/lib/utils";

import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

export type ResumeChoice = { id: string; title: string; updated_at: string; is_default?: boolean };

export function ResumeCollectionActions({
  dirty, saving, caption, selectedResumeId,
  resumes,
}: {
  selectedResumeId?: string | null;
  resumes: ResumeChoice[];
  dirty: boolean;
  saving: boolean;
  caption: React.ReactNode;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [defaultError, setDefaultError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renameResumeId, setRenameResumeId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteResumeId, setDeleteResumeId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [makeDefaultChecked, setMakeDefaultChecked] = useState(false);
  const chooserRef = useRef<HTMLButtonElement>(null);
  const createRef = useRef<HTMLButtonElement>(null);

  const selectedResume = resumes.find((resume) => resume.id === selectedResumeId) ?? resumes[0] ?? null;
  const renameTarget = resumes.find((resume) => resume.id === renameResumeId) ?? null;
  const deleteTarget = resumes.find((resume) => resume.id === deleteResumeId) ?? null;

  async function handleCreateResume() {
    if (dirty && !window.confirm("Discard unsaved changes and create a new resume?")) return;
    const title = newTitle.trim();
    startTransition(async () => {
      const result = await createResume(title || "Untitled Resume", { makeDefault: makeDefaultChecked });
      if (result.success) {
        setCreateOpen(false);
        setNewTitle("");
        setMakeDefaultChecked(false);
        const nextUrl = `/dashboard/candidate/resume?resume=${result.data.id}`;
        router.push(nextUrl);
      } else {
        setCreateError(result.error);
      }
    });
  }

  async function handleRenameResume() {
    const resumeToRename = resumes.find((resume) => resume.id === renameResumeId);
    if (!resumeToRename) return;
    const title = renameValue.trim() || resumeToRename.title;
    startTransition(async () => {
      const result = await renameResume(resumeToRename.id, title);
      if (result.success) {
        setRenameOpen(false);
        setRenameResumeId(null);
        setRenameValue("");
        router.refresh();
      } else {
        setRenameError(result.error);
      }
    });
  }

  function handleSelectResume(nextId: string) {
    if (!dirty || window.confirm("Discard unsaved changes and switch resumes?")) {
      router.push(`/dashboard/candidate/resume?resume=${nextId}`);
    }
  }

  function handleSetDefaultResume(resumeId: string) {
    startTransition(async () => {
      const result = await setResumeAsDefault(resumeId);
      if (result.success) { setDefaultError(""); router.refresh(); }
      else setDefaultError(result.error);
    });
  }

  function openDeleteConfirmation(resumeId: string) {
    setDeleteError(null);
    setDeleteResumeId(resumeId);
  }

  function closeDeleteConfirmation() {
    if (isPending) return;
    setDeleteError(null);
    setDeleteResumeId(null);
  }

  function handleDeleteResume() {
    if (!deleteTarget || isPending) return;

    startTransition(async () => {
      const result = await deleteResume(deleteTarget.id);
      if (!result.success) {
        setDeleteError(result.error);
        return;
      }

      setDeleteResumeId(null);
      const nextResume = resumes.find((resume) => resume.id !== deleteTarget.id) ?? null;
      if (deleteTarget.id === selectedResume?.id) {
        router.replace(nextResume ? `/dashboard/candidate/resume?resume=${nextResume.id}` : "/dashboard/candidate/resume");
        return;
      }
      router.refresh();
    });
  }

  return (
    <>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">Resume Builder</h1>
        {selectedResume && <label htmlFor="active-resume" className="mt-3 block text-sm font-medium">Active resume</label>}
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {selectedResume && <>
            <div className="flex w-full min-w-0 items-center gap-2 lg:w-auto">
              <div className="relative min-w-0 flex-1 lg:w-64 lg:flex-none">
                <select id="active-resume" disabled={saving || isPending} title={selectedResume.title} value={selectedResume.id}
                  onChange={event => handleSelectResume(event.target.value)}
                  className="motion-field block h-11 w-full min-w-0 appearance-none truncate rounded-md border bg-surface pl-3 pr-9 text-left text-sm lg:h-10">
                  {resumes.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.title}{item.is_default ? " · Default" : ""} · Updated {formatCandidateDashboardDate(item.updated_at, { month: "short", day: "numeric", year: "numeric" })}
                    </option>
                  ))}
                </select>
                <span aria-hidden="true" className="pointer-events-none absolute inset-px flex items-center justify-between gap-2 rounded-md bg-surface px-3 text-sm">
                  <span className="truncate">{selectedResume.title}{selectedResume.is_default && " · Default"}</span>
                  <ChevronDown className="size-4 shrink-0 text-text-secondary" />
                </span>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" ref={chooserRef} variant="outline" size="icon" className="size-11 shrink-0 lg:size-10" disabled={saving || isPending} title="Resume actions" aria-label={`Resume actions for ${selectedResume.title}`}><MoreHorizontal className="size-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {!selectedResume.is_default && <DropdownMenuItem onSelect={() => handleSetDefaultResume(selectedResume.id)}>Set as default</DropdownMenuItem>}
                  <DropdownMenuItem onSelect={() => {
                    setRenameResumeId(selectedResume.id);
                    setRenameValue(selectedResume.title);
                    setRenameError(null);
                    setRenameOpen(true);
                  }}>Rename</DropdownMenuItem>
                  <DropdownMenuItem className="text-error" onSelect={() => openDeleteConfirmation(selectedResume.id)}>Delete</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </>}
            <Button ref={createRef} type="button" variant="outline" size="sm" onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }} disabled={isPending || saving} className="h-11 lg:h-10">
              + New resume
            </Button>
          {caption}
        </div>
        {defaultError && <p role="alert" className="mt-2 text-sm text-error">{defaultError}</p>}
      </div>

      <Dialog open={createOpen} onOpenChange={(open) => !isPending && setCreateOpen(open)}>
        <DialogContent aria-describedby={undefined} onCloseAutoFocus={(event) => {
          event.preventDefault();
          createRef.current?.focus();
        }}>
            <DialogHeader><DialogTitle>Create new resume</DialogTitle></DialogHeader>
            <label htmlFor="new-resume-name" className="mb-2 mt-4 block text-xs font-semibold text-foreground">
              Resume name
            </label>
            <Input
              id="new-resume-name"
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Frontend Developer"
              maxLength={80}
              className="h-11"
            />

            <label className="mt-4 flex items-center gap-2 text-sm text-text-secondary">
              <input
                type="checkbox"
                checked={makeDefaultChecked}
                onChange={(event) => setMakeDefaultChecked(event.target.checked)}
                className="h-4 w-4 rounded border-border text-foreground"
              />
              Make this my default resume
            </label>

            {createError && <p role="alert" className="mt-3 text-xs text-error">{createError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)} disabled={isPending}>
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={handleCreateResume} disabled={isPending}>
                Create resume
              </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renameOpen && Boolean(renameTarget)} onOpenChange={(open) => !isPending && setRenameOpen(open)}>
        <DialogContent aria-describedby={undefined} onCloseAutoFocus={(event) => {
          event.preventDefault();
          chooserRef.current?.focus();
        }}>
            <DialogHeader><DialogTitle>Rename resume</DialogTitle></DialogHeader>
            <label htmlFor="rename-resume-name" className="mb-2 mt-4 block text-xs font-semibold text-foreground">
              Resume name
            </label>
            <Input
              id="rename-resume-name"
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              maxLength={80}
              className="h-11"
            />

            {renameError && <p role="alert" className="mt-3 text-xs text-error">{renameError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setRenameOpen(false)} disabled={isPending}>
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={handleRenameResume} disabled={isPending || renameValue.trim().length === 0}>
                Save
              </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && closeDeleteConfirmation()}>
        <DialogContent onCloseAutoFocus={(event) => {
          event.preventDefault();
          (chooserRef.current ?? createRef.current)?.focus();
        }}>
            <DialogHeader>
              <DialogTitle>Delete this resume?</DialogTitle>
              <DialogDescription>The saved resume “{deleteTarget?.title}” will be permanently deleted.</DialogDescription>
            </DialogHeader>
            {deleteError && <p role="alert" className="mt-3 text-xs font-medium text-error">{deleteError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={closeDeleteConfirmation} disabled={isPending}>Cancel</Button>
              <Button type="button" variant="default" size="sm" onClick={handleDeleteResume} disabled={isPending} className="bg-error text-white hover:bg-error/90">
                {isPending ? "Deleting..." : "Delete resume"}
              </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
