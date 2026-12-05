"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Clock, Loader2 } from "lucide-react";
import { checkApplicationScore } from "@/app/action/applications";
import { Button } from "@/components/ui/button";

export function ScoreCheck({ applicationId, expired, hint = "Check whether scoring can finish now." }: { applicationId: string; expired?: boolean; hint?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span role="status" className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
        {pending ? <Loader2 className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
          : <Clock className="size-3.5" aria-hidden="true" />}
        {pending ? "Checking this application…" : [expired && "Score not available yet. Automatic checks have paused.", feedback].filter(Boolean).join(" ") || hint}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => startTransition(async () => {
          try {
            const outcome = await checkApplicationScore(applicationId);
            setFeedback(outcome === "unavailable" ? "Could not reach scoring. Try again shortly." :
              outcome === "idle" ? "Checked just now. Scoring is still waiting for an eligible attempt." :
              "Checked just now. Showing the latest saved result.");
            router.refresh();
          } catch {
            setFeedback("Could not reach scoring. Try again shortly.");
          }
        })}
      >
        {pending ? "Checking…" : "Check now"}
      </Button>
    </div>
  );
}
