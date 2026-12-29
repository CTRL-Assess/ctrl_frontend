"use client";

import { useMemo } from "react";
import { useClientPortal } from "@/context/client-portal-provider";
import { currentStep, sortFinalCandidates } from "@/lib/client/final-candidates";

/** What needs this person now. The left column, Overview and search all go by this. */
export function useClientWaiting() {
  const { can, entitlements, sharedCandidates, upgradeRequests } = useClientPortal();
  const seesCandidates = can("final_candidates");
  const pays = can("billing");
  const agrees = can("agreement");
  return useMemo(() => {
    const candidates = seesCandidates ? sortFinalCandidates(sharedCandidates) : [];
    return {
      agreement: agrees ? entitlements?.agreementNeeded ?? null : null,
      invoices: pays ? upgradeRequests.filter(({ billingStatus, amountDuePence }) => billingStatus === "invoice_sent" && (amountDuePence ?? 0) > 0) : [],
      /** In the order the Candidates page shows them. */
      candidates,
      /** Nobody has started their checks. Longest waiting first. */
      toPickUp: candidates.filter((candidate) => currentStep(candidate) === "passed_on"),
    };
  }, [agrees, entitlements, pays, seesCandidates, sharedCandidates, upgradeRequests]);
}
