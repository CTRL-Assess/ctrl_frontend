import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import {
  bothRolesResponse,
  clientAreasSchema,
  defaultInvitationExpiry,
  requireFirebaseTenancySession,
} from "@/lib/firebase-tenancy-bff";
import { invitationAcceptUrl } from "@/lib/public-app-urls";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const inviteSchema = z.discriminatedUnion("owner", [
  z.object({ email: z.string().trim().email(), owner: z.literal(true) }),
  z.object({
    email: z.string().trim().email(),
    owner: z.literal(false),
    areas: clientAreasSchema,
    allowBothRoles: z.boolean().optional(),
  }),
]);

/** Invites someone to the client portal. */
export async function POST(request: NextRequest) {
  let isOwner = false;
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { session, context, tenancy } =
      await requireFirebaseTenancySession("client");
    isOwner = context.membershipRole === "client_owner";
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: "client:user-invite",
      actorId: session.user.id,
      limit: 10,
    });
    if (rateLimited) return rateLimited;

    const input = inviteSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json(
        { error: "Enter an email address and choose what they can open." },
        { status: 400 },
      );
    }
    const { email, owner, ...access } = input.data;
    const { token, alreadyPending } = await tenancy.createInvitation({
      organizationId: context.organizationId!,
      email,
      role: owner ? "client_owner" : "client_admin",
      expiresAt: defaultInvitationExpiry(),
      ...access,
    });
    if (alreadyPending || !token) {
      return NextResponse.json(
        {
          error:
            "They already have an invitation. To send a new one or change what they can open, cancel it first.",
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { data: { inviteAcceptUrl: invitationAcceptUrl(request, token, email) } },
      { status: 201 },
    );
  } catch (error) {
    return (
      bothRolesResponse(error, isOwner) ??
      handleBffRouteError(error, "The invitation could not be sent")
    );
  }
}
