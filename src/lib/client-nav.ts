import type { LucideIcon } from "lucide-react";
import {
  FileText,
  Headset,
  Home,
  TrendingUp,
  UserCheck,
  Users,
  ScrollText,
} from "lucide-react";
import type { ClientArea } from "@/lib/client/areas";

export type ClientNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Only for people with this area. Everyone gets the rest. */
  area?: ClientArea;
  isActive: (pathname: string) => boolean;
};

export type ClientNavGroup = {
  label: string;
  items: ClientNavItem[];
};

const normalizePath = (pathname: string) =>
  pathname.replace(/\/+$/, "") || "/";

export const CLIENT_NAV_GROUPS: ClientNavGroup[] = [
  {
    label: "Main",
    items: [
      {
        href: "/client-dashboard",
        label: "Overview",
        icon: Home,
        isActive: (pathname) => normalizePath(pathname) === "/client-dashboard",
      },
      {
        href: "/client-dashboard/candidates",
        label: "Candidates",
        icon: UserCheck,
        area: "final_candidates",
        isActive: (pathname) =>
          pathname.startsWith("/client-dashboard/candidates") ||
          pathname.startsWith("/client-dashboard/client-approved-candidates") ||
          pathname.startsWith("/client-dashboard/candidate-approvals"),
      },
      {
        href: "/client-dashboard/team",
        label: "Team",
        icon: Users,
        area: "team",
        isActive: (pathname) =>
          pathname.startsWith("/client-dashboard/team") ||
          pathname.startsWith("/client-dashboard/hiring-managers"),
      },
    ],
  },
  {
    label: "Account and records",
    items: [
      // First, as in every portal.
      {
        href: "/client-dashboard/support",
        label: "Support",
        icon: Headset,
        isActive: (pathname) =>
          pathname.startsWith("/client-dashboard/support") ||
          pathname.startsWith("/client-dashboard/messages"),
      },
      {
        href: "/client-dashboard/activity",
        label: "Activity",
        icon: ScrollText,
        area: "activity_log",
        isActive: (pathname) =>
          pathname.startsWith("/client-dashboard/activity") ||
          pathname.startsWith("/client-dashboard/activity-logs"),
      },
      {
        href: "/client-dashboard/agreement",
        label: "Agreement",
        icon: FileText,
        area: "agreement",
        isActive: (pathname) => pathname.startsWith("/client-dashboard/agreement"),
      },
      {
        href: "/client-dashboard/billing",
        label: "Billing",
        icon: TrendingUp,
        area: "billing",
        isActive: (pathname) =>
          pathname.startsWith("/client-dashboard/billing") ||
          pathname.startsWith("/client-dashboard/upgrade-requests"),
      },
    ],
  },
];

const [MAIN, MORE] = CLIENT_NAV_GROUPS.map(({ items }) => items) as [ClientNavItem[], ClientNavItem[]];
const allowed = (areas: readonly ClientArea[]) => ({ area }: ClientNavItem) => !area || areas.includes(area);

/** The menu for someone with these areas: first in the left column, and at its foot. */
export const clientNav = (areas: readonly ClientArea[]) => ({
  main: MAIN.filter(allowed(areas)),
  more: MORE.filter(allowed(areas)),
});

/** Across the top on a phone, where there's room for three. */
export function clientBar(areas: readonly ClientArea[]) {
  const billing = MORE.filter(({ area }) => area === "billing");
  return [...MAIN, ...billing].filter(allowed(areas)).slice(0, 3);
}

export const CLIENT_NAV_ITEMS = [...MAIN, ...MORE];

export function getActiveClientNavItem(pathname: string): ClientNavItem | undefined {
  return CLIENT_NAV_ITEMS.find((item) => item.isActive(pathname));
}
