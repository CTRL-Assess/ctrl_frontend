import { NextResponse } from "next/server";

import { requireAdminDualAccess } from "@/lib/auth/admin-dual-access";
import {
  addOneDayToDate,
  normalizeContractTierForLock,
  resolveEffectiveAnnualPlatformPence,
} from "@/lib/billing/contract-pricing-lock";
import {
  addOneYearToDate,
  buildUpgradeRequestSubject,
  type ClientUpgradeRequestPayload,
} from "@/lib/client/entitlements";
import {
  createFirebaseBillingApi,
  platformPricingFromFirebasePrices,
} from "@/lib/firebase-billing-api";
import { invalidateAdminPlatformServerCache } from "@/lib/portal-cache-invalidation";

type FirebaseContractRow = {
  documentId: string;
  id: string;
  tier: string;
  status: string;
  seatCount: number;
  startDate: string | null;
  endDate: string | null;
  paymentStatus: string;
  lockedAnnualPlatformPence: number | null;
  pricingLockedUntil: string | null;
};

function getActiveContract(contracts: FirebaseContractRow[]) {
  const today = new Date().toISOString().split("T")[0];
  return (
    contracts.find(
      (contract) =>
        contract.status === "active" &&
        contract.paymentStatus === "paid" &&
        contract.endDate &&
        contract.endDate.slice(0, 10) >= today,
    ) ??
    contracts.find(
      (contract) =>
        contract.status === "active" &&
        contract.endDate &&
        contract.endDate.slice(0, 10) >= today,
    ) ??
    null
  );
}

/**
 * The contract to renew: the current one, or the most recent contract that
 * lapsed (the backend renews an expired contract from the payment date).
 */
function getRenewableContract(contracts: FirebaseContractRow[]) {
  const current = getActiveContract(contracts);
  if (current) return { contract: current, lapsed: false };
  const lapsed = contracts
    .filter((contract) => contract.status === "expired" && contract.endDate)
    .sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? ""))[0];
  return lapsed ? { contract: lapsed, lapsed: true } : null;
}

function resolveAnnualContractPrice(
  contract: {
    tier?: string;
    endDate?: string | null;
    lockedAnnualPlatformPence?: number | null;
    pricingLockedUntil?: string | null;
  },
  pricing: Record<string, unknown>,
) {
  const renewalStartDate = contract.endDate
    ? addOneDayToDate(contract.endDate.slice(0, 10))
    : undefined;
  const tier = normalizeContractTierForLock(contract.tier);
  const effective = resolveEffectiveAnnualPlatformPence(contract, pricing, renewalStartDate);
  if (effective && effective > 0) {
    return effective;
  }

  const contractTypePrices =
    pricing.contractTypePrices && typeof pricing.contractTypePrices === "object"
      ? (pricing.contractTypePrices as Record<string, { basePlatformYearlyPence?: number }>)
      : {};
  return Number(
    contractTypePrices[tier]?.basePlatformYearlyPence ??
      pricing.basePlatformYearlyPence ??
      pricing.basePlatformMonthlyPence ??
      0,
  );
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ clientId: string }> },
) {
  const auth = await requireAdminDualAccess("billing.write");
  if ("error" in auth) {
    return auth.error;
  }

  const { clientId } = await params;

  try {
    const billing = createFirebaseBillingApi(
      auth.domainApi,
      auth.firebaseSessionCookie,
    );
    const [org, contracts, prices] = await Promise.all([
      auth.domainApi.request<{ id: string; legalName: string }>({
        path: `/v1/organizations/${encodeURIComponent(clientId)}`,
        firebaseSessionCookie: auth.firebaseSessionCookie,
      }),
      billing.listOrganizationContracts(clientId),
      billing.listPrices(),
    ]);
    const renewable = getRenewableContract(contracts);
    const contract = renewable?.contract;
    if (!contract?.documentId || !contract.endDate) {
      return NextResponse.json(
        { error: "This client has no active or lapsed contract" },
        { status: 400 },
      );
    }

    const pricing = platformPricingFromFirebasePrices(prices.prices ?? []);
    const amountPence = resolveAnnualContractPrice(contract, pricing);
    if (amountPence <= 0) {
      return NextResponse.json(
        {
          error:
            "There's no yearly price set for this contract. Add it in Prices and invoices.",
        },
        { status: 400 },
      );
    }

    const clientName = org.legalName || "Client";
    const currentEndDate = contract.endDate.slice(0, 10);
    // A lapsed contract restarts on the payment date; this is the estimate
    // shown to the client if they pay today.
    const newEndDate = addOneYearToDate(
      renewable?.lapsed ? new Date().toISOString().slice(0, 10) : currentEndDate,
    );
    const payload: ClientUpgradeRequestPayload = {
      type: "contract_extension",
      contractDocumentId: contract.documentId,
      clientDocumentId: clientId,
      clientName,
      currentEndDate,
      newEndDate,
      seatCount: contract.seatCount ?? 1,
    };
    const subject = buildUpgradeRequestSubject(payload);
    const created = await billing.createAdminBillingRequest({
      organizationId: clientId,
      subject,
      payload,
      amountDuePence: amountPence,
    });
    const billingRequestDocumentId = created.id;
    if (!billingRequestDocumentId) {
      return NextResponse.json(
        { error: "We couldn't create the renewal request" },
        { status: 500 },
      );
    }

    const checkout = await billing.createAdminCheckout(billingRequestDocumentId);
    void invalidateAdminPlatformServerCache();
    return NextResponse.json({
      data: {
        billingRequestDocumentId,
        checkoutSessionId: checkout.checkoutSessionId ?? checkout.stripeCheckoutSessionId,
        checkoutUrl: checkout.checkoutUrl,
        amountDuePence: checkout.amountDuePence ?? amountPence,
        currency: checkout.currency ?? "gbp",
        newEndDate,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "We couldn't create the renewal invoice" },
      { status: 500 },
    );
  }
}
