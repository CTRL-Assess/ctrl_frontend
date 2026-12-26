import { NextResponse } from "next/server";

import { requireAdminDualAccess } from "@/lib/auth/admin-dual-access";
import {
  createFirebaseBillingApi,
  platformPricingFromFirebasePrices,
} from "@/lib/firebase-billing-api";

export async function GET() {
  const auth = await requireAdminDualAccess("billing.read");
  if ("error" in auth) {
    return auth.error;
  }

  try {
    const billing = createFirebaseBillingApi(
      auth.domainApi,
      auth.firebaseSessionCookie,
    );
    const listed = await billing.listPrices();
    return NextResponse.json({
      data: platformPricingFromFirebasePrices(listed.prices ?? []),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "We couldn't load the prices",
      },
      { status: 500 },
    );
  }
}

export async function PUT() {
  const auth = await requireAdminDualAccess("billing.write");
  if ("error" in auth) {
    return auth.error;
  }

  return NextResponse.json(
    {
      error:
        "You can't change prices on this page. A developer updates them with the SQL price seeder. Active contracts keep their locked price.",
    },
    { status: 501 },
  );
}
