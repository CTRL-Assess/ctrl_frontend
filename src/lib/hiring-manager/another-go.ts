import { getAssessmentKey } from "@/lib/hiring-manager/assessment-matching";
import type { HiringManagerAssessmentResult } from "@/types/hiring-manager.types";

/** Why someone needs another go. The server only takes these. */
export const ANOTHER_GO_REASONS = [
  { id: "connection", label: "They lost their connection" },
  { id: "computer", label: "Their computer had a problem" },
  { id: "interruption", label: "They were interrupted" },
  { id: "other", label: "Something else" },
] as const;

export type AnotherGoReason = (typeof ANOTHER_GO_REASONS)[number]["id"];

/** When a hiring manager let them take it again. */
export type AnotherGo = { attemptId: string; at: string; by: string; reason: string };

/** Why, as a sentence. Empty when they chose "Something else", which doesn't say. */
export const reasonText = (reason: string) => {
  const chosen = ANOTHER_GO_REASONS.find(({ id }) => id === reason);
  return chosen && chosen.id !== "other" ? `${chosen.label}.` : "";
};

/** Only Typing picks from several. The others ask everyone the same. */
export const questionsNextTime = (slug: string) =>
  getAssessmentKey(slug) === "typing" ? "The passages are picked again, so they may be different." : "They'll get the same questions as before.";

/** What stopped it, as the server recorded it. */
const STOPPED: Record<string, string> = {
  deadline_expired: "The time ran out, and there was nothing to submit.",
  network_limit: "Their connection dropped too many times, or for too long.",
  focus_violation: "They left the assessment too many times, or for too long.",
};

/** An assessment that stopped, or that they were given another go at. */
export type StoppedAssessment = {
  attemptId: string;
  why: string;
  /** Every other go they've been given, oldest first. */
  goes: readonly AnotherGo[];
  /** `stopped`: they can't carry on. `given`: they can start again but haven't. `started`: they have. */
  state: "stopped" | "given" | "started";
};

export function stoppedAssessment({ assessmentStatus, metrics, stoppedReason, anotherGoes }: HiringManagerAssessmentResult): StoppedAssessment | null {
  const attemptId = metrics?.attemptId;
  // Left out of what clients are sent.
  if (!anotherGoes || typeof attemptId !== "string") return null;
  const notMarked = assessmentStatus === "marking-failed";
  const stopped = assessmentStatus === "abandoned" || notMarked;
  if (!stopped && !anotherGoes.length) return null;
  return {
    attemptId,
    why: notMarked ? "We couldn't mark what they submitted." : STOPPED[stoppedReason ?? ""] ?? "It stopped before they finished.",
    goes: anotherGoes,
    state: stopped ? "stopped" : anotherGoes.some((go) => go.attemptId === attemptId) ? "given" : "started",
  };
}
