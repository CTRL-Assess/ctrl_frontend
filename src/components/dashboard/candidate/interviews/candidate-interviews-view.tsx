"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { CandidatePageHeader } from "@/components/dashboard/candidate/candidate-portal-ui";
import { PortalAlert, PortalEmptyState } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { useCandidateInterviews } from "@/context/candidate-interviews-provider";
import { isOver, isWaitingForLink } from "@/lib/interviews/candidate";
import { CandidateInterviewCard } from "./candidate-interview-card";

/** Every interview they've been asked to, with the ones still to come first. */
export function CandidateInterviewsView() {
  const { interviews, error, reload } = useCandidateInterviews();
  const waitingForLink = interviews?.some((interview) => isWaitingForLink(interview)) ?? false;

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", refresh);
    // An assessor may only add the link just before it starts.
    const timer = waitingForLink ? setInterval(refresh, 60_000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, [reload, waitingForLink]);

  const inOrder = interviews && [...interviews].sort((one, other) => Number(isOver(one)) - Number(isOver(other)));
  return (
    <div className="space-y-6">
      <CandidatePageHeader
        eyebrow="Candidate portal"
        title="Interviews"
        description="Choose a time, and find out where to be or how to join."
        icon={CalendarDays}
      />
      {error ? (
        <PortalAlert>
          <p>{error}</p>
          <Button variant="outline" className="mt-3 min-h-11" onClick={() => void reload()}>
            Try again
          </Button>
        </PortalAlert>
      ) : null}
      {!inOrder ? (
        error ? null : <p role="status" className="text-sm text-muted-foreground">Loading your interviews…</p>
      ) : inOrder.length === 0 ? (
        <PortalEmptyState
          icon={CalendarDays}
          title="You have no interviews"
          description="We'll email you if you're asked to one. If you had one booked, it isn't going ahead."
        />
      ) : (
        <>
          <div className="max-w-3xl space-y-4">
            {inOrder.map((interview) => (
              <CandidateInterviewCard key={interview.id} interview={interview} />
            ))}
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Need something for your interview, such as extra time?{" "}
            <Link href="/candidate-dashboard/support" className="text-primary underline underline-offset-4">
              Ask from Support
            </Link>
            .
          </p>
        </>
      )}
    </div>
  );
}
