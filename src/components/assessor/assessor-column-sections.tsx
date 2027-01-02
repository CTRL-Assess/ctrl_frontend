"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { columnRow, rise, Section } from "@/components/dashboard/brief/left-column";
import { useAssessorPortal } from "@/context/assessor-portal-provider";
import { assessorPaths } from "@/lib/assessor-nav";
import { formatInterviewDate } from "@/lib/interviews/times";
import { cn } from "@/lib/utils";

/** The rest are a click away on Interviews. */
const SHOWN = 4;

/** The assessor's part of the side bar: what needs an answer, and a way to say when they're free. */
export function AssessorColumnSections({ onGo }: { onGo?: () => void }) {
  const pathname = usePathname();
  const { campaigns, sorted: { asked, toConfirm } } = useAssessorPortal();
  // Someone else is waiting on these, so they come first.
  const waiting = [
    ...toConfirm.map((one) => ({ ...one, href: assessorPaths.interview(one.id), note: "Your view" })),
    ...asked.map((one) => ({ ...one, href: assessorPaths.row(one.id), note: formatInterviewDate(one.startsAt) })),
  ].slice(0, SHOWN);
  const campaignsAt = waiting.length ? waiting.length + 1 : 0;

  return (
    <>
      {waiting.length ? (
        <Section title="Needs your answer" place={0}>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {waiting.map(({ id, candidateName, href, note }, index) => (
              <li key={id} className="ctrl-column-row" style={rise(index + 1)}>
                <Link prefetch={false} href={href} onClick={onGo} className={cn(columnRow, "min-h-9")}>
                  <span className="truncate">{candidateName}</span>
                  <span className="ml-auto shrink-0 tabular-nums"><span className="sr-only">, </span>{note}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {campaigns.length ? (
        <Section title="When you're free" place={campaignsAt}>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {campaigns.map(({ id, title }, index) => {
              const href = assessorPaths.campaign(id);
              const current = pathname.replace(/\/+$/, "") === href;
              return (
                <li key={id} className="ctrl-column-row" style={rise(campaignsAt + index + 1)}>
                  <Link prefetch={false} href={href} onClick={onGo} aria-current={current ? "page" : undefined} className={cn(columnRow, "min-h-9", current && "bg-card font-semibold text-foreground hover:bg-card")}>
                    <span className="truncate">{title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}
    </>
  );
}
