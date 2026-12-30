import { NextResponse } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import {
  requireFirebaseRecruitmentSession,
  toHiringManagerCampaign,
  toHiringManagerCampaignDetail,
  toHiringManagerSession,
} from "@/lib/firebase-recruitment-bff";
import {
  createFirebaseScreenApi,
  toReportsByAssignmentId,
} from "@/lib/firebase-screen-api";
import { resolvePortalOrgGenerationFromDomain } from "@/lib/portal-cache-invalidation";
import {
  PORTAL_USER_SCOPED_TTL_MS,
  portalHmOverviewCacheKeyWithGeneration,
} from "@/lib/portal-cache-keys";
import { portalServerCacheGetOrSet } from "@/lib/portal-server-cache";
import { rejectRateLimitedPortalRead } from "@/lib/security/api-rate-limit";

export async function GET(request: Request) {
  try {
    const { cacheOwner, context, domainApi, firebaseSessionCookie } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    if (!context.organizationId) {
      return NextResponse.json(
        { error: "You need to belong to an organisation to do this" },
        { status: 403 },
      );
    }

    const rateLimited = await rejectRateLimitedPortalRead(request, {
      scope: "hm-overview",
      actorId: context.firebaseUid,
      organizationId: context.organizationId,
    });
    if (rateLimited) return rateLimited;

    const screens = createFirebaseScreenApi(domainApi, firebaseSessionCookie);
    const loadOverview = async () => {
      const overview = await screens.getHiringManagerOverview();
      const reportsByAssignmentId = toReportsByAssignmentId(overview.reports);
      // A deleted campaign leaves every list, with its sessions and candidates.
      const campaigns = overview.campaigns.filter(
        ({ workspace }) => workspace.campaign.status !== "closed",
      );
      return {
        campaigns: campaigns.map(({ workspace }) =>
          toHiringManagerCampaign(workspace.campaign, workspace),
        ),
        campaignDetails: campaigns.map(({ workspace, assignments }) =>
          toHiringManagerCampaignDetail(
            workspace,
            assignments,
            reportsByAssignmentId,
            overview.screening,
            overview.interviews ?? {},
          ),
        ),
        sessions: campaigns.flatMap(({ workspace, assignments }) =>
          workspace.sessions.map((session) =>
            toHiringManagerSession(
              session,
              workspace.campaign.title,
              assignments,
              reportsByAssignmentId,
            ),
          ),
        ),
        hasRecruitment: overview.hasRecruitment,
        rejectionEmailsOn: overview.rejectionEmailsOn === true,
        interviewsOn: Boolean(overview.interviews),
      };
    };

    // The generation suffix is rotated by every tenant mutation and by
    // assessment submit / scoring completion in the persistence service, so a
    // stale entry is never served after a change.
    const generation = await resolvePortalOrgGenerationFromDomain({
      organizationId: context.organizationId,
      domainApi,
      firebaseSessionCookie,
    });
    const data = await portalServerCacheGetOrSet(
      portalHmOverviewCacheKeyWithGeneration(cacheOwner, generation),
      PORTAL_USER_SCOPED_TTL_MS,
      loadOverview,
    );

    return NextResponse.json(
      { data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load the overview");
  }
}
