import type { LucideIcon } from "lucide-react";
import { BriefcaseBusiness, CalendarDays, HelpCircle } from "lucide-react";

export type CandidateNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
};

export type CandidateNavGroup = { label: string; items: CandidateNavItem[]; collapsible?: boolean };

const normalizePath = (pathname: string) => pathname.replace(/\/+$/, "") || "/";

const INTERVIEWS: CandidateNavItem = {
  href: "/candidate-dashboard/interviews",
  label: "Interviews",
  icon: CalendarDays,
  isActive: (p) => p.startsWith("/candidate-dashboard/interviews"),
};

const CANDIDATE_NAV_GROUPS: CandidateNavGroup[] = [
  {
    label: "Assessments",
    items: [
      {
        href: "/candidate-dashboard",
        label: "My assessments",
        icon: BriefcaseBusiness,
        isActive: (p) =>
          normalizePath(p) === "/candidate-dashboard" ||
          p.startsWith("/candidate-dashboard/my-assessments"),
      },
    ],
  },
  {
    label: "Support",
    items: [
      {
        href: "/candidate-dashboard/support",
        label: "Support",
        icon: HelpCircle,
        isActive: (p) =>
          p.startsWith("/candidate-dashboard/support") ||
          p.startsWith("/candidate-dashboard/help-support"),
      },
    ],
  },
];

const GROUPS_WITH_INTERVIEWS = CANDIDATE_NAV_GROUPS.map((group, index) =>
  index === 0 ? { ...group, items: [...group.items, INTERVIEWS] } : group,
);

/** Most candidates never have an interview, so they don't see a link to them. */
export const candidateNavGroups = (hasInterviews: boolean) =>
  hasInterviews ? GROUPS_WITH_INTERVIEWS : CANDIDATE_NAV_GROUPS;

export function getCandidateBreadcrumbs(pathname: string) {
  const path = normalizePath(pathname);
  if (path === "/candidate-dashboard") return [{ label: "My assessments" }];
  const crumbs: Array<{ label: string; href?: string }> = [
    { label: "Candidate", href: "/candidate-dashboard" },
  ];
  if (path.includes("my-assessments")) crumbs.push({ label: "My assessments" });
  else if (path.includes("interviews")) crumbs.push({ label: INTERVIEWS.label });
  else if (path.includes("support")) crumbs.push({ label: "Support" });
  return crumbs;
}

export function getActiveCandidateNavItem(pathname: string) {
  return GROUPS_WITH_INTERVIEWS.flatMap((group) => group.items).find((item) => item.isActive(pathname));
}
