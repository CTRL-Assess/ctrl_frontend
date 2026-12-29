"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { portalToneBadge } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { assessorPaths } from "@/lib/assessor-nav";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { ASSESSORS_NEEDED } from "@/lib/interviews/form";
import { INTERVIEW_METHODS } from "@/lib/interviews/methods";
import { formatInterviewDate, formatTimeRange, ukDate } from "@/lib/interviews/times";
import { cn } from "@/lib/utils";
import type { AssessorInterview } from "@/types/interview.types";
import { InterviewPlanDetails } from "./interview-plan-details";

const names = new Intl.ListFormat("en-GB");

/** Only for interviews that have finished, or are waiting on this person. */
function finishedBadge({ status, waitingForMe }: AssessorInterview) {
  if (waitingForMe) return ["Needs your view", "pending"] as const;
  if (status === "no_show") return ["Didn't attend", "closed"] as const;
  if (status === "submitted") return ["Result submitted", "complete"] as const;
  if (status === "correcting") return ["Being corrected", "pending"] as const;
  return ["Result not submitted", "pending"] as const;
}

/** One interview, with whatever the assessor can do about it now. */
export function AssessorInterviewRow({
  interview,
  onChange,
}: {
  interview: AssessorInterview;
  /** Loads the list again. */
  onChange: () => Promise<void>;
}) {
  const { id, candidateName, role, campaignTitle, method, myStatus, startsAt, endsAt } = interview;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const detailsId = useId();
  const { label, icon: MethodIcon } = INTERVIEW_METHODS[method];
  const conducting = myStatus === "conducting";
  const ahead = interview.status === "booked" && new Date(endsAt) > new Date();
  // It started without them. Once there are two, any more are up to the hiring manager.
  const absent = myStatus === "absent";
  const full = !conducting && !absent && interview.conducting.length >= ASSESSORS_NEEDED;
  const badge = ahead ? null : finishedBadge(interview);
  // On the day, only the hiring manager can take someone off.
  const canLeave = ahead && conducting && ukDate(new Date(startsAt)) > ukDate(new Date());

  const answer = async (yes: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await interviewRequest(`/assessor/interviews/${id}/conducting`, {
        method: "PUT",
        body: { conducting: yes },
      });
      await onChange();
    } catch (problem) {
      setError(messageFrom(problem));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <li className="space-y-3 p-4 sm:p-5" aria-label={`${candidateName}, ${formatInterviewDate(startsAt)}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
        <div className="shrink-0 text-sm tabular-nums sm:w-32">
          <p className="font-semibold text-foreground">{formatInterviewDate(startsAt)}</p>
          <p className="text-muted-foreground">{formatTimeRange(startsAt, endsAt)}</p>
        </div>
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          <h3 className="flex flex-wrap items-center gap-2 break-words text-base font-semibold text-foreground">
            {candidateName}
            {badge ? <span className={cn(portalToneBadge(badge[1]), "whitespace-nowrap")}>{badge[0]}</span> : null}
          </h3>
          <p className="break-words text-muted-foreground">
            {role} · {campaignTitle}
          </p>
          <p className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
            <MethodIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {label}
            <span aria-hidden="true">·</span>
            {interview.conducting.length > 0
              ? `Conducting: ${names.format(interview.conducting)}`
              : "Nobody is conducting yet"}
          </p>
          {ahead && absent ? <p>It started without you. You can still join.</p> : null}
          {ahead && full ? <p className="text-muted-foreground">It has enough assessors. You can take it if one of them drops out.</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {ahead && !conducting && !full ? (
            <Button type="button" className="h-11 sm:h-9" disabled={busy} onClick={() => void answer(true)}>
              {absent ? "I'm here now" : "Conducting"}
            </Button>
          ) : null}
          {ahead && myStatus === "asked" ? (
            <Button type="button" variant="outline" className="h-11 sm:h-9" disabled={busy} onClick={() => void answer(false)}>
              Not conducting
            </Button>
          ) : null}
          {conducting ? (
            <Button asChild variant={ahead || interview.waitingForMe ? "default" : "outline"} className="h-11 sm:h-9">
              <Link href={assessorPaths.interview(id)} aria-label={`Open the interview with ${candidateName}`}>Open</Link>
            </Button>
          ) : null}
          {ahead && conducting ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 sm:h-9"
              aria-expanded={open}
              aria-controls={detailsId}
              onClick={() => setOpen((value) => !value)}
            >
              Details
              <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div id={detailsId} hidden={!open || !conducting}>
        {open && conducting ? (
          <div className="space-y-4 rounded-md border border-border bg-muted/25 p-4">
            <InterviewPlanDetails interviewId={id} />
            {canLeave ? (
              confirming ? (
                <div className="space-y-2 border-t border-border pt-4 text-sm">
                  <p>
                    Leave this interview? It stays booked.
                    {interview.conducting.length === 1 ? " Nobody else is conducting it yet." : ""}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="destructive" className="h-11 sm:h-9" disabled={busy} onClick={() => void answer(false)}>
                      Leave
                    </Button>
                    <Button type="button" variant="outline" className="h-11 sm:h-9" disabled={busy} onClick={() => setConfirming(false)}>
                      Stay
                    </Button>
                  </div>
                </div>
              ) : (
                <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => setConfirming(true)}>
                  I can&apos;t make it
                </Button>
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                If you can&apos;t make it today, ask the hiring manager to take you off.
              </p>
            )}
          </div>
        ) : null}
      </div>
    </li>
  );
}
