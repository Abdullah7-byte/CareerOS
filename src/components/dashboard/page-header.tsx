import type { ReactNode } from "react";

export function PageHeader({ title, description, action, children }: {
  title: string;
  description: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 max-w-prose">
        <h1 className="wrap-anywhere text-2xl font-semibold leading-tight tracking-tight sm:text-[28px]">{title}</h1>
        <p className="mt-1.5 text-sm leading-5 text-text-secondary">{description}</p>
        {children}
      </div>
      {action}
    </header>
  );
}
