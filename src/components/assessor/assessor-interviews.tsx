"use client";

import Link from "next/link";
import { useEffect, useId, type ReactNode } from "react";
import { BriefCard, BriefCardTitle, BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { headerQuietClass, PageHeader } from "@/components/dashboard/brief/page-header";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { useAssessorPortal } from "@/context/assessor-portal-provider";
import { assessorPaths } from "@/lib/assessor-nav";
import { formatInterviewDate, formatInterviewTime } from "@/lib/interviews/times";
import type { AssessorCampaign } from "@/types/assessor.types";
import type { AssessorInterview } from "@/types/interview.types";
import { AssessorInterviewRow } from "./assessor-interview-row";

const runs = ({ startDate, endDate }: AssessorCampaign) =>
  endDate ? `${formatDate(startDate)} to ${formatDate(endDate)}` : `From ${formatDate(startDate)}`;

function Part({ title, about, children }: { title: string; about?: string; children: ReactNode }) {
  const id = useId();
  return (
    <BriefCard aria-labelledby={id}>
      <BriefCardTitle id={id}>{title}</BriefCardTitle>
      {about ? <p className="mt-0.5 max-w-[46rem] text-pretty text-[0.9375rem] text-muted-foreground">{about}</p> : null}
      <ul className="mt-2 divide-y divide-border" aria-label={title}>{children}</ul>
    </BriefCard>
  );
}

function Interviews({ title, about, interviews }: { title: string; about?: string; interviews: readonly AssessorInterview[] }) {
  if (interviews.length === 0) return null;
  return (
    <Part title={title} about={about}>
      {interviews.map((interview) => <AssessorInterviewRow key={interview.id} interview={interview} />)}
    </Part>
  );
}

/** What they most need to know, in a sentence or two. */
function summary({ asked, booked, toConfirm }: ReturnType<typeof useAssessorPortal>["sorted"]) {
  const waiting = asked.length + toConfirm.length;
  // The list comes in the order they start.
  const next = booked.find(({ myStatus, startsAt }) => myStatus === "conducting" && new Date(startsAt) > new Date());
  return [
    waiting ? `${waiting} ${waiting === 1 ? "needs" : "need"} your answer.` : null,
    next ? `Your next is ${formatInterviewDate(next.startsAt)} at ${formatInterviewTime(next.startsAt)}.` : null,
    "All times are UK time.",
  ].filter(Boolean).join(" ");
}

/** The side bar links to one interview in the list, which may not have loaded yet. */
function useGoToInterview(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const go = () => {
      const row = window.location.hash.startsWith("#interview-") ? document.getElementById(decodeURIComponent(window.location.hash.slice(1))) : null;
      row?.scrollIntoView({ block: "center" });
      row?.focus({ preventScroll: true });
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [ready]);
}

/** The assessor's first page: what needs an answer, what's booked, and their campaigns. */
export function AssessorInterviews() {
  const { loaded, campaigns, sorted, error, load } = useAssessorPortal();
  const { asked, booked, others, finished, toConfirm } = sorted;
  useGoToInterview(loaded);

  return (
    <>
      <PageHeader title="Interviews" lead={loaded ? summary(sorted) : "All times are UK time."} />
      {!loaded ? (
        error ? (
          <PortalAlert tone="error">
            <div role="alert">
              <p>{error}</p>
              <Button type="button" variant="outline" className="mt-3 h-10" onClick={() => void load()}>Try again</Button>
            </div>
          </PortalAlert>
        ) : <BriefLoading label="Loading your interviews…" rows={4} />
      ) : (
        <div className="space-y-7">
          <Interviews title="Do you agree with these results?" about="Another assessor sent the result. Open it to confirm it or say why you don't agree." interviews={toConfirm} />
          <Interviews
            title="Are you conducting these?"
            about="You were free when the candidate booked. Each interview needs two of you. Once two say yes, everyone else gets the time back."
            interviews={asked}
          />
          <Interviews title="Your interviews" interviews={booked} />
          {campaigns.length === 0 ? (
            <BriefEmpty title="You're not on any campaigns">Campaigns show here when a hiring manager adds you, until they end.</BriefEmpty>
          ) : (
            <>
              {asked.length + booked.length + toConfirm.length === 0 ? <BriefEmpty title="No interviews booked">Candidates can only book times you&apos;ve said you&apos;re free.</BriefEmpty> : null}
              <Part title="Your campaigns">
                {campaigns.map((campaign) => (
                  <li key={campaign.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                    <div className="min-w-0 flex-1 basis-64">
                      <h3 className="break-words font-semibold">{campaign.title}</h3>
                      <p className="break-words text-[0.9375rem] text-muted-foreground">{[campaign.jobRole, campaign.location, runs(campaign)].filter(Boolean).join(" · ")}</p>
                    </div>
                    <Link href={assessorPaths.campaign(campaign.id)} className={headerQuietClass} aria-label={`Set when you're free for ${campaign.title}`}>When you&apos;re free</Link>
                  </li>
                ))}
              </Part>
            </>
          )}
          <Interviews title="Others you could conduct" about="You said no, or enough people had already said yes." interviews={others} />
          <Interviews title="Finished" interviews={finished} />
        </div>
      )}
    </>
  );
}
