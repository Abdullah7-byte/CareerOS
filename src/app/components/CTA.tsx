import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function CTA() {
  return (
    <section aria-labelledby="signup-heading" className="px-5 sm:px-10 lg:px-16">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-5 rounded-lg bg-surface-dark px-5 py-6 text-white sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-8 sm:py-8">
        <div>
          <h2 id="signup-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Built around the match.
          </h2>
          <p className="mt-2 max-w-prose text-sm leading-6 text-white/80">
            Build your resume, find roles that fit, and track your applications.
          </p>
        </div>
        <Link href="/register" className={buttonVariants({ variant: "inverse", size: "lg", className: "shrink-0 gap-2" })}>
          Create an account <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </section>
  );
}
