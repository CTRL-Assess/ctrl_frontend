import { BriefCallout } from "@/components/dashboard/brief/brief-ui";
import { Button } from "@/components/ui/button";
import type { ClientUpgradeRequestRecord } from "@/lib/client/entitlements";
import { formatMoney } from "@/lib/money";

/** A new client's first invoice. Nothing else opens until it's paid. */
export function ActivationNotice({ invoice, busy, onPay }: { invoice: ClientUpgradeRequestRecord; busy: boolean; onPay: () => void }) {
  return (
    <BriefCallout
      title={`Your contract is ready to pay${invoice.amountDuePence ? `: ${formatMoney(invoice.amountDuePence, invoice.currency ?? "gbp")}` : ""}`}
      action={<Button type="button" className="h-10 px-4" disabled={busy} onClick={onPay}>{busy ? "Opening…" : "Pay now"}</Button>}
    >
      Your account opens and your year starts when you pay.
    </BriefCallout>
  );
}
