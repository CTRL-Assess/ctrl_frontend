import type { LucideIcon } from "lucide-react";
import { CalendarClock, Headset } from "lucide-react";

export const ASSESSOR_HOME = "/assessor-dashboard";

/** The interview room preview, on made-up data. Never shown in production. */
export const ASSESSOR_DEMO_HOME = "/demo/assessor-portal";

export const assessorDemoPaths = {
  interviews: ASSESSOR_DEMO_HOME,
  /** `viewerId` stands in for signing in as that assessor. */
  room: (id: string, viewerId?: string) =>
    `${ASSESSOR_DEMO_HOME}/room/${encodeURIComponent(id)}${viewerId ? `?as=${encodeURIComponent(viewerId)}` : ""}`,
};

export const assessorPaths = {
  campaign: (id: string) => `${ASSESSOR_HOME}/campaigns/${encodeURIComponent(id)}`,
};

export type AssessorNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
};

export type AssessorNavGroup = { label: string; items: AssessorNavItem[]; collapsible?: boolean };

const interviews = (home: string): AssessorNavItem => ({
  href: home,
  label: "Interviews",
  icon: CalendarClock,
  isActive: (pathname) =>
    pathname.replace(/\/+$/, "") === home || pathname.startsWith(`${home}/campaigns/`),
});

export const ASSESSOR_NAV_GROUPS: AssessorNavGroup[] = [
  {
    label: "Workspace",
    items: [
      interviews(ASSESSOR_HOME),
      {
        href: `${ASSESSOR_HOME}/support`,
        label: "Support",
        icon: Headset,
        isActive: (pathname) => pathname.startsWith(`${ASSESSOR_HOME}/support`),
      },
    ],
  },
];

export const ASSESSOR_DEMO_NAV_GROUPS: AssessorNavGroup[] = [
  { label: "Workspace", items: [interviews(ASSESSOR_DEMO_HOME)] },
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
