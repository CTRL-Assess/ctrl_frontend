import type {
  CandidatePortalApplication,
  CandidatePortalAssessment,
} from "@/services/candidate-session.service";
import { applicationName } from "@/lib/candidate/application-name";
import { portalBadgeClass } from "@/components/dashboard/portal/portal-design-tokens";

/**
 * Shared model + helpers for the Candidate portal surfaces (overview,
 * my-assessments, help). Keeps status mapping, tones and formatting in one
 * place so every candidate page reads identically.
 */

export type CandidateApplicationStatus =
  | "Not started"
  | "In progress"
  | "Completed"
  | "Progressed"
  | "Unsuccessful"
  | "Locked";

/** Normalised, display-ready view of a candidate session. */
export type CandidateApplicationView = {
  key: string;
  code: string;
  role: string;
  /** When their assessment starts: their session, or the campaign if there isn't one. */
  startsAt: string | null;
  /** The role and that date, which tells two goes at the same role apart. */
  name: string;
  status: CandidateApplicationStatus;
  /** Raw backend mode value, e.g. "remote" | "in_person". */
  mode: string;
  /** Human-readable mode, e.g. "Remote". */
  modeLabel: string;
  location: string;
  completedCount: number;
  totalCount: number;
  completionPercent: number;
  date: string;
  dueAt?: string | null;
  linkedAt?: string | null;
  sessionStartsAt?: string | null;
  expiresAt?: string | null;
  completedAt?: string | null;
  assessments: CandidatePortalAssessment[];
  /** Escape hatch to the full backend payload. */
  raw: CandidatePortalApplication;
};

export function mapPortalStatus(
  application: CandidatePortalApplication
): CandidateApplicationStatus {
  switch (application.portalStatus ?? application.sessionStatus) {
    case "in_progress":
    case "active":
      return "In progress";
    case "completed":
      return "Completed";
    case "progressed":
      return "Progressed";
    case "unsuccessful":
      return "Unsuccessful";
    case "soft_locked":
    case "locked":
      return "Locked";
    case "contract_locked":
      return "Locked";
    case "awaiting_assessment":
    case "pending":
    default:
      return "Not started";
  }
}

export function formatMode(value?: string | null) {
  switch (value) {
    case "remote":
      return "Remote";
    case "hybrid":
      return "Hybrid";
    case "in_person":
      return "In-person";
    default:
      return "Not confirmed yet";
  }
}

export function formatDate(value?: string | null) {
  if (!value) return "Date not confirmed yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not confirmed yet";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function getApplicationKey(application: CandidatePortalApplication) {
  return application.documentId ?? application.candidateCode ?? "";
}

export function mapApplication(
  application: CandidatePortalApplication,
  index = 0
): CandidateApplicationView {
  const completed = application.completion?.completed ?? 0;
  const total =
    application.completion?.total ?? application.assessments?.length ?? 0;
  const completionPercent =
    total > 0 ? Math.round((completed / total) * 100) : 0;
  const dueAt =
    application.sessionStartsAt ??
    application.campaign?.endDate ??
    application.expiresAt ??
    null;
  const sessionStartsAt =
    application.sessionStartsAt ??
    application.assessmentSession?.startsAt ??
    null;
  const role = application.campaign?.jobRole || "Your assessment";
  const startsAt = sessionStartsAt ?? application.campaign?.startDate ?? null;

  return {
    key:
      application.documentId ??
      application.candidateCode ??
      `application-${index}`,
    code:
      application.candidateCode ??
      application.documentId ??
      "Access code added",
    role,
    startsAt,
    name: applicationName(role, startsAt),
    status: mapPortalStatus(application),
    mode: application.mode ?? "",
    modeLabel: formatMode(application.mode),
    location:
      application.campaign?.location ??
      application.mode ??
      "Location not confirmed yet",
    completedCount: completed,
    totalCount: total,
    completionPercent,
    date: formatDate(dueAt),
    dueAt,
    linkedAt: application.usedAt ?? null,
    sessionStartsAt,
    expiresAt: application.expiresAt ?? null,
    completedAt: application.completedAt ?? null,
    assessments: application.assessments ?? [],
    raw: application,
  };
}

/** Statuses that still require candidate action / are in flight. */
export function isActiveStatus(status: CandidateApplicationStatus) {
  return (
    status === "Not started" ||
    status === "In progress" ||
    status === "Locked"
  );
}

export function statusBadgeClassName(_status: CandidateApplicationStatus) {
  return `inline-flex items-center gap-1.5 ${portalBadgeClass}`;
}

export function statusDotClassName(_status: CandidateApplicationStatus) {
  return "bg-primary";
}

const statusAccent: Record<
  CandidateApplicationStatus,
  "primary" | "success" | "warning" | "muted"
> = {
  "Not started": "warning",
  "In progress": "primary",
  Completed: "success",
  Progressed: "success",
  Unsuccessful: "muted",
  "Locked": "muted",
};

export function statusCardAccent(status: CandidateApplicationStatus) {
  return statusAccent[status];
}

/* --------------------------------- sorting -------------------------------- */

export type AssessmentSortOption =
  | "attention"
  | "due_closest"
  | "newest"
  | "name_az";

const statusSortRank: Record<CandidateApplicationStatus, number> = {
  "In progress": 0,
  "Not started": 1,
  "Locked": 2,
  Completed: 3,
  Progressed: 4,
  Unsuccessful: 5,
};

export function getAttentionRank(application: CandidateApplicationView) {
  const hasAvailableAssessment = application.assessments.some(
    (assessment) =>
      assessment.status !== "completed" &&
      assessment.status !== "submitted" &&
      assessment.status !== "scoring" &&
      assessment.status !== "not_open" &&
      assessment.status !== "locked" &&
      assessment.status !== "abandoned" &&
      assessment.isAvailable !== false
  );

  if (hasAvailableAssessment) return 0;
  if (application.status === "In progress") return 1;
  if (application.assessments.some((a) => a.status === "not_open")) return 2;
  if (
    application.status === "Locked" ||
    application.assessments.some((a) => a.status === "locked")
  )
    return 3;
  if (application.status === "Completed") return 4;

  return statusSortRank[application.status];
}

export function compareDates(
  a?: string | null,
  b?: string | null,
  ascending = true
) {
  if (!a && !b) return 0;
  if (!a) return ascending ? 1 : -1;
  if (!b) return ascending ? -1 : 1;
  const timeA = new Date(a).getTime();
  const timeB = new Date(b).getTime();
  const validA = !Number.isNaN(timeA);
  const validB = !Number.isNaN(timeB);
  if (!validA && !validB) return 0;
  if (!validA) return ascending ? 1 : -1;
  if (!validB) return ascending ? -1 : 1;
  return ascending ? timeA - timeB : timeB - timeA;
}

export function compareText(left: string, right: string) {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

/** An assessment they can start now, or carry on with. */
export function isOpenToStart(assessment: CandidatePortalAssessment) {
  // Started and not handed in. The server only marks new ones as available.
  if (assessment.status === "in_progress") return true;
  return (
    assessment.status !== "completed" &&
    assessment.status !== "submitted" &&
    assessment.status !== "scoring" &&
    assessment.status !== "not_open" &&
    assessment.status !== "locked" &&
    assessment.status !== "abandoned" &&
    assessment.status !== "unavailable" &&
    assessment.isAvailable !== false
  );
}

/** Session has at least one assessment the candidate can start now. */
export function hasAvailableAssessment(application: CandidateApplicationView) {
  if (application.raw.portalStatus === "contract_locked") {
    return false;
  }
  return application.assessments.some(isOpenToStart);
}

/** Plain-language guidance for terminal / waiting outcomes. */
export function getOutcomeGuidance(status: CandidateApplicationStatus): {
  title: string;
  body: string;
} {
  switch (status) {
    case "Progressed":
      return {
        title: "You're through to the next stage",
        body: "The hiring team has reviewed your assessments and wants to take you further. They'll contact you about what happens next.",
      };
    case "Unsuccessful":
      return {
        title: "Finished",
        body: "The hiring team has reviewed your assessments. They'll contact you if there's any news about your application.",
      };
    case "Completed":
      return {
        title: "All assessments submitted",
        body: "The hiring team has your answers. You don't need to do anything unless they contact you.",
      };
    case "Locked":
      return {
        title: "Waiting for the assessor",
        body: "This session is locked until the assessor unlocks it. If you're in the room, tell them you're ready.",
      };
    case "In progress":
      return {
        title: "In progress",
        body: "You still have assessments to finish. Take each one below and submit it.",
      };
    default:
      return {
        title: "Ready when you are",
        body: "Your assessments are below. Start the first one when you're ready.",
      };
  }
}

/** Highest-priority session for default selection / “next up”. */
export function pickPrioritySession(applications: CandidateApplicationView[]) {
  if (!applications.length) return null;
  return sortApplications(applications, "attention")[0] ?? null;
}

export function sortApplications(
  applications: CandidateApplicationView[],
  sortBy: AssessmentSortOption
) {
  const sorted = [...applications];
  sorted.sort((a, b) => {
    switch (sortBy) {
      case "due_closest":
        return (
          compareDates(a.dueAt, b.dueAt, true) ||
          compareText(a.name, b.name)
        );
      case "newest":
        return (
          compareDates(a.linkedAt, b.linkedAt, false) ||
          compareText(a.name, b.name)
        );
      case "name_az":
        return compareText(a.name, b.name);
      case "attention":
      default:
        return (
          getAttentionRank(a) - getAttentionRank(b) ||
          compareDates(a.dueAt, b.dueAt, true) ||
          compareText(a.name, b.name)
        );
    }
  });
  return sorted;
}
