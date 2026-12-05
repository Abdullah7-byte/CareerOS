import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import Logo from "./Logo";

export default function Navbar() {
  return (
    <nav className="px-5 py-4 sm:px-10 lg:px-16">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <Logo />

        <div className="flex items-center gap-3 sm:gap-5">
          <Link
            href="/login"
            className="text-xs font-medium text-text-secondary transition-colors hover:text-foreground"
          >
            Sign In
          </Link>
          <Link href="/register" className={buttonVariants({ size: "sm", className: "h-10" })}>
            Get started
          </Link>
        </div>
      </div>
    </nav>
  );
}
