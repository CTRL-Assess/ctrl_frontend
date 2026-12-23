import "server-only";

import { requireFirebaseSession } from "@/lib/auth/firebase-bff-session";
import {
  createFirebaseRecruitmentApi,
  type FirebaseAssignment,
  type FirebaseCampaign,
  type FirebaseCampaignWorkspace,
  type FirebaseSession,
} from "@/lib/firebase-recruitment-api";
import type { FirebaseScreeningOutcome } from "@/lib/firebase-screen-api";
import { getCachedDomainUserContext } from "@/lib/firebase-user-context-cache";
import { normalizeResolvedStackSummary } from "@/lib/hiring-manager/campaign-stack-score";
import {
  mapFirebaseReportToHmResult,
  type FirebaseAssignmentAssessmentReport,
} from "@/lib/hm-assessment-progress";
import type {
  HiringManagerCampaignDetail,
  HiringManagerCampaignListItem,
  HiringManagerSessionListItem,
} from "@/types/hiring-manager.types";
import type {
  ClientCampaignApprovalItem,
  ClientCampaignWorkspace,
} from "@/types/client-portal";

export async function requireFirebaseRecruitmentSession(
  ...roles: Array<"candidate" | "hiring_manager" | "client" | "admin">
) {
  const auth = await requireFirebaseSession(...roles);
  const context = await getCachedDomainUserContext({
    firebaseUid: auth.firebaseUid,
    load: () => auth.domainApi.getUserContext(auth.firebaseSessionCookie),
  });
  if (context.accountStatus !== "active") {
    throw new Error("Account is not active");
  }
  return {
    ...auth,
    context,
    recruitment: createFirebaseRecruitmentApi(
      auth.domainApi,
      auth.firebaseSessionCookie,
      { organizationId: context.organizationId ?? null },
    ),
  };
}

function campaignStatus(
  status: FirebaseCampaign["status"],
): HiringManagerCampaignListItem["status"] {
  switch (status) {
    case "active":
      return "Live";
    case "approved":
    case "pending_review":
      return "Configured";
    case "closed":
      return "Archived";
    default:
      return "Draft";
  }
}

function approvalStatus(
  status: FirebaseCampaign["status"],
): HiringManagerCampaignListItem["approvalStatus"] {
  if (status === "pending_review") return "Pending approval";
  if (status === "rejected") return "Rejected";
  return "Approved";
}

function deliveryMode(
  mode: FirebaseCampaign["assessmentMode"],
): HiringManagerCampaignListItem["deliveryMode"] {
  if (mode === "remote") return "Remote";
  if (mode === "hybrid") return "Hybrid";
  return "In-person";
}

function displayDate(value: string | null): string {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function toHiringManagerCampaign(
  campaign: FirebaseCampaign,
  // Screens may send only part of the workspace (the client dashboard sends
  // just the stack), so every field is read defensively.
  workspace?: Partial<FirebaseCampaignWorkspace>,
): HiringManagerCampaignListItem {
  const sessionCount = workspace?.sessions?.length ?? 0;
  const activeStack =
    workspace?.assessmentStack
      ?.filter((item) => item.status === "active")
      .sort((left, right) => left.position - right.position) ?? [];
  const stack = activeStack.map((item) => item.slug);
  // Only a fully weighted stack is a weighted stack; a partial one falls back
  // to an equal split rather than under-counting an unweighted module.
  const resolvedStackSummary =
    activeStack.length > 0 &&
    activeStack.every((item) => typeof item.weight === "number")
      ? normalizeResolvedStackSummary({
          assessments: activeStack.map((item) => ({
            documentId: item.id,
            slug: item.slug,
            displayName: item.title || item.slug,
            weight: item.weight ?? 0,
          })),
          resolvedAt: campaign.updatedAt,
        })
      : null;
  return {
    id: campaign.id,
    documentId: campaign.id,
    name: campaign.title,
    role: campaign.jobRole,
    status: campaignStatus(campaign.status),
    approvalStatus: approvalStatus(campaign.status),
    deliveryMode: deliveryMode(campaign.assessmentMode),
    candidateCount: workspace?.counts?.assignments ?? campaign.vacancyCount,
    sessions: sessionCount,
    assessmentStack: stack,
    assessmentSettings: null,
    resolvedStackSummary,
    nextMilestone:
      campaign.status === "pending_review"
        ? "Awaiting client approval"
        : campaign.status === "rejected"
          ? "Client rejected campaign"
          : sessionCount > 0
            ? `${sessionCount} Session${sessionCount === 1 ? "" : "s"} created`
            : "Create a session",
  };
}

export function toHiringManagerSession(
  session: FirebaseSession,
  campaignName: string,
  assignments: readonly FirebaseAssignment[] = [],
  reportsByAssignmentId: ReadonlyMap<
    string,
    ReadonlyArray<FirebaseAssignmentAssessmentReport>
  > = new Map(),
): HiringManagerSessionListItem {
  const activeAssignments = assignments.filter(
    (assignment) =>
      assignment.sessionId === session.id &&
      !["withdrawn", "closed"].includes(assignment.status),
  );
  return {
    id: session.id,
    documentId: session.id,
    name: session.name,
    campaign: campaignName,
    type: session.mode === "remote" ? "Remote" : "In-person",
    status:
      session.status === "cancelled"
        ? "Cancelled"
        : session.status === "closed"
          ? "Closed"
          : session.status === "open"
            ? "Live"
            : "Upcoming",
    date: displayDate(session.startsAt),
    startsAt: session.startsAt,
    location: session.location ?? "Location to confirm",
    // Prefer the higher of live assignment rows vs claimedCapacity so a stale
    // projection cannot show 0 seats (which disables Add) or under-count.
    candidateCount: Math.max(activeAssignments.length, session.claimedCapacity),
    candidateLimit: session.capacity,
    accessMode: "Session Code",
    // Codes are write-only and never returned by the domain API.
    accessValue: "Configured securely",
    pendingInvites: activeAssignments
      .filter((assignment) => assignment.status === "invited")
      .map((assignment) => ({
        id: assignment.id,
        email: assignment.inviteEmail,
        inviteStatus: "invited" as const,
        mode: session.mode === "remote" ? ("remote" as const) : ("in_person" as const),
      })),
    candidates: activeAssignments
      .filter((assignment) => assignment.candidateUserId !== null)
      .map((assignment) => {
        const results = (reportsByAssignmentId.get(assignment.id) ?? []).map(
          mapFirebaseReportToHmResult,
        );
        return {
          id: assignment.id,
          name: assignment.inviteEmail,
          email: assignment.inviteEmail,
          status: assignment.status,
          inviteStatus:
            assignment.invitationDeliveryStatus === "accepted" ||
            assignment.invitationDeliveryStatus === "not_required"
              ? ("registered" as const)
              : ("started" as const),
          hasStartedAssessment:
            assignment.status === "active" ||
            assignment.status === "completed" ||
            results.length > 0,
          results,
        };
      }),
  };
}

/** Where a candidate stands with the hiring manager, then with the client. */
function screeningStatus(
  assignment: FirebaseAssignment,
  outcome: FirebaseScreeningOutcome | undefined,
): Pick<
  HiringManagerCampaignDetail["joinedCandidates"][number],
  "hmDecision" | "rejectionEmail" | "clientReviewStatus"
> {
  const clientStatus = {
    progress: "progressed",
    hold: "reviewed",
    reject: "rejected",
    hire: "hired",
    reopen: "pending_review",
  } as const;
  return {
    hmDecision:
      outcome?.decision === "progress"
        ? "approved"
        : outcome?.decision === "reject"
          ? "rejected"
          : "pending",
    rejectionEmail: outcome?.rejectionEmail ?? null,
    clientReviewStatus:
      assignment.visibility === "released"
        ? clientStatus[outcome?.clientDecision ?? "reopen"]
        : null,
  };
}

export function toHiringManagerCampaignDetail(
  workspace: FirebaseCampaignWorkspace,
  assignments: readonly FirebaseAssignment[],
  reportsByAssignmentId: ReadonlyMap<
    string,
    ReadonlyArray<FirebaseAssignmentAssessmentReport>
  > = new Map(),
  screening: Readonly<Record<string, FirebaseScreeningOutcome>> = {},
): HiringManagerCampaignDetail {
  const base = toHiringManagerCampaign(workspace.campaign, workspace);
  const sessions = workspace.sessions.map((session) =>
    toHiringManagerSession(
      session,
      workspace.campaign.title,
      assignments,
      reportsByAssignmentId,
    ),
  );
  return {
    ...base,
    startDate: displayDate(workspace.campaign.startDate),
    startsOn: workspace.campaign.startDate,
    endDate: displayDate(workspace.campaign.endDate),
    location: workspace.campaign.location ?? "Location to confirm",
    linkedAssessmentSlugs: workspace.assessmentStack
      .filter((item) => item.status === "active")
      .map((item) => item.slug),
    assessmentSessions: sessions,
    joinedCandidates: assignments
      .filter((assignment) => assignment.candidateUserId !== null)
      .map((assignment) => ({
        id: assignment.id,
        name: assignment.candidateDisplayName?.trim() || assignment.inviteEmail,
        email: assignment.inviteEmail,
        status: assignment.status,
        inviteStatus:
          assignment.invitationDeliveryStatus === "accepted"
            ? ("registered" as const)
            : null,
        ...screeningStatus(assignment, screening[assignment.id]),
        sessionName:
          workspace.sessions.find((session) => session.id === assignment.sessionId)
            ?.name ?? "Unscheduled",
        campaignId: workspace.campaign.id,
        campaignName: workspace.campaign.title,
        assessmentStack: base.assessmentStack,
        results: [],
      })),
  };
}

/**
 * The HM milestone is the hiring manager's own to-do ("Create a session"); a
 * client cannot act on it, so the client gets the same state in its own words.
 */
function clientNextMilestone(
  campaign: FirebaseCampaign,
  workspace?: Partial<FirebaseCampaignWorkspace>,
): string {
  if (campaign.status === "pending_review") return "Needs your approval";
  if (campaign.status === "rejected") return "You rejected this campaign";
  if (campaign.status === "closed") return "Archived by the hiring manager";
  // The dashboard sends no sessions, so only claim a count when one is known.
  const sessionCount = workspace?.sessions?.length;
  if (sessionCount === undefined) {
    return "Approved · the hiring manager schedules sessions";
  }
  return sessionCount > 0
    ? `${sessionCount} session${sessionCount === 1 ? "" : "s"} scheduled`
    : "Waiting for the hiring manager to schedule sessions";
}

function clientStage(
  campaign: FirebaseCampaign,
): ClientCampaignApprovalItem["clientStage"] {
  if (campaign.status === "closed") return "Archived";
  if (campaign.status === "active") return "Running";
  return "Not started";
}

export function toClientCampaign(
  campaign: FirebaseCampaign,
  workspace?: Partial<FirebaseCampaignWorkspace>,
  createdBy = "Hiring manager",
): ClientCampaignApprovalItem {
  const base = toHiringManagerCampaign(campaign, workspace);
  const latestReview = workspace?.reviews?.at(-1);
  return {
    ...base,
    nextMilestone: clientNextMilestone(campaign, workspace),
    clientStage: clientStage(campaign),
    createdAt: campaign.createdAt,
    createdBy,
    approvalNote: latestReview?.rationale ?? null,
  };
}

export function toClientCampaignWorkspace(
  workspace: FirebaseCampaignWorkspace,
  assignments: readonly FirebaseAssignment[],
  createdBy?: string,
): ClientCampaignWorkspace {
  return {
    ...toClientCampaign(workspace.campaign, workspace, createdBy),
    startDate: workspace.campaign.startDate,
    endDate: workspace.campaign.endDate,
    location: workspace.campaign.location,
    vacancyCount: workspace.campaign.vacancyCount,
    sessionsDetail: workspace.sessions.map((session) => ({
      documentId: session.id,
      name: session.name,
      sessionStatus: session.status,
      startsAt: session.startsAt,
      location: session.location,
      mode: session.mode,
      candidateLimit: session.capacity,
    })),
    sharedCandidates: assignments
      .filter((assignment) => assignment.visibility === "released")
      .map((assignment) => ({
        documentId: assignment.id,
        reviewStatus:
          assignment.status === "completed" ? ("reviewed" as const) : ("pending_review" as const),
        sharedAt: assignment.updatedAt,
        reviewStatusChangedAt: assignment.updatedAt,
        candidateName: assignment.inviteEmail,
        candidateEmail: assignment.inviteEmail,
        hiringManagerName: workspace.campaign.ownerSeatId,
        campaignName: workspace.campaign.title,
        role: workspace.campaign.jobRole,
      })),
  };
}
