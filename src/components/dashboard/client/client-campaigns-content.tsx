"use client";

import Link from "next/link";
import { ArrowRight, FolderKanban } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAssessmentCatalogueIcon } from "@/assessments/plugins/display";
import { getAssessmentSettingSummary } from "@/components/dashboard/client/client-portal-utils";
import {
  ClientErrorBanner,
  ClientPageHeader,
  ClientRefreshButton,
} from "@/components/dashboard/client/client-portal-ui";
import {
  PortalEmptyState,
  PortalPanel,
  PortalSectionHeader,
  portalBadgeClass,
} from "@/components/dashboard/portal/portal-ui";
import {
  ClientCampaignCardSkeleton,
  PortalSkeletonRegion,
} from "@/components/dashboard/portal/portal-skeletons";
import { portalCardClass } from "@/components/dashboard/portal/portal-design-tokens";
import { useClientPortal } from "@/context/client-portal-provider";
import { cn } from "@/lib/utils";

export function ClientCampaignsContent() {
  const { summary, campaigns, loading, error, loadOverview } = useClientPortal();
  // Placeholders only before the first response; refreshes keep the cards.
  const isFirstLoad = loading && !summary;

  return (
    <div className="relative mx-auto max-w-7xl space-y-8 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
      <ClientPageHeader
        title="Campaigns"
        description="The live campaigns your hiring managers are running."
        notice={error ? <ClientErrorBanner message={error} /> : null}
        action={
          <ClientRefreshButton onClick={() => void loadOverview(true)} loading={loading} />
        }
      />

      <PortalPanel>
        <div className="space-y-6 p-6">
          <PortalSectionHeader
            eyebrow="Campaign register"
            title="All campaigns"
            description="Candidate data appears only after a hiring manager shares it."
          />

          {isFirstLoad && (
            <PortalSkeletonRegion label="Loading campaigns…" className="space-y-6">
              <ClientCampaignCardSkeleton />
              <ClientCampaignCardSkeleton />
            </PortalSkeletonRegion>
          )}

          {!isFirstLoad && campaigns.length === 0 && (
            <PortalEmptyState
              icon={FolderKanban}
              title="No campaigns yet"
              description="Campaigns appear here once a hiring manager puts them live."
            />
          )}

          {!isFirstLoad &&
            campaigns.map((campaign) => (
              <div
                key={campaign.id}
                className={cn(portalCardClass, "p-5")}
              >
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
                  <div className="min-w-0 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className={cn("rounded-md px-2.5 py-0.5 font-semibold", portalBadgeClass)}>
                        {campaign.status}
                      </Badge>
                      <Badge variant="outline" className="rounded-lg px-2.5 py-0.5 text-xs">
                        {campaign.deliveryMode}
                      </Badge>
                      <Badge variant="outline" className="rounded-lg px-2.5 py-0.5 text-xs">
                        {campaign.candidateCount} vacancies
                      </Badge>
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="break-words font-display text-lg font-semibold text-foreground">
                        {campaign.name}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        {campaign.role} · Created by {campaign.createdBy}
                      </p>
                    </div>
                    <div className="rounded-md border border-border bg-muted/40 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Assessment stack
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {campaign.assessmentStack.length === 0 ? (
                          <span className="text-xs text-muted-foreground">No assessments attached</span>
                        ) : (
                          campaign.assessmentStack.map((assessment) => {
                            const Icon = getAssessmentCatalogueIcon(assessment);
                            return (
                            <span
                              key={assessment}
                              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
                            >
                              <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                              {assessment}
                            </span>
                            );
                          })
                        )}
                      </div>
                      {getAssessmentSettingSummary(campaign.assessmentSettings).length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {getAssessmentSettingSummary(campaign.assessmentSettings).map((item) => (
                            <span
                              key={item.key}
                              className="rounded-lg border border-primary/15 bg-primary/5 px-2.5 py-1 text-[10px] font-semibold text-primary"
                              title={item.detail || undefined}
                            >
                              {item.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-4 rounded-md border border-border bg-muted/40 p-4">
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-foreground">{campaign.nextMilestone}</p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Open the campaign to see its assessments, sessions and shared candidates.
                      </p>
                    </div>
                    <Button variant="outline" className="min-h-11 justify-between rounded-md" asChild>
                      <Link href={`/client-dashboard/campaigns/${encodeURIComponent(campaign.id)}`}>
                        View campaign
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            ))}
        </div>
      </PortalPanel>
    </div>
  );
}
