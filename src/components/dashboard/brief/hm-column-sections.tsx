"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { Plus } from "lucide-react";
import { columnIconButton, columnRow, Count, rise, Section } from "@/components/dashboard/brief/left-column";
import { useCandidatesWaiting } from "@/hooks/use-candidate-messages";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { buildCandidateRows, candidateReportHref, notToldYet } from "@/lib/hiring-manager/candidate-rows";
import { cn } from "@/lib/utils";

export const CAMPAIGNS = "/hiring-manager-dashboard/campaigns";
export const CANDIDATES = "/hiring-manager-dashboard/candidates";
export const SUPPORT = "/hiring-manager-dashboard/support";
/** More than this and the rest are a click away on Campaigns. */
const SHOWN = 6;

/** Candidates waiting for a decision, longest wait first. */
export function useDeciding() {
  const { campaignDetails, rejectionEmailsOn } = useHiringManagerPortal();
  return useMemo(() => {
    const candidates = buildCandidateRows(campaignDetails);
    return {
      deciding: candidates.filter(({ stage }) => stage === "decide").sort((a, b) => (a.finishedAt ?? "~").localeCompare(b.finishedAt ?? "~")),
      // CTRL switches rejection emails on for each client.
      notTold: rejectionEmailsOn ? candidates.filter(notToldYet).length : 0,
    };
  }, [campaignDetails, rejectionEmailsOn]);
}

/** The hiring manager's part of the left column: who's waiting, and their campaigns. */
export function HmColumnSections({ onGo }: { onGo?: () => void }) {
  const pathname = usePathname();
  const { campaigns } = useHiringManagerPortal();
  const { deciding, notTold } = useDeciding();
  const open = campaigns.filter(({ status }) => status !== "Archived");
  const writing = useCandidatesWaiting();
  const writingAt = Math.min(deciding.length, 3) + (writing ? 1 : 0);
  const waitingRows = writingAt + (notTold ? 1 : 0);
  const campaignsAt = waitingRows ? waitingRows + 1 : 0;

  return (
    <>
      {waitingRows ? (
        <Section title="Waiting for you" place={0}>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {deciding.slice(0, 3).map((candidate, index) => (
              <li key={candidate.id} className="ctrl-column-row" style={rise(index + 1)}>
                <Link prefetch={false} onClick={onGo} href={candidateReportHref(candidate)} className={cn(columnRow, "min-h-9", pathname.includes(`/candidates/${candidate.id}`) && "bg-card font-semibold text-foreground hover:bg-card")}>
                  <span className="truncate">{candidate.name}</span>
                  {candidate.overallScore === null ? null : <span className="ml-auto tabular-nums"><span className="sr-only">, overall score </span>{candidate.overallScore}</span>}
                </Link>
              </li>
            ))}
            {writing ? <li className="ctrl-column-row" style={rise(writingAt)}><Link onClick={onGo} href={SUPPORT} className={columnRow}><span className="truncate">Messages to answer</span><Count>{writing}</Count></Link></li> : null}
            {notTold ? <li className="ctrl-column-row" style={rise(waitingRows)}><Link onClick={onGo} href={`${CANDIDATES}?stage=rejected&outcome=not_told`} className={columnRow}><span className="truncate">Rejected, not told yet</span><Count>{notTold}</Count></Link></li> : null}
          </ul>
        </Section>
      ) : null}

      {open.length ? (
        <Section
          title="Campaigns"
          place={campaignsAt}
          action={<Link href={`${CAMPAIGNS}/create`} onClick={onGo} aria-label="Create campaign" className={cn(columnIconButton, "h-8 w-8")}><Plus className="h-4 w-4" aria-hidden="true" /></Link>}
        >
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {open.slice(0, SHOWN).map((campaign, index) => {
              const waiting = deciding.filter(({ campaignId }) => campaignId === campaign.id).length;
              const current = pathname.startsWith(`${CAMPAIGNS}/${campaign.id}`);
              return (
                <li key={campaign.id} className="ctrl-column-row" style={rise(campaignsAt + index + 1)}>
                  <Link prefetch={false} href={`${CAMPAIGNS}/${campaign.id}`} onClick={onGo} aria-current={current ? "true" : undefined} className={cn(columnRow, "min-h-9", current && "bg-card font-semibold text-foreground hover:bg-card")}>
                    <span className="truncate">{campaign.name}</span>
                    {waiting ? <Count label="to decide">{waiting}</Count> : campaign.status === "Draft" ? <span className="ml-auto text-[0.875rem]">Draft</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
          {open.length > SHOWN ? <Link href={CAMPAIGNS} onClick={onGo} style={rise(campaignsAt + SHOWN + 1)} className={cn(columnRow, "ctrl-column-row min-h-9")}>See all {open.length}</Link> : null}
        </Section>
      ) : null}
    </>
  );
}
