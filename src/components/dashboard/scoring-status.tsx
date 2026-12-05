"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, AlertCircle, Info } from "lucide-react";
import { cn, formatMatchScore } from "@/lib/utils";

export type ClientScoringState =
  | "unavailable"
  | "pending"
  | "processing"
  | "retry_wait"
  | "failed"
  | "insufficient"
  | "legacy"
  | "recalculated"
  | "scored";

export interface ScoringEntry {
  id: string;
  state: ClientScoringState;
  matchScore: number | null;
  errorCode?: string | null;
}

export interface LiveScoringStatus extends ScoringEntry {
  justCompleted: boolean;
}

const ACTIVE_STATES = new Set<ClientScoringState>(["pending", "processing", "retry_wait"]);

export function isActiveScoringState(state: ClientScoringState) {
  return ACTIVE_STATES.has(state);
}

/**
 * Bounded, visibility-aware polling for applications whose scoring is still in flight.
 * Polls `/api/applications/scoring-status` only while visible and non-terminal,
 * triggers `router.refresh()` when state/score changes, and marks newly landed
 * scores for a single 260ms completion settle.
 */
export function useScoringSync(entries: ScoringEntry[]) {
  const router = useRouter();
  const [overrides, setOverrides] = useState<Record<string, LiveScoringStatus>>({});

  const effectiveEntries = useMemo(() => {
    const map = new Map<string, LiveScoringStatus>();
    for (const entry of entries) {
      const over = overrides[entry.id];
      const serverTerminal = entry.state !== "unavailable" && !isActiveScoringState(entry.state);
      const caughtUp = over?.state === entry.state && over.matchScore === entry.matchScore;
      map.set(entry.id, over && !serverTerminal
        ? over
        : { ...entry, justCompleted: Boolean(caughtUp && over.justCompleted) });
    }
    for (const [id, over] of Object.entries(overrides)) {
      if (!map.has(id)) map.set(id, over);
    }
    return map;
  }, [entries, overrides]);

  const activeIds = useMemo(() => {
    const ids: string[] = [];
    for (const entry of effectiveEntries.values()) {
      if (isActiveScoringState(entry.state)) ids.push(entry.id);
    }
    return ids.slice(0, 25);
  }, [effectiveEntries]);

  const [exhaustedKey, setExhaustedKey] = useState("");
  const activeKey = activeIds.sort().join(",");

  const receiveStatuses = useEffectEvent((remote: Record<string, Omit<ScoringEntry, "id">>) => {
    const updates: Record<string, LiveScoringStatus> = {};
    for (const [id, next] of Object.entries(remote)) {
      const current = effectiveEntries.get(id);
      if (!current || !isActiveScoringState(current.state) || next.state === "unavailable") continue;
      if (next.state === "scored" && typeof next.matchScore !== "number") continue;
      if (current.state === next.state && current.matchScore === next.matchScore &&
          (current.errorCode ?? null) === (next.errorCode ?? null)) continue;
      updates[id] = { id, ...next, justCompleted: next.state === "scored" };
    }
    if (Object.keys(updates).length) {
      setOverrides((previous) => ({ ...previous, ...updates }));
      router.refresh();
    }
  });

  useEffect(() => {
    if (!activeKey) return;

    let cancelled = false;
    let timer: number | null = null;
    let attempts = 0;
    let request: AbortController | null = null;

    async function pollOnce() {
      timer = null;
      if (cancelled || request || attempts >= 30 || document.visibilityState !== "visible") return;
      attempts += 1;
      request = new AbortController();

      try {
        const res = await fetch(`/api/applications/scoring-status?ids=${encodeURIComponent(activeKey)}`, {
          cache: "no-store",
          signal: request.signal,
        });
        if (!res.ok) return;
        const payload = (await res.json()) as { statuses: Record<string, Omit<ScoringEntry, "id">> };
        if (!cancelled) receiveStatuses(payload.statuses);
      } catch {
        // Keep the last known state during transient network failures.
      } finally {
        request = null;
        const delay = attempts < 8 ? 1200 : attempts < 18 ? 4000 : 15000;
        if (!cancelled && attempts >= 30) setExhaustedKey(activeKey);
        schedule(delay);
      }
    }

    function schedule(delay: number) {
      if (cancelled || timer !== null || request || attempts >= 30 || document.visibilityState !== "visible") return;
      timer = window.setTimeout(pollOnce, delay);
    }

    function handleVisibility() {
      if (document.visibilityState === "visible") {
        if (attempts >= 30) {
          attempts = 0;
          setExhaustedKey("");
        }
        schedule(900);
      } else if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    }

    schedule(900);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      request?.abort();
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [activeKey]);

  function trackApplication(entry: ScoringEntry) {
    setOverrides((prev) => ({
      ...prev,
      [entry.id]: { ...entry, justCompleted: false },
    }));
  }

  return { statuses: effectiveEntries, trackApplication, expired: Boolean(activeKey && exhaustedKey === activeKey) };
}

export function ScoringStatusPill({
  state,
  matchScore,
  justCompleted = false,
  className,
}: {
  state: ClientScoringState;
  matchScore: number | null;
  justCompleted?: boolean;
  className?: string;
}) {
  if ((state === "scored" || state === "recalculated") && typeof matchScore === "number") {
    return (
      <span
        role={justCompleted ? "status" : undefined}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-foreground",
          justCompleted && "motion-score-complete",
          className
        )}
      >
        <span className="text-xs text-text-muted">{state === "recalculated" ? "Recalculated match" : "Match"}</span>
        <span className="font-semibold tabular-nums">{formatMatchScore(matchScore)}</span>
      </span>
    );
  }

  if (state === "pending" || state === "processing") {
    return (
      <span
        role="status"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-text-secondary",
          className
        )}
      >
        <Clock className="h-3 w-3 text-text-muted" aria-hidden="true" />
        <span>{state === "processing" ? "Scoring match" : "Score queued"}</span>
      </span>
    );
  }

  if (state === "retry_wait") {
    return (
      <span
        role="status"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-text-secondary",
          className
        )}
      >
        <Clock className="h-3 w-3 text-warning" aria-hidden="true" />
        <span>Awaiting retry</span>
      </span>
    );
  }

  if (state === "insufficient") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-text-secondary",
          className
        )}
      >
        <Info className="h-3 w-3 text-text-muted" aria-hidden="true" />
        <span>No listed requirements</span>
      </span>
    );
  }

  if (state === "failed") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-text-secondary",
          className
        )}
      >
        <AlertCircle className="h-3 w-3 text-text-muted" aria-hidden="true" />
        <span>Unable to score</span>
      </span>
    );
  }

  if (state === "legacy") {
    if (typeof matchScore === "number") {
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-foreground",
            className
          )}
        >
          <span className="text-xs text-text-muted">Historical</span>
          <span className="font-semibold tabular-nums">{formatMatchScore(matchScore)}</span>
        </span>
      );
    }
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-text-secondary",
          className
        )}
      >
        <span>Historical · No score</span>
      </span>
    );
  }

  if (typeof matchScore === "number") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-foreground",
          className
        )}
      >
        <span className="text-xs text-text-muted">Match</span>
        <span className="font-semibold tabular-nums">{formatMatchScore(matchScore)}</span>
      </span>
    );
  }

  return (
    <span className={cn("text-xs text-text-secondary", className)}>Scoring status unavailable</span>
  );
}
