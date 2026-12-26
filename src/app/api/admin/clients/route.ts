import { NextResponse } from "next/server";

import { requireAdminDualAccess } from "@/lib/auth/admin-dual-access";
import { toAdminOverviewFromScreen } from "@/lib/firebase-admin-tenancy-bff";
import { createFirebaseScreenApi } from "@/lib/firebase-screen-api";

export async function GET() {
  try {
    const auth = await requireAdminDualAccess("clients.read");
    if ("error" in auth) return auth.error;

    const screens = createFirebaseScreenApi(
      auth.domainApi,
      auth.firebaseSessionCookie,
    );
    const screen = await screens.getAdminOverview();
    const overview = toAdminOverviewFromScreen(screen);
    return NextResponse.json({ data: overview.seatUsage });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "We couldn't load the clients",
      },
      { status: 500 },
    );
  }
}
