import { Lock } from "lucide-react";
import { portalBadgeClass } from "@/components/dashboard/portal/portal-design-tokens";

export const hiringManagerSupport = [
  {
    title: "Campaign support",
    description: "Help with campaigns, access codes and sessions.",
  },
  {
    title: "Assessment support",
    description: "Ask about assessments before your campaign goes live.",
  },
  {
    title: "Plan and access",
    description: "Ask for remote delivery or premium assessments.",
  },
];

export function getStatusTone(_status: string) {
  return `shrink-0 whitespace-nowrap ${portalBadgeClass}`;
}

export const premiumLockMeta = {
  icon: Lock,
  label: "Premium",
  helper: "You can see this now, and use it once it's part of your plan.",
};

export const sessionGuideSteps = [
  {
    title: "Create session",
    body: "Set the date, the number of candidates and how it's delivered.",
  },
  {
    title: "Share the access code",
    body: "Open the session to see the code or link for candidates.",
  },
  {
    title: "Follow progress",
    body: "See who has finished, and open their reports.",
  },
];
