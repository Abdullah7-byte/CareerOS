"use client";

import { useScoringSync, type ClientScoringState } from "@/components/dashboard/scoring-status";
import { ScoreCheck } from "@/components/dashboard/score-check";

export function RefreshEvidence({ applicationId, initialState }: { applicationId: string; initialState: ClientScoringState }) {
  const { expired } = useScoringSync([{ id: applicationId, state: initialState, matchScore: null }]);
  return <ScoreCheck applicationId={applicationId} expired={expired} />;
}
