"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  HiringManagerCampaignBuilder,
  type CampaignDraft,
} from "@/components/dashboard/hiring-manager-campaign-builder";
import { HiringManagerPageHeader } from "@/components/dashboard/hiring-manager-page-header";
import { portalAlertErrorClass, portalPanelNestedClass } from "@/components/dashboard/portal/portal-design-tokens";
import { isArchivedCampaign, isLiveCampaign } from "@/lib/hiring-manager/campaign-status";
import { cn } from "@/lib/utils";
import type { HiringManagerAssessment } from "@/services/hiring-manager-assessments.service";
import {
  HiringManagerPortalClientService,
  type HiringManagerCampaignDetail,
} from "@/services/hiring-manager-portal-client.service";
import { preferredAssessmentReleaseVersion } from "@/lib/assessment-platform-registry";
import { ArrowLeft, Pencil } from "lucide-react";

function deliveryModeFromCampaign(
  mode: HiringManagerCampaignDetail["deliveryMode"]
): "in_person" | "remote" | "hybrid" {
  switch (mode) {
    case "Remote":
      return "remote";
    case "Hybrid":
      return "hybrid";
    default:
      return "in_person";
  }
}

type HiringManagerCampaignEditViewProps = {
  campaignId: string;
  assessments: HiringManagerAssessment[];
  allowRemoteDelivery?: boolean;
  allowHybridDelivery?: boolean;
};

/** The date the browser's own date field shows for a saved time. */
function toDateField(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

function toDraft(
  campaign: HiringManagerCampaignDetail,
  assessments: HiringManagerAssessment[]
): CampaignDraft {
  const slugs = campaign.linkedAssessmentSlugs;
  const weights = campaign.resolvedStackSummary?.assessments ?? [];
  const equalShare = Math.floor(100 / slugs.length);
  const remainder = 100 - equalShare * slugs.length;

  return {
    campaignName: campaign.name,
    roleTitle: campaign.role,
    location: campaign.site ?? "",
    deliveryMode: deliveryModeFromCampaign(campaign.deliveryMode),
    candidateVolume: String(campaign.expectedCandidates ?? 1),
    startDate: toDateField(campaign.startsOn),
    endDate: toDateField(campaign.endsOn),
    assessmentSlugs: slugs,
    // Campaigns from before weights were saved score every assessment equally.
    assessmentWeights: Object.fromEntries(
      slugs.map((slug, index) => [
        slug,
        weights.find((item) => item.slug === slug)?.weight ??
          equalShare + (index < remainder ? 1 : 0),
      ])
    ),
    assessmentVersions: Object.fromEntries(
      slugs.map((slug) => [
        slug,
        assessments
          .find((assessment) => assessment.slug === slug)
          ?.availableVersions.find(
            (version) => version.releaseId === campaign.assessmentReleaseIds?.[slug]
          )?.version ?? preferredAssessmentReleaseVersion(slug),
      ])
    ),
    assessmentThresholds: {},
    typingDifficulty: "Base",
    prioritisationScoringMode: "Basic",
  };
}

export function HiringManagerCampaignEditView({
  campaignId,
  assessments,
  allowRemoteDelivery = false,
  allowHybridDelivery = false,
}: HiringManagerCampaignEditViewProps) {
  const [campaign, setCampaign] = useState<HiringManagerCampaignDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await HiringManagerPortalClientService.getCampaignDetail(campaignId, {
          force: true,
        });
        if (!cancelled) {
          setCampaign(data);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : "Campaign could not be loaded."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  const editing = useMemo(
    () =>
      campaign
        ? {
            campaignId,
            draft: toDraft(campaign, assessments),
            deliveryLocked: isLiveCampaign(campaign),
            assessmentsLocked: campaign.assessmentsLocked ?? false,
          }
        : null,
    [assessments, campaign, campaignId]
  );

  if (isLoading) {
    return (
      <div className={cn(portalPanelNestedClass, "p-6 text-sm text-muted-foreground")}>
        Loading campaign...
      </div>
    );
  }

  if (!campaign || !editing) {
    return (
      <div className="space-y-4">
        <Button variant="outline" asChild>
          <Link href={`/hiring-manager-dashboard/campaigns/${campaignId}`}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to campaign
          </Link>
        </Button>
        <div className={cn(portalAlertErrorClass, "p-4 text-sm")}>
          {error || "Campaign could not be loaded."}
        </div>
      </div>
    );
  }

  if (isArchivedCampaign(campaign)) {
    return (
      <div className="max-w-3xl space-y-4">
        <Button variant="outline" asChild>
          <Link href={`/hiring-manager-dashboard/campaigns/${campaignId}`}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to campaign
          </Link>
        </Button>
        <div className={cn(portalAlertErrorClass, "p-4 text-sm leading-relaxed")}>
          This campaign has been deleted, so it can&apos;t be changed.
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl space-y-6">
      <HiringManagerPageHeader
        eyebrow="Campaign editing"
        title={`Edit ${campaign.name}`}
        description="Change the name, role, dates and location at any time. Assessments and weights lock when the first candidate starts."
        icon={Pencil}
        action={
          <Button variant="outline" asChild>
            <Link href={`/hiring-manager-dashboard/campaigns/${campaignId}`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to campaign
            </Link>
          </Button>
        }
      />

      <HiringManagerCampaignBuilder
        editing={editing}
        assessments={assessments}
        allowRemoteDelivery={allowRemoteDelivery}
        allowHybridDelivery={allowHybridDelivery}
      />
    </div>
  );
}
