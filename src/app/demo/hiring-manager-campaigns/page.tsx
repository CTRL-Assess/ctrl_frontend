import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HiringManagerCampaignBuilder } from "@/components/dashboard/hiring-manager-campaign-builder";
import { HiringManagerCampaignDetailView } from "@/components/dashboard/hiring-manager-campaign-detail";
import { HiringManagerCampaignEditView } from "@/components/dashboard/hiring-manager-campaign-edit-view";
import { HiringManagerCampaignsList } from "@/components/dashboard/hiring-manager-campaigns-list";
import type { HiringManagerAssessment } from "@/services/hiring-manager-assessments.service";

/**
 * The real campaign screens outside the signed-in area, so
 * e2e/smoke/campaigns.smoke.ts can open them: the list, `?create=1`,
 * `?campaign=<id>` and `?edit=<id>`. They have no data of their own: the test
 * supplies the API responses. Development only.
 */
export const metadata: Metadata = {
  title: "Campaign screens preview",
  robots: { index: false, follow: false },
};

const assessment = (
  slug: string,
  title: string,
  versions: string[],
): HiringManagerAssessment => ({
  id: slug,
  documentId: slug,
  slug,
  title,
  summary: "Made-up assessment for previewing this page.",
  duration: "10 min",
  durationSeconds: 600,
  skills: ["Accuracy"],
  whyItMatters: "",
  videoLabel: "",
  iconKey: "default",
  configType: "",
  isActive: true,
  passingScore: 70,
  maxAttempts: 1,
  entitlementTier: "core",
  availableVersions: versions.map((version) => ({
    version,
    releaseId: `${slug}-${version}`,
    title: `v${version}`,
    description: null,
  })),
});

const ASSESSMENTS = [
  assessment("typing", "Typing", ["1.0.0", "2.0.0"]),
  assessment("prioritisation", "Prioritisation", ["1.0.0"]),
];

export default async function DemoHiringManagerCampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string; campaign?: string; edit?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { create, campaign, edit } = await searchParams;
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {create ? (
        <HiringManagerCampaignBuilder
          assessments={ASSESSMENTS}
          allowRemoteDelivery
          allowHybridDelivery
        />
      ) : edit ? (
        <HiringManagerCampaignEditView
          campaignId={edit}
          assessments={ASSESSMENTS}
          allowRemoteDelivery
          allowHybridDelivery
        />
      ) : campaign ? (
        <HiringManagerCampaignDetailView campaignId={campaign} />
      ) : (
        <HiringManagerCampaignsList />
      )}
    </main>
  );
}
