import type { LucideIcon } from "lucide-react";
import {
  BookOpenCheck,
  FolderKanban,
  Headset,
  LayoutDashboard,
  Users,
  ScrollText,
} from "lucide-react";

export type HmNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
};

export type HmNavGroup = { label: string; items: HmNavItem[]; collapsible?: boolean };

const normalizePath = (pathname: string) => pathname.replace(/\/+$/, "") || "/";

export const HM_NAV_GROUPS: HmNavGroup[] = [
  {
    label: "Main",
    items: [
      {
        href: "/hiring-manager-dashboard",
        label: "Overview",
        icon: LayoutDashboard,
        isActive: (p) => normalizePath(p) === "/hiring-manager-dashboard",
      },
      {
        href: "/hiring-manager-dashboard/campaigns",
        label: "Campaigns",
        icon: FolderKanban,
        isActive: (p) =>
          p.startsWith("/hiring-manager-dashboard/campaigns") ||
          p.startsWith("/hiring-manager-dashboard/sessions"),
      },
      {
        href: "/hiring-manager-dashboard/candidates",
        label: "Candidates",
        icon: Users,
        isActive: (p) => p.startsWith("/hiring-manager-dashboard/candidates"),
      },
      {
        href: "/hiring-manager-dashboard/support",
        label: "Support",
        icon: Headset,
        isActive: (p) => p.startsWith("/hiring-manager-dashboard/support"),
      },
    ],
  },
  {
    label: "Account and records",
    collapsible: true,
    items: [
      {
        href: "/hiring-manager-dashboard/activity",
        label: "Activity",
        icon: ScrollText,
        isActive: (p) =>
          p.startsWith("/hiring-manager-dashboard/activity") ||
          p.startsWith("/hiring-manager-dashboard/activity-logs"),
      },
    ],
  },
  {
    label: "Reference",
    collapsible: true,
    items: [
      {
        href: "/hiring-manager-dashboard/assessments",
        label: "Assessment library",
        icon: BookOpenCheck,
        isActive: (p) => p.startsWith("/hiring-manager-dashboard/assessments"),
      },
    ],
  },
];

const byHref = (href: string) =>
  HM_NAV_GROUPS.flatMap((group) => group.items).find((item) => item.href === href)!;

/** Across the top of the navy panel. */
export const HM_MAIN_NAV = [
  byHref("/hiring-manager-dashboard"),
  byHref("/hiring-manager-dashboard/campaigns"),
  byHref("/hiring-manager-dashboard/candidates"),
];

/** At the foot of the navy panel. */
export const HM_MORE_NAV = [
  byHref("/hiring-manager-dashboard/support"),
  { ...byHref("/hiring-manager-dashboard/activity"), label: "Activity log" },
  byHref("/hiring-manager-dashboard/assessments"),
];

export const HM_NAV_ITEMS = HM_NAV_GROUPS.flatMap((g) => g.items);

export function getActiveHmNavItem(pathname: string) {
  return HM_NAV_ITEMS.find((item) => item.isActive(pathname));
}
