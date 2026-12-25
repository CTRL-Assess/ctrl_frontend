import { Printer } from "lucide-react";
import { portalPanelNestedClass } from "@/components/dashboard/portal/portal-design-tokens";
import { contractPlanLabel } from "@/lib/client/contract-tier-inclusions";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import { Button } from "@/components/ui/button";
import type { AgreementAcceptance, AgreementTerms, AgreementWording } from "@/lib/agreement";
import { formatMoney } from "@/lib/money";
import { printText } from "@/lib/print-text";
import { cn } from "@/lib/utils";

/** What a client is agreeing to, or agreed to. */
export function AgreementTermsTable({ terms }: { terms: AgreementTerms }) {
  const rows = [
    ["Plan", contractPlanLabel(terms.tier)],
    ["Hiring manager seats", String(terms.seatCount)],
    [
      "Price",
      terms.annualPricePence === null
        ? "No charge"
        : `${formatMoney(terms.annualPricePence)} a year, charged monthly`,
    ],
    [
      "Dates",
      terms.start && terms.end
        ? `${formatDate(terms.start)} to ${formatDate(terms.end)}`
        : "One year, from the day you pay",
    ],
  ];
  return (
    <dl className={cn(portalPanelNestedClass, "grid gap-4 p-4 sm:grid-cols-2")}>
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Shown exactly as CTRL published it. */
export function AgreementText({ body }: { body: string }) {
  return (
    <p className="max-w-prose whitespace-pre-wrap break-words text-sm leading-7 text-foreground">
      {body}
    </p>
  );
}

export function PrintAgreementButton({ wording }: { wording: AgreementWording }) {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-11 w-full gap-2 sm:w-auto"
      onClick={() =>
        printText(`CTRL licensing agreement, version ${wording.number}`, wording.body)
      }
    >
      <Printer className="h-4 w-4" aria-hidden="true" />
      Print or save as PDF
    </Button>
  );
}

export const acceptedBy = ({ acceptedAt, name }: AgreementAcceptance) =>
  `${name} on ${formatDate(acceptedAt)}`;
