"use client";

import { portalToneBadge } from "@/components/dashboard/portal/portal-design-tokens";
import type { Stage2Interview, Stage2InterviewStatus } from "@/lib/assessor/stage2-fixtures";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<Stage2InterviewStatus, string> = {
  scheduled: "Scheduled",
  live: "Live now",
  completed: "Completed",
};

export function InterviewStatusBadge({ status }: { status: Stage2InterviewStatus }) {
  const tone = status === "live" ? "active" : status === "completed" ? "complete" : "scheduled";
  return <span className={cn(portalToneBadge(tone), "whitespace-nowrap")}>{STATUS_LABEL[status]}</span>;
}

export function CandidateAvatar({ candidate }: { candidate: Stage2Interview["candidate"] }) {
  return candidate.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={candidate.photo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-xs font-semibold text-primary">
      {candidate.initials}
    </span>
  );
}

export function PrototypeNotice() {
  return (
    <p className="rounded-md border border-warning/45 bg-warning/10 px-4 py-2.5 text-xs leading-5 text-foreground">
      <strong>Prototype.</strong> Fictional candidates and placeholder questions and indicators, to be replaced by CTRL&apos;s specification. Nothing is saved to a server.
    </p>
  );
}
