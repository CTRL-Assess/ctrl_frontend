/**
 * Call simulation 2.0.0: the six-section log from the frozen CTRL handover.
 *
 * Timing semantics mirror the frozen engine's model (phaseAt / canEdit /
 * capturePosition in the handover's model.mjs). The backend replays every
 * edit against these rules, so they must not drift: an edit outside the
 * call, transition or review window, or out of order, rejects the log.
 */

export type SixSectionField = {
  id: string;
  label: string;
  type: "text" | "tel" | "textarea" | "select";
  options?: string[];
  wide?: boolean;
};

export type SixSectionGroup = { title: string; fields: SixSectionField[] };

export type CallTiming = {
  /** Seconds of briefing before the run audio starts (0: no briefing). */
  gateSeconds: number;
  briefingDurationSeconds: number;
  callStartSeconds: number;
  callEndSeconds: number;
  reviewStartSeconds: number;
  warningSeconds: number;
  deadlineSeconds: number;
  durationSeconds: number;
  countdownSeconds: number;
};

export type SixSectionCall = {
  id: string;
  title: string;
  kind: "practice" | "assessed";
  formVersion: "neutral-17";
  groups: SixSectionGroup[];
  audioSha256: string;
  timing: CallTiming;
  media: { run: string; briefing?: string };
};

export type WalkthroughSection = {
  id: string;
  title: string;
  hint: string;
  text: string;
  mediaId: string | null;
};

export type SixSectionPractice = SixSectionCall & {
  walkthrough: WalkthroughSection[];
  instructions: {
    sections: Array<{ title: string; text: string }>;
    mediaId: string | null;
    videoMediaId: string | null;
    /** Turns of the example video, in order (onboarding-content.mjs demoClips). */
    transcript?: Array<{ role: string; text: string }>;
  };
};

export type EditEvent = { field: string; value: string; positionMs: number };

export type CallStatus =
  /** Nothing played yet. */
  | "idle"
  /** Briefing audio (instructions before the call) is playing or paused. */
  | "briefing"
  /** Briefing finished; waiting for the candidate to confirm. */
  | "ready"
  | "countdown"
  | "playing"
  /** Audio ended or the deadline passed: the log is closed. */
  | "done"
  /** Playback was interrupted (reload, media failure): closed, no restart. */
  | "interrupted";

export type CallLog = {
  callId: string;
  audioSha256: string;
  status: CallStatus;
  values: Record<string, string>;
  events: EditEvent[];
  locked: boolean;
  completed: boolean;
};

export type CallPhase = "instructions" | "call" | "transition" | "review" | "closed";

export function emptyLog(call: SixSectionCall): CallLog {
  return {
    callId: call.id,
    audioSha256: call.audioSha256,
    status: "idle",
    values: {},
    events: [],
    locked: false,
    completed: false,
  };
}

/** Absolute position in the call's timeline: run audio starts at the gate. */
export function absoluteSeconds(timing: CallTiming, runCurrentTime: number) {
  return timing.gateSeconds + runCurrentTime;
}

export function phaseAt(timing: CallTiming, seconds: number): CallPhase {
  if (seconds < timing.callStartSeconds) return "instructions";
  if (seconds < timing.callEndSeconds) return "call";
  if (seconds < timing.reviewStartSeconds) return "transition";
  if (seconds < timing.deadlineSeconds) return "review";
  return "closed";
}

export function canEdit(timing: CallTiming, seconds: number) {
  const phase = phaseAt(timing, seconds);
  return phase === "call" || phase === "transition" || phase === "review";
}

/** Integer milliseconds from actual call start (instructions excluded). */
export function capturePosition(timing: CallTiming, seconds: number) {
  return Math.max(0, Math.round((seconds - timing.callStartSeconds) * 1000));
}

/**
 * Applies one edit. Returns the log unchanged when editing is not allowed,
 * and never lets a position go backwards (the engine rejects that).
 */
export function recordEdit(
  log: CallLog,
  timing: CallTiming,
  seconds: number,
  field: string,
  value: string,
): CallLog {
  if (log.locked || log.status !== "playing" || !canEdit(timing, seconds)) return log;
  const last = log.events.at(-1)?.positionMs ?? 0;
  const positionMs = Math.max(last, capturePosition(timing, seconds));
  return {
    ...log,
    values: { ...log.values, [field]: value },
    events: [...log.events, { field, value, positionMs }],
  };
}

export function closeLog(log: CallLog, status: "done" | "interrupted"): CallLog {
  return { ...log, status, locked: true, completed: true };
}

/** What the backend scores: final values and the full edit history. */
export function submissionFor(log: CallLog) {
  return {
    scenarioId: log.callId,
    audioSha256: log.audioSha256,
    values: log.values,
    events: log.events,
  };
}

/** Section accents, in log order (matches the reference walkthrough). */
export const SECTION_ACCENTS = [
  { bar: "bg-sky-600", border: "border-l-sky-600", soft: "bg-sky-50 dark:bg-sky-950/30" },
  { bar: "bg-teal-600", border: "border-l-teal-600", soft: "bg-teal-50 dark:bg-teal-950/30" },
  { bar: "bg-violet-600", border: "border-l-violet-600", soft: "bg-violet-50 dark:bg-violet-950/30" },
  { bar: "bg-amber-600", border: "border-l-amber-600", soft: "bg-amber-50 dark:bg-amber-950/30" },
  { bar: "bg-rose-600", border: "border-l-rose-600", soft: "bg-rose-50 dark:bg-rose-950/30" },
  { bar: "bg-indigo-600", border: "border-l-indigo-600", soft: "bg-indigo-50 dark:bg-indigo-950/30" },
] as const;
