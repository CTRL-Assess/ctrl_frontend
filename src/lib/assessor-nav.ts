import type { LucideIcon } from "lucide-react";
import { CalendarClock } from "lucide-react";

/**
 * Assessor portal routes. The prototype lives under /demo; the production
 * portal is expected at /assessor-dashboard behind an `assessor` role, so the
 * base is kept in one place.
 */
export const ASSESSOR_BASE = "/demo/assessor-portal";

export const assessorPaths = {
  interviews: ASSESSOR_BASE,
  /** `viewerId` is prototype only: it stands in for signing in as that assessor. */
  room: (id: string, viewerId?: string) =>
    `${ASSESSOR_BASE}/room/${encodeURIComponent(id)}${viewerId ? `?as=${encodeURIComponent(viewerId)}` : ""}`,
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
        href: assessorPaths.interviews,
        label: "Interviews",
        icon: CalendarClock,
        isActive: (p) => p.startsWith(ASSESSOR_BASE),
      },
    ],
  },
];

export function getAssessorBreadcrumbs() {
  return [{ label: "Interviews" }];
}
