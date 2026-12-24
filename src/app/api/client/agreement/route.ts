import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import type { ClientAgreement } from "@/lib/agreement";
import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireClientArea } from "@/lib/client/require-area";
import { requireFirebaseTenancySession } from "@/lib/firebase-tenancy-bff";
import { invalidateFirebaseClientPortalCaches } from "@/lib/portal-cache-invalidation";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

async function agreementSession() {
  const session = await requireFirebaseTenancySession("client");
  requireClientArea(session.context, "agreement");
  return session;
}

/** The client's agreement with CTRL, and who has accepted it. */
export async function GET() {
  try {
    const { domainApi, firebaseSessionCookie } = await agreementSession();
    return NextResponse.json({
      data: await domainApi.request<ClientAgreement>({
        path: "/v1/agreement",
        firebaseSessionCookie,
      }),
    });
  } catch (error) {
    return handleBffRouteError(error, "Your agreement could not be loaded");
  }
}

const acceptSchema = z.object({
  accepted: z.literal(true),
  shown: z.string().min(1),
  name: z.string().trim().min(1).max(200),
  jobTitle: z.string().trim().min(1).max(200),
});

export async function POST(request: NextRequest) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { cacheOwner, context, domainApi, firebaseSessionCookie } =
      await agreementSession();
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: "client:agreement:accept",
      actorId: context.firebaseUid,
      limit: 10,
    });
    if (rateLimited) return rateLimited;

    const input = acceptSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json(
        { error: "Enter your name and job title, and tick the box to accept." },
        { status: 400 },
      );
    }
    const data = await domainApi.request<{ accepted: true }>({
      path: "/v1/agreement/acceptances",
      method: "POST",
      firebaseSessionCookie,
      body: input.data,
    });
    await invalidateFirebaseClientPortalCaches({
      cacheOwner,
      organizationId: context.organizationId,
    });
    return NextResponse.json({ data });
  } catch (error) {
    return handleBffRouteError(error, "The agreement could not be accepted");
  }
}
