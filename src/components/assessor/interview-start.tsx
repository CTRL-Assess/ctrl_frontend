"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { ASSESSORS_NEEDED, conductors, REASON_LIMIT, startsFrom } from "@/lib/interviews/form";
import type { InterviewRoom } from "@/lib/interviews/room";
import { formatInterviewDate, formatInterviewTime } from "@/lib/interviews/times";
import { cn } from "@/lib/utils";
import type { InterviewRoomRecord } from "@/types/interview.types";
import { useNow } from "./use-now";

const touch = "h-11 sm:h-9";
const names = new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" });

/** One assessor can't go ahead until the hiring manager allows it. */
function Alone({ record, room, busy, absent }: { record: InterviewRoomRecord; room: InterviewRoom; busy: boolean; absent: string[] }) {
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const { askedAt, allowed } = record.alone;
  const start = (aloneReason: string | null) => void room.act("/start", { body: { absent, aloneReason } });

  if (allowed) {
    return (
      <div className="space-y-3">
        <p>{allowed.by} has allowed this to go ahead with one assessor.</p>
        <Button type="button" className={touch} disabled={busy} onClick={() => start(null)}>Start with one assessor</Button>
      </div>
    );
  }
  if (record.people.find(({ id }) => id === record.me)?.isManager) {
    return (
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          start(reason.trim());
        }}
      >
        <p>Two assessors are needed. You run this campaign, so you can go ahead alone if you say why.</p>
        <div className="ctrl-field">
          <label htmlFor={reasonId}>Why are you going ahead alone?</label>
          <Textarea id={reasonId} placeholder=" " rows={2} maxLength={REASON_LIMIT} value={reason} onChange={(event) => setReason(event.target.value)} className="bg-background" />
        </div>
        <Button type="submit" className={touch} disabled={busy || !reason.trim()}>Start with one assessor</Button>
      </form>
    );
  }
  return askedAt ? (
    <p role="status">You&apos;ve asked the hiring manager if you can go ahead alone. This page updates as soon as they allow it.</p>
  ) : (
    <div className="space-y-3">
      <p>Two assessors are needed. The hiring manager can allow you to go ahead alone.</p>
      <Button type="button" className={touch} disabled={busy} onClick={() => void room.act("/alone")}>Ask the hiring manager</Button>
    </div>
  );
}

/** It didn't happen, and not because of the candidate. */
function NotHeld({ name, room, busy }: { name: string; room: InterviewRoom; busy: boolean }) {
  const [sure, setSure] = useState(false);
  if (!sure) return <Button type="button" variant="outline" className={touch} onClick={() => setSure(true)}>It couldn&apos;t go ahead</Button>;
  return (
    <div className="space-y-3">
      <p>Call this off? {name} gets an apology and can choose another time. It doesn&apos;t count as them not turning up.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="destructive" className={touch} disabled={busy} onClick={() => void room.act("/not-held")}>Yes, it couldn&apos;t go ahead</Button>
        <Button type="button" variant="ghost" className={touch} disabled={busy} onClick={() => setSure(false)}>Go back</Button>
      </div>
    </div>
  );
}

/** Asks who's here before anyone can type. The questions can be read already. */
export function InterviewStart({ record, room, busy }: { record: InterviewRoomRecord; room: InterviewRoom; busy: boolean }) {
  const now = useNow();
  // Nobody is assumed here or not here, so a quick click can't send the wrong thing.
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const people = conductors(record);
  const opens = startsFrom(record);
  const box = "space-y-4 rounded-xl border border-border bg-[hsl(var(--brief-side))] px-4 py-5 text-[0.9375rem] sm:px-5";

  if (!opens || now < opens.getTime()) {
    return (
      <div role="status" className={box}>
        <p>
          You can read the questions now.
          {opens ? ` You can start from ${formatInterviewTime(opens.toISOString())} on ${formatInterviewDate(opens.toISOString())}.` : ""}
          {people.length < ASSESSORS_NEEDED ? " Two assessors are needed, and only you have said you're conducting it." : ""}
        </p>
      </div>
    );
  }
  const others = people.filter(({ id }) => id !== record.me);
  const answered = others.every(({ id }) => id in answers);
  const missing = others.filter(({ id }) => answers[id] === false);
  const absent = missing.map(({ id }) => id);
  const alone = people.length - absent.length < ASSESSORS_NEEDED;
  return (
    <section aria-label="Before you start" className={box}>
      <fieldset className="space-y-1">
        <legend className="text-[1.0625rem] font-semibold">Is everyone here?</legend>
        {others.length > 0 ? <p className="text-muted-foreground">Say whether each person is in the interview with you.</p> : <p>Nobody else is conducting this.</p>}
        <p className="flex min-h-11 items-center sm:min-h-9">{people.find(({ id }) => id === record.me)?.name} (you)</p>
        {others.map(({ id, name }) => (
          <div key={id} className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 sm:min-h-9">
            <span id={`here-${id}`} className="min-w-0 flex-1">{name}</span>
            <RadioGroup
              aria-labelledby={`here-${id}`}
              value={id in answers ? (answers[id] ? "here" : "away") : ""}
              disabled={busy}
              onValueChange={(value) => setAnswers((current) => ({ ...current, [id]: value === "here" }))}
              className="flex gap-2"
            >
              {([["here", "Here", "is here"], ["away", "Not here", "is not here"]] as const).map(([value, label, spoken]) => (
                <label key={value} className={cn("flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border bg-background px-3 hover:bg-muted", (answers[id] === (value === "here")) && id in answers ? "border-primary bg-primary/10 font-medium" : "border-input")}>
                  <RadioGroupItem value={value} aria-label={`${name} ${spoken}`} />
                  {label}
                </label>
              ))}
            </RadioGroup>
          </div>
        ))}
      </fieldset>
      {!answered ? null : alone ? (
        <Alone record={record} room={room} busy={busy} absent={absent} />
      ) : (
        <div className="space-y-3">
          {missing.length > 0 ? <p>{names.format(missing.map(({ name }) => name))} {missing.length > 1 ? "are" : "is"} marked as not here. They can still join later.</p> : null}
          <Button type="button" className={touch} disabled={busy} onClick={() => void room.act("/start", { body: { absent, aloneReason: null } })}>Start the interview</Button>
        </div>
      )}
      {record.startsAt && now >= new Date(record.startsAt).getTime() ? (
        <div className="border-t border-border pt-4"><NotHeld name={record.candidateName} room={room} busy={busy} /></div>
      ) : null}
    </section>
  );
}
