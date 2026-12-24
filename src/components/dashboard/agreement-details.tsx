import { portalPanelNestedClass } from "@/components/dashboard/portal/portal-design-tokens";
import { contractPlanLabel } from "@/lib/client/contract-tier-inclusions";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import type { AgreementAcceptance, AgreementTerms } from "@/lib/agreement";
import { formatMoney } from "@/lib/money";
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

export const acceptedBy = ({ acceptedAt, jobTitle, name }: AgreementAcceptance) =>
  `${name}, ${jobTitle}, on ${formatDate(acceptedAt)}`;
