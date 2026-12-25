import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/next-auth-options";
import { applyRateLimit, extractClientIp } from "@/lib/security/api-rate-limit";
import { recruitmentIdempotencyKey } from "@/lib/firebase-recruitment-api";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const DECISIONS = {
  approve: { decision: "progress", hmDecision: "approved" },
  reject: { decision: "reject", hmDecision: "rejected" },
  reopen: { decision: "reopen", hmDecision: "pending" },
} as const;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ candidateSessionId: string }> }
) {
  try {
    const { context: actor, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");

    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { candidateSessionId } = await context.params;
    const session = await getServerSession(authOptions);
    const limiter = await applyRateLimit({
      key: `hm-candidate-decision:post:${session?.user?.id ?? "anonymous"}:${extractClientIp(request)}`,
      limit: 20,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please retry shortly." },
        {
          status: 429,
          headers: {
            "retry-after": String(limiter.retryAfterSeconds),
          },
        }
      );
    }

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    let body: { decision?: string; note?: string } = {};
    try {
      body = (await request.json()) as { decision?: string; note?: string };
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const requested = DECISIONS[body.decision as keyof typeof DECISIONS];
    if (!requested) {
      return NextResponse.json(
        { error: "decision must be approve, reject or reopen" },
        { status: 400 }
      );
    }

    // The backend says if this one needs a reason.
    const rationale = body.note?.trim() || undefined;
    const { decision, hmDecision } = requested;
    const result = await recruitment.addDecision(candidateSessionId, {
      decision,
      rationale,
      idempotencyKey: recruitmentIdempotencyKey(
        "candidate-assignment:hm-decision",
        actor.userId,
        {
          candidateSessionId,
          decision,
          rationale,
          browserOperationId:
            request.headers.get("idempotency-key") ?? candidateSessionId,
        },
      ),
    });
    return NextResponse.json({
      data: {
        documentId: result.decisionId,
        decision: body.decision,
        hmDecision,
        note: rationale ?? null,
      },
    });
  } catch (error) {
    return handleBffRouteError(error, "Decision could not be recorded");
  }
}
