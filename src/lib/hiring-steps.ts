/**
 * What the client's recruitment team does with someone who was passed on to
 * them. The backend decides who can go where. Keep the keys the same as in its
 * `src/domain/recruitment/hiring-steps.ts`.
 */
export const HIRING_STEP_LABELS = {
  passed_on: "Passed on",
  checks_in_progress: "Checks in progress",
  hired: "Hired",
  not_proceeding: "Not proceeding",
} as const;
export type HiringStep = keyof typeof HIRING_STEP_LABELS;
export const HIRING_STEPS = Object.keys(HIRING_STEP_LABELS) as HiringStep[];

/** Never add one that says what a background check found. */
export const NOT_PROCEEDING_REASONS = {
  candidate_withdrew: "The candidate withdrew",
  offer_declined: "The candidate declined the offer",
  requirements_not_met: "The requirements for the role weren't met",
  role_unavailable: "The role is no longer available",
  other: "Another reason",
} as const;
export type NotProceedingReason = keyof typeof NOT_PROCEEDING_REASONS;

export type HiringStepRecord = Readonly<{
  step: HiringStep;
  /** Only for someone who isn't proceeding. */
  reason: NotProceedingReason | null;
  /** The name of whoever moved them here. */
  by: string | null;
  at: string;
}>;

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});

/** For example "The candidate withdrew · Rita Recruiter · 3 Dec 2026". */
export const hiringStepDetail = ({ reason, by, at }: HiringStepRecord) =>
  [reason && NOT_PROCEEDING_REASONS[reason], by, DAY.format(new Date(at))]
    .filter(Boolean)
    .join(" · ");
