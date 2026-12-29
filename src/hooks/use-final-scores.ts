"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { fetchPortalJson } from "@/lib/portal-fetch-cache";
import type { HiringManagerAssessmentResult } from "@/types/hiring-manager.types";

export type FinalScores = { compositeScore: number | null; results: HiringManagerAssessmentResult[] };

/** They may be flicking past, so don't ask for everyone's. */
const PAUSE = 250;

/** One final candidate's scores. Without an id it asks for nothing. */
export function useFinalScores(candidateId: string | null) {
  /** Null until they've loaded. */
  const [scores, setScores] = useState<FinalScores | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(candidateId);

  const load = useCallback(async (force: boolean) => {
    if (!candidateId) return true;
    try {
      const data = await fetchPortalJson<FinalScores>({
        key: `client:report:${candidateId}`,
        url: `/api/client/shared-candidates/${encodeURIComponent(candidateId)}/report`,
        fallback: { compositeScore: null, results: [] },
        force,
      });
      if (latest.current === candidateId) { setScores(data); setError(null); }
      return true;
    } catch (problem) {
      if (latest.current === candidateId) setError((problem as Error).message || "We couldn't load the scores");
      return false;
    }
  }, [candidateId]);

  useEffect(() => {
    latest.current = candidateId;
    setScores(null);
    setError(null);
    const timer = window.setTimeout(() => void load(false), PAUSE);
    return () => {
      window.clearTimeout(timer);
      latest.current = null;
    };
  }, [candidateId, load]);
  usePortalReload(() => load(true));
  return { scores, error, reload: () => load(true) };
}
