"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BriefCallout, BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { headerQuietClass, PageHeader } from "@/components/dashboard/brief/page-header";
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
    <div className="grid max-w-3xl gap-6">
      <PageHeader title="Interviews" />
      {error ? (
        <div role="alert">
          <BriefCallout title="We couldn't load your interviews" action={<button type="button" className={headerQuietClass} onClick={() => void reload()}>Try again</button>}>
            {error}
          </BriefCallout>
        </div>
      ) : null}
      {!inOrder ? (
        error ? null : <BriefLoading label="Loading your interviews…" rows={2} />
      ) : inOrder.length === 0 ? (
        <BriefEmpty title="You have no interviews">We&apos;ll email you if you&apos;re asked to one. If you had one booked, it isn&apos;t going ahead.</BriefEmpty>
      ) : (
        <>
          <div>
            {inOrder.map((interview) => (
              <CandidateInterviewCard key={interview.id} interview={interview} />
            ))}
          </div>
          <p className="text-[0.9375rem] text-muted-foreground">
            Need something for your interview, such as extra time?{" "}
            <Link href="/candidate-dashboard/support?action=reasonable-adjustment" className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Ask for an adjustment
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
