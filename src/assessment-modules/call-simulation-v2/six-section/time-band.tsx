"use client";

import type { ReactNode } from "react";
import { Clock3 } from "lucide-react";
import { formatClock } from "../../shared/stage-timer";
import type { CallPhase, CallStatus, CallTiming } from "./model";

type Meter = {
  label: string;
  total: number;
  left: number;
  state: "waiting" | "running" | "finished";
  warning: boolean;
  waitingText: string;
};

function spoken(seconds: number) {
  const safe = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  const parts = [
    minutes ? `${minutes} minute${minutes === 1 ? "" : "s"}` : null,
    rest || !minutes ? `${rest} second${rest === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  return `${parts.join(" ")} left`;
}

function TimeMeter({ meter }: { meter: Meter }) {
  const { label, total, left, state, warning, waitingText } = meter;
  const running = state === "running";
  const percent = total > 0 ? Math.max(0, Math.min(100, (left / total) * 100)) : 0;
  const valueText =
    state === "waiting" ? waitingText : state === "finished" ? `${label} finished` : spoken(left);
  return (
    <div
      className={`min-w-0 rounded-lg border px-4 py-3 transition-colors motion-reduce:transition-none ${
        running
          ? warning
            ? "border-amber-600 bg-amber-50 dark:bg-amber-950/30"
            : "border-primary bg-card"
          : "border-border bg-card/60"
      }`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className={`text-xs font-semibold uppercase tracking-wide ${running ? "text-primary" : "text-muted-foreground"}`}>{label}</p>
        <p
          className={`font-mono text-2xl font-semibold tabular-nums sm:text-3xl ${
            running ? (warning ? "text-amber-700 dark:text-amber-400" : "text-foreground") : "text-muted-foreground"
          }`}
          aria-hidden="true"
        >
          {formatClock(Math.ceil(left))}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={`${label} remaining`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        aria-valuetext={valueText}
        className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-200 ease-linear motion-reduce:transition-none ${
            warning && running ? "bg-amber-600" : running ? "bg-primary" : "bg-muted-foreground/40"
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {state === "waiting" ? waitingText : state === "finished" ? "Finished" : warning ? "Ten seconds remaining" : "Counting down"}
      </p>
    </div>
  );
}

/** Seconds left on the call and on the review, from the recording's timeline. */
export function callClocks(timing: CallTiming, status: CallStatus, phase: CallPhase | null, seconds: number) {
  const callTotal = timing.callEndSeconds - timing.callStartSeconds;
  const reviewTotal = timing.deadlineSeconds - timing.reviewStartSeconds;
  const closed = status === "done" || status === "interrupted" || phase === "closed";
  const callState: Meter["state"] =
    closed || (phase !== null && phase !== "instructions" && phase !== "call") ? "finished" : phase === "call" ? "running" : "waiting";
  const reviewState: Meter["state"] = closed ? "finished" : phase === "review" ? "running" : "waiting";
  return {
    call: {
      total: callTotal,
      left: callState === "running" ? timing.callEndSeconds - seconds : callState === "finished" ? 0 : callTotal,
      state: callState,
    },
    review: {
      total: reviewTotal,
      left: reviewState === "running" ? timing.deadlineSeconds - seconds : reviewState === "finished" ? 0 : reviewTotal,
      state: reviewState,
    },
  };
}

/**
 * Full-width countdown for the part of the call that is running: call time
 * until the call ends, then review time. One clock at a time; when the call
 * ends the review clock slides in (a plain swap with Reduce motion). The
 * review clock turns amber for its last ten seconds. Times come from the
 * recording itself, so they stay in step with the audio.
 */
export function CallTimeBand({
  timing,
  status,
  phase,
  seconds,
  action,
}: {
  timing: CallTiming;
  status: CallStatus;
  phase: CallPhase | null;
  seconds: number;
  /** The way on (Next, or Return to welcome), beside the countdown once the log closes. */
  action?: ReactNode;
}) {
  const clocks = callClocks(timing, status, phase, seconds);
  const warning = phase === "review" && seconds >= timing.warningSeconds;
  const showReview = clocks.call.state === "finished";
  const meter: Meter = showReview
    ? { label: "Review time", ...clocks.review, warning, waitingText: "Starts in a moment" }
    : { label: "Call time", ...clocks.call, warning: false, waitingText: "Starts when the caller begins" };
  return (
    <div className="overflow-hidden border-t border-primary/20 bg-primary/5 px-5 py-4 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
        <div className="flex min-w-0 flex-1 items-stretch gap-3">
        <span className="hidden items-center text-primary sm:flex" aria-hidden="true">
          <Clock3 className="h-5 w-5" />
        </span>
        <div
          key={meter.label}
          className="min-w-0 flex-1 duration-500 ease-out animate-in fade-in slide-in-from-right-8 motion-reduce:animate-none [html[data-ctrl-motion=reduced]_&]:animate-none"
        >
          <TimeMeter meter={meter} />
        </div>
        </div>
        {action ? (
          <div className="flex shrink-0 flex-col justify-center gap-2 duration-500 animate-in fade-in motion-reduce:animate-none [html[data-ctrl-motion=reduced]_&]:animate-none sm:w-72">
            {action}
          </div>
        ) : null}
      </div>
    </div>
  );
}
