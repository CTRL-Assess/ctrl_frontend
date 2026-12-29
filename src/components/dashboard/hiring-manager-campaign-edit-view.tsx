"use client";

import { useEffect, useMemo, useState } from "react";
import {
  HiringManagerCampaignBuilder,
  type CampaignDraft,
} from "@/components/dashboard/hiring-manager-campaign-builder";
import { BriefPanel } from "@/components/dashboard/brief/brief-panel";
import { BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { isArchivedCampaign, isLiveCampaign } from "@/lib/hiring-manager/campaign-status";
import type { HiringManagerAssessment } from "@/services/hiring-manager-assessments.service";
import {
  HiringManagerPortalClientService,
  type HiringManagerCampaignDetail,
} from "@/services/hiring-manager-portal-client.service";
import { preferredAssessmentReleaseVersion } from "@/lib/assessment-platform-registry";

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
            loadError instanceof Error ? loadError.message : "We couldn't load the campaign."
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

  const problem = isLoading
    ? null
    : !campaign || !editing
      ? error || "We couldn't load the campaign."
      : isArchivedCampaign(campaign)
        ? "This campaign has been deleted, so it can't be changed."
        : null;

  if (isLoading || problem || !editing) {
    return (
      <>
        <BriefPanel title="Edit campaign" back={{ href: `/hiring-manager-dashboard/campaigns/${campaignId}`, label: "Campaign" }} />
        {isLoading ? <BriefLoading label="Loading campaign…" rows={4} /> : <PortalAlert tone="error"><p>{problem}</p></PortalAlert>}
      </>
    );
  }

  return (
    <HiringManagerCampaignBuilder
      editing={editing}
      assessments={assessments}
      allowRemoteDelivery={allowRemoteDelivery}
      allowHybridDelivery={allowHybridDelivery}
    />
  );
}
