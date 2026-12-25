"use client";

import { Button } from "@/components/ui/button";
import { canType, conductors, isOpen, isWaitingToStart } from "@/lib/interviews/form";
import type { InterviewRoom } from "@/lib/interviews/room";
import { cn } from "@/lib/utils";
import type { InterviewRoomRecord } from "@/types/interview.types";

/** Everyone conducting, who is hosting, and who is typing. */
export function PeopleStrip({ record, room, busy }: { record: InterviewRoomRecord; room: InterviewRoom; busy: boolean }) {
  const open = isOpen(record);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-4 py-2.5">
      <ul aria-label="Assessors conducting this interview" className="flex min-w-0 basis-full flex-wrap gap-2 sm:flex-1 sm:basis-0">
        {conductors(record).map(({ id, name }) => {
          const roles = open ? [id === record.hostId && "hosting", id === record.typistId && "typing"].filter(Boolean) : [];
          return (
            <li key={id} className={cn("rounded-md border px-2.5 py-1 text-xs", roles.length ? "border-primary/40 bg-primary/5" : "border-border")}>
              <span className="font-semibold">{name}{id === record.me ? " (you)" : ""}</span>
              {roles.length ? <span className="text-muted-foreground"> · {roles.join(" and ")}</span> : null}
            </li>
          );
        })}
        {record.people.filter(({ status }) => status === "absent").map(({ id, name }) => (
          <li key={id} className="rounded-md border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground">{name} · not here</li>
        ))}
      </ul>
      {open ? (
        <div className="flex gap-2">
          {record.hostId === record.me || record.status === "correcting" ? null : (
            <Button type="button" size="sm" variant="outline" className="h-10 sm:h-9" disabled={busy} onClick={() => void room.act("/host")}>
              Host this interview
            </Button>
          )}
          {canType(record, record.me) || isWaitingToStart(record) ? null : (
            <Button type="button" size="sm" className="h-10 sm:h-9" disabled={busy} onClick={() => void room.act("/typist")}>
              {record.typistId ? "Take over typing" : "Start typing"}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
