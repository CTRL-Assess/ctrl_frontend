import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { invitationAcceptUrl } from "@/lib/public-app-urls";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";
import type { AddedCampaignAssessor } from "@/types/hiring-manager.types";

const assessorSchema = z.object({ email: z.string().trim().toLowerCase().email() });

/** Puts someone on the campaign as an assessor, inviting them if they're new. */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ campaignId: string }> },
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { session, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: "hm:assessor-add",
      actorId: session.user.id,
      limit: 30,
    });
    if (rateLimited) return rateLimited;

    const input = assessorSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    const { campaignId } = await context.params;
    const { email } = input.data;
    const { outcome, changed, token } = await recruitment.addCampaignAssessor(campaignId, email);
    return NextResponse.json({
      data: {
        outcome,
        changed,
        inviteAcceptUrl: token ? invitationAcceptUrl(request, token, email) : null,
      } satisfies AddedCampaignAssessor,
    });
  } catch (error) {
    return handleBffRouteError(error, "They could not be added");
  }
}
