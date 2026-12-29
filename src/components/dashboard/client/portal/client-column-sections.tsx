"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { UserPlus } from "lucide-react";
import { columnRow, Count, rise, Section } from "@/components/dashboard/brief/left-column";
import { useClientPortal } from "@/context/client-portal-provider";
import { useClientWaiting } from "@/hooks/use-client-waiting";
import { currentStep, daysAtStep, personHref, stepHref, waitingTooLong } from "@/lib/client/final-candidates";
import { HIRING_STEP_LABELS, HIRING_STEPS } from "@/lib/hiring-steps";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** The rest are a click away on Candidates. */
const PEOPLE_SHOWN = 3;

/** The client's part of the left column. Names what can wait, and drops anything this person can't open. */
export function ClientColumnSections({ onGo }: { onGo?: () => void }) {
  const pathname = usePathname();
  const { can, sharedLoaded, summary } = useClientPortal();
  const { agreement, candidates, invoices, toPickUp } = useClientWaiting();
  const seats = can("team") ? summary?.seats : null;
  const free = seats?.available ?? 0;

  const link = (href: string, children: ReactNode) => (
    <Link prefetch={false} href={href} onClick={onGo} className={cn(columnRow, "min-h-9")}>{children}</Link>
  );
  const waiting = [
    ...(agreement ? [{ id: "agreement", row: link("/client-dashboard/agreement", <span className="truncate">Agreement to accept</span>) }] : []),
    ...invoices.slice(0, 1).map((invoice) => ({
      id: "invoice",
      row: link(
        "/client-dashboard/billing",
        <>
          <span className="truncate">{invoices.length === 1 ? "Invoice to pay" : "Invoices to pay"}</span>
          {invoices.length === 1 ? <span className="ml-auto tabular-nums">{formatMoney(invoice.amountDuePence ?? 0, invoice.currency ?? "gbp")}</span> : <Count>{invoices.length}</Count>}
        </>,
      ),
    })),
    ...toPickUp.slice(0, PEOPLE_SHOWN).map((candidate) => {
      const days = daysAtStep(candidate);
      return {
        id: candidate.documentId,
        row: link(
          personHref(candidate),
          <>
            <span className="truncate">{candidate.candidateName}</span>
            <span className={cn("ml-auto shrink-0 tabular-nums", waitingTooLong(candidate) && "text-warning")}>
              <span className="sr-only">, waiting </span>{days ? `${days}d` : "Today"}
            </span>
          </>,
        ),
      };
    }),
  ];
  const stepsAt = waiting.length ? waiting.length + 1 : 0;
  const showSteps = can("final_candidates") && sharedLoaded && candidates.length > 0;
  const seatsAt = stepsAt + (showSteps ? HIRING_STEPS.length + 1 : 0);

  return (
    <>
      {waiting.length ? (
        <Section title="Waiting for you" place={0}>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {waiting.map(({ id, row }, index) => <li key={id} className="ctrl-column-row" style={rise(index + 1)}>{row}</li>)}
          </ul>
        </Section>
      ) : null}

      {showSteps ? (
        <Section title="Final candidates" place={stepsAt}>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {HIRING_STEPS.map((step, index) => (
              <li key={step} className="ctrl-column-row" style={rise(stepsAt + index + 1)}>
                {link(
                  stepHref(step),
                  <>
                    <span className="truncate">{HIRING_STEP_LABELS[step]}</span>
                    <span className="ml-auto tabular-nums">{candidates.filter((candidate) => currentStep(candidate) === step).length}</span>
                  </>,
                )}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {seats ? (
        <Section title="Hiring manager seats" place={seatsAt}>
          <div className="ctrl-column-row px-2" style={rise(seatsAt + 1)}>
            <p className="text-[0.9375rem] tabular-nums">{seats.used} of {seats.limit} {seats.limit === 1 ? "seat" : "seats"} used</p>
            <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/[0.14]">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${seats.limit ? Math.min(100, (seats.used / seats.limit) * 100) : 0}%` }} />
            </span>
          </div>
          {free > 0 && !pathname.startsWith("/client-dashboard/team") ? (
            <div className="ctrl-column-row mt-1" style={rise(seatsAt + 2)}>
              {link("/client-dashboard/team?invite=hiring-manager", <><UserPlus className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" /><span className="truncate">Invite a hiring manager</span></>)}
            </div>
          ) : null}
        </Section>
      ) : null}
    </>
  );
}
