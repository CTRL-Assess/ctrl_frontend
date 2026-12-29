import { HiringManagerCampaignBuilder } from "@/components/dashboard/hiring-manager-campaign-builder";
import { getHiringManagerAssessments } from "@/services/hiring-manager-assessments.service";

export const dynamic = "force-dynamic";

export default async function CreateHiringManagerCampaignPage() {
  const { assessments, error } = await getHiringManagerAssessments({
    includeVersions: true,
  });

  return (
    <HiringManagerCampaignBuilder
      assessments={assessments}
      notice={error}
      allowRemoteDelivery
      allowHybridDelivery
    />
  );
}
