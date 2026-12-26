import { NextResponse } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseTenancySession } from "@/lib/firebase-tenancy-bff";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const moveSchema = z.object({ toSeatId: z.string().uuid() });

/** Gives every campaign of one hiring manager's seat to another's. */
export async function POST(
  request: Request,
  context: { params: Promise<{ seatId: string }> },
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { context: authContext, tenancy } =
      await requireFirebaseTenancySession("client");
    if (!authContext.organizationId) {
      return NextResponse.json(
        { error: "You need to belong to an organisation to do this" },
        { status: 403 },
      );
    }
    const input = moveSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json(
        { error: "Choose who takes over the campaigns." },
        { status: 400 },
      );
    }
    const { seatId } = await context.params;
    return NextResponse.json({
      data: await tenancy.moveCampaigns(
        authContext.organizationId,
        seatId,
        input.data.toSeatId,
      ),
    });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't move the campaigns");
  }
}
