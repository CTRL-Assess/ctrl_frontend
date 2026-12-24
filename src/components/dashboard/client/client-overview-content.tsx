"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Loader2, UserCheck, Users } from "lucide-react";
import { ClientAgreementNotice } from "@/components/dashboard/client/client-agreement-notice";
import {
  ClientErrorBanner,
  ClientPageHeader,
  ClientQuickLink,
  ClientRefreshButton,
  ClientStatTile,
} from "@/components/dashboard/client/client-portal-ui";
import { useClientPortal } from "@/context/client-portal-provider";
import { Button } from "@/components/ui/button";
import { clientNavGroups } from "@/lib/client-nav";
import { formatMoney } from "@/lib/money";
import { PortalDecisionLedger } from "@/components/dashboard/portal/portal-ui";
import {
  ClientPaymentConfirmDialog,
  type PendingPayment,
} from "@/components/dashboard/client/client-payment-confirm-dialog";

const QUICK_LINK_TEXT: Record<string, string> = {
  Team: "Invite people, and choose what they can open.",
  Agreement: "Read and accept your agreement with CTRL.",
  Billing: "Your plan, seats and invoices.",
  Activity: "Who did what, and when.",
  Support: "Ask CTRL for help.",
};

export function ClientOverviewContent() {
  const {
    access,
    accessError,
    can,
    summary,
    entitlements,
    upgradeRequests,
    loading,
    error,
    loadAccess,
    loadOverview,
    loadEntitlements,
    loadUpgradeRequests,
  } = useClientPortal();

  const canPay = can("billing");
  useEffect(() => {
    void loadEntitlements(false);
    if (canPay) void loadUpgradeRequests(false);
  }, [canPay, loadEntitlements, loadUpgradeRequests]);

  const [payingRequestId, setPayingRequestId] = useState<string | null>(null);
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(
    null
  );
  const [payError, setPayError] = useState<string | null>(null);

  const contractInactive = entitlements?.contractActive === false;

  const activationInvoice = useMemo(
    () =>
      upgradeRequests.find(
        (request) =>
          request.requestKind === "contract_activation" && request.billingStatus === "invoice_sent"
      ) ?? null,
    [upgradeRequests]
  );
  const attentionItems = useMemo(
    () => [
      {
        count: summary?.candidatesToPickUp ?? 0,
        href: "/client-dashboard/candidates",
        label: "Candidates to pick up",
        description: "Your hiring managers recommended them for hire. Start their checks.",
      },
    ].filter((item) => item.count > 0),
    [summary]
  );

  const payForActivation = async (billingRequestDocumentId: string) => {
    setPayingRequestId(billingRequestDocumentId);
    setPayError(null);
    try {
      const response = await fetch("/api/client/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingRequestDocumentId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error ?? "Checkout could not be opened");
      }
      if (body.data?.fulfilled || body.data?.billingStatus === "paid") {
        window.location.href = "/client-dashboard/billing/";
        return;
      }
      if (!body.data?.checkoutUrl) {
        throw new Error("Checkout link is unavailable. Contact CTRL support if this persists.");
      }
      window.location.href = body.data.checkoutUrl as string;
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Checkout could not be opened");
    } finally {
      setPayingRequestId(null);
      setPendingPayment(null);
    }
  };

  return (
    <div className="space-y-8">
      <ClientPageHeader
        title={summary?.client?.name ?? "Overview"}
        description="What needs your attention at this organisation."
        notice={
          payError ? (
            <ClientErrorBanner tone="error">{payError}</ClientErrorBanner>
          ) : entitlements?.agreementNeeded ? (
            <ClientAgreementNotice why={entitlements.agreementNeeded} />
          ) : canPay && activationInvoice ? (
            <ClientErrorBanner tone="warning">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p>
                  Your contract is ready — payment is required to activate it
                  {activationInvoice.amountDuePence
                    ? ` (${formatMoney(activationInvoice.amountDuePence, activationInvoice.currency ?? "gbp")})`
                    : ""}
                  . Pay now to start your one-year term and unlock the platform.
                </p>
                <Button
                  size="sm"
                  className="shrink-0 gap-2 border-warning/40 bg-warning text-warning-foreground hover:bg-warning/90"
                  disabled={payingRequestId === activationInvoice.id}
                  onClick={() =>
                    setPendingPayment({
                      id: activationInvoice.id,
                      subject: activationInvoice.subject,
                      amountDuePence: activationInvoice.amountDuePence ?? null,
                      currency: activationInvoice.currency ?? "gbp",
                    })
                  }
                >
                  {payingRequestId === activationInvoice.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  Pay now
                </Button>
              </div>
            </ClientErrorBanner>
          ) : contractInactive ? (
            <ClientErrorBanner tone="warning">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p>
                  {entitlements?.lockState?.userMessage ??
                    "Your organisation contract is inactive or payment is pending. Complete billing to restore full access."}
                  {canPay ? null : " Someone with Billing access needs to do this."}
                </p>
                {canPay ? (
                  <Button asChild size="sm" className="shrink-0 border-warning/40 bg-warning text-warning-foreground hover:bg-warning/90">
                    <Link href="/client-dashboard/billing">Pay now</Link>
                  </Button>
                ) : null}
              </div>
            </ClientErrorBanner>
          ) : (error ?? accessError) ? (
            <ClientErrorBanner tone="error">{error ?? accessError}</ClientErrorBanner>
          ) : null
        }
        action={
          <ClientRefreshButton
            onClick={() => {
              void loadAccess(true);
              void loadOverview(true);
              void loadEntitlements(true);
              if (canPay) void loadUpgradeRequests(true);
            }}
            loading={loading}
          />
        }
      />

      {can("final_candidates") || can("team") ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {can("final_candidates") ? (
            <ClientStatTile
              label="Candidates to pick up"
              value={summary?.candidatesToPickUp ?? "…"}
              loading={loading && !summary}
              detail="Passed on, with nobody checking them yet"
              icon={UserCheck}
            />
          ) : null}
          {can("team") ? (
            <ClientStatTile
              label="Hiring manager seats"
              value={summary?.seats ? `${summary.seats.used}/${summary.seats.limit}` : "…"}
              loading={loading && !summary}
              detail={
                summary?.seats
                  ? `${summary.seats.available} seat${summary.seats.available === 1 ? "" : "s"} available`
                  : "Loading seats…"
              }
              icon={Users}
            />
          ) : null}
        </div>
      ) : null}

      {can("final_candidates") ? (
        <PortalDecisionLedger
          description="What needs someone to act on it."
          loading={loading && !summary}
          items={attentionItems.map((item) => ({
            id: item.href,
            title: item.label,
            detail: item.description,
            href: item.href,
            count: item.count,
          }))}
          emptyDescription="Candidate reviews are up to date."
        />
      ) : access ? (
        <nav aria-label="What you can open" className="grid gap-3 sm:grid-cols-2">
          {clientNavGroups(access.areas)
            .flatMap(({ items }) => items)
            .filter(({ href }) => href !== "/client-dashboard")
            .map(({ href, icon, label }) => (
              <ClientQuickLink
                key={href}
                href={href}
                icon={icon}
                title={label}
                description={QUICK_LINK_TEXT[label] ?? ""}
              />
            ))}
        </nav>
      ) : null}

      <ClientPaymentConfirmDialog
        payment={pendingPayment}
        busy={payingRequestId !== null}
        onCancel={() => setPendingPayment(null)}
        onConfirm={() => {
          if (pendingPayment) void payForActivation(pendingPayment.id);
        }}
      />
    </div>
  );
}
