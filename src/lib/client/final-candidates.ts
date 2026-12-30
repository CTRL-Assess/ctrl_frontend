import { NOT_PROCEEDING_REASONS, HIRING_STEPS, type HiringStep, type HiringStepRecord } from "@/lib/hiring-steps";
import type { ClientSharedCandidate } from "@/types/client-portal";

export const FINAL_CANDIDATES = "/client-dashboard/candidates";

/** Where someone is now. There's always at least one step. */
export const latestStep = ({ steps }: ClientSharedCandidate): HiringStepRecord =>
  steps.at(-1) ?? { step: "passed_on", reason: null, by: null, at: "" };
export const currentStep = (candidate: ClientSharedCandidate): HiringStep => latestStep(candidate).step;
/** The hiring manager who passed them on. */
export const passedOnBy = ({ steps }: ClientSharedCandidate) => steps[0]?.by ?? null;

const LONDON_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" });
const dayNumber = (date: Date) => Date.parse(LONDON_DAY.format(date)) / 86_400_000;
/** Whole days on a calendar in the UK, so yesterday evening is one day ago. */
export function daysAtStep(candidate: ClientSharedCandidate, now = new Date()) {
  const { at } = latestStep(candidate);
  return at ? Math.max(0, dayNumber(now) - dayNumber(new Date(at))) : 0;
}

/** A week is long enough to wait for someone to pick you up. */
const LONG_WAIT_DAYS = 7;
export const waitingTooLong = (candidate: ClientSharedCandidate) =>
  currentStep(candidate) === "passed_on" && daysAtStep(candidate) > LONG_WAIT_DAYS;

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
export const stepDate = ({ at }: HiringStepRecord) => (at ? DATE.format(new Date(at)) : "");
const days = (count: number) => (count === 1 ? "1 day" : `${count} days`);

/** How long they've been where they are, or when they finished. */
export function timeAtStep(candidate: ClientSharedCandidate): string {
  const record = latestStep(candidate);
  const count = daysAtStep(candidate);
  switch (record.step) {
    case "passed_on":
      return count ? `Waiting ${days(count)}` : "Passed on today";
    case "checks_in_progress":
      return count ? days(count) : "Started today";
    default:
      return stepDate(record);
  }
}

/** Who moved them to where they are, and why if they aren't proceeding. */
export function stepNote(candidate: ClientSharedCandidate): string {
  const { by, reason, step } = latestStep(candidate);
  // The table and the panel already say who passed them on.
  if (step === "passed_on") return candidate.steps.length > 1 ? `Checks stopped${by ? ` by ${by}` : ""}` : "";
  return [reason && NOT_PROCEEDING_REASONS[reason], by].filter(Boolean).join(", ");
}

/** What a line in someone's history says. */
export const historyLabel = (record: HiringStepRecord, index: number) => {
  if (record.step === "passed_on") return index === 0 ? "Passed on" : "Checks stopped";
  return { checks_in_progress: "Checks started", hired: "Hired", not_proceeding: "Not proceeding" }[record.step];
};

/** People still being worked on, longest waiting first. After that, the newest first. */
export function sortFinalCandidates(candidates: readonly ClientSharedCandidate[]) {
  const place = new Map(HIRING_STEPS.map((step, index) => [step, index]));
  return [...candidates].sort((a, b) => {
    const [one, other] = [latestStep(a), latestStep(b)];
    if (one.step !== other.step) return place.get(one.step)! - place.get(other.step)!;
    const open = one.step === "passed_on" || one.step === "checks_in_progress";
    return (open ? one.at.localeCompare(other.at) : other.at.localeCompare(one.at)) || a.candidateName.localeCompare(b.candidateName);
  });
}

export const stepHref = (step: HiringStep) => `${FINAL_CANDIDATES}?step=${step}`;
export const personHref = (candidate: ClientSharedCandidate) =>
  `${stepHref(currentStep(candidate))}&person=${encodeURIComponent(candidate.documentId)}`;
