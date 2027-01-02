"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { sortInterviews } from "@/lib/interviews/assessor-list";
import type { AssessorCampaign } from "@/types/assessor.types";
import type { AssessorInterview } from "@/types/interview.types";

type Loaded = { campaigns: AssessorCampaign[]; interviews: AssessorInterview[] };

function useAssessorPortalState() {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  /** Only the newest answer counts, if two overlap. */
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const [campaigns, interviews] = await Promise.all([
        interviewRequest<AssessorCampaign[]>("/assessor/campaigns"),
        interviewRequest<AssessorInterview[]>("/assessor/interviews"),
      ]);
      if (mine !== latest.current) return true;
      setData({ campaigns, interviews });
      setLoadedAt(Date.now());
      setError(null);
      return true;
    } catch (problem) {
      if (mine === latest.current) setError(messageFrom(problem));
      return false;
    }
  }, []);
  useEffect(() => void load(), [load]);

  const sorted = useMemo(() => sortInterviews(data?.interviews ?? []), [data]);
  return useMemo(
    () => ({ loaded: data !== null, campaigns: data?.campaigns ?? [], sorted, error, loadedAt, load }),
    [data, error, load, loadedAt, sorted],
  );
}

const AssessorPortalContext = createContext<ReturnType<typeof useAssessorPortalState> | null>(null);

/** Their interviews and campaigns, loaded once for the side bar and every page. */
export function AssessorPortalProvider({ children }: { children: ReactNode }) {
  return <AssessorPortalContext.Provider value={useAssessorPortalState()}>{children}</AssessorPortalContext.Provider>;
}

export function useAssessorPortal() {
  const context = useContext(AssessorPortalContext);
  if (!context) throw new Error("useAssessorPortal must be used within AssessorPortalProvider");
  return context;
}
