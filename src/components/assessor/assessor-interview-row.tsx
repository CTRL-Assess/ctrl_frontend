"use client";

import Link from "next/link";
import { useState } from "react";
import { BriefPill } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { useAssessorPortal } from "@/context/assessor-portal-provider";
import { assessorPaths } from "@/lib/assessor-nav";
import { isAhead } from "@/lib/interviews/assessor-list";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { ASSESSORS_NEEDED } from "@/lib/interviews/form";
import { INTERVIEW_METHODS } from "@/lib/interviews/methods";
import { formatInterviewDate, formatTimeRange, ukDate } from "@/lib/interviews/times";
import type { AssessorInterview } from "@/types/interview.types";
import { AssessorInterviewDetails } from "./assessor-interview-details";

const names = new Intl.ListFormat("en-GB");

/** Only for interviews that have finished, or are waiting on this person. */
function finishedPill({ status, waitingForMe }: AssessorInterview) {
  if (waitingForMe) return ["Needs your view", "now"] as const;
  if (status === "no_show") return ["Didn't attend", "quiet"] as const;
  if (status === "submitted") return ["Result submitted", "live"] as const;
  if (status === "correcting") return ["Being corrected", "quiet"] as const;
  return ["Result not submitted", "quiet"] as const;
}

/** One interview, with whatever the assessor can do about it now. */
export function AssessorInterviewRow({ interview }: { interview: AssessorInterview }) {
  const { load } = useAssessorPortal();
  const { id, candidateName, role, campaignTitle, method, myStatus, startsAt, endsAt } = interview;
  const [details, setDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { label, icon: MethodIcon } = INTERVIEW_METHODS[method];
  const conducting = myStatus === "conducting";
  const ahead = isAhead(interview);
  // It started without them. Once there are two, any more are up to the hiring manager.
  const absent = myStatus === "absent";
  const full = !conducting && !absent && interview.conducting.length >= ASSESSORS_NEEDED;
  const today = ukDate(new Date(startsAt)) === ukDate(new Date());
  const pill = !ahead ? finishedPill(interview) : today && conducting ? (["Today", "now"] as const) : null;

  const answer = async (yes: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await interviewRequest(`/assessor/interviews/${id}/conducting`, { method: "PUT", body: { conducting: yes } });
      setDetails(false);
      if (!(await load())) setError("Saved, but we couldn't update this list. Refresh it to see the change.");
    } catch (problem) {
      setDetails(false);
      setError(messageFrom(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li id={`interview-${id}`} tabIndex={-1} className="scroll-mt-20 py-4 focus:rounded-sm focus:bg-muted focus:outline focus:outline-8 focus:outline-muted" aria-label={`${candidateName}, ${formatInterviewDate(startsAt)}`}>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="w-full shrink-0 text-[0.9375rem] tabular-nums sm:w-28">
          <p className="inline font-semibold sm:block">{formatInterviewDate(startsAt)}</p>
          <p className="inline text-muted-foreground max-sm:ml-2 sm:block">{formatTimeRange(startsAt, endsAt)}</p>
        </div>
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 break-words font-semibold">
            {candidateName}
            {pill ? <BriefPill tone={pill[1]}>{pill[0]}</BriefPill> : null}
          </h3>
          <p className="break-words text-[0.9375rem] text-muted-foreground">{role} · {campaignTitle}</p>
          <p className="flex items-start gap-1.5 text-[0.9375rem] text-muted-foreground">
            <MethodIcon className="mt-[calc((1lh-1rem)/2)] h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 text-pretty break-words">{label} · {interview.conducting.length > 0 ? `Conducting: ${names.format(interview.conducting)}` : "Nobody is conducting yet"}</span>
          </p>
          {ahead && absent ? <p className="text-[0.9375rem]">It started without you. You can still join.</p> : null}
          {ahead && full ? <p className="text-[0.9375rem] text-muted-foreground">It has enough assessors. You can take it if one of them drops out.</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2.5">
          {ahead && conducting ? <button type="button" className={headerQuietClass} aria-haspopup="dialog" onClick={() => setDetails(true)}>Details</button> : null}
          {ahead && myStatus === "asked" ? <button type="button" className={headerQuietClass} disabled={busy} onClick={() => void answer(false)}>Not conducting</button> : null}
          {ahead && !conducting && !full ? <button type="button" className={myStatus === "asked" || absent ? headerMainClass : headerQuietClass} disabled={busy} onClick={() => void answer(true)}>{absent ? "I'm here now" : "Conducting"}</button> : null}
          {conducting ? (
            <Link href={assessorPaths.interview(id)} className={(ahead && today) || interview.waitingForMe ? headerMainClass : headerQuietClass} aria-label={`Open the interview with ${candidateName}`}>Open</Link>
          ) : null}
        </div>
      </div>
      {error ? <p role="alert" className="mt-2 text-[0.9375rem] text-destructive">{error}</p> : null}
      {details ? <AssessorInterviewDetails interview={interview} canLeave={ukDate(new Date(startsAt)) > ukDate(new Date())} busy={busy} onLeave={() => void answer(false)} onClose={() => setDetails(false)} /> : null}
    </li>
  );
}
