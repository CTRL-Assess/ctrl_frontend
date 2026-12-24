import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireClientArea } from "@/lib/client/require-area";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import {
  HIRING_STEPS,
  NOT_PROCEEDING_REASONS,
  type HiringStep,
  type NotProceedingReason,
} from "@/lib/hiring-steps";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const stepSchema = z.object({
  step: z.enum(HIRING_STEPS as [HiringStep, ...HiringStep[]]),
  reason: z
    .enum(
      Object.keys(NOT_PROCEEDING_REASONS) as [
        NotProceedingReason,
        ...NotProceedingReason[],
      ],
    )
    .optional(),
});

/** Moves someone who was passed on to recruitment's next step. */
export async function POST(
  request: NextRequest,
  route: { params: Promise<{ id: string }> },
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { session, context, recruitment } =
      await requireFirebaseRecruitmentSession("client");
    requireClientArea(context, "final_candidates");
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: "client:candidate:hiring-step",
      actorId: session.user.id,
      limit: 30,
    });
    if (rateLimited) return rateLimited;

    const input = stepSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json({ error: "Choose what happens next." }, { status: 400 });
    }
    const { id } = await route.params;
    return NextResponse.json({
      data: await recruitment.setHiringStep(id, input.data),
    });
  } catch (error) {
    return handleBffRouteError(error, "That could not be saved");
  }
}
