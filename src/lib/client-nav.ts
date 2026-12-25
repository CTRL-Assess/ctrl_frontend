import type { LucideIcon } from "lucide-react";
import {
  FileText,
  Home,
  MessageSquare,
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
    label: "Workspace",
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
    label: "Account & records",
    items: [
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
      {
        href: "/client-dashboard/support",
        label: "Support",
        icon: MessageSquare,
        isActive: (pathname) =>
          pathname.startsWith("/client-dashboard/support") ||
          pathname.startsWith("/client-dashboard/messages"),
      },
    ],
  },
];

/** The menu for someone with these areas. */
export const clientNavGroups = (areas: readonly ClientArea[]) =>
  CLIENT_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(({ area }) => !area || areas.includes(area)),
  }));

export const CLIENT_NAV_ITEMS = CLIENT_NAV_GROUPS.flatMap((group) => group.items);

export type ClientBreadcrumb = { label: string; href?: string };

const SEGMENT_LABELS: Record<string, string> = {
  "client-dashboard": "Client",
  team: "Team",
  "hiring-managers": "Team",
  candidates: "Candidates",
  "client-approved-candidates": "Candidates",
  "candidate-approvals": "Candidates",
  agreement: "Agreement",
  billing: "Billing",
  "upgrade-requests": "Billing",
  "assessment-recovery": "Assessment recovery",
  activity: "Activity",
  "activity-logs": "Activity",
  support: "Support",
  messages: "Support",
};

export function getClientBreadcrumbs(pathname: string): ClientBreadcrumb[] {
  const path = normalizePath(pathname);
  const segments = path.split("/").filter(Boolean);

  if (segments.length <= 1) {
    return [{ label: "Overview" }];
  }

  const crumbs: ClientBreadcrumb[] = [
    { label: "Client", href: "/client-dashboard" },
  ];

  for (let index = 1; index < segments.length; index += 1) {
    const segment = segments[index];
    const label = SEGMENT_LABELS[segment] ?? segment;
    const isLast = index === segments.length - 1;
    const href = isLast
      ? undefined
      : `/client-dashboard/${segments.slice(1, index + 1).join("/")}`;
    crumbs.push({ label, href });
  }

  return crumbs;
}

export function getActiveClientNavItem(pathname: string): ClientNavItem | undefined {
  return CLIENT_NAV_ITEMS.find((item) => item.isActive(pathname));
}
