import { CalendarClock, Headset } from "lucide-react";
import type { PortalNavItem } from "@/components/dashboard/brief/left-column";

export const ASSESSOR_HOME = "/assessor-dashboard";

export const assessorPaths = {
  campaign: (id: string) => `${ASSESSOR_HOME}/campaigns/${encodeURIComponent(id)}`,
  interview: (id: string) => `${ASSESSOR_HOME}/interviews/${encodeURIComponent(id)}`,
  /** Its place in the list of interviews. */
  row: (id: string) => `${ASSESSOR_HOME}#interview-${encodeURIComponent(id)}`,
};

export const isAssessorHome = (pathname: string) => pathname.replace(/\/+$/, "") === ASSESSOR_HOME;

/** First in the side bar. Campaigns are listed under it, and open when they're free. */
export const ASSESSOR_MAIN_NAV: readonly PortalNavItem[] = [
  { href: ASSESSOR_HOME, label: "Interviews", icon: CalendarClock, isActive: isAssessorHome },
];

/** At the foot, where every portal keeps Support. */
export const ASSESSOR_MORE_NAV: readonly PortalNavItem[] = [
  { href: `${ASSESSOR_HOME}/support`, label: "Support", icon: Headset, isActive: (pathname) => pathname.startsWith(`${ASSESSOR_HOME}/support`) },
];
