import "server-only";

import {
  createFirebaseRecruitmentApi,
  type FirebaseCampaign,
  type FirebaseDomainRequester,
} from "@/lib/firebase-recruitment-api";
import { campaignStatus, toClientCampaign } from "@/lib/firebase-recruitment-bff";
import type { FirebaseClientDashboard } from "@/lib/firebase-screen-api";
import type { ReturnTypeOfCreateFirebaseDomainApi } from "@/lib/firebase-domain-api-types";
import type {
  ClientAccessCode,
  ClientDashboardSummary,
  ClientHiringManagerSeat,
  ClientOverviewData,
  ClientOutreachTemplateKey,
  ClientOutreachTemplates,
} from "@/types/client-portal";
import type { ClientAuditLog } from "@/types/client-portal";

export type FirebaseOrganization = Readonly<{
  id: string;
  legalName: string;
  status: "active" | "suspended" | "closed";
  createdAt: string;
  updatedAt: string;
}>;

export type FirebaseClientTeamWorkspace = Readonly<{
  organization: FirebaseOrganization;
  seats: Array<{
    id: string;
    organizationId: string;
    seatNumber: number;
    seatLabel: string | null;
    status: "available" | "reserved" | "occupied" | "disabled";
    pendingInvitationId: string | null;
    activeMembershipId: string | null;
  }>;
  memberships: Array<{
    id: string;
    userId: string;
    organizationId: string;
    seatId: string | null;
    role: "hiring_manager" | "client_owner" | "client_admin";
    status: "active" | "revoked";
    displayName: string | null;
    email: string | null;
    createdAt: string;
    revokedAt: string | null;
  }>;
  invitations: Array<{
    id: string;
    organizationId: string;
    seatId: string | null;
    role: "hiring_manager" | "client_owner" | "client_admin";
    status: "pending" | "accepted" | "revoked" | "expired";
    email: string;
    expiresAt: string;
    createdAt: string;
  }>;
  entitlements: Array<{
    id: string;
    organizationId: string;
    entitlementKey: "hiring_manager_seats";
    quantity: number;
    source: "administrator" | "contract";
    status: "active" | "expired" | "revoked";
    validFrom: string;
    validUntil: string | null;
  }>;
  seatSummary: {
    limit: number;
    used: number;
    available: number;
    reserved: number;
  };
}>;

export type FirebaseOrganizationAuditEvent = Readonly<{
  id: string;
  actorUserId: string | null;
  actorFirebaseUid: string | null;
  actorDisplayName: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  organizationId: string | null;
  occurredAt: string;
}>;

type DomainRequester = Pick<
  ReturnTypeOfCreateFirebaseDomainApi,
  "request"
>;

export function createFirebaseClientPortalApi(
  domainApi: DomainRequester,
  firebaseSessionCookie: string,
) {
  const request = <ResponseBody>(
    path: `/${string}`,
    options: {
      method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
      body?: unknown;
    } = {},
  ) =>
    domainApi.request<ResponseBody>({
      path,
      firebaseSessionCookie,
      ...options,
    });

  return {
    getOrganization(organizationId: string) {
      return request<FirebaseOrganization>(
        `/v1/organizations/${encodeURIComponent(organizationId)}`,
      );
    },
    getTeamWorkspace(organizationId: string) {
      return request<FirebaseClientTeamWorkspace>(
        `/v1/organizations/${encodeURIComponent(organizationId)}/workspace`,
      );
    },
    listAuditEvents(
      organizationId: string,
      options: { limit?: number; audience?: "hiring_manager" | "client" | "admin" } = {},
    ) {
      const limit = options.limit ?? 100;
      const audienceQuery = options.audience
        ? `&audience=${encodeURIComponent(options.audience)}`
        : "";
      return request<FirebaseOrganizationAuditEvent[]>(
        `/v1/organizations/${encodeURIComponent(organizationId)}/audit-events?limit=${limit}${audienceQuery}`,
      );
    },
    getOutreachTemplates(assignmentId: string) {
      return request<ClientOutreachTemplates>(
        `/v1/assignments/${encodeURIComponent(assignmentId)}/outreach-templates`,
      );
    },
    sendOutreachMessage(
      assignmentId: string,
      body: {
        subject: string;
        body: string;
        templateKey?: ClientOutreachTemplateKey;
        idempotencyKey: string;
      },
    ) {
      return request<{
        sent: string[];
        failed: string[];
        alreadyQueued: boolean;
      }>(`/v1/assignments/${encodeURIComponent(assignmentId)}/outreach`, {
        method: "POST",
        body,
      });
    },
  };
}

export function toClientAuditLogs(
  events: readonly FirebaseOrganizationAuditEvent[],
): ClientAuditLog[] {
  return events.map((event) => ({
    id: event.id,
    actorUserId: event.actorUserId ?? "system",
    actorRole: "staff",
    actionType: event.action,
    resource: event.resourceType,
    resourceId: event.resourceId,
    metadata: null,
    occurredAt: event.occurredAt,
    createdAt: event.occurredAt,
    actorDisplayName: event.actorDisplayName ?? undefined,
    clientDisplayName: null,
    resourceDisplayName: event.resourceType,
    metadataResolved: undefined,
    summary: `${event.action} on ${event.resourceType}`,
  }));
}

function toAccessCodes(
  workspace: FirebaseClientTeamWorkspace,
): ClientAccessCode[] {
  const invitationsById = new Map(
    workspace.invitations.map((invitation) => [invitation.id, invitation] as const),
  );

  const reservedFromInvites = workspace.seats
    .filter((seat) => seat.status === "reserved" && seat.pendingInvitationId)
    .flatMap((seat) => {
      const invitation = invitationsById.get(seat.pendingInvitationId!);
      if (!invitation || invitation.status !== "pending") return [];
      const code: ClientAccessCode = {
        documentId: invitation.id,
        expiresAt: invitation.expiresAt,
        status: "reserved",
        targetRole: "hiring_manager",
        createdAt: invitation.createdAt,
        invitedEmail: invitation.email,
        seatNumber: seat.seatNumber,
        seatLabel: seat.seatLabel ?? `Seat ${seat.seatNumber}`,
      };
      return [code];
    });

  const pendingWithoutSeat = workspace.invitations
    .filter(
      (invitation) =>
        invitation.status === "pending" &&
        invitation.role === "hiring_manager" &&
        !reservedFromInvites.some((code) => code.documentId === invitation.id),
    )
    .map((invitation) => {
      const seat = workspace.seats.find((item) => item.id === invitation.seatId);
      return {
        documentId: invitation.id,
        expiresAt: invitation.expiresAt,
        status: "reserved",
        targetRole: "hiring_manager" as const,
        createdAt: invitation.createdAt,
        invitedEmail: invitation.email,
        seatNumber: seat?.seatNumber ?? null,
        seatLabel: seat?.seatLabel ?? null,
      } satisfies ClientAccessCode;
    });

  // Available seats must appear as invite slots so the client UI does not fall
  // back to the legacy "Generate invite key" access-code flow.
  const availableSlots = workspace.seats
    .filter((seat) => seat.status === "available")
    .map(
      (seat) =>
        ({
          documentId: seat.id,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          status: "available",
          targetRole: "hiring_manager",
          invitedEmail: null,
          seatNumber: seat.seatNumber,
          seatLabel: seat.seatLabel ?? `Seat ${seat.seatNumber}`,
        }) satisfies ClientAccessCode,
    );

  return [...reservedFromInvites, ...pendingWithoutSeat, ...availableSlots];
}

function toHiringManagers(
  workspace: FirebaseClientTeamWorkspace,
  campaigns: readonly FirebaseCampaign[],
): ClientHiringManagerSeat[] {
  return workspace.memberships
    .filter((membership) => membership.role === "hiring_manager")
    .map((membership) => {
      const seat = workspace.seats.find((item) => item.id === membership.seatId);
      const ownedCampaigns =
        campaignOwner(workspace, membership.seatId)?.id === membership.id
          ? campaigns.filter(
              (campaign) =>
                campaign.ownerSeatId === membership.seatId &&
                campaignStatus(campaign.status) !== "Archived",
            )
          : [];
      return {
        documentId: membership.id,
        name:
          membership.displayName ||
          membership.email ||
          "Hiring manager",
        email: membership.email || "No email recorded",
        status: membership.status === "active" ? "active" : "previous",
        createdAt: membership.createdAt,
        seatId: membership.seatId,
        seatNumber: seat?.seatNumber ?? null,
        seatLabel: seat?.seatLabel ?? null,
        accessCodeDocumentId: seat?.pendingInvitationId ?? null,
        candidatesOnboarded: 0,
        campaigns: ownedCampaigns.map((campaign) => ({
          documentId: campaign.id,
          name: campaign.title,
          jobRole: campaign.jobRole,
          campaignStatus: campaignStatus(campaign.status),
          candidatesOnboarded: 0,
        })),
      } satisfies ClientHiringManagerSeat;
    });
}

/** Who has a seat, or had it last. Campaigns belong to the seat. */
function campaignOwner(
  workspace: Pick<FirebaseClientTeamWorkspace, "memberships">,
  seatId: string | null,
) {
  if (!seatId) return undefined;
  return workspace.memberships
    .filter((membership) => membership.seatId === seatId)
    .sort(
      (left, right) =>
        Number(right.status === "active") - Number(left.status === "active") ||
        (right.revokedAt ?? "").localeCompare(left.revokedAt ?? ""),
    )[0];
}

/** Name of the hiring manager holding the seat that owns a campaign. */
export function campaignOwnerName(
  workspace: Pick<FirebaseClientTeamWorkspace, "memberships">,
  ownerSeatId: string,
): string {
  const owner = campaignOwner(workspace, ownerSeatId);
  return owner?.displayName || owner?.email || "Hiring manager";
}

export function toClientOverviewFromScreen(
  dashboard: FirebaseClientDashboard,
): ClientOverviewData {
  // Clients see live campaigns only, not drafts or deleted ones.
  const campaigns = dashboard.campaigns.filter(
    (campaign) => campaignStatus(campaign.status) === "Live",
  );
  return {
    summary: toClientDashboardSummary(
      dashboard.workspace,
      dashboard.releasedAssignmentCount,
    ),
    campaigns: campaigns.map((campaign) =>
      toClientCampaign(
        campaign,
        dashboard.assessmentStacks
          ? { assessmentStack: dashboard.assessmentStacks[campaign.id] ?? [] }
          : undefined,
        campaignOwnerName(dashboard.workspace, campaign.ownerSeatId),
      ),
    ),
    accessCodes: toAccessCodes(dashboard.workspace),
    hiringManagers: toHiringManagers(dashboard.workspace, campaigns),
  };
}

export function toClientDashboardSummary(
  workspace: FirebaseClientTeamWorkspace,
  pendingReviewCount: number,
): ClientDashboardSummary {
  const seatEntitlement = workspace.entitlements.find(
    (entitlement) =>
      entitlement.entitlementKey === "hiring_manager_seats" &&
      entitlement.status === "active",
  );
  return {
    client: {
      documentId: workspace.organization.id,
      name: workspace.organization.legalName,
      features: null,
      stripeCustomerId: null,
      stripeSubscriptionId: null,
    },
    seats: {
      limit: workspace.seatSummary.limit,
      used: workspace.seatSummary.used,
      available: workspace.seatSummary.available,
    },
    availableAccessCodes: toAccessCodes(workspace).filter(
      (code) => code.status === "available" || code.status === "reserved",
    ).length,
    candidatesPendingReview: pendingReviewCount,
    activeContract: seatEntitlement
      ? {
          documentId: seatEntitlement.id,
          seatCount: seatEntitlement.quantity,
          startDate: seatEntitlement.validFrom,
          endDate: seatEntitlement.validUntil ?? undefined,
          status: seatEntitlement.status,
          tier: seatEntitlement.source,
          minimumContractedSeats: seatEntitlement.quantity,
          notes: null,
        }
      : null,
  };
}


