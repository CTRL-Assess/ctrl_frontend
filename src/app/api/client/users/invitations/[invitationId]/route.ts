import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseTenancySession } from "@/lib/firebase-tenancy-bff";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

/** Cancels an invitation that hasn't been accepted. */
export async function DELETE(
  request: NextRequest,
  route: { params: Promise<{ invitationId: string }> },
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { context, tenancy } = await requireFirebaseTenancySession("client");
    const { invitationId } = await route.params;
    return NextResponse.json({
      data: await tenancy.revokeInvitation(context.organizationId!, invitationId),
    });
  } catch (error) {
    return handleBffRouteError(error, "The invitation could not be cancelled");
  }
}
