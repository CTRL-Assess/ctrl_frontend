"use client";

import { useEffect, useId, useState } from "react";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { isPhoneNumber, NOT_A_PHONE_NUMBER } from "@/lib/interviews/candidate";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { byDay, formatInterviewDate, formatInterviewDay, formatInterviewTime, formatTimeRange } from "@/lib/interviews/times";
import type { CandidateInterview } from "@/types/interview.types";
import { PhoneField } from "./phone-field";
import { useInterviewStep } from "./use-interview-step";

type FreeTime = { startsAt: string; endsAt: string };

/** Days shown before they ask for more. */
const FIRST_DAYS = 8;

function Choice({ name, checked, onChoose, disabled, children }: { name: string; checked: boolean; onChoose: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <label className="flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-md border border-border bg-card px-2 py-1.5 text-center text-sm font-medium transition-colors hover:border-primary/60 has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background">
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChoose} className="sr-only" />
      {children}
    </label>
  );
}

/** Every time they could have, by day, then the one they want. */
export function ChooseTime({ interview, onBooked }: { interview: CandidateInterview; onBooked: () => void }) {
  const { id, method, phone: savedPhone } = interview;
  const [times, setTimes] = useState<FreeTime[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [allDays, setAllDays] = useState(false);
  const [phone, setPhone] = useState(savedPhone ?? "");
  const { busy: booking, error, setError, send } = useInterviewStep(id);
  // Not while newer times are on their way, because these may have gone.
  const busy = booking || loading;
  const field = useId();

  useEffect(() => {
    let current = true;
    setProblem(null);
    setLoading(true);
    interviewRequest<FreeTime[]>(`/candidate/interviews/${id}/times`)
      .then((loaded) => current && setTimes(loaded))
      .catch((failure) => current && setProblem(messageFrom(failure)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [id, attempt]);

  if (problem) {
    return (
      <PortalAlert>
        <p>{problem}</p>
        <Button variant="outline" className="mt-3 min-h-11" onClick={() => setAttempt(attempt + 1)}>
          Try again
        </Button>
      </PortalAlert>
    );
  }
  if (!times) return <p role="status" className="text-sm text-muted-foreground">Loading times…</p>;

  const days = byDay(times);
  const open = days.find((one) => one.day === day) ?? days[0];
  const chosen = open?.times.find((time) => time.startsAt === startsAt);
  // The day they're on stays in the list, whatever is hidden.
  const shown = allDays ? days : days.slice(0, Math.max(FIRST_DAYS, days.indexOf(open!) + 1));

  const book = async () => {
    if (method === "phone" && !isPhoneNumber(phone)) return setError(NOT_A_PHONE_NUMBER);
    const booked = await send("booking", { method: "PUT", body: { startsAt, ...(method === "phone" ? { phone: phone.trim() } : {}) } });
    if (booked) return onBooked();
    // Someone else may have had it, so show what's left.
    setAttempt(attempt + 1);
  };

  return (
    <form
      className="space-y-5 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        void book();
      }}
    >
      {!open ? (
        <p>There are no times to choose from at the moment. Check again later, or tell the hiring team when you&apos;re free.</p>
      ) : (
        <>
          <fieldset>
            <legend className="text-base font-semibold">Choose a day</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {shown.map((one) => (
                <Choice
                  key={one.day}
                  name={`${field}-day`}
                  checked={one === open}
                  disabled={busy}
                  onChoose={() => {
                    setDay(one.day);
                    setStartsAt(null);
                  }}
                >
                  <span>{formatInterviewDate(one.times[0]!.startsAt)}</span>
                  <span className="text-xs font-normal opacity-80">{one.times.length === 1 ? "1 time" : `${one.times.length} times`}</span>
                </Choice>
              ))}
            </div>
            {shown.length < days.length ? (
              <Button type="button" variant="ghost" className="mt-2 min-h-11 text-primary" onClick={() => setAllDays(true)}>
                Show {days.length - shown.length} more {days.length - shown.length === 1 ? "day" : "days"}
              </Button>
            ) : null}
          </fieldset>
          <fieldset>
            <legend className="text-base font-semibold">Choose a time on {open.day}</legend>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {open.times.map((time) => (
                <Choice key={time.startsAt} name={`${field}-time`} checked={time === chosen} disabled={busy} onChoose={() => setStartsAt(time.startsAt)}>
                  <span className="tabular-nums">{formatInterviewTime(time.startsAt)}</span>
                </Choice>
              ))}
            </div>
          </fieldset>
          {error ? <PortalAlert>{error}</PortalAlert> : null}
          {chosen ? (
            <div className="space-y-4 rounded-md border border-border bg-muted/30 p-4">
              <p className="text-base font-semibold">
                {formatInterviewDay(chosen.startsAt)}, {formatTimeRange(chosen.startsAt, chosen.endsAt)}
              </p>
              {method === "phone" ? <PhoneField id={`${field}-phone`} value={phone} disabled={busy} onChange={setPhone} /> : null}
              <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={busy}>
                {booking ? "Booking…" : "Book this time"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </form>
  );
}
