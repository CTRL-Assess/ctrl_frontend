"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { AssessmentMark, BriefBar, BriefCallout, BriefCard, BriefCardTitle, BriefEmpty, BriefFlag, BriefLoading, BriefPill, BriefRowLink, briefTable } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass, headerQuietClass, PageHeader, PageTabs } from "@/components/dashboard/brief/page-header";
import { ClientAgreementNotice } from "@/components/dashboard/client/client-agreement-notice";
import { ClientPaymentConfirmDialog } from "@/components/dashboard/client/client-payment-confirm-dialog";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import { ActivationNotice } from "@/components/dashboard/client/portal/activation-notice";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useClientPortal } from "@/context/client-portal-provider";
import { isForContract, isPayable, payLabel, useClientPayment } from "@/hooks/use-client-payment";
import { usePageAddress } from "@/hooks/use-page-address";
import { CLIENT_DELIVERY_FEATURES, type ClientUpgradeRequestRecord, type ClientUpgradeRequestType } from "@/lib/client/entitlements";
import { isCommercialLockMessage } from "@/lib/commercial-lock";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const ADD = "/client-dashboard/billing/add";
type Tab = "plan" | "requests";

const TYPE_LABELS: Record<ClientUpgradeRequestType, string> = {
  seat_increase: "More seats",
  seat_decrease: "Fewer seats",
  new_assessment: "New assessment",
  delivery_feature: "Delivery",
  upgrade_bundle: "Several changes",
  contract_extension: "Contract renewal",
  contract_activation: "First year",
};

const STATUS_LABELS: Record<string, string> = {
  requested: "Waiting for invoice",
  invoice_sent: "Ready to pay",
  paid: "Paid",
  failed: "Payment failed",
};

function statusLabel({ upgradeType, billingStatus = "requested" }: ClientUpgradeRequestRecord) {
  if (upgradeType === "seat_decrease") {
    if (billingStatus === "requested") return "Waiting for CTRL";
    if (billingStatus === "paid") return "Done";
  }
  return STATUS_LABELS[billingStatus] ?? "Requested";
}

const cost = ({ amountDuePence, currency = "gbp", monthlyAmountPence = 0 }: ClientUpgradeRequestRecord) =>
  [
    amountDuePence ? formatMoney(amountDuePence, currency) : null,
    monthlyAmountPence > 0 ? `${formatMoney(monthlyAmountPence, currency)} a month on your contract bill` : null,
  ].filter(Boolean).join(", then ");

/** The Billing page: anything to pay, then what they have and what they've asked for. */
export function ClientUpgradeContent() {
  return (
    <Suspense fallback={<BriefLoading label="Loading billing…" rows={5} />}>
      <Billing />
    </Suspense>
  );
}

function Billing() {
  const { entitlements, entitlementsLoading, error, loadEntitlements, loadOverview, loadUpgradeRequests, markUpgradeRequestPaid, redirectToBillingPortal, setError, upgradeRequests, upgradeRequestsLoading } = useClientPortal();
  const { settings, change } = usePageAddress(["tab"], []);
  const tab: Tab = settings.tab === "requests" ? "requests" : "plan";
  const searchParams = useSearchParams();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [paid, setPaid] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const sent = searchParams.get("sent") === "1";

  const pay = useClientPayment(async (id) => {
    markUpgradeRequestPaid(id);
    await Promise.all([loadEntitlements(true), loadUpgradeRequests(true)]);
    void loadOverview(true);
    setPaid(true);
  });

  // The left column loads these too, but not again when someone comes back from Stripe.
  useEffect(() => {
    void loadEntitlements(false);
    void loadUpgradeRequests(false);
  }, [loadEntitlements, loadUpgradeRequests]);

  // Stripe sends them back here once they've paid.
  useEffect(() => {
    const session = searchParams.get("session_id") ?? searchParams.get("invoice_id");
    if (searchParams.get("paid") !== "1" || !session) return;
    let current = true;
    const confirm = async () => {
      setConfirming(true);
      setPaid(false);
      setConfirmError(null);
      setError(null);
      try {
        const response = await fetch("/api/client/billing/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stripeCheckoutSessionId: session }),
        });
        const body = (await response.json().catch(() => ({}))) as { data?: { billingRequestDocumentId?: string }; error?: unknown };
        if (!response.ok) {
          throw new Error(typeof body.error === "string" ? body.error : "We couldn't confirm your payment. If you were charged, refresh this page or contact CTRL Support.");
        }
        if (body.data?.billingRequestDocumentId) markUpgradeRequestPaid(body.data.billingRequestDocumentId);
        await Promise.all([loadEntitlements(true), loadUpgradeRequests(true)]);
        void loadOverview(true);
        if (current) {
          setPaid(true);
          router.replace("/client-dashboard/billing/");
        }
      } catch (problem) {
        if (current) setConfirmError(problem instanceof Error ? problem.message : "We couldn't confirm the payment");
      } finally {
        if (current) setConfirming(false);
      }
    };
    void confirm();
    return () => { current = false; };
  }, [searchParams, loadEntitlements, loadOverview, loadUpgradeRequests, markUpgradeRequestPaid, router, setError]);

  const openStripe = async () => {
    setOpening(true);
    try {
      await redirectToBillingPortal();
    } finally {
      setOpening(false);
    }
  };

  const agreementNeeded = entitlements?.agreementNeeded ?? null;
  const activation = agreementNeeded ? null : upgradeRequests.find(({ requestKind, billingStatus }) => requestKind === "contract_activation" && billingStatus === "invoice_sent") ?? null;
  const payable = upgradeRequests.filter((request) => isPayable(request) && request !== activation);
  const problem = pay.error ?? confirmError ?? (error && !isCommercialLockMessage(error) ? error : null);

  return (
    <>
      <PageHeader title="Billing" lead="Your contract, seats, assessments and invoices.">
        <div className="flex flex-wrap items-start gap-2.5">
          <div>
            <button type="button" className={headerQuietClass} disabled={opening} aria-describedby="on-stripe" onClick={() => void openStripe()}>
              {opening ? "Opening…" : "Invoices and bank details"}<ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <p id="on-stripe" className="mt-1 text-center text-[0.8125rem] text-muted-foreground">Opens on Stripe</p>
          </div>
          {entitlements && entitlements.canRequestUpgrades !== false ? <Link className={headerMainClass} href={ADD}>Add to your plan</Link> : null}
        </div>
      </PageHeader>

      <div className="space-y-6">
        <div role="status" className={cn(!confirming && !paid && !sent && "sr-only")}>
          {confirming ? <p className="rounded-lg bg-muted px-4 py-3">Confirming your payment with Stripe…</p>
            : paid ? <Good>Payment received. Your account is up to date.</Good>
            : sent ? <Good>{payable.length ? "Your request is sent. It's ready to pay for below." : "Your request is sent. CTRL will send you an invoice."}</Good>
            : null}
        </div>
        {problem ? <PortalAlert><p>{problem}</p></PortalAlert> : null}
        {confirming ? null : agreementNeeded ? <ClientAgreementNotice why={agreementNeeded} />
          : activation ? <ActivationNotice invoice={activation} busy={pay.payingId === activation.id} onPay={() => pay.ask(activation)} />
          : entitlements?.contractActive === false ? <BriefCallout title={entitlements.lockState?.userMessage ?? "Your contract isn't active, or a payment is due."} />
          : null}

        {payable.length ? (
          <section aria-labelledby="billing-to-pay">
            <h2 id="billing-to-pay" className="text-[1.0625rem] font-semibold">Invoices ready to pay</h2>
            <p className="text-[0.9375rem] text-muted-foreground">You&apos;ll get what you asked for once these are paid.</p>
            <ul className="mt-2 border-t border-border">
              {payable.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 border-b border-border py-3.5">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="break-words font-semibold">{request.subject}</p>
                    <p className="text-[0.9375rem] text-muted-foreground">{[cost(request), request.requestNumber || request.ticketNumber].filter(Boolean).join(". ")}</p>
                  </div>
                  {agreementNeeded && isForContract(request)
                    ? <p className="text-[0.9375rem] text-muted-foreground">Accept the agreement first</p>
                    : <Button type="button" className="h-10 px-4" disabled={pay.payingId !== null} onClick={() => pay.ask(request)}>{pay.payingId === request.id ? "Opening…" : payLabel(request)}<span className="sr-only">, {request.subject}</span></Button>}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <PageTabs
          label="Show"
          value={tab}
          onChange={(next) => change({ tab: next })}
          choices={[{ id: "plan", label: "Plan" }, { id: "requests", label: "Requests", count: upgradeRequests.length }]}
        />
        {tab === "plan" ? (
          entitlements ? <Plan /> : entitlementsLoading ? <BriefLoading label="Loading your plan…" rows={4} /> : (
            <PortalAlert><p>We couldn&apos;t load billing. Try the refresh button, or contact CTRL Support.</p></PortalAlert>
          )
        ) : upgradeRequests.length ? <Requests requests={upgradeRequests} /> : upgradeRequestsLoading ? <BriefLoading label="Loading requests…" rows={3} /> : (
          <BriefEmpty title="No requests yet" action={entitlements && entitlements.canRequestUpgrades !== false ? <Link className={headerQuietClass} href={ADD}>Add to your plan</Link> : undefined}>
            Anything you ask CTRL to add to your plan shows here.
          </BriefEmpty>
        )}
      </div>

      <ClientPaymentConfirmDialog payment={pay.payment} busy={pay.payingId !== null} onCancel={pay.cancel} onConfirm={pay.confirm} />
    </>
  );
}

const Good = ({ children }: { children: React.ReactNode }) => (
  <p className="flex items-center gap-3 rounded-lg bg-success/10 px-4 py-3"><Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />{children}</p>
);

function Plan() {
  const { autoRenewBusy, can, entitlements, summary, updateAutoRenew } = useClientPortal();
  if (!entitlements) return null;
  const contract = entitlements.contract ?? summary?.activeContract ?? null;
  const daysLeft = entitlements.contract?.daysUntilExpiry ?? null;
  const seats = summary?.seats;
  const inContract = contract?.seatCount ?? null;
  const delivery = CLIENT_DELIVERY_FEATURES.map((feature) => ({
    ...feature,
    on: entitlements.deliveryFeatures?.[feature.key] === true || entitlements.platformFeatures[feature.key] === true,
  }));
  const assessments = [...entitlements.defaultAssessments, ...entitlements.additionalAssessments];
  return (
    <div className="ctrl-split">
      <div className="ctrl-split-grid">
        <div className="space-y-8">
          <section aria-labelledby="plan-contract">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="plan-contract" className="text-[1.0625rem] font-semibold">Contract</h2>
              <BriefPill tone={entitlements.contractActive ? "live" : "quiet"}>{entitlements.contractActive ? "Active" : "Not active"}</BriefPill>
            </div>
            <p className="mt-1.5 text-[1.25rem] font-semibold tracking-[-0.01em]">
              {contract?.startDate && contract.endDate ? `${formatDate(contract.startDate)} to ${formatDate(contract.endDate)}` : "Not started yet"}
            </p>
            <p className="text-muted-foreground">
              {[contract?.tier ? `${contract.tier.charAt(0).toUpperCase()}${contract.tier.slice(1)} plan` : null, daysLeft !== null && daysLeft >= 0 ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left` : null].filter(Boolean).join(", ")}
            </p>
            {contract ? (
              <div className="mt-4 flex items-center justify-between gap-5 border-y border-border py-3.5">
                <div className="min-w-0">
                  <Label htmlFor="auto-renew" className="font-semibold">Auto-renew</Label>
                  <p id="auto-renew-about" className="text-[0.9375rem] text-muted-foreground">We&apos;ll email you 30 days before your contract ends. You won&apos;t be charged until it renews.</p>
                </div>
                <Switch id="auto-renew" aria-describedby="auto-renew-about" checked={entitlements.client?.autoRenew ?? false} onCheckedChange={(checked) => void updateAutoRenew(checked)} disabled={autoRenewBusy} />
              </div>
            ) : null}
          </section>

          {assessments.length ? (
            <section aria-labelledby="plan-assessments">
              <h2 id="plan-assessments" className="text-[1.0625rem] font-semibold">Assessments</h2>
              <ul className="mt-1.5 border-t border-border">
                {assessments.map(({ slug, title }) => <li key={slug} className="flex items-center gap-3 border-b border-border py-3"><AssessmentMark name={title} />{title}</li>)}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="plan-delivery">
            <h2 id="plan-delivery" className="text-[1.0625rem] font-semibold">How people take assessments</h2>
            <ul className="mt-1.5 border-t border-border">
              {delivery.map(({ key, label, on }) => (
                <li key={key} className="flex items-center justify-between gap-4 border-b border-border py-3">
                  <span>{label}</span>
                  {on ? <BriefFlag tone="ok">On</BriefFlag> : <span className="text-muted-foreground">Not in your plan</span>}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside aria-label="Seats" className="ctrl-split-side">
          <BriefCard boxed>
            <BriefCardTitle>Hiring manager seats</BriefCardTitle>
            {/* Who has a seat belongs to Team, which not everyone here can open. */}
            {seats ? (
              <>
                <p className="mt-1 tabular-nums">{seats.used} of {seats.limit} used</p>
                <BriefBar className="mt-2.5" value={seats.limit ? (seats.used / seats.limit) * 100 : 0} />
                {inContract !== null && inContract !== seats.limit ? <p className="mt-2 text-[0.9375rem] text-muted-foreground">{inContract} in your contract</p> : null}
              </>
            ) : <p className="mt-1 tabular-nums">{inContract === null ? "Not set yet" : `${inContract} in your contract`}</p>}
            {can("team") ? <BriefRowLink className="-mb-2 mt-2" href="/client-dashboard/team">Open Team</BriefRowLink> : null}
          </BriefCard>
        </aside>
      </div>
    </div>
  );
}

function Requests({ requests }: { requests: readonly ClientUpgradeRequestRecord[] }) {
  const { cell, head } = briefTable;
  return (
    <div className={briefTable.shell}>
      <table role="table" aria-label="Requests" className={briefTable.table}>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader" className={head}>What you asked for</th>
            <th scope="col" role="columnheader" className={cn(head, "ctrl-list-score")}>Sent on</th>
            <th scope="col" role="columnheader" className={cn(head, "ctrl-list-score")}>Cost</th>
            <th scope="col" role="columnheader" className={head}>Where it is</th>
          </tr>
        </thead>
        <tbody role="rowgroup" className="[&>tr:last-child>*]:border-0">
          {requests.map((request) => (
            <tr key={request.id} role="row" className="ctrl-list-row">
              <th scope="row" role="rowheader" className={cn(cell, "ctrl-list-name ctrl-list-name-alone font-normal")}>
                <span className="block break-words font-semibold">{request.subject}</span>
                <span className="block break-words text-[0.875rem] text-muted-foreground">{[TYPE_LABELS[request.upgradeType], request.requestNumber || request.ticketNumber].filter(Boolean).join(", ")}</span>
              </th>
              <td role="cell" className={cn(cell, "ctrl-list-score whitespace-nowrap tabular-nums")}>{formatDate(request.createdAt)}</td>
              <td role="cell" className={cn(cell, "ctrl-list-score tabular-nums")}>{cost(request) || <span className="text-muted-foreground">Not set yet</span>}</td>
              <td role="cell" className={cn(cell, "ctrl-list-when")}>
                {request.billingStatus === "failed" ? <BriefFlag tone="bad">{statusLabel(request)}</BriefFlag>
                  : <BriefPill tone={request.billingStatus === "paid" ? "live" : isPayable(request) ? "now" : "quiet"}>{statusLabel(request)}</BriefPill>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
