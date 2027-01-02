import { NextResponse, type NextRequest } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { applyRateLimit, extractClientIp } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

/** Sends a rejection email that couldn't be delivered again, as it was. */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ assignmentId: string }> },
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { context: actor, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    const limiter = await applyRateLimit({
      key: `hm-rejection-emails:${actor.userId}:${extractClientIp(request)}`,
      limit: 10,
      windowMs: 60_000,
    });
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: "You've sent too many emails. Try again shortly." },
        {
          status: 429,
          headers: { "retry-after": String(limiter.retryAfterSeconds) },
        },
      );
    }

    const { assignmentId } = await context.params;
    return NextResponse.json({
      data: await recruitment.retryRejectionEmail(assignmentId),
    });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't send the email again");
  }
}
