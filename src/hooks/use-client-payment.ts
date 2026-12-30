"use client";

import { useCallback, useState } from "react";
import type { PendingPayment } from "@/components/dashboard/client/client-payment-confirm-dialog";
import type { ClientUpgradeRequestRecord } from "@/lib/client/entitlements";

/** Extra seats go on the monthly bill, so a seats-only request has nothing due now but still needs confirming. */
export const isPayable = (request: ClientUpgradeRequestRecord) =>
  request.upgradeType !== "seat_decrease" &&
  ((request.amountDuePence ?? 0) > 0 || (request.monthlyAmountPence ?? 0) > 0) &&
  (request.billingStatus === "invoice_sent" || request.billingStatus === "requested");

/** Pays for a year with CTRL, which has to be accepted first. */
export const isForContract = ({ requestKind }: ClientUpgradeRequestRecord) =>
  requestKind === "contract_activation" || requestKind === "contract_renewal";

export const payLabel = ({ amountDuePence }: ClientUpgradeRequestRecord) => ((amountDuePence ?? 0) > 0 ? "Pay now" : "Add seats");

/** Every payment is shown and confirmed first, then finished on Stripe's page. */
export function useClientPayment(onPaid: (requestId: string) => Promise<void> | void) {
  const [payment, setPayment] = useState<PendingPayment | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = useCallback((request: ClientUpgradeRequestRecord) => {
    setError(null);
    setPayment({
      id: request.id,
      subject: request.subject,
      amountDuePence: request.amountDuePence ?? null,
      monthlyAmountPence: request.monthlyAmountPence ?? 0,
      currency: request.currency ?? "gbp",
      ...(request.payload?.type === "upgrade_bundle" && request.payload.lineItems ? { lineItems: request.payload.lineItems } : {}),
    });
  }, []);

  const confirm = async () => {
    if (!payment) return;
    setPayingId(payment.id);
    setError(null);
    try {
      const response = await fetch("/api/client/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingRequestDocumentId: payment.id }),
      });
      const body = (await response.json().catch(() => ({}))) as { data?: { checkoutUrl?: string | null; fulfilled?: boolean; billingStatus?: string }; error?: unknown };
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "We couldn't open the payment page.");
      if (body.data?.fulfilled || body.data?.billingStatus === "paid") {
        await onPaid(payment.id);
        return;
      }
      if (!body.data?.checkoutUrl) throw new Error("We couldn't find the payment page. Contact CTRL Support if this keeps happening.");
      window.location.href = body.data.checkoutUrl;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't open the payment page.");
    } finally {
      setPayingId(null);
      setPayment(null);
    }
  };

  return { payment, payingId, error, ask, cancel: () => setPayment(null), confirm: () => void confirm() };
}
