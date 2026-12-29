"use client";

import Link from "next/link";
import { useMemo } from "react";
import { BriefPanel, BriefPanelActions, briefPanelMainClass } from "@/components/dashboard/brief/brief-panel";
import { BriefBar, BriefCard, BriefEmpty, BriefLoading, BriefRowLink } from "@/components/dashboard/brief/brief-ui";
import { BriefUpdated } from "@/components/dashboard/brief/brief-updated";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import { Button } from "@/components/ui/button";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { buildCandidateRows, numberWord } from "@/lib/hiring-manager/candidate-rows";
import type { HiringManagerCampaignListItem } from "@/types/hiring-manager.types";

const CAMPAIGNS = "/hiring-manager-dashboard/campaigns";
const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
const tag = "rounded-md bg-background px-2.5 py-1 text-[0.9375rem] font-medium";

export function HiringManagerCampaignsList() {
  const { campaigns, campaignDetails, error, lastRefreshAt, loading, loadOverview } = useHiringManagerPortal();
  const firstLoad = lastRefreshAt === null && campaigns.length === 0 && !error;
  const shown = campaigns.filter(({ status }) => status !== "Archived");
  const details = useMemo(
    () => new Map(campaignDetails.map((campaign) => [campaign.id, {
      ...campaign,
      toDecide: buildCandidateRows([campaign]).filter(({ stage }) => stage === "decide").length,
    }])),
    [campaignDetails],
  );

  const live = shown.filter(({ status }) => status === "Live").length;
  const drafts = shown.length - live;
  const lead = firstLoad || (error && campaigns.length === 0)
    ? "The roles you're hiring for."
    : shown.length === 0
      ? "Choose a role and its assessments, then invite people to a session."
      : shown.length === 1
        ? `You have 1 campaign. It's ${live ? "live" : "a draft"}.`
        : drafts === 0
          ? `You have ${shown.length} campaigns, all live.`
          : live === 0
            ? `You have ${shown.length} campaigns, all drafts.`
            : `You have ${shown.length} campaigns: ${live} ${live === 1 ? "is" : "are"} live and ${drafts} ${drafts === 1 ? "is a draft" : "are drafts"}.`;

  /** The most useful thing to know about it now. */
  const situation = (campaign: HiringManagerCampaignListItem) => {
    const detail = details.get(campaign.id);
    const now = Date.now();
    const next = detail?.assessmentSessions
      .filter(({ status, startsAt }) => status !== "Closed" && status !== "Cancelled" && startsAt && new Date(startsAt).getTime() > now)
      .sort((a, b) => a.startsAt!.localeCompare(b.startsAt!))[0];
    const said: string[] = [];
    if (detail?.toDecide) said.push(`${detail.toDecide === 1 ? "1 person is" : `${detail.toDecide} people are`} waiting for your decision.`);
    if (next) said.push(`Next session is on ${day.format(new Date(next.startsAt!))}.`);
    return said.length ? said.join(" ") : campaign.nextMilestone;
  };

  return (
    <>
      <BriefPanel title="Campaigns" lead={lead}>
        <BriefPanelActions>
          <Link className={briefPanelMainClass} href={`${CAMPAIGNS}/create`}>Create campaign</Link>
        </BriefPanelActions>
      </BriefPanel>

      <div className="space-y-5">
        {error ? <HmErrorBanner>{error}</HmErrorBanner> : null}
        {firstLoad ? (
          <BriefLoading label="Loading campaigns…" />
        ) : shown.length === 0 ? (
          error ? null : (
            <BriefEmpty title="No campaigns yet">Create one to choose assessments and get access codes for candidates.</BriefEmpty>
          )
        ) : (
          <BriefCard className="py-1 sm:py-2">
            <ul className="divide-y divide-border">
              {shown.map((campaign) => {
                const detail = details.get(campaign.id);
                const expected = detail?.expectedCandidates;
                const toDecide = detail?.toDecide ?? 0;
                const href = `${CAMPAIGNS}/${campaign.id}`;
                const place = detail?.location ?? campaign.deliveryMode;
                const tests = campaign.assessmentStack.length;
                return (
                  <li key={campaign.id} className="grid items-center gap-x-8 gap-y-4 py-6 md:grid-cols-[minmax(0,1fr)_11.25rem_9.5rem]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h2 className="break-words text-[1.1875rem] font-semibold leading-snug">
                          <Link className="underline-offset-4 hover:underline" href={href}>{campaign.name}</Link>
                        </h2>
                        <span className={tag}>{campaign.status}</span>
                        {campaign.access === "helper" ? <span className={tag}>Helping</span> : null}
                      </div>
                      <p className="break-words text-muted-foreground">
                        {campaign.role}, {place}. {tests === 0 ? "No assessments chosen yet." : `${numberWord(tests)[0]!.toUpperCase()}${numberWord(tests).slice(1)} assessment${tests === 1 ? "" : "s"}.`}
                      </p>
                      <p className="mt-1">{situation(campaign)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">
                        <strong className="font-semibold tabular-nums text-foreground">{campaign.candidateCount}{expected ? ` of ${expected}` : ""}</strong> joined
                      </p>
                      {expected ? <BriefBar className="mt-2" value={(campaign.candidateCount / expected) * 100} /> : null}
                    </div>
                    <div className="md:justify-self-end">
                      {toDecide ? (
                        <Button asChild className="min-h-12 px-6">
                          <Link href={`/hiring-manager-dashboard/candidates?campaign=${encodeURIComponent(campaign.id)}&stage=decide`}>
                            Decide on {toDecide}<span className="sr-only"> in {campaign.name}</span>
                          </Link>
                        </Button>
                      ) : campaign.status === "Live" && campaign.sessions === 0 ? (
                        <Button asChild variant="outline" className="min-h-12 px-5">
                          <Link href={`${href}?create=1`}>Create session<span className="sr-only"> for {campaign.name}</span></Link>
                        </Button>
                      ) : (
                        <BriefRowLink href={href} about={campaign.name}>{campaign.status === "Draft" ? "Check draft" : "Open campaign"}</BriefRowLink>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </BriefCard>
        )}
        <BriefUpdated at={lastRefreshAt} loading={loading} onRefresh={() => void loadOverview(true)} />
      </div>
    </>
  );
}
