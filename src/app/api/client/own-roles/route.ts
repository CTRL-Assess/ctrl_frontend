import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { attachNewRole } from "@/lib/auth/new-role-session";
import { bothRolesResponse, requireFirebaseTenancySession } from "@/lib/firebase-tenancy-bff";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const ownRoleSchema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("hiring_manager"),
    seatNumber: z.number().int().positive(),
    allowBothRoles: z.boolean().optional(),
  }),
  z.object({ role: z.literal("assessor") }),
]);

/** An owner gives themselves another role. There's no email: they have it straight away. */
export async function POST(request: NextRequest) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const auth = await requireFirebaseTenancySession("client");
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: "client:own-role",
      actorId: auth.session.user.id,
      limit: 10,
    });
    if (rateLimited) return rateLimited;

    const input = ownRoleSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json({ error: "Choose a role, and a seat if it needs one." }, { status: 400 });
    }
    const { membershipId } = await auth.tenancy.addOwnRole(auth.context.organizationId!, input.data);
    return await attachNewRole(
      NextResponse.json({ data: { roleId: membershipId } }, { status: 201 }),
      auth,
    );
  } catch (error) {
    // The backend only lets owners do this, so whoever is asked can allow it.
    return bothRolesResponse(error, true) ?? handleBffRouteError(error, "We couldn't give you that role");
  }
}
