"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useMemo } from "react";
import { PortalFrame } from "@/components/dashboard/brief/brief-shell";
import { ClientColumn } from "@/components/dashboard/client/portal/client-column";
import { ClientSearch } from "@/components/dashboard/client/portal/client-search";
import { useClientPortal } from "@/context/client-portal-provider";
import { useRefreshOf } from "@/hooks/use-portal-refresh";
import { clientBar, clientNav } from "@/lib/client-nav";

const HOME = "/client-dashboard";

/** Loads what the left column and several pages share. Never asks for anything this person can't open. */
export function ClientFrame({ children }: { children: ReactNode }) {
  const { access, can, loadAccess, loadedAt, loadEntitlements, loadOverview, loadSharedCandidates, loadUpgradeRequests } = useClientPortal();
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

  const refresh = useRefreshOf(
    useCallback(async () => (await Promise.all([loadAccess(true), loadShared(true)])).every(Boolean), [loadAccess, loadShared]),
    loadedAt,
  );

  const preload = useMemo(() => ({ portal: HOME, main: clientNav(access?.areas ?? []).main.map(({ href }) => href) }), [access]);

  return (
    <PortalFrame
      portal="client"
      home={HOME}
      bar={clientBar(access?.areas ?? [])}
      menuAbout="Pages, what's waiting and your account."
      refresh={refresh}
      preload={preload}
      column={(props) => <ClientColumn {...props} refresh={refresh} />}
      search={(props) => <ClientSearch {...props} />}
    >
      {children}
    </PortalFrame>
  );
}
