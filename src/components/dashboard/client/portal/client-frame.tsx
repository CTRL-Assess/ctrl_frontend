"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useMemo } from "react";
import { BriefFrame, type PortalParts } from "@/components/dashboard/brief/brief-shell";
import { ClientColumnSections } from "@/components/dashboard/client/portal/client-column-sections";
import { ClientSearch } from "@/components/dashboard/client/portal/client-search";
import { useClientPortal } from "@/context/client-portal-provider";
import { useAuth } from "@/hooks/use-auth";
import { useClientWaiting } from "@/hooks/use-client-waiting";
import { clientBar, clientNav } from "@/lib/client-nav";
import { FINAL_CANDIDATES } from "@/lib/client/final-candidates";

const HOME = "/client-dashboard";

/** Loads what the left column and several pages share. Never asks for anything this person can't open. */
function useClientSource() {
  const { access, can, loadAccess, loadedAt, loadEntitlements, loadOverview, loadSharedCandidates, loadUpgradeRequests } = useClientPortal();
  const { toPickUp } = useClientWaiting();
  const pathname = usePathname();
  const seesCandidates = can("final_candidates");
  const pays = can("billing");
  const seesPlan = pays || can("agreement");

  const loadShared = useCallback(
    async (force: boolean) => {
      const done = await Promise.all([
        loadOverview(force),
        ...(seesCandidates ? [loadSharedCandidates(force)] : []),
        ...(seesPlan ? [loadEntitlements(force)] : []),
        ...(pays ? [loadUpgradeRequests(force)] : []),
      ]);
      return !done.includes(false);
    },
    [loadEntitlements, loadOverview, loadSharedCandidates, loadUpgradeRequests, pays, seesCandidates, seesPlan],
  );
  // The column stays while pages change, so pick up anything they've changed.
  useEffect(() => {
    if (access) void loadShared(false);
  }, [access, loadShared, pathname]);

  const load = useCallback(
    async (force: boolean) => (await Promise.all([loadAccess(force), loadShared(force)])).every(Boolean),
    [loadAccess, loadShared],
  );
  return { lastRefreshAt: loadedAt, load, counts: { [FINAL_CANDIDATES]: { value: toPickUp.length, label: "to pick up" } } };
}

const CLIENT = {
  portal: "client",
  home: HOME,
  under: "Account Panel",
  useSource: useClientSource,
  Sections: ClientColumnSections,
  Search: ClientSearch,
  // On every page this got in the way of the work.
  mfaNudge: (pathname) => pathname.replace(/\/+$/, "") === HOME,
  menuDescription: "Pages, what's waiting and your account.",
} satisfies Partial<PortalParts>;

/** The menu shows only what this person can open. */
export function ClientFrame({ children }: { children: ReactNode }) {
  const { access, summary } = useClientPortal();
  const label = useAuth().user?.roleOrganizationName ?? summary?.client?.name;
  const parts = useMemo<PortalParts>(() => {
    const areas = access?.areas ?? [];
    const { main, more } = clientNav(areas);
    return { ...CLIENT, label, mainNav: main, moreNav: more, moreInPairs: more.length > 2, phoneNav: clientBar(areas) };
  }, [access, label]);
  return <BriefFrame parts={parts}>{children}</BriefFrame>;
}
