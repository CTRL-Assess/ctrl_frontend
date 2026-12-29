"use client";

import { useRouter } from "next/navigation";
import { BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { PageHeader } from "@/components/dashboard/brief/page-header";
import { ClientUpgradeBuilder } from "@/components/dashboard/client/client-upgrade-builder";
import { useClientPortal } from "@/context/client-portal-provider";

const BILLING = "/client-dashboard/billing";

/** Seats, delivery and assessments a client can ask for, sent as one request. */
export function ClientAddToPlan() {
  const router = useRouter();
  const { entitlements, entitlementsLoading, setError, submitUpgradeRequest, submittingUpgrade } = useClientPortal();
  return (
    <>
      <PageHeader back={{ href: BILLING, label: "Billing" }} title="Add to your plan" lead="Choose what you need, then send it as one request." />
      {entitlements ? (
        <ClientUpgradeBuilder
          entitlements={entitlements}
          canRequestUpgrades={entitlements.canRequestUpgrades !== false}
          submitting={submittingUpgrade}
          onSubmit={async (payload) => {
            try {
              const request = await submitUpgradeRequest({ payload });
              // Some go straight to Stripe's page, which is already opening.
              if (!request?.checkoutUrl) router.push(`${BILLING}?tab=requests&sent=1`);
            } catch (problem) {
              // It's said beside the button, so don't say it on every other page too.
              setError(null);
              throw problem;
            }
          }}
        />
      ) : entitlementsLoading ? <BriefLoading label="Loading your plan…" rows={5} /> : (
        <BriefEmpty title="We couldn't load your plan">Try the refresh button, or contact CTRL Support.</BriefEmpty>
      )}
    </>
  );
}
