import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <section aria-labelledby="missing-title" className="mx-auto max-w-xl px-4 py-12 sm:py-16">
      <p className="text-sm font-semibold text-text-secondary">CareerOS · 404</p>
      <h1 id="missing-title" className="mt-2 text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-text-secondary">This page is unavailable. You can return to your workspace to continue.</p>
      <Link href="/dashboard" className={buttonVariants({ className: "mt-6" })}>Return to workspace</Link>
    </section>
  );
}
