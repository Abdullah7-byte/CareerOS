import type { Metadata } from "next";
import Logo from "@/app/components/Logo";
import { EvidenceLab } from "./evidence-lab";

export const metadata: Metadata = {
  title: "Engineering Lab · CareerOS",
  description: "Inspect how a submitted resume supports a job requirement.",
};

export default function EngineeringLab() {
  return (
    <main className="mx-auto min-h-screen w-full min-w-0 max-w-4xl space-y-6 px-5 py-8 text-foreground sm:px-8">
      <Logo />
      <header className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Engineering Lab</h1>
        <p className="max-w-2xl text-text-secondary">
          Choose a resume example to see how the match score changes. Open a requirement to read the job and
          resume excerpts behind it.
        </p>
      </header>
      <EvidenceLab />
      <details className="border-t border-border py-3 text-sm">
        <summary className="cursor-pointer font-semibold">What happens if scoring fails?</summary>
        <p className="mt-3 text-text-secondary">
          Local PostgreSQL 17 integration test · synthetic application
        </p>
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          <li>The application and its source documents commit before scoring starts.</li>
          <li>A simulated provider timeout schedules the first retry after 60 seconds.</li>
          <li>The next worker loses its lease. PostgreSQL rejects its late result.</li>
          <li>
            A new worker commits the score and audit event together. An injected audit failure rolls both
            writes back.
          </li>
        </ol>
        <p className="mt-3">
          Reproduce with <code>npm run test:db</code> after installing the isolated test tools.
        </p>
      </details>
    </main>
  );
}
