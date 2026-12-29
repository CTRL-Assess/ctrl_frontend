import type { LucideIcon } from "lucide-react";
import { getAssessmentPagePath } from "@/assessments/plugins/helpers";
import { isCandidateAssessmentSubmitted } from "@/lib/candidate/assessment-progress";
import { resolveCandidateAssessmentCatalogItem } from "@/lib/candidate/assessment-catalog";
import { isOpenToStart, type CandidateApplicationView } from "@/lib/candidate/portal";

/**
 * Where one assessment is, from the candidate's side. Nothing here says how
 * they did: submitted is submitted, whatever the result.
 */
export type ItemState = "ready" | "submitted" | "retake" | "interrupted" | "waiting" | "not_open" | "unavailable";

export type AssessmentItem = {
  key: string;
  title: string;
  icon?: LucideIcon;
  /** What it involves, from the catalogue. */
  about?: string;
  /** From the catalogue, never written by hand. */
  duration?: string;
  state: ItemState;
  /** They've begun this one and haven't submitted it. */
  started: boolean;
  /** The first one they can start or carry on with. */
  next: boolean;
  /** Opens the checks first, then this. */
  href: string;
  slug: string;
  availableFrom?: string | null;
  completedAt?: string | null;
};

/**
 * Whether they can start anything in this session yet. Every session is
 * unlocked for them: in the room in person, by the hiring team online.
 */
export type SessionGate =
  | { kind: "open" }
  | { kind: "opens"; at: string }
  | { kind: "waiting" }
  | { kind: "closed" }
  /** The session itself is over, so there's nothing to wait for. */
  | { kind: "ended"; cancelled: boolean };

export function sessionGate(application: CandidateApplicationView, now = Date.now()): SessionGate {
  const status = application.raw.portalStatus;
  if (status === "contract_locked") return { kind: "closed" };
  const sessionStatus = application.raw.assessmentSession?.sessionStatus;
  if (sessionStatus === "closed" || sessionStatus === "cancelled") return { kind: "ended", cancelled: sessionStatus === "cancelled" };
  const startsAt = application.sessionStartsAt;
  const starts = startsAt ? Date.parse(startsAt) : NaN;
  if (startsAt && starts > now) return { kind: "opens", at: startsAt };
  if (status === "soft_locked" || status === "locked") return { kind: "waiting" };
  return { kind: "open" };
}

export function assessmentItems(application: CandidateApplicationView, gate: SessionGate): AssessmentItem[] {
  let nextGiven = false;
  return application.assessments.map((assessment, index) => {
    const { item: catalogue, resolvedSlug } = resolveCandidateAssessmentCatalogItem(assessment);
    const status = assessment.status;
    const state: ItemState = isCandidateAssessmentSubmitted(status)
      ? status === "completed" && assessment.retakeAllowed === true ? "retake" : "submitted"
      : status === "abandoned" ? "interrupted"
      : status === "unavailable" ? "unavailable"
      : status === "not_open" ? "not_open"
      : status === "locked" ? "waiting"
      : !isOpenToStart(assessment) ? "unavailable"
      : gate.kind === "open" ? "ready"
      : gate.kind === "opens" ? "not_open"
      : "waiting";
    const next = state === "ready" && !nextGiven;
    if (next) nextGiven = true;
    return {
      key: assessment.documentId ?? `${resolvedSlug}-${index}`,
      title: assessment.name ?? catalogue?.title ?? "Assessment",
      icon: catalogue?.icon,
      about: catalogue?.description,
      duration: catalogue?.duration,
      state,
      started: status === "in_progress",
      next,
      href: `${getAssessmentPagePath(resolvedSlug)}?candidateSessionDocumentId=${encodeURIComponent(application.key)}`,
      slug: resolvedSlug,
      availableFrom: assessment.availableFrom ?? (gate.kind === "opens" ? gate.at : null),
      completedAt: assessment.completedAt,
    };
  });
}

/** Still something they could do, now or later, so it's worth knowing what to expect. */
export const canStillTake = ({ state }: AssessmentItem) => state !== "submitted" && state !== "interrupted" && state !== "unavailable";

export const needsAudio = (slug?: string) => slug === "call-simulation";
