import { BriefcaseBusiness, CalendarDays, HelpCircle } from "lucide-react";
import type { PortalNavItem } from "@/components/dashboard/brief/left-column";

const normalizePath = (pathname: string) => pathname.replace(/\/+$/, "") || "/";

export const MY_ASSESSMENTS: PortalNavItem = {
  href: "/candidate-dashboard",
  label: "My assessments",
  icon: BriefcaseBusiness,
  isActive: (p) => normalizePath(p) === "/candidate-dashboard" || p.startsWith("/candidate-dashboard/my-assessments"),
};

export const INTERVIEWS: PortalNavItem = {
  href: "/candidate-dashboard/interviews",
  label: "Interviews",
  icon: CalendarDays,
  isActive: (p) => p.startsWith("/candidate-dashboard/interviews"),
};

const SUPPORT: PortalNavItem = {
  href: "/candidate-dashboard/support",
  label: "Support",
  icon: HelpCircle,
  isActive: (p) => p.startsWith("/candidate-dashboard/support") || p.startsWith("/candidate-dashboard/help-support"),
};

/** Most candidates never have an interview, so they don't see a link to them. */
export const CANDIDATE_MAIN_NAV = [MY_ASSESSMENTS, SUPPORT];
export const CANDIDATE_MAIN_NAV_WITH_INTERVIEWS = [MY_ASSESSMENTS, INTERVIEWS, SUPPORT];

/** On a phone there's room for these beside the menu. */
export const CANDIDATE_PHONE_NAV = [MY_ASSESSMENTS];
export const CANDIDATE_PHONE_NAV_WITH_INTERVIEWS = [MY_ASSESSMENTS, INTERVIEWS];
