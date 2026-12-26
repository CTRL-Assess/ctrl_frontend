import { NextRequest, NextResponse } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireClientArea } from "@/lib/client/require-area";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { createFirebaseScreenApi } from "@/lib/firebase-screen-api";
import { resolvePortalOrgGenerationFromDomain } from "@/lib/portal-cache-invalidation";
import {
  PORTAL_USER_SCOPED_TTL_MS,
  portalClientSharedCandidatesCacheKeyWithGeneration,
} from "@/lib/portal-cache-keys";
import { portalServerCacheGetOrSet } from "@/lib/portal-server-cache";
import { rejectRateLimitedPortalRead } from "@/lib/security/api-rate-limit";

export async function GET(request: NextRequest) {
  try {
    const { cacheOwner, context, domainApi, firebaseSessionCookie } =
      await requireFirebaseRecruitmentSession("client");
    requireClientArea(context, "final_candidates");
    if (!context.organizationId) {
      return NextResponse.json(
        { error: "You need to belong to an organisation to do this" },
        { status: 403 },
      );
    }

    const rateLimited = await rejectRateLimitedPortalRead(request, {
      scope: "client-shared-candidates",
      actorId: context.firebaseUid,
      organizationId: context.organizationId,
    });
    if (rateLimited) return rateLimited;

    const generation = await resolvePortalOrgGenerationFromDomain({
      organizationId: context.organizationId,
      domainApi,
      firebaseSessionCookie,
    });

    const data = await portalServerCacheGetOrSet(
      portalClientSharedCandidatesCacheKeyWithGeneration(
        cacheOwner,
        generation,
      ),
      PORTAL_USER_SCOPED_TTL_MS,
      async () => {
        const screens = createFirebaseScreenApi(domainApi, firebaseSessionCookie);
        const aggregate = await screens.getClientSharedCandidates();
        return aggregate.items;
      },
    );

    return NextResponse.json({ data });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load the candidates");
  }
}
