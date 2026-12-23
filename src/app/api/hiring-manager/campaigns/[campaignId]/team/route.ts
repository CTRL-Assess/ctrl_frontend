import { NextResponse } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";

/** Who owns the campaign, who helps, and who the owner could ask. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ campaignId: string }> },
) {
  try {
    const { recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    const { campaignId } = await context.params;
    return NextResponse.json(
      { data: await recruitment.getCampaignTeam(campaignId) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleBffRouteError(error, "The people on this campaign could not be loaded");
  }
}
