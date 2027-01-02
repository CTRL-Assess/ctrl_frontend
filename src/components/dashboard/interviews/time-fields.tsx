"use client";

import { useId } from "react";
import { portalInputClass } from "@/components/dashboard/portal/portal-design-tokens";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatInterviewDate, formatInterviewTime, ukDate, ukDateTime } from "@/lib/interviews/times";
import { cn } from "@/lib/utils";

/** A stretch of time on a day in the UK, and how many weeks it repeats for. */
export type TimeDraft = { date: string; from: string; to: string; weeks: number };

const WEEKS = [1, 2, 4, 6, 8, 12, 26];
const weeksLabel = (weeks: number) => (weeks === 1 ? "Just this day" : `Every week for ${weeks} weeks`);

export const isWholeTime = ({ date, from, to }: TimeDraft) => Boolean(date && from && to && from < to);

/** Candidates can book a hiring manager's time until this long before it. The server has the same rule. */
export const MANAGER_NOTICE_HOURS = 24;
const STEP_MINUTES = 5;
/** Rounded up to a time the fields can hold, so the one we suggest can be picked. */
const noticeFrom = (hours: number) => {
  const step = STEP_MINUTES * 60_000;
  return new Date(Math.ceil((Date.now() + hours * 3_600_000) / step) * step);
};
/** It starts sooner than that much notice allows. */
export const isTooSoon = ({ date, from }: TimeDraft, noticeHours: number) =>
  Boolean(date && from) && `${date}T${from}` < ukDateTime(noticeFrom(noticeHours));

export function TimeFields({ time, onChange, noticeHours }: { time: TimeDraft; onChange: (time: TimeDraft) => void; noticeHours?: number }) {
  const id = useId();
  const field = cn(portalInputClass, "h-11 text-foreground");
  const earliest = noticeHours ? noticeFrom(noticeHours) : new Date();
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="ctrl-field space-y-1.5">
          <Label htmlFor={`${id}-date`}>Date</Label>
          <Input id={`${id}-date`} type="date" required min={ukDate(earliest)} className={field} value={time.date} onChange={(event) => onChange({ ...time, date: event.target.value })} />
        </div>
        <div className="ctrl-field space-y-1.5">
          <Label htmlFor={`${id}-from`}>From</Label>
          <Input id={`${id}-from`} type="time" required step={STEP_MINUTES * 60} className={field} value={time.from} onChange={(event) => onChange({ ...time, from: event.target.value })} />
        </div>
        <div className="ctrl-field space-y-1.5">
          <Label htmlFor={`${id}-to`}>To</Label>
          <Input id={`${id}-to`} type="time" required step={STEP_MINUTES * 60} className={field} value={time.to} onChange={(event) => onChange({ ...time, to: event.target.value })} />
        </div>
        <div className="ctrl-field space-y-1.5">
          <Label htmlFor={`${id}-weeks`}>Repeat</Label>
          <Select value={String(time.weeks)} onValueChange={(weeks) => onChange({ ...time, weeks: Number(weeks) })}>
            <SelectTrigger id={`${id}-weeks`} className={field}><SelectValue /></SelectTrigger>
            <SelectContent>
              {WEEKS.map((weeks) => <SelectItem key={weeks} value={String(weeks)}>{weeksLabel(weeks)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      {time.from && time.to && time.from >= time.to ? (
        <p className="text-sm text-destructive">The end has to be after the start.</p>
      ) : null}
      {noticeHours && isTooSoon(time, noticeHours) ? (
        <p className="text-sm text-destructive">
          Candidates need {noticeHours} hours&apos; notice. Start at {formatInterviewTime(earliest.toISOString())} on {formatInterviewDate(earliest.toISOString())} or later.
        </p>
      ) : null}
    </div>
  );
}
