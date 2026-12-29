"use client";

import Link from "next/link";
import { BriefBar, BriefPill, briefTable, statusTone } from "@/components/dashboard/brief/brief-ui";
import { buildCandidateRows, candidateReportHref } from "@/lib/hiring-manager/candidate-rows";
import { cn } from "@/lib/utils";
import type { HiringManagerCampaignDetail, HiringManagerCampaignListItem } from "@/types/hiring-manager.types";

const CAMPAIGNS = "/hiring-manager-dashboard/campaigns";
const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" });

/** Who to look at first: whoever has waited longest. */
export const waitingLongest = (detail: HiringManagerCampaignDetail) =>
  buildCandidateRows([detail]).filter(({ stage }) => stage === "decide").sort((a, b) => (a.finishedAt ?? "~").localeCompare(b.finishedAt ?? "~"));

const actionLink = "relative z-10 -my-1.5 inline-flex min-h-10 items-center rounded-md font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** The most useful thing to do or know about it now. */
function NextStep({ campaign, detail }: { campaign: HiringManagerCampaignListItem; detail?: HiringManagerCampaignDetail }) {
  const about = <span className="sr-only"> in {campaign.name}</span>;
  const waiting = detail ? waitingLongest(detail) : [];
  if (waiting[0]) return <Link prefetch={false} className={actionLink} href={candidateReportHref(waiting[0])}>Decide on {waiting.length}{about}</Link>;
  if (campaign.status === "Draft") return <Link prefetch={false} className={actionLink} href={`${CAMPAIGNS}/${campaign.id}`}>Check and go live{about}</Link>;
  if (campaign.status === "Live" && campaign.sessions === 0) return <Link prefetch={false} className={actionLink} href={`${CAMPAIGNS}/${campaign.id}?create=1`}>Create session{about}</Link>;
  const now = Date.now();
  const next = detail?.assessmentSessions
    .filter(({ status, startsAt }) => status !== "Closed" && status !== "Cancelled" && startsAt && new Date(startsAt).getTime() > now)
    .sort((a, b) => a.startsAt!.localeCompare(b.startsAt!))[0];
  return <span className="text-muted-foreground">{next ? `Next session ${day.format(new Date(next.startsAt!))}` : "Nothing to do now"}</span>;
}

/** Campaigns, one line each. The name opens it, from anywhere on the row. */
export function CampaignTable({ campaigns, details, className }: { campaigns: readonly HiringManagerCampaignListItem[]; details: readonly HiringManagerCampaignDetail[]; className?: string }) {
  const { cell, head } = briefTable;
  return (
    <div className={cn(briefTable.shell, className)}>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Campaigns table">
        <table role="table" className={briefTable.table}>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader" className={head}>Campaign</th>
              <th scope="col" role="columnheader" className={head}>Status</th>
              <th scope="col" role="columnheader" className={cn(head, "ctrl-list-score")}>Joined</th>
              <th scope="col" role="columnheader" className={head}>Next step</th>
            </tr>
          </thead>
          <tbody role="rowgroup" className="[&>tr:last-child>*]:border-0">
            {campaigns.map((campaign) => {
              const detail = details.find(({ id }) => id === campaign.id);
              const expected = detail?.expectedCandidates;
              const place = detail?.location && !/to confirm/i.test(detail.location) ? detail.location : campaign.deliveryMode;
              return (
                <tr key={campaign.id} role="row" className="ctrl-list-row ctrl-list-row-plain relative transition-colors duration-150 [@media(hover:hover)]:hover:bg-muted/60">
                  <th scope="row" role="rowheader" className={cn(cell, "ctrl-list-name font-normal")}>
                    <Link
                      prefetch={false}
                      href={`${CAMPAIGNS}/${campaign.id}`}
                      className="break-words font-semibold after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                    >
                      {campaign.name}
                    </Link>
                    <span className="block break-words text-[0.875rem] text-muted-foreground">{[campaign.role, place].filter(Boolean).join(" · ")}</span>
                  </th>
                  <td role="cell" className={cn(cell, "ctrl-list-overall")}>
                    <span className="flex flex-wrap gap-1.5">
                      <BriefPill tone={statusTone(campaign.status)}>{campaign.status}</BriefPill>
                      {campaign.access === "helper" ? <BriefPill>Helping</BriefPill> : null}
                    </span>
                  </td>
                  <td role="cell" className={cn(cell, "ctrl-list-score whitespace-nowrap tabular-nums")}>
                    <span className="font-semibold">{campaign.candidateCount}</span>
                    {expected ? <span className="text-muted-foreground"> of {expected}</span> : null}
                    {expected ? <BriefBar className="mt-1.5 w-24" value={(campaign.candidateCount / expected) * 100} /> : null}
                  </td>
                  <td role="cell" className={cn(cell, "ctrl-list-status")}><NextStep campaign={campaign} detail={detail} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
