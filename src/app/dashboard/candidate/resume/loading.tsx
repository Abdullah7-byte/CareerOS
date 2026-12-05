export default function ResumeLoading() {
  return (
    <div role="status" className="mx-auto max-w-7xl space-y-5">
      <span className="sr-only">Loading resume editor</span>
      <div className="h-20 rounded-lg bg-surface" />
      <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
        <div className="h-96 rounded-lg border border-border bg-surface" />
        <div className="h-72 rounded-lg border border-border bg-surface-elevated" />
      </div>
    </div>
  );
}
