import { NextResponse } from "next/server";
import { handleBffRouteError } from "@/lib/auth/bff-session";
import {
  campaignStatus,
  requireFirebaseRecruitmentSession,
  toClientCampaign,
} from "@/lib/firebase-recruitment-bff";

export async function GET() {
  try {
    const { context, recruitment } =
      await requireFirebaseRecruitmentSession("client");
    if (!context.organizationId) {
      return NextResponse.json({ error: "Organisation membership is required" }, { status: 403 });
    }
    const result = await recruitment.listCampaigns(context.organizationId);
    const data = result.items
      .filter((campaign) => campaignStatus(campaign.status) === "Live")
      .map((campaign) => toClientCampaign(campaign));
    return NextResponse.json({ data });
  } catch (error) {
    return handleBffRouteError(error, "Campaigns could not be loaded");
  }
}
