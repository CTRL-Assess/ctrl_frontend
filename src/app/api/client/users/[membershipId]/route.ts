import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import {
  bothRolesResponse,
  clientAreasSchema,
  requireFirebaseTenancySession,
} from "@/lib/firebase-tenancy-bff";
import { portalUserContextCacheKey } from "@/lib/firebase-user-context-cache";
import { portalServerCacheDel } from "@/lib/portal-server-cache";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const accessSchema = z.object({
  areas: clientAreasSchema,
  owner: z.boolean().optional(),
  allowBothRoles: z.boolean().optional(),
});

type RouteContext = { params: Promise<{ membershipId: string }> };

/** Changes what a client user can open. */
export async function PUT(request: NextRequest, route: RouteContext) {
  let isOwner = false;
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { cacheOwner, context, tenancy } =
      await requireFirebaseTenancySession("client");
    isOwner = context.membershipRole === "client_owner";
    const input = accessSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json(
        { error: "Choose at least one thing they can open." },
        { status: 400 },
      );
    }
    const { membershipId } = await route.params;
    const data = await tenancy.setClientAreas(
      context.organizationId!,
      membershipId,
      input.data,
    );
    // Owners can change themselves, and should see it straight away.
    if (membershipId === context.roleId) {
      await portalServerCacheDel(portalUserContextCacheKey(cacheOwner));
    }
    return NextResponse.json({ data });
  } catch (error) {
    return (
      bothRolesResponse(error, isOwner) ??
      handleBffRouteError(error, "We couldn't change their access")
    );
  }
}

/** Takes away someone's access to this client. */
export async function DELETE(request: NextRequest, route: RouteContext) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { context, tenancy } = await requireFirebaseTenancySession("client");
    const { membershipId } = await route.params;
    await tenancy.releaseSeatMembership(context.organizationId!, membershipId);
    return NextResponse.json({ data: { membershipId } });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't remove them");
  }
}
