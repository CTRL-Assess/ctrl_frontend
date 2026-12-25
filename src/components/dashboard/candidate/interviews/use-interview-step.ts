"use client";

import { useState } from "react";
import { useCandidateInterviews } from "@/context/candidate-interviews-provider";
import { interviewRequest, messageFrom, type InterviewRequest } from "@/lib/interviews/client";

/** Books an interview or asks for another time, then loads their interviews again. */
export function useInterviewStep(interviewId: string) {
  const { reload } = useCandidateInterviews();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Gives back whether it worked. */
  const send = async (step: "booking" | "change-request", request: InterviewRequest) => {
    setBusy(true);
    setError(null);
    try {
      await interviewRequest(`/candidate/interviews/${interviewId}/${step}`, request);
      return true;
    } catch (problem) {
      setError(messageFrom(problem));
      return false;
    } finally {
      // Even if it was refused, because that means something changed.
      await reload();
      setBusy(false);
    }
  };

  return { busy, error, setError, send };
}
