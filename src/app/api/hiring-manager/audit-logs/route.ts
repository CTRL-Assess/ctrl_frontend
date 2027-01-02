import { NextResponse } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import {
  createFirebaseClientPortalApi,
  toClientAuditLogs,
} from "@/lib/firebase-client-portal-api";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";

export async function GET() {
  try {
    const { context, domainApi, firebaseSessionCookie } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    if (!context.organizationId) {
      return NextResponse.json(
        { error: "You need to belong to an organisation to do this" },
        { status: 403 },
      );
    }
    const portal = createFirebaseClientPortalApi(
      domainApi,
      firebaseSessionCookie,
    );
    const events = await portal.listAuditEvents(context.organizationId, {
      audience: "hiring_manager",
      candidateDays: true,
    });
    return NextResponse.json({ data: toClientAuditLogs(events) });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load the activity log");
  }
}
