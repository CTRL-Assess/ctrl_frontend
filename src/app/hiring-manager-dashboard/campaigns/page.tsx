import { FolderKanban } from "lucide-react";
import { HiringManagerCampaignsList } from "@/components/dashboard/hiring-manager-campaigns-list";
import { HiringManagerPageHeader } from "@/components/dashboard/hiring-manager-page-header";

export default function HiringManagerCampaignsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <HiringManagerPageHeader
        eyebrow="Hiring manager"
        title="Campaigns"
        description="Set up campaigns, add sessions and see how candidates are getting on."
        icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
      />

      <HiringManagerCampaignsList />
    </div>
  );
}
