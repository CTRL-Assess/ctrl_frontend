import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/next-auth-options";
import { applyRateLimit, extractClientIp } from "@/lib/security/api-rate-limit";
import { recruitmentIdempotencyKey } from "@/lib/firebase-recruitment-api";
import { readCampaignChanges } from "@/lib/hiring-manager/campaign-details";
import {
  requireFirebaseRecruitmentSession,
  toHiringManagerCampaignDetail,
} from "@/lib/firebase-recruitment-bff";
import {
  createFirebaseScreenApi,
  toReportsByAssignmentId,
} from "@/lib/firebase-screen-api";
import { invalidateHmOverviewServerCache } from "@/lib/portal-cache-invalidation";

async function enforceRateLimit(
  request: NextRequest,
  action: "get" | "patch" | "delete",
) {
  const session = await getServerSession(authOptions);
  const limiter = await applyRateLimit({
    key: `hm-campaign:${action}:${session?.user?.id ?? "anonymous"}:${extractClientIp(request)}`,
    limit: action === "get" ? 40 : action === "patch" ? 20 : 8,
    windowMs: 60_000,
  });

  if (limiter.allowed) return null;

  return NextResponse.json(
    { error: "Too many requests. Try again shortly." },
    { status: 429, headers: { "retry-after": String(limiter.retryAfterSeconds) } }
  );
}

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";
export async function GET(
  request: NextRequest,
  context: { params: Promise<any> }
) {
  try {
    const { recruitment, domainApi, firebaseSessionCookie } =
      await requireFirebaseRecruitmentSession("hiring_manager");

    const limited = await enforceRateLimit(request, "get");
    if (limited) return limited;

    const { campaignId } = await context.params;
    const screens = createFirebaseScreenApi(domainApi, firebaseSessionCookie);
    const [workspace, assignments, overview] = await Promise.all([
      recruitment.getCampaign(campaignId),
      recruitment.listAssignments(campaignId),
      // How far each candidate has got is only on the overview.
      screens.getHiringManagerOverview(),
    ]);
    return NextResponse.json({
      data: toHiringManagerCampaignDetail(
        workspace,
        assignments.items,
        toReportsByAssignmentId(overview.reports ?? {}),
        overview.screening ?? {},
        overview.interviews ?? {},
      ),
    });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load the campaign");
  }
}

/** Changes the name, role, dates, location or other details that were sent. */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ campaignId: string }> }
) {
  try {
    const { context: actor, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");

    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const limited = await enforceRateLimit(request, "patch");
    if (limited) return limited;

    const input = readCampaignChanges(await request.json().catch(() => null));
    if ("error" in input) {
      return NextResponse.json({ error: input.error }, { status: 400 });
    }

    const { campaignId } = await context.params;
    const { version } = (await recruitment.getCampaign(campaignId)).campaign;
    await recruitment.updateCampaign(campaignId, {
      ...input.changes,
      expectedVersion: version,
      idempotencyKey: recruitmentIdempotencyKey("campaign:update", actor.userId, {
        campaignId,
        version,
        changes: input.changes,
      }),
    });
    return NextResponse.json({ data: { updated: true } });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't update the campaign");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<any> }
) {
  try {
    const { context: actor, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");

    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const limited = await enforceRateLimit(request, "delete");
    if (limited) return limited;

    const { campaignId } = await context.params;
    const workspace = await recruitment.getCampaign(campaignId);
    await recruitment.archiveCampaign(campaignId, {
      expectedVersion: workspace.campaign.version,
      idempotencyKey: recruitmentIdempotencyKey(
        "campaign:archive",
        actor.userId,
        { campaignId, version: workspace.campaign.version },
      ),
    });
    await invalidateHmOverviewServerCache(
      actor.firebaseUid,
      actor.organizationId,
    );
    return NextResponse.json({ data: { deleted: true } });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't delete the campaign");
  }
}
