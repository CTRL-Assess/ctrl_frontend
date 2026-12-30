"use client";

import { useRef, useState } from "react";
import { BriefCard, BriefPill } from "@/components/dashboard/brief/brief-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { hasStarted, isOver } from "@/lib/interviews/candidate";
import { INTERVIEW_METHODS } from "@/lib/interviews/methods";
import { formatInterviewDay, formatTimeRange } from "@/lib/interviews/times";
import type { CandidateInterview } from "@/types/interview.types";
import { AskForAnotherTime } from "./ask-for-another-time";
import { ChooseTime } from "./choose-time";
import { HowToJoin } from "./how-to-join";

const HELD: Record<CandidateInterview["method"], string> = {
  teams: `on ${INTERVIEW_METHODS.teams.label}`,
  face_to_face: "face to face",
  phone: "by phone",
};

/** Only choosing a time needs them now, so only that stands out. */
function stateOf(interview: CandidateInterview) {
  if (interview.status === "missed") return { label: "Missed", tone: "quiet" } as const;
  if (isOver(interview)) return { label: "Finished", tone: "quiet" } as const;
  if (interview.changeRequested) return { label: "Another time asked for", tone: "quiet" } as const;
  return interview.status === "booked"
    ? ({ label: "Booked", tone: "quiet" } as const)
    : ({ label: "Choose a time", tone: "now" } as const);
}

/** One interview: what they need to do next, or where and when to be. */
export function CandidateInterviewCard({ interview }: { interview: CandidateInterview }) {
  const { status, method, startsAt, endsAt, minutes, role, organizationName, changeRequested } = interview;
  const heading = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { label, tone } = stateOf(interview);
  /** What they used has gone, so take them back to the top. */
  const say = (what: string | null) => {
    setNotice(what);
    heading.current?.focus();
  };

  return (
    <BriefCard className="space-y-5 py-6 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 ref={heading} tabIndex={-1} className="break-words text-[1.25rem] font-semibold leading-snug outline-none">
            {role}
          </h2>
          <p className="break-words text-muted-foreground">{organizationName}</p>
        </div>
        <BriefPill tone={tone}>{label}</BriefPill>
      </div>
      {notice ? <PortalAlert tone="info">{notice}</PortalAlert> : null}

      {startsAt && endsAt ? (
        <p>
          <span className="block text-[1.0625rem] font-semibold">{formatInterviewDay(startsAt)}</span>
          <span className="text-muted-foreground">{formatTimeRange(startsAt, endsAt)}, UK time</span>
        </p>
      ) : null}

      {status === "missed" ? (
        <p className="text-[0.9375rem]">You were marked as not there. The hiring team will be in touch about what happens next.</p>
      ) : isOver(interview) ? (
        <p className="text-[0.9375rem]">This interview is done. The hiring team will be in touch.</p>
      ) : status === "to_book" ? (
        <>
          {changeRequested ? (
            <PortalAlert tone="info">
              The hiring manager knows that you need another time. We&apos;ll email you when you can choose again. You can still
              book one of these.
            </PortalAlert>
          ) : (
            <p className="text-[0.9375rem]">
              {organizationName} would like to interview you {HELD[method]}. It takes about {minutes} minutes, and all times are UK
              time.
            </p>
          )}
          <ChooseTime interview={interview} onBooked={() => say("Your interview is booked. We've emailed you the details.")} />
          {changeRequested ? null : <AskForAnotherTime interview={interview} onSent={() => say(null)} />}
        </>
      ) : (
        <>
          {changeRequested ? (
            <PortalAlert tone="info">
              The hiring manager knows that you can&apos;t make this time. It stays booked until they let you choose another. We&apos;ll
              email you when they do.
            </PortalAlert>
          ) : null}
          <HowToJoin interview={interview} />
          {changeRequested || hasStarted(interview) ? null : <AskForAnotherTime interview={interview} onSent={() => say(null)} />}
        </>
      )}
    </BriefCard>
  );
}
