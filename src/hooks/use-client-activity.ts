"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useClientPortal } from "@/context/client-portal-provider";
import { useFirstDraw } from "@/hooks/use-first-draw";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { describeActivity, lastClientActivity, loadClientActivity, newestFirst } from "@/lib/client/activity";
import type { ClientAuditLog } from "@/types/client-portal";

/** What happened, newest first, each with its sentence. Null until it has loaded. */
export function useClientActivity(wanted = true) {
  const firstDraw = useFirstDraw();
  const { can, hiringManagers, portalUsers, sharedCandidates } = useClientPortal();
  const [logs, setLogs] = useState<ClientAuditLog[] | null>(() => (firstDraw || !wanted ? null : lastClientActivity()));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (quiet = false, force = true) => {
    if (!wanted) return true;
    try {
      setLogs(await loadClientActivity(force));
      setError(null);
      return true;
    } catch (problem) {
      if (!quiet) setError(problem instanceof Error ? problem.message : "We couldn't load the activity log.");
      return false;
    }
  }, [wanted]);
  useEffect(() => void load(false, false), [load]);
  usePortalReload((quiet) => load(quiet));

  const seesCandidates = can("final_candidates");
  const entries = useMemo(() => {
    const known = {
      candidates: seesCandidates ? sharedCandidates : [],
      people: [...portalUsers, ...hiringManagers.map(({ documentId, name }) => ({ id: documentId, name }))],
    };
    return logs && newestFirst(logs).map((log) => ({ log, text: describeActivity(log, known) }));
  }, [hiringManagers, logs, portalUsers, seesCandidates, sharedCandidates]);
  return { entries, error, retry: () => void load() };
}
export type ActivityEntry = NonNullable<ReturnType<typeof useClientActivity>["entries"]>[number];
