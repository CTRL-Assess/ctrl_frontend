import type { InterviewProgress, InterviewResult, ManagerInterview } from "@/types/interview.types";
import { formatInterviewDate, formatInterviewTime } from "./times";

/** Where a candidate is with interviews, for the hiring manager's lists. */
export const INTERVIEW_STAGES = {
  not_sent: "Not sent to interview",
  to_book: "Waiting for them to book",
  needs_time: "Needs another time",
  booked: "Interview booked",
  no_show: "Didn't turn up",
  result: "Result is in",
} as const;
export type InterviewStage = keyof typeof INTERVIEW_STAGES;

/** What the assessors agreed, in the hiring manager's words. */
export const OUTCOME_LABEL: Record<InterviewResult, string> = {
  recommended: "Recommended for hire",
  not_recommended: "Not recommended",
  not_agreed: "The assessors didn't agree",
};

export const interviewWhen = (iso: string) => `${formatInterviewDate(iso)}, ${formatInterviewTime(iso)}`;

export function interviewStage(progress: Pick<InterviewProgress, "status" | "changeRequested"> | null): InterviewStage {
  if (!progress) return "not_sent";
  if (progress.changeRequested) return "needs_time";
  if (progress.status === "submitted" || progress.status === "correcting") return "result";
  return progress.status;
}

/** One line on it, such as "Thu 7 Jan, 10:00". */
export function interviewDetail(progress: InterviewProgress | null): string | null {
  if (!progress) return null;
  const { status, startsAt, result } = progress;
  if (status === "correcting") return "An assessor is correcting it";
  if (result) return OUTCOME_LABEL[result];
  if (!startsAt) return null;
  const waiting = status === "booked" && new Date(startsAt) < new Date();
  return `${interviewWhen(startsAt)}${waiting ? ". Waiting for the result" : ""}`;
}

/** Waiting on the candidate or the assessors, so there's nothing to decide yet. */
export const interviewUnderway = (progress: InterviewProgress | null) =>
  ["to_book", "booked"].includes(interviewStage(progress));

/* ── One candidate's interviews ──────────────────────────────── */

/** The latest one that wasn't called off, and the others, newest first. */
export function currentInterview(interviews: readonly ManagerInterview[]) {
  const newestFirst = [...interviews].reverse();
  const current = newestFirst.find(({ status }) => status !== "cancelled") ?? null;
  return { current, others: newestFirst.filter((interview) => interview !== current) };
}

/** Where one of them is. Null if it was called off. */
export const stageOf = ({ status, changeRequest }: ManagerInterview): InterviewStage | null =>
  status === "cancelled" ? null : interviewStage({ status, changeRequested: changeRequest !== null });

/** Whether anyone has handed in a result, even one being corrected now. */
export const hasResult = ({ submission, corrections }: ManagerInterview) =>
  submission !== null || corrections.length > 0;

/** The latest result, which is the original while it's being corrected. */
export const latestResult = ({ submission, form, views, corrections }: ManagerInterview) =>
  submission ? { submission, form, views } : (corrections.at(-1)?.original ?? null);
