"use client";

import { AskDialog } from "@/components/dashboard/client/portal/ask-dialog";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";

export type PendingPayment = {
  id: string;
  subject: string;
  amountDuePence?: number | null;
  /** Extra seats added to the monthly contract bill (not charged here). */
  monthlyAmountPence?: number;
  currency?: string | null;
  lineItems?: ReadonlyArray<{
    label: string;
    quantity: number;
    unitAmountPence: number;
    billingInterval?: "month" | "once";
  }>;
};

const line = "flex items-baseline justify-between gap-4";

/**
 * Every payment goes through here first. A saved card must never be charged
 * without the payer seeing the amount and confirming it.
 */
export function ClientPaymentConfirmDialog({ payment, busy, onCancel, onConfirm }: {
  payment: PendingPayment | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!payment) return null;
  const currency = payment.currency ?? "gbp";
  const lineItems = payment.lineItems ?? [];
  const monthly = payment.monthlyAmountPence ?? 0;
  const due = payment.amountDuePence ?? 0;
  // Only seats, billed on the subscription: nothing is paid on Stripe now.
  const seatsOnly = monthly > 0 && due <= 0;

  return (
    <AskDialog
      title={seatsOnly ? "Confirm the seat change" : "Confirm this payment"}
      about={payment.subject || "Check the cost before you continue."}
      busy={busy}
      onClose={onCancel}
      actions={
        <>
          <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button type="button" className="h-10" disabled={busy} onClick={onConfirm}>
            {busy ? (seatsOnly ? "Adding…" : "Opening…") : seatsOnly ? "Add seats" : "Continue to payment"}
          </Button>
        </>
      }
    >
      <div className="rounded-xl border border-border bg-[hsl(var(--brief-side))] px-4 py-3">
        {lineItems.length ? (
          <ul className="mb-3 space-y-1.5 border-b border-border pb-3 text-[0.9375rem]">
            {lineItems.map((item, index) => (
              <li key={`${item.label}-${index}`} className={line}>
                <span className="min-w-0 break-words text-muted-foreground">{item.label}{item.quantity > 1 && !item.label.startsWith(`${item.quantity} `) ? ` × ${item.quantity}` : ""}</span>
                <span className="shrink-0 tabular-nums">{formatMoney(item.unitAmountPence * item.quantity, currency)}{item.billingInterval === "month" ? " a month" : ""}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <dl className="space-y-1.5 font-semibold">
          {monthly > 0 ? <div className={line}><dt>Added to your monthly bill</dt><dd className="shrink-0 tabular-nums">{formatMoney(monthly, currency)} a month</dd></div> : null}
          {seatsOnly ? null : <div className={line}><dt>Amount due now</dt><dd className="shrink-0 text-[1.125rem] tabular-nums">{due ? formatMoney(due, currency) : "Not set"}</dd></div>}
        </dl>
      </div>
      <p className="text-[0.9375rem] leading-6 text-muted-foreground">
        {seatsOnly
          ? "You get the seats straight away. We'll add the part-month to your next monthly bill."
          : "You'll confirm the payment on Stripe's secure page, even if you've saved a card or Direct Debit. You won't be charged until you do."}
        {!seatsOnly && monthly > 0 ? " Extra seats go on your monthly bill once you've paid." : ""}
      </p>
    </AskDialog>
  );
}
