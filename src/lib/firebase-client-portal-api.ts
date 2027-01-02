import "server-only";

import { toClientAreas } from "@/lib/client/areas";
import type { FirebaseClientDashboard } from "@/lib/firebase-screen-api";
import type { MembershipRole } from "@/lib/firebase-domain-api";
import type {
  FirebaseClientTeamWorkspace,
  FirebaseMembership,
  FirebaseOrganization,
} from "@/lib/firebase-tenancy-api";
import type { ReturnTypeOfCreateFirebaseDomainApi } from "@/lib/firebase-domain-api-types";
import type {
  ClientAccessCode,
  ClientDashboardSummary,
  ClientHiringManagerSeat,
  ClientOverviewData,
  ClientPerson,
  ClientPortalUser,
  ClientOutreachTemplateKey,
  ClientOutreachTemplates,
} from "@/types/client-portal";
import type { CandidateCounts } from "@/lib/activity-sentences";
import type { ClientAuditLog } from "@/types/client-portal";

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
  campaignId?: string | null;
  /** Only on a campaign's line for the day. */
  candidates?: CandidateCounts;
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
    listAuditEvents(
      organizationId: string,
      options: { limit?: number; audience?: "hiring_manager" | "client" | "admin"; candidateDays?: boolean } = {},
    ) {
      const limit = options.limit ?? 100;
      const audienceQuery = options.audience
        ? `&audience=${encodeURIComponent(options.audience)}`
        : "";
      const candidateQuery = options.candidateDays ? "&candidates=daily" : "";
      return request<FirebaseOrganizationAuditEvent[]>(
        `/v1/organizations/${encodeURIComponent(organizationId)}/audit-events?limit=${limit}${audienceQuery}${candidateQuery}`,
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
    campaignId: event.campaignId ?? null,
    candidates: event.candidates,
    metadata: null,
    occurredAt: event.occurredAt,
    createdAt: event.occurredAt,
    actorDisplayName: event.actorDisplayName ?? undefined,
    clientDisplayName: null,
    // The pages say what happened in words (lib/activity-sentences.ts).
    resourceDisplayName: null,
    metadataResolved: undefined,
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
  openCampaignsBySeatId: Readonly<Record<string, number>>,
): ClientHiringManagerSeat[] {
  return workspace.memberships
    .filter((membership) => membership.role === "hiring_manager")
    .map((membership) => {
      const seat = workspace.seats.find((item) => item.id === membership.seatId);
      const ownsTheSeatsCampaigns =
        campaignOwner(workspace, membership.seatId)?.id === membership.id;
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
        openCampaigns:
          ownsTheSeatsCampaigns && membership.seatId
            ? (openCampaignsBySeatId[membership.seatId] ?? 0)
            : 0,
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

/** People with one of these roles, then open invitations to one. */
function toPeople(
  workspace: FirebaseClientTeamWorkspace,
  roles: readonly MembershipRole[],
): Array<ClientPerson & Pick<FirebaseMembership, "role" | "areas">> {
  const members = workspace.memberships
    .filter(({ role, status }) => roles.includes(role) && status === "active")
    .map(({ id, displayName, email, role, areas }) => ({
      id,
      name: displayName || email || "Unnamed person",
      email: email || "No email recorded",
      invited: false,
      expired: false,
      role,
      areas,
    }));
  const invited = workspace.invitations
    .filter(({ role, status }) => roles.includes(role) && status === "pending")
    .map(({ id, email, expiresAt, role, areas }) => ({
      id,
      name: email,
      email,
      invited: true,
      expired: Date.parse(expiresAt) <= Date.now(),
      role,
      areas,
    }));
  return [...members, ...invited].sort(
    (left, right) =>
      Number(left.invited) - Number(right.invited) ||
      Number(right.role === "client_owner") - Number(left.role === "client_owner") ||
      left.name.localeCompare(right.name),
  );
}

/** Everyone who can open the client portal, owners first, then open invitations. */
const toPortalUsers = (workspace: FirebaseClientTeamWorkspace): ClientPortalUser[] =>
  toPeople(workspace, ["client_owner", "client_admin"]).map(({ role, areas, ...person }) => ({
    ...person,
    isOwner: role === "client_owner",
    // With an older backend, any owner can change another.
    isMainOwner: role === "client_owner" && !person.invited && (workspace.mainOwnerId === undefined || workspace.mainOwnerId === person.id),
    areas: toClientAreas(areas),
  }));

const toAssessors = (workspace: FirebaseClientTeamWorkspace): ClientPerson[] =>
  toPeople(workspace, ["assessor"]).map(({ role: _role, areas: _areas, ...person }) => person);

export function toClientOverviewFromScreen({
  organization,
  workspace,
  openCampaignsBySeatId,
  candidatesToReview,
}: FirebaseClientDashboard): ClientOverviewData {
  return {
    summary: toClientDashboardSummary(organization, workspace, candidatesToReview),
    accessCodes: workspace ? toAccessCodes(workspace) : [],
    hiringManagers: workspace
      ? toHiringManagers(workspace, openCampaignsBySeatId ?? {})
      : [],
    portalUsers: workspace ? toPortalUsers(workspace) : [],
    // Only `false` hides them: an older backend doesn't say.
    assessors: workspace && workspace.interviews !== false ? toAssessors(workspace) : [],
    canHaveAssessors: workspace?.interviews === true,
  };
}

function toClientDashboardSummary(
  organization: FirebaseOrganization,
  workspace: FirebaseClientTeamWorkspace | null,
  candidatesToReview: number | null,
): ClientDashboardSummary {
  const seatEntitlement = workspace?.entitlements.find(
    (entitlement) =>
      entitlement.entitlementKey === "hiring_manager_seats" &&
      entitlement.status === "active",
  );
  return {
    client: {
      documentId: organization.id,
      name: organization.legalName,
      features: null,
      stripeCustomerId: null,
      stripeSubscriptionId: null,
    },
    seats: workspace
      ? {
          limit: workspace.seatSummary.limit,
          used: workspace.seatSummary.used,
          available: workspace.seatSummary.available,
        }
      : null,
    candidatesToPickUp: candidatesToReview,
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
