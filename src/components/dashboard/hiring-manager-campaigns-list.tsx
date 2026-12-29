"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Plus, Search } from "lucide-react";
import { PageHeader, PageHeaderActions, PageTabs, headerMainClass } from "@/components/dashboard/brief/page-header";
import { BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { CampaignTable } from "@/components/dashboard/brief/campaign-table";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import { Button } from "@/components/ui/button";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";

const GROUPS = [
  { id: "all", label: "All" },
  { id: "Live", label: "Live" },
  { id: "Draft", label: "Drafts" },
] as const;
type Group = (typeof GROUPS)[number]["id"];
/** Fewer than this and they can see them all, so there's nothing to search for. */
const WORTH_SEARCHING = 6;

export function HiringManagerCampaignsList() {
  const { campaigns, campaignDetails, error, lastRefreshAt } = useHiringManagerPortal();
  const [group, setGroup] = useState<Group>("all");
  const [typed, setTyped] = useState("");
  const searchId = useId();
  const firstLoad = lastRefreshAt === null && campaigns.length === 0 && !error;
  const kept = campaigns.filter(({ status }) => status !== "Archived");
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = kept.filter(({ name, role }) => words.every((word) => `${name} ${role}`.toLowerCase().includes(word)));
  const shown = matching.filter(({ status }) => group === "all" || status === group);
  const mixed = new Set(kept.map(({ status }) => status)).size > 1;

  return (
    <>
      <PageHeader title="Campaigns">
        <PageHeaderActions>
          <Link className={headerMainClass} href="/hiring-manager-dashboard/campaigns/create"><Plus className="h-4 w-4" aria-hidden="true" />Create campaign</Link>
        </PageHeaderActions>
      </PageHeader>

      <div className="space-y-4">
        {error ? <HmErrorBanner>{error}</HmErrorBanner> : null}
        {firstLoad ? (
          <BriefLoading label="Loading campaigns…" rows={6} />
        ) : kept.length === 0 ? (
          error ? null : (
            <BriefEmpty title="No campaigns yet">Create one to start inviting candidates.</BriefEmpty>
          )
        ) : (
          <>
            {mixed ? (
              <PageTabs
                label="Show"
                value={group}
                onChange={setGroup}
                choices={GROUPS.map(({ id, label }) => ({ id, label, count: matching.filter(({ status }) => id === "all" || status === id).length }))}
              />
            ) : null}
            {kept.length >= WORTH_SEARCHING ? (
              <div className="relative sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <label htmlFor={searchId} className="sr-only">Find a campaign</label>
                <input
                  id={searchId}
                  type="search"
                  autoComplete="off"
                  placeholder="Campaign or role"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-[0.9375rem] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            ) : null}
            {shown.length ? (
              <CampaignTable campaigns={shown} details={campaignDetails} />
            ) : (
              <BriefEmpty title="No matches" action={<Button variant="outline" onClick={() => { setTyped(""); setGroup("all"); }}>Show all campaigns</Button>}>
                Try part of the name or role.
              </BriefEmpty>
            )}
          </>
        )}
      </div>
    </>
  );
}
