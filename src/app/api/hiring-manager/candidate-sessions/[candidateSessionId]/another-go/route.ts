import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { ANOTHER_GO_REASONS } from "@/lib/hiring-manager/another-go";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const schema = z.strictObject({
  attemptId: z.string().uuid(),
  reason: z.string().refine((reason) => ANOTHER_GO_REASONS.some(({ id }) => id === reason)),
});

/** Lets a candidate take an assessment again after it stopped. */
export async function POST(request: NextRequest, route: { params: Promise<{ candidateSessionId: string }> }) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;
    const { recruitment } = await requireFirebaseRecruitmentSession("hiring_manager");
    const input = schema.safeParse(await request.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: "Choose why they need another go." }, { status: 400 });
    const { candidateSessionId } = await route.params;
    return NextResponse.json({ data: await recruitment.giveAnotherGo(candidateSessionId, input.data) });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't give them another go");
  }
}
