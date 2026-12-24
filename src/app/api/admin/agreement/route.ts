import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import type { AdminAgreement } from "@/lib/agreement";
import { requireAdminDualAccess } from "@/lib/auth/admin-dual-access";
import { handleBffRouteError } from "@/lib/auth/bff-route-errors";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

/** Every version of the client agreement, and where each client is with it. */
export async function GET() {
  try {
    const auth = await requireAdminDualAccess("clients.read");
    if ("error" in auth) return auth.error;
    return NextResponse.json({
      data: await auth.domainApi.request<AdminAgreement>({
        path: "/v1/admin/agreement",
        firebaseSessionCookie: auth.firebaseSessionCookie,
      }),
    });
  } catch (error) {
    return handleBffRouteError(error, "The client agreement could not be loaded");
  }
}

const publishSchema = z.object({
  body: z.string().trim().min(1).max(100_000),
  replaces: z.number().int().nonnegative(),
});

export async function POST(request: NextRequest) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;
    const auth = await requireAdminDualAccess("agreement.publish");
    if ("error" in auth) return auth.error;

    const input = publishSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json(
        { error: "Paste the agreement first. It can be up to 100,000 characters." },
        { status: 400 },
      );
    }
    return NextResponse.json({
      data: await auth.domainApi.request<{ number: number; clientsAsked: number }>({
        path: "/v1/admin/agreement/versions",
        method: "POST",
        firebaseSessionCookie: auth.firebaseSessionCookie,
        body: input.data,
      }),
    });
  } catch (error) {
    return handleBffRouteError(error, "The agreement could not be published");
  }
}
