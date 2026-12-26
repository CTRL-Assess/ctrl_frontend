import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth/next";

import { authOptions } from "@/lib/auth/next-auth-options";
import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseTenancySession } from "@/lib/firebase-tenancy-bff";
import { applyRateLimit, extractClientIp } from "@/lib/security/api-rate-limit";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ invitationId: string }> },
) {
  try {
    const { session, context: actor } =
      await requireFirebaseTenancySession("client");
    if (!actor.organizationId) {
      return NextResponse.json(
        { error: "You need to belong to an organisation to do this" },
        { status: 403 },
      );
    }

    const authSession = session ?? (await getServerSession(authOptions));
    const limiter = await applyRateLimit({
      key: `client-invite-accept-link:${authSession?.user?.id ?? "anonymous"}:${extractClientIp(request)}`,
      limit: 30,
      windowMs: 60_000,
    });
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Try again shortly." },
        {
          status: 429,
          headers: { "retry-after": String(limiter.retryAfterSeconds) },
        },
      );
    }

    void context;
    return NextResponse.json(
      {
        error:
          "You can only copy an invite link when you send or resend it. To get a new one, resend the invite.",
      },
      { status: 410 },
    );
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load the invite link");
  }
}
