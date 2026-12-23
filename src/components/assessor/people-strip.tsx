"use client";

import { Button } from "@/components/ui/button";
import { hostCall, isBeingCorrected, takeOverTyping, type InterviewRecord } from "@/lib/assessor/interview-record";
import { assessorName, type Stage2Interview } from "@/lib/assessor/stage2-fixtures";
import { cn } from "@/lib/utils";

/** Everyone conducting, who is hosting, and who is typing. */
export function PeopleStrip({
  interview,
  record,
  viewerId,
  change,
}: {
  interview: Stage2Interview;
  record: InterviewRecord;
  viewerId: string;
  change: (apply: (current: InterviewRecord) => InterviewRecord) => void;
}) {
  const open = record.submission === null;
  const typing = record.typistId === viewerId;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-4 py-2.5">
      <ul aria-label="Assessors conducting this interview" className="flex min-w-0 flex-1 flex-wrap gap-2">
        {interview.assessorIds.map((id) => {
          const roles = open ? [id === record.hostId && "hosting", id === record.typistId && "typing"].filter(Boolean) : [];
          return (
            <li key={id} className={cn("rounded-md border px-2.5 py-1 text-xs", roles.length ? "border-primary/40 bg-primary/5" : "border-border")}>
              <span className="font-semibold">{assessorName(id)}{id === viewerId ? " (you)" : ""}</span>
              {roles.length ? <span className="text-muted-foreground"> · {roles.join(" and ")}</span> : null}
            </li>
          );
        })}
      </ul>
      {open ? (
        <div className="flex gap-2">
          {record.hostId === viewerId || isBeingCorrected(record) ? null : (
            <Button type="button" size="sm" variant="outline" onClick={() => change((current) => hostCall(interview, current, viewerId))}>Host this interview</Button>
          )}
          {typing ? null : (
            <Button type="button" size="sm" onClick={() => change((current) => takeOverTyping(interview, current, viewerId))}>
              {record.typistId ? "Take over typing" : "Start typing"}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
