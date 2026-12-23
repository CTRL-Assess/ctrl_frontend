import type { HiringManagerCampaignListItem } from "@/types/hiring-manager.types";

type Campaign = Pick<HiringManagerCampaignListItem, "status">;

/** Only live campaigns can have sessions, invitations and candidates starting. */
export function isLiveCampaign(campaign: Campaign): boolean {
  return campaign.status === "Live";
}

/** Deleting a campaign archives it; its results stay until their deletion date. */
export function isArchivedCampaign(campaign: Campaign): boolean {
  return campaign.status === "Archived";
}

/** What deleting this campaign does, shown before it happens. */
export function deleteCampaignWarning(unfinishedCandidates: number): string {
  const affected =
    unfinishedCandidates === 0
      ? "No candidates are waiting to finish."
      : unfinishedCandidates === 1
        ? "1 candidate hasn't finished yet."
        : `${unfinishedCandidates} candidates haven't finished yet.`;
  return `${affected} Its sessions will close, unused invitations will be cancelled and nobody else can start. Anyone who has already started can finish. Results are kept until their deletion date.`;
}
