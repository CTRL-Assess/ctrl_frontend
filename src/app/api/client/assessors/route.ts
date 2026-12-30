import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { defaultInvitationExpiry, requireFirebaseTenancySession } from "@/lib/firebase-tenancy-bff";
import { invitationAcceptUrl } from "@/lib/public-app-urls";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const inviteSchema = z.object({ email: z.string().trim().email() });

/** Invites someone to interview candidates. Hiring managers then choose their campaigns. */
export async function POST(request: NextRequest) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { session, context, tenancy } = await requireFirebaseTenancySession("client");
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: "client:assessor-invite",
      actorId: session.user.id,
      limit: 10,
    });
    if (rateLimited) return rateLimited;

    const input = inviteSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    const { email } = input.data;
    const { token, alreadyPending } = await tenancy.createInvitation({
      organizationId: context.organizationId!,
      email,
      role: "assessor",
      expiresAt: defaultInvitationExpiry(),
    });
    if (alreadyPending || !token) {
      return NextResponse.json(
        { error: "They already have an invitation. To send a new one, cancel it first." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { data: { inviteAcceptUrl: invitationAcceptUrl(request, token, email) } },
      { status: 201 },
    );
  } catch (error) {
    return handleBffRouteError(error, "We couldn't send the invitation");
  }
}
