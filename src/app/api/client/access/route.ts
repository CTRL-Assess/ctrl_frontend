import { NextResponse } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { toClientAreas } from "@/lib/client/areas";
import { requireFirebaseTenancySession } from "@/lib/firebase-tenancy-bff";
import type { ClientAccess } from "@/types/client-portal";

/** What the signed-in client user can open. Works while the account is locked. */
export async function GET() {
  try {
    const { context } = await requireFirebaseTenancySession("client");
    const data: ClientAccess = {
      membershipId: context.roleId ?? "",
      isOwner: context.membershipRole === "client_owner",
      areas: toClientAreas(context.clientAreas),
    };
    return NextResponse.json({ data });
  } catch (error) {
    return handleBffRouteError(error, "Your access could not be loaded");
  }
}
