import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { ArrowUpRight } from "lucide-react";
import { MatchAnalysisPreview } from "@/components/dashboard/candidate/match-analysis";

export default function Hero() {
  return (
    <section className="border-y border-border bg-[#e9e8e4] px-5 py-12 sm:px-10 sm:py-16 lg:px-16 lg:py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-8 lg:grid-cols-[1.1fr_.9fr] lg:gap-16">
        <div className="max-w-xl">
          <h1 className="text-[2.7rem] font-bold leading-[0.98] tracking-[-0.065em] text-foreground sm:text-6xl lg:text-[4.5rem]">
            Your career,
            <br />
            in one workspace.
          </h1>
          <p className="mt-7 max-w-md text-base leading-7 text-text-secondary sm:text-lg">
            Build a resume, explore roles, and see the evidence behind your match after you apply.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/register" className={buttonVariants({ size: "lg", className: "text-sm" })}>
              Get started <ArrowUpRight aria-hidden="true" className="ml-1 size-4" />
            </Link>
            <Link href="/engineering-lab" className="text-sm font-medium text-foreground underline-offset-4 hover:underline">See how matching works</Link>
          </div>
        </div>

        <div className="w-full max-w-md lg:justify-self-end">
          <MatchAnalysisPreview showExampleLabel />
        </div>
      </div>
    </section>
  );
}
