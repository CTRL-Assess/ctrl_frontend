"use client";

import { useEffect, useMemo, useState } from "react";
import { HiringManagerCampaignBuilder } from "@/components/dashboard/hiring-manager-campaign-builder";
import { PageHeader } from "@/components/dashboard/brief/page-header";
import { BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { draftFrom } from "@/lib/hiring-manager/campaign-draft";
import { isArchivedCampaign, isLiveCampaign } from "@/lib/hiring-manager/campaign-status";
import type { HiringManagerAssessment } from "@/services/hiring-manager-assessments.service";
import {
  HiringManagerPortalClientService,
  type HiringManagerCampaignDetail,
} from "@/services/hiring-manager-portal-client.service";

type HiringManagerCampaignEditViewProps = {
  campaignId: string;
  assessments: HiringManagerAssessment[];
  allowRemoteDelivery?: boolean;
  allowHybridDelivery?: boolean;
};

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
            draft: draftFrom(campaign, assessments),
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
        <PageHeader title="Edit campaign" back={{ href: `/hiring-manager-dashboard/campaigns/${campaignId}`, label: "Campaign" }} />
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
