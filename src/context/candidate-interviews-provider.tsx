"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import type { CandidateInterview } from "@/types/interview.types";

type CandidateInterviews = {
  /** Null until they've loaded. Empty for clients that don't use interviews. */
  interviews: CandidateInterview[] | null;
  error: string | null;
  reload: () => Promise<void>;
};

const Context = createContext<CandidateInterviews | null>(null);

/** Shared by the menu, the first page and the interviews page, so they're only asked for once. */
export function CandidateInterviewsProvider({ children }: { children: React.ReactNode }) {
  const [interviews, setInterviews] = useState<CandidateInterview[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setInterviews(await interviewRequest<CandidateInterview[]>("/candidate/interviews"));
      setError(null);
    } catch (problem) {
      setError(messageFrom(problem));
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo(() => ({ interviews, error, reload }), [interviews, error, reload]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useCandidateInterviews() {
  const context = useContext(Context);
  if (!context) throw new Error("useCandidateInterviews must be used within CandidateInterviewsProvider");
  return context;
}
