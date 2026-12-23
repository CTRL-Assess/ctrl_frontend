import { NextResponse } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

/** Takes an assessor off the campaign. */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ campaignId: string; assessorId: string }> },
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { recruitment } = await requireFirebaseRecruitmentSession("hiring_manager");
    const { campaignId, assessorId } = await context.params;
    return NextResponse.json({
      data: await recruitment.removeCampaignAssessor(campaignId, assessorId),
    });
  } catch (error) {
    return handleBffRouteError(error, "They could not be removed");
  }
}
