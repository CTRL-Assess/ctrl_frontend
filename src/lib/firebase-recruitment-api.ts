import "server-only";

import { createHash } from "node:crypto";

import type { ReturnTypeOfCreateFirebaseDomainApi } from "@/lib/firebase-domain-api-types";
import type { HiringStep, HiringStepRecord, NotProceedingReason } from "@/lib/hiring-steps";
import type { HiringManagerCampaignTeam } from "@/types/hiring-manager.types";
import type {
  RejectionEmailResult,
  RejectionMessage,
} from "@/lib/hiring-manager/rejection-message";
import { invalidateOrganizationScreenCaches } from "@/lib/portal-cache-invalidation";

export type FirebaseCampaign = Readonly<{
  id: string;
  organizationId: string;
  ownerSeatId: string;
  title: string;
  description: string;
  jobRole: string;
  campaignType: string;
  assessmentMode: "remote" | "in_person" | "hybrid";
  startDate: string;
  endDate: string | null;
  isOngoing: boolean;
  vacancyCount: number;
  location: string | null;
  /** `pending_review`, `approved` and `rejected` are from when clients approved campaigns. */
  status: "draft" | "pending_review" | "approved" | "rejected" | "active" | "closed";
  version: number;
  createdAt: string;
  updatedAt: string;
}>;

export type FirebaseSession = Readonly<{
  id: string;
  organizationId: string;
  campaignId: string;
  name: string;
  mode: "remote" | "in_person" | "hybrid";
  location: string | null;
  startsAt: string;
  capacity: number;
  claimedCapacity: number;
  status: "scheduled" | "open" | "closed" | "cancelled";
  version: number;
}>;

export type FirebaseAssignment = Readonly<{
  id: string;
  organizationId: string;
  campaignId: string;
  sessionId: string | null;
  candidateUserId: string | null;
  candidateDisplayName?: string | null;
  inviteEmail: string;
  status: "pending" | "invited" | "locked" | "active" | "completed" | "withdrawn" | "closed";
  invitationDeliveryStatus:
    | "pending"
    | "dispatched"
    | "accepted"
    | "revoked"
    | "not_required";
  visibility: "private" | "released";
  version: number;
  createdAt: string;
  updatedAt: string;
}>;

export type FirebaseCampaignWorkspace = Readonly<{
  campaign: FirebaseCampaign;
  /** Null for the client and CTRL staff. */
  access?: "owner" | "helper" | null;
  assessmentStack: Array<{
    id: string;
    definitionId: string;
    /** Canonical assessment key; results and portal matchers use this. */
    slug: string;
    title: string;
    releaseId: string;
    position: number;
    durationMinutes: number | null;
    maxAttempts: number;
    threshold: number | null;
    /** Composite weighting; null when the campaign is unweighted. */
    weight: number | null;
    status: "active" | "disabled";
  }>;
  assessmentsLocked: boolean;
  sessions: FirebaseSession[];
  counts: {
    assignments: number;
    invited: number;
    active: number;
    completed: number;
    /** Had joined, and have since been deleted for being too old. */
    deleted?: number;
  };
}>;

export type FirebaseCandidateWorkspaceItem = Readonly<{
  assignment: FirebaseAssignment;
  campaign: FirebaseCampaign;
  session: FirebaseSession | null;
  assessments: ReadonlyArray<{
    campaignAssessmentId: string;
    definitionId: string;
    releaseId: string;
    slug: string;
    title: string;
    position: number;
    status:
      | "available"
      | "in_progress"
      | "submitted"
      | "completed"
      | "locked"
      | "not_open"
      | "unavailable";
    /** Marked, and the campaign lets the candidate take it again. */
    retakeAllowed?: boolean;
  }>;
}>;

type FirebaseAssessmentCatalogueItem = Readonly<{
  definitionId: string;
  releaseId: string;
  releaseVersion?: string | null;
  slug: string;
  title: string;
  entitlementTier?: "core" | "premium" | string | null;
  availableReleases?: ReadonlyArray<{
    releaseId: string;
    releaseVersion: string;
    status: "active" | "retired";
  }>;
}>;

export type FirebaseDomainRequester = Pick<
  ReturnTypeOfCreateFirebaseDomainApi,
  "request"
>;

export function recruitmentIdempotencyKey(
  scope: string,
  actorId: string,
  payload: unknown,
): string {
  return createHash("sha256")
    .update(`${scope}\u001f${actorId}\u001f${JSON.stringify(payload)}`)
    .digest("hex");
}

export function createFirebaseRecruitmentApi(
  domainApi: FirebaseDomainRequester,
  firebaseSessionCookie: string,
  options: { organizationId?: string | null } = {},
) {
  const request = async <ResponseBody>(
    path: `/${string}`,
    requestOptions: {
      method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
      body?: unknown;
    } = {},
  ) => {
    const result = await domainApi.request<ResponseBody>({
      path,
      firebaseSessionCookie,
      ...requestOptions,
    });
    // Every recruitment write can move a count on the HM overview or the
    // client dashboard. Rotating the org generation here means a new route
    // cannot forget to invalidate the screen aggregates.
    if (requestOptions.method && requestOptions.method !== "GET") {
      await invalidateOrganizationScreenCaches(options.organizationId);
    }
    return result;
  };

  return {
    getCandidateWorkspace() {
      return request<FirebaseCandidateWorkspaceItem[]>("/v1/candidate/workspace");
    },
    listCampaigns(organizationId: string, limit = 100) {
      return request<{ items: FirebaseCampaign[]; nextCursor: string | null }>(
        `/v1/campaigns?organizationId=${encodeURIComponent(organizationId)}&limit=${limit}`,
      );
    },
    getCampaign(campaignId: string) {
      return request<FirebaseCampaignWorkspace>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}`,
      );
    },
    getCampaignTeam(campaignId: string) {
      return request<HiringManagerCampaignTeam>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/team`,
      );
    },
    addCampaignHelper(campaignId: string, membershipId: string) {
      return request<{ changed: boolean }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/helpers/${encodeURIComponent(membershipId)}`,
        { method: "PUT" },
      );
    },
    removeCampaignHelper(campaignId: string, membershipId: string) {
      return request<{ changed: boolean }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/helpers/${encodeURIComponent(membershipId)}`,
        { method: "DELETE" },
      );
    },
    addCampaignAssessor(campaignId: string, email: string) {
      return request<{
        outcome: "added" | "invited";
        emailed: boolean;
        changed: boolean;
        /** Null unless they were `emailed` an invitation just now. */
        token: string | null;
      }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/assessors`,
        { method: "POST", body: { email } },
      );
    },
    removeCampaignAssessor(campaignId: string, assessorId: string) {
      return request<{ changed: boolean }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/assessors/${encodeURIComponent(assessorId)}`,
        { method: "DELETE" },
      );
    },
    createCampaign(body: Record<string, unknown>) {
      return request<{
        campaignId: string;
        status: "draft";
        version: number;
        alreadyCreated: boolean;
      }>(
        "/v1/campaigns",
        { method: "POST", body },
      );
    },
    updateCampaign(campaignId: string, body: Record<string, unknown>) {
      return request<{ version: number; alreadyApplied: boolean }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}`,
        { method: "PATCH", body },
      );
    },
    archiveCampaign(campaignId: string, body: Record<string, unknown>) {
      return request<{ version: number; alreadyApplied: boolean }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/archive`,
        { method: "POST", body },
      );
    },
    replaceAssessmentStack(campaignId: string, body: Record<string, unknown>) {
      return request<{ campaignId: string; version: number; alreadyApplied: boolean }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/assessment-stack`,
        { method: "PUT", body },
      );
    },
    goLive(campaignId: string, body: Record<string, unknown>) {
      return request<{ version: number; alreadyApplied: boolean }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/go-live`,
        { method: "POST", body },
      );
    },
    listSessions(organizationId: string, limit = 100) {
      return request<{ items: FirebaseSession[]; nextCursor: string | null }>(
        `/v1/sessions?organizationId=${encodeURIComponent(organizationId)}&limit=${limit}`,
      );
    },
    getSession(sessionId: string) {
      return request<FirebaseSession>(
        `/v1/sessions/${encodeURIComponent(sessionId)}`,
      );
    },
    revealSessionAccessCode(sessionId: string) {
      return request<{ accessCode: string; sessionId: string }>(
        `/v1/sessions/${encodeURIComponent(sessionId)}/join-material`,
      );
    },
    createSession(campaignId: string, body: Record<string, unknown>) {
      return request<{
        sessionId: string;
        accessCode: string;
        alreadyCreated: boolean;
      }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/sessions`,
        { method: "POST", body },
      );
    },
    updateSession(sessionId: string, body: Record<string, unknown>) {
      return request<{ version: number; alreadyApplied: boolean }>(
        `/v1/sessions/${encodeURIComponent(sessionId)}`,
        { method: "PATCH", body },
      );
    },
    transitionSession(sessionId: string, body: Record<string, unknown>) {
      return request<{ version: number; alreadyApplied: boolean }>(
        `/v1/sessions/${encodeURIComponent(sessionId)}/status`,
        { method: "POST", body },
      );
    },
    linkAccessCode(body: { accessCode: string; idempotencyKey: string }) {
      return request<{
        assignmentId: string;
        sessionId: string;
        alreadyLinked: boolean;
      }>("/v1/sessions/access-code/link", { method: "POST", body });
    },
    listAssignments(campaignId: string, limit = 100) {
      return request<{ items: FirebaseAssignment[]; nextCursor: string | null }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/assignments?limit=${limit}`,
      );
    },
    getAssignment(assignmentId: string) {
      return request<{
        assignment: FirebaseAssignment;
        decisions: Array<{
          id: string;
          actorUserId: string;
          decision: "progress" | "hold" | "reject" | "hire" | "reopen";
          /** Whose decision it was. Clients used to decide too. */
          decisionStage?: "hm_screening" | "client_hiring";
          rationale: string;
          createdAt: string;
        }>;
        notes: Array<{
          id: string;
          actorUserId: string;
          actorName: string;
          actorPortalRole: "hiring_manager" | "client" | "admin";
          visibility: "organization" | "internal";
          content: string;
          createdAt: string;
          /** Neither is sent by servers from before notes could be edited. */
          editedAt?: string | null;
          earlier?: Array<{ content: string; createdAt: string }>;
        }>;
        adjustment: unknown | null;
        /** Where recruitment is with them. Null unless they were passed on. */
        hiring: HiringStepRecord | null;
        /** Whether anyone at the client can see final candidates. For hiring managers. */
        hasRecruitment?: boolean;
        /** Whether they can email candidates they've rejected. For hiring managers. */
        rejectionEmailsOn?: boolean;
        /** Every assessment in the campaign. Only for clients who can see reports. */
        assessmentStack?: FirebaseCampaignWorkspace["assessmentStack"];
      }>(`/v1/assignments/${encodeURIComponent(assignmentId)}`);
    },
    createAssignment(campaignId: string, body: Record<string, unknown>) {
      return request<{ assignmentId: string; alreadyCreated: boolean }>(
        `/v1/campaigns/${encodeURIComponent(campaignId)}/assignments`,
        { method: "POST", body },
      );
    },
    updateAssignment(assignmentId: string, body: Record<string, unknown>) {
      return request<{ version: number; alreadyApplied: boolean }>(
        `/v1/assignments/${encodeURIComponent(assignmentId)}`,
        { method: "PATCH", body },
      );
    },
    unlockAssignment(
      assignmentId: string,
      body: { idempotencyKey: string },
    ) {
      return request<{ version: number; alreadyUnlocked: boolean }>(
        `/v1/assignments/${encodeURIComponent(assignmentId)}/unlock`,
        { method: "POST", body },
      );
    },
    resendAssignmentInvitation(
      assignmentId: string,
      body: { idempotencyKey: string },
    ) {
      return request<{ assignmentId: string; alreadyQueued: boolean }>(
        `/v1/assignments/${encodeURIComponent(assignmentId)}/invitation/resend`,
        { method: "POST", body },
      );
    },
    addDecision(assignmentId: string, body: Record<string, unknown>) {
      return request<{ decisionId: string; alreadyCreated: boolean }>(
        `/v1/assignments/${encodeURIComponent(assignmentId)}/decisions`,
        { method: "POST", body },
      );
    },
    /** `changed` is false if a colleague got there first. */
    setHiringStep(
      assignmentId: string,
      body: { step: HiringStep; reason?: NotProceedingReason },
    ) {
      return request<{ steps: HiringStepRecord[]; changed: boolean }>(
        `/v1/assignments/${encodeURIComponent(assignmentId)}/hiring-steps`,
        { method: "POST", body },
      );
    },
    /** Lets them take an assessment again after it stopped. */
    giveAnotherGo(assignmentId: string, body: { attemptId: string; reason: string }) {
      return request<{ given: true }>(
        `/v1/assignments/${encodeURIComponent(assignmentId)}/another-go`,
        { method: "POST", body },
      );
    },
    getRejectionEmailTemplate() {
      return request<RejectionMessage>("/v1/rejection-emails/template");
    },
    sendRejectionEmails(body: RejectionMessage & { assignmentIds: string[] }) {
      return request<RejectionEmailResult>("/v1/rejection-emails", {
        method: "POST",
        body,
      });
    },
    retryRejectionEmail(assignmentId: string) {
      return request<{ queued: boolean }>(
        `/v1/rejection-emails/${encodeURIComponent(assignmentId)}/retry`,
        { method: "POST", body: {} },
      );
    },
    addNote(assignmentId: string, body: Record<string, unknown>) {
      return request<{ noteId: string; alreadyCreated: boolean }>(
        `/v1/assignments/${encodeURIComponent(assignmentId)}/notes`,
        { method: "POST", body },
      );
    },
    editNote(assignmentId: string, noteId: string, body: { content: string }) {
      return request<{ noteId: string; editedAt: string }>(
        `/v1/assignments/${encodeURIComponent(assignmentId)}/notes/${encodeURIComponent(noteId)}/edits`,
        { method: "POST", body },
      );
    },
    listAssessmentCatalogue() {
      return request<FirebaseAssessmentCatalogueItem[]>(
        "/v1/recruitment/assessment-catalogue",
      );
    },
  };
}
