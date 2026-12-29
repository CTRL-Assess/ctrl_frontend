"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { BriefShell, type PortalParts } from "@/components/dashboard/brief/brief-shell";
import { CANDIDATES, HmColumnSections, useDeciding } from "@/components/dashboard/brief/hm-column-sections";
import { PortalSearch } from "@/components/dashboard/brief/portal-search";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import type { PortalPagePreload } from "@/hooks/use-portal-preload";
import { loadActivityLog } from "@/lib/hiring-manager/activity-log";
import { HM_MAIN_NAV, HM_MORE_NAV } from "@/lib/hm-nav";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";

const HOME = "/hiring-manager-dashboard";
const REPORT = new RegExp(`^${HOME}/candidates/([^/]+)(?:/full-report)?/?$`);

function useHiringManagerSource() {
  const pathname = usePathname();
  const { lastRefreshAt, loadOverview } = useHiringManagerPortal();
  // The column stays while pages change, so pick up anything they've changed.
  useEffect(() => void loadOverview(), [loadOverview, pathname]);
  const { deciding } = useDeciding();
  return { lastRefreshAt, load: loadOverview, counts: { [CANDIDATES]: { value: deciding.length, label: "to decide" } } };
}

const getPageReady: PortalPagePreload = (pathname, link, touching) => {
  const id = REPORT.exec(pathname)?.[1];
  // With a mouse, a name in the list opens the quick look, not the report.
  if (id && id !== "compare" && (touching || !link.closest("[data-quick-look-list]"))) {
    HiringManagerPortalClientService.preloadCandidateReport(decodeURIComponent(id));
  }
  if (pathname.startsWith(`${HOME}/activity`)) void loadActivityLog().catch(() => undefined);
};

const HIRING_MANAGER: PortalParts = {
  portal: "hiring-manager",
  home: HOME,
  mainNav: HM_MAIN_NAV,
  moreNav: HM_MORE_NAV,
  useSource: useHiringManagerSource,
  Sections: HmColumnSections,
  Search: PortalSearch,
  getPageReady,
  // On every page this got in the way of the work.
  mfaNudge: (pathname) => pathname.replace(/\/+$/, "") === HOME,
  menuDescription: "Pages, campaigns and your account.",
};

export function HiringManagerShell({ children }: { children: React.ReactNode }) {
  return <BriefShell parts={HIRING_MANAGER}>{children}</BriefShell>;
}
