import type { CandidateInterview } from "@/types/interview.types";

const HOUR = 3_600_000;

/** Interviews can run over, so the way to join stays for an hour after the end. */
export const isOver = ({ status, endsAt }: CandidateInterview, now = Date.now()) =>
  status === "missed" || status === "done" || (endsAt !== null && Date.parse(endsAt) + HOUR < now);

export const hasStarted = ({ startsAt }: CandidateInterview, now = Date.now()) =>
  startsAt !== null && Date.parse(startsAt) <= now;

/** Whether the link to join could still turn up while they're looking. */
export const isWaitingForLink = (interview: CandidateInterview, now = Date.now()) =>
  interview.status === "booked" &&
  interview.method === "teams" &&
  !interview.joinUrl &&
  !isOver(interview, now) &&
  Date.parse(interview.startsAt!) - now < 24 * HOUR;

/** The same check as the backend's. */
export const isPhoneNumber = (value: string) => /^\+?[\d\s()-]{7,24}$/.test(value.trim());
export const NOT_A_PHONE_NUMBER = "Enter a phone number, such as 07700 900123.";
