import { NextResponse } from "next/server";

import { requireFirebaseSession } from "@/lib/auth/firebase-bff-session";
import { handleBffRouteError } from "@/lib/auth/bff-session";
import type { AssessorCampaign } from "@/types/assessor.types";

/** The campaigns the signed-in assessor interviews for. */
export async function GET() {
  try {
    const { domainApi, firebaseSessionCookie } = await requireFirebaseSession("assessor");
    return NextResponse.json(
      {
        data: await domainApi.request<AssessorCampaign[]>({
          path: "/v1/assessor/campaigns",
          firebaseSessionCookie,
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleBffRouteError(error, "Your campaigns could not be loaded");
  }
}
