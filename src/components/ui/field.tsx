import type { ReactNode } from "react";
import { Label } from "./label";

export function Field({ id, label, help, children }: { id: string; label: string; help?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
      {children}
      {help && <p id={id + "-help"} className="mt-1.5 text-xs leading-5 text-text-secondary">{help}</p>}
    </div>
  );
}
