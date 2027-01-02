import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { attachNewRole } from "@/lib/auth/new-role-session";
import { createFirebaseTenancyApi } from "@/lib/firebase-tenancy-api";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { invitationAcceptUrl } from "@/lib/public-app-urls";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";
import type { AddedCampaignAssessor } from "@/types/hiring-manager.types";

const assessorSchema = z.union([
  z.object({ self: z.literal(true) }),
  z.object({ email: z.string().trim().toLowerCase().email() }),
]);

/**
 * Puts someone on the campaign as an assessor, inviting them if they're new.
 * A hiring manager adding themselves becomes an assessor first, with no email.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ campaignId: string }> },
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const auth = await requireFirebaseRecruitmentSession("hiring_manager");
    const { session, context: me, domainApi, firebaseSessionCookie, recruitment } = auth;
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
    const self = "self" in input.data;
    const email = "self" in input.data ? me.email : input.data.email;
    if (!email) {
      return NextResponse.json({ error: "We couldn't find your email address." }, { status: 400 });
    }
    if (self) {
      // Asked again, as the copy above can be a little old.
      const { organizationId, roles = [] } = await domainApi.getUserContext(firebaseSessionCookie);
      if (!roles.some((role) => role.portalRole === "assessor" && role.organizationId === organizationId)) {
        await createFirebaseTenancyApi(domainApi, firebaseSessionCookie, { organizationId })
          .addOwnRole(organizationId!, { role: "assessor" });
      }
    }
    const { outcome, changed, token } = await recruitment.addCampaignAssessor(campaignId, email);
    const response = NextResponse.json({
      data: {
        outcome,
        changed,
        inviteAcceptUrl: token ? invitationAcceptUrl(request, token, email) : null,
      } satisfies AddedCampaignAssessor,
    });
    return self ? await attachNewRole(response, auth) : response;
  } catch (error) {
    return handleBffRouteError(error, "We couldn't add them");
  }
}
