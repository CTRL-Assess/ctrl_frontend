import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";

import { requireFirebaseSession } from "@/lib/auth/firebase-bff-session";
import { CLIENT_AREAS, type ClientArea } from "@/lib/client/areas";
import { CloudRunDomainError } from "@/lib/cloud-run-bff-client";
import {
  createFirebaseTenancyApi,
  type FirebaseClientTeamWorkspace,
  type FirebaseInvitation,
  type FirebaseSeat,
} from "@/lib/firebase-tenancy-api";
import { getCachedDomainUserContext } from "@/lib/firebase-user-context-cache";
import type { ClientAccessCode } from "@/types/client-portal";

export async function requireFirebaseTenancySession(
  ...roles: Array<"candidate" | "hiring_manager" | "client" | "admin">
) {
  const auth = await requireFirebaseSession(...roles);
  const context = await getCachedDomainUserContext({
    cacheOwner: auth.cacheOwner,
    load: () => auth.domainApi.getUserContext(auth.firebaseSessionCookie),
  });
  if (context.accountStatus !== "active") {
    throw new Error("This account isn't active");
  }
  if (!context.organizationId && context.portalRole !== "admin") {
    throw new Error("You need to belong to an organisation to do this");
  }
  return {
    ...auth,
    context,
    tenancy: createFirebaseTenancyApi(
      auth.domainApi,
      auth.firebaseSessionCookie,
      { organizationId: context.organizationId ?? null },
    ),
  };
}

export const clientAreasSchema = z
  .array(z.enum(CLIENT_AREAS.map(({ key }) => key) as [ClientArea, ...ClientArea[]]))
  .min(1);

/**
 * The backend refused because one person would pass candidates on and receive
 * them. Only the client's owner can agree to that.
 */
export function bothRolesResponse(error: unknown, isOwner: boolean) {
  if (!(error instanceof CloudRunDomainError) || error.code !== "BothRolesError") {
    return null;
  }
  return NextResponse.json(
    { error: error.detail, code: "both_roles", canAllow: isOwner },
    { status: 409 },
  );
}

function seatById(workspace: FirebaseClientTeamWorkspace) {
  return new Map(workspace.seats.map((seat) => [seat.id, seat] as const));
}

export function toClientAccessCodes(
  workspace: FirebaseClientTeamWorkspace,
): ClientAccessCode[] {
  const seats = seatById(workspace);
  const invitationsById = new Map(
    workspace.invitations.map((invitation) => [invitation.id, invitation] as const),
  );

  const reservedCodes = workspace.seats
    .filter((seat) => seat.status === "reserved" && seat.pendingInvitationId)
    .map((seat) => {
      const invitation = invitationsById.get(seat.pendingInvitationId!);
      return toAccessCodeFromInvitation(invitation, seat);
    })
    .filter((value): value is ClientAccessCode => Boolean(value));

  const availableCodes = workspace.seats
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

  return [...reservedCodes, ...availableCodes];
}

function toAccessCodeFromInvitation(
  invitation: FirebaseInvitation | undefined,
  seat: FirebaseSeat,
): ClientAccessCode | null {
  if (!invitation || invitation.status !== "pending") return null;
  return {
    documentId: invitation.id,
    expiresAt: invitation.expiresAt,
    status: "reserved",
    targetRole: "hiring_manager",
    createdAt: invitation.createdAt,
    invitedEmail: invitation.email,
    seatNumber: seat.seatNumber,
    seatLabel: seat.seatLabel ?? `Seat ${seat.seatNumber}`,
  };
}

export function defaultInvitationExpiry(): string {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
}
