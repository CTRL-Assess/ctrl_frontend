import { NextRequest, NextResponse } from "next/server";
import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ noteId: string }> }
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { session } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: "hm:candidate-note:delete",
      actorId: session.user.id,
      limit: 30,
    });
    if (rateLimited) return rateLimited;
    await context.params;
    return NextResponse.json(
      { error: "Notes about candidates are kept as a record, so you can't delete them." },
      { status: 405, headers: { Allow: "GET, POST" } },
    );
  } catch (error) {
    return handleBffRouteError(error, "We couldn't delete the note");
  }
}
