import { NextResponse, type NextRequest } from "next/server";

import { requireAdminDualAccess } from "@/lib/auth/admin-dual-access";
import { handleBffRouteError } from "@/lib/auth/bff-route-errors";
import type { OldRecords } from "@/lib/old-records";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

const path = "/v1/privacy/admin/old-records";

/** How long records are kept, and how many are older than that, or than `months`. */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminDualAccess("privacy.old_records");
    if ("error" in auth) return auth.error;
    const months = Number(request.nextUrl.searchParams.get("months"));
    const data = await auth.domainApi.request<OldRecords>({
      path: Number.isInteger(months) && months > 0 ? `${path}?months=${months}` : path,
      firebaseSessionCookie: auth.firebaseSessionCookie,
    });
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleBffRouteError(error, "This page could not be loaded");
  }
}

/** The backend checks the setting, and that nobody else changed it first. */
export async function PUT(request: NextRequest) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;
    const auth = await requireAdminDualAccess("privacy.old_records");
    if ("error" in auth) return auth.error;
    const data = await auth.domainApi.request<OldRecords>({
      path,
      method: "PUT",
      firebaseSessionCookie: auth.firebaseSessionCookie,
      body: await request.json().catch(() => null),
    });
    return NextResponse.json({ data });
  } catch (error) {
    return handleBffRouteError(error, "The change could not be saved");
  }
}
