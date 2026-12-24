import { NextResponse, type NextRequest } from "next/server";

import { requireAdminDualAccess } from "@/lib/auth/admin-dual-access";
import { handleBffRouteError } from "@/lib/auth/bff-route-errors";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";
import type { PublishedQuestions } from "@/types/interview.types";

const path = "/v1/admin/interview-questions";

/** Every version of the interview questions, newest first. */
export async function GET() {
  try {
    const auth = await requireAdminDualAccess("interviews.publish");
    if ("error" in auth) return auth.error;
    const data = await auth.domainApi.request<PublishedQuestions[]>({
      path,
      firebaseSessionCookie: auth.firebaseSessionCookie,
    });
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleBffRouteError(error, "The interview questions could not be loaded");
  }
}

/** The backend checks the questions, and that nobody else published first. */
export async function POST(request: NextRequest) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;
    const auth = await requireAdminDualAccess("interviews.publish");
    if ("error" in auth) return auth.error;
    const data = await auth.domainApi.request<{ number: number }>({
      path,
      method: "POST",
      firebaseSessionCookie: auth.firebaseSessionCookie,
      body: await request.json().catch(() => null),
    });
    return NextResponse.json({ data });
  } catch (error) {
    return handleBffRouteError(error, "The questions could not be published");
  }
}
