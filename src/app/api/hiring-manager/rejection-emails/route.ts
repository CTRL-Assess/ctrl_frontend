import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { MAX_REJECTION_RECIPIENTS } from "@/lib/hiring-manager/rejection-message";
import { applyRateLimit, extractClientIp } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const sendSchema = z.object({
  assignmentIds: z.array(z.string().min(1)).min(1).max(MAX_REJECTION_RECIPIENTS),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(5_000),
});

/** The starting message. The hiring manager can change all of it. */
export async function GET() {
  try {
    const { recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    return NextResponse.json(
      { data: await recruitment.getRejectionEmailTemplate() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleBffRouteError(error, "The message could not be loaded");
  }
}

export async function POST(request: NextRequest) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { context, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    const limiter = await applyRateLimit({
      key: `hm-rejection-emails:${context.userId}:${extractClientIp(request)}`,
      limit: 10,
      windowMs: 60_000,
    });
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: "Too many emails sent. Please retry shortly." },
        {
          status: 429,
          headers: { "retry-after": String(limiter.retryAfterSeconds) },
        },
      );
    }

    const input = sendSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json(
        { error: "Choose who to email, and add a subject and message." },
        { status: 400 },
      );
    }
    return NextResponse.json({
      data: await recruitment.sendRejectionEmails(input.data),
    });
  } catch (error) {
    return handleBffRouteError(error, "The emails could not be sent");
  }
}
