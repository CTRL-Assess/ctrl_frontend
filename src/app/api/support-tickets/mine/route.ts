import { NextResponse } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-route-errors";
import { APP_ROLES } from "@/lib/auth/role-model";
import { requireFirebaseSupportSession } from "@/lib/firebase-support-bff";

export async function GET() {
  try {
    const { support } = await requireFirebaseSupportSession(...APP_ROLES);
    const tickets = await support.listMine();
    return NextResponse.json({ data: tickets });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load the tickets");
  }
}
