import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function WorkspaceError({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section role="alert" className="mx-auto my-6 max-w-md rounded-lg border border-border bg-surface p-6">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-text-secondary">{children}</p>
      <Button type="button" onClick={() => window.location.reload()} className="mt-4 gap-2"><RefreshCw className="size-4" aria-hidden="true" />Try again</Button>
    </section>
  );
}

export function DashboardSkeleton({ label }: { label: string }) {
  return (
    <div className="mx-auto max-w-7xl space-y-5" role="status">
      <span className="sr-only">{label}</span>
      <div className="h-20 rounded-lg bg-surface" />
      <div className="grid grid-cols-3 gap-px rounded-lg border border-border bg-border">
        {[0, 1, 2].map(i => <div key={i} className="h-20 bg-surface" />)}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <div className="h-56 rounded-lg border border-border bg-surface" />
        <div className="h-48 rounded-lg border border-border bg-surface" />
      </div>
      <div className="h-36 rounded-lg border border-border bg-surface" />
    </div>
  );
}
