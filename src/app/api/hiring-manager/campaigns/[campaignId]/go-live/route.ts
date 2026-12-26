import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { handleBffRouteError } from "@/lib/auth/bff-session";
import { recruitmentIdempotencyKey } from "@/lib/firebase-recruitment-api";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { applyRateLimit, extractClientIp } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ campaignId: string }> },
) {
  try {
    const { context: actor, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");

    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const limiter = await applyRateLimit({
      key: `hm-campaign:go-live:${actor.userId}:${extractClientIp(request)}`,
      limit: 10,
      windowMs: 60_000,
    });
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Try again shortly." },
        { status: 429, headers: { "retry-after": String(limiter.retryAfterSeconds) } },
      );
    }

    const { campaignId } = await context.params;
    const { version } = (await recruitment.getCampaign(campaignId)).campaign;
    await recruitment.goLive(campaignId, {
      expectedVersion: version,
      idempotencyKey: recruitmentIdempotencyKey("campaign:go-live", actor.userId, {
        campaignId,
        version,
      }),
    });
    return NextResponse.json({ data: { live: true } });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't put the campaign live");
  }
}
