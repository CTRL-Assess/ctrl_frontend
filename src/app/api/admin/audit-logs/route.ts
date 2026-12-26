import { NextResponse } from "next/server";

import { requireAdminDualAccess } from "@/lib/auth/admin-dual-access";
import {
  toAdminAuditLogRows,
} from "@/lib/firebase-admin-tenancy-bff";
import { createFirebaseScreenApi } from "@/lib/firebase-screen-api";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminDualAccess("audit.read");
    if ("error" in auth) {
      return auth.error;
    }

    const url = new URL(request.url);
    const limit = parseInt(url.searchParams.get("limit") ?? "100", 10);
    const cursor = url.searchParams.get("cursor") ?? undefined;

    const screens = createFirebaseScreenApi(auth.domainApi, auth.firebaseSessionCookie);
    const auditResult = await screens.getAdminAuditEvents({ limit, cursor });

    const events = auditResult.events ?? auditResult.items ?? [];
    return NextResponse.json({
      data: toAdminAuditLogRows(events, new Map()),
      meta: {
        nextCursor: auditResult.nextCursor ?? null,
        notice:
          "Audit view streams combined platform and tenant audit logs via paginated index query.",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "We couldn't load the audit log",
      },
      { status: 500 },
    );
  }
}
