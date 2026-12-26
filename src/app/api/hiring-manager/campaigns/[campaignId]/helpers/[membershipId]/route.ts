import { NextResponse } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

type Context = { params: Promise<{ campaignId: string; membershipId: string }> };

async function changeHelper(
  request: Request,
  context: Context,
  change: "addCampaignHelper" | "removeCampaignHelper",
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    const { campaignId, membershipId } = await context.params;
    return NextResponse.json({
      data: await recruitment[change](campaignId, membershipId),
    });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't change the helpers");
  }
}

export async function PUT(request: Request, context: Context) {
  return changeHelper(request, context, "addCampaignHelper");
}

export async function DELETE(request: Request, context: Context) {
  return changeHelper(request, context, "removeCampaignHelper");
}
