import type { LucideIcon } from "lucide-react";
import { CalendarClock, Headset } from "lucide-react";

export const ASSESSOR_HOME = "/assessor-dashboard";

export const assessorPaths = {
  campaign: (id: string) => `${ASSESSOR_HOME}/campaigns/${encodeURIComponent(id)}`,
  interview: (id: string) => `${ASSESSOR_HOME}/interviews/${encodeURIComponent(id)}`,
};

export type AssessorNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
};

export type AssessorNavGroup = { label: string; items: AssessorNavItem[]; collapsible?: boolean };

export const ASSESSOR_NAV_GROUPS: AssessorNavGroup[] = [
  {
    label: "Workspace",
    items: [
      {
        href: ASSESSOR_HOME,
        label: "Interviews",
        icon: CalendarClock,
        isActive: (pathname) =>
          pathname.replace(/\/+$/, "") === ASSESSOR_HOME || pathname.startsWith(`${ASSESSOR_HOME}/campaigns/`),
      },
      {
        href: `${ASSESSOR_HOME}/support`,
        label: "Support",
        icon: Headset,
        isActive: (pathname) => pathname.startsWith(`${ASSESSOR_HOME}/support`),
      },
    ],
  },
];

export function getActiveAssessorNavItem(pathname: string) {
  return ASSESSOR_NAV_GROUPS.flatMap(({ items }) => items).find((item) => item.isActive(pathname));
}

export function getAssessorBreadcrumbs(pathname: string) {
  if (pathname.startsWith(`${ASSESSOR_HOME}/campaigns/`)) {
    return [{ label: "Interviews", href: ASSESSOR_HOME }, { label: "When you're free" }];
  }
  const label = getActiveAssessorNavItem(pathname)?.label ?? "Interviews";
  return label === "Interviews"
    ? [{ label }]
    : [{ label: "Assessor", href: ASSESSOR_HOME }, { label }];
}
