"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import {
  PortalAlert,
  PortalEmptyState,
  PortalPageHeader,
  PortalPanel,
} from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { fetchPortalJson } from "@/lib/portal-fetch-cache";
import type { AssessorCampaign } from "@/types/assessor.types";

function runs({ startDate, endDate }: AssessorCampaign) {
  return endDate
    ? `${formatDate(startDate)} to ${formatDate(endDate)}`
    : `From ${formatDate(startDate)}`;
}

/** The first page an assessor sees: the campaigns they interview for. */
export function AssessorCampaigns() {
  const [campaigns, setCampaigns] = useState<AssessorCampaign[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCampaigns(
        await fetchPortalJson<AssessorCampaign[]>({
          key: "assessor:campaigns",
          url: "/api/assessor/campaigns",
          fallback: [],
          minRefetchMs: 0,
        }),
      );
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "Your campaigns could not be loaded.",
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PortalPageHeader
        title="Interviews"
        description="The campaigns you interview candidates for."
        icon={CalendarClock}
      />
      {error ? (
        <PortalAlert tone="error">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>{error}</p>
            <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        </PortalAlert>
      ) : campaigns === null ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading your campaigns…
        </p>
      ) : campaigns.length === 0 ? (
        <PortalEmptyState
          icon={CalendarClock}
          title="You're not on any campaigns"
          description="Campaigns show here when a hiring manager adds you, until they end."
        />
      ) : (
        <PortalPanel padding={false}>
          <ul className="divide-y divide-border" aria-label="Your campaigns">
            {campaigns.map((campaign) => (
              <li key={campaign.id} className="space-y-1 p-4 sm:p-5">
                <h2 className="break-words font-semibold text-foreground">{campaign.title}</h2>
                <p className="break-words text-sm text-muted-foreground">
                  {[campaign.jobRole, campaign.location, runs(campaign)].filter(Boolean).join(" · ")}
                </p>
                <p className="text-sm text-muted-foreground">No interviews booked yet.</p>
              </li>
            ))}
          </ul>
        </PortalPanel>
      )}
    </div>
  );
}
