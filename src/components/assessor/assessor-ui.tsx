"use client";

import { Button } from "@/components/ui/button";
import { portalToneBadge } from "@/components/dashboard/portal/portal-design-tokens";
import { isBeingCorrected, outcomeOf, type InterviewRecord } from "@/lib/assessor/interview-record";
import type { Stage2Interview } from "@/lib/assessor/stage2-fixtures";
import { cn } from "@/lib/utils";
import { resetPrototype } from "./use-interview-record";

export function InterviewStatusBadge({ interview, record }: { interview: Stage2Interview; record: InterviewRecord }) {
  const { status } = outcomeOf(interview, record);
  const [label, tone] =
    status === "agreed" ? ["Completed", "complete"]
    : status === "waiting" ? ["Waiting for everyone to confirm", "pending"]
    : status === "not_agreed" ? ["Not agreed", "pending"]
    : isBeingCorrected(record) ? ["Being corrected", "pending"]
    : interview.status === "live" ? ["Live now", "active"]
    : ["Scheduled", "scheduled"];
  return <span className={cn(portalToneBadge(tone), "whitespace-nowrap")}>{label}</span>;
}

export function CandidateAvatar({ candidate }: { candidate: Stage2Interview["candidate"] }) {
  return (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-xs font-semibold text-primary">
      {candidate.initials}
    </span>
  );
}

export function PrototypeNotice() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/45 bg-warning/10 px-4 py-2.5 text-xs leading-5 text-foreground">
      <p>
        <strong>Prototype.</strong> Fictional candidates and made-up questions, indicators and scores. Kept in this browser only.
      </p>
      <Button type="button" size="sm" variant="outline" onClick={resetPrototype}>Start again</Button>
    </div>
  );
}
