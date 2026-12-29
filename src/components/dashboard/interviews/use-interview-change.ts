"use client";

import { useState } from "react";
import { interviewRequest, messageFrom, type InterviewRequest } from "@/lib/interviews/client";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";

/** Changes one of a candidate's interviews, then loads their page again. */
export function useInterviewChange(assignmentId: string, onChange: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Gives back whether it worked. */
  const change = async (path: string, request: InterviewRequest) => {
    setBusy(true);
    setError(null);
    try {
      await interviewRequest(
        `/hiring-manager/candidate-sessions/${encodeURIComponent(assignmentId)}/interviews${path}`,
        request,
      );
      return true;
    } catch (problem) {
      setError(messageFrom(problem));
      return false;
    } finally {
      // Even if it was refused, because that means something changed.
      HiringManagerPortalClientService.invalidate(assignmentId);
      onChange();
      setBusy(false);
    }
  };

  return { busy, error, change };
}
