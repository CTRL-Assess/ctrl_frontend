"use client";

import { useCallback, useEffect, useState } from "react";
import { useFirstDraw } from "@/hooks/use-first-draw";
import {
  fetchPortalJson,
  getPortalCacheUpdatedAt,
  peekPortalCache,
  PORTAL_CACHE_TTL_MS,
} from "@/lib/portal-fetch-cache";
import { syncHiringManagerOverviewCache } from "@/services/hiring-manager-portal-client.service";
import type {
  HiringManagerCampaignDetail,
  HiringManagerCampaignListItem,
  HiringManagerSessionListItem,
} from "@/services/hiring-manager-portal-client.service";

export type HiringManagerOverviewData = {
  campaigns: HiringManagerCampaignListItem[];
  campaignDetails: HiringManagerCampaignDetail[];
  sessions: HiringManagerSessionListItem[];
  /** Whether anyone at the client can see candidates who are passed on. */
  hasRecruitment: boolean;
  /** Whether CTRL has switched interviews on for this client. */
  interviewsOn: boolean;
  /** Whether CTRL lets hiring managers at this client email candidates they've rejected. */
  rejectionEmailsOn: boolean;
};

const EMPTY_OVERVIEW: HiringManagerOverviewData = {
  campaigns: [],
  campaignDetails: [],
  sessions: [],
  hasRecruitment: true,
  interviewsOn: false,
  rejectionEmailsOn: false,
};

export const HM_OVERVIEW_CACHE_KEY = "hm:overview";

async function fetchOverviewCached(force = false) {
  return fetchPortalJson<HiringManagerOverviewData>({
    key: HM_OVERVIEW_CACHE_KEY,
    url: "/api/hiring-manager/overview",
    fallback: EMPTY_OVERVIEW,
    force,
    transform: (body) => {
      const { data } = body as { data?: HiringManagerOverviewData };
      // Don't keep half an answer, or pages would say nobody is waiting.
      if (!data?.campaigns || !data.campaignDetails || !data.sessions) throw new Error("We couldn't load the overview");
      return data;
    },
  });
}

/** What was last loaded, unless something has changed it since. */
const lastOverview = () => (getPortalCacheUpdatedAt(HM_OVERVIEW_CACHE_KEY) ? peekPortalCache<HiringManagerOverviewData>(HM_OVERVIEW_CACHE_KEY) ?? null : null);

/** The left column and the page each show this, so what one loads they all show. */
const showing = new Set<(data: HiringManagerOverviewData) => void>();
let lastReturn = 0;

export function useHiringManagerPortal() {
  // The first page has to match what the server sent. After that, start with what's already here.
  const first = useFirstDraw();
  const [overview, setOverview] = useState<HiringManagerOverviewData>(() => (first ? null : lastOverview()) ?? EMPTY_OVERVIEW);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshAt, setLastRefreshAt] = useState<number | null>(() => (first ? null : getPortalCacheUpdatedAt(HM_OVERVIEW_CACHE_KEY)));

  /** False if it couldn't be loaded. */
  const loadOverview = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOverviewCached(force);
      syncHiringManagerOverviewCache(data);
      for (const show of showing) show(data);
      return true;
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "We couldn't load the overview"
      );
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const show = (data: HiringManagerOverviewData) => {
      setOverview(data);
      setLastRefreshAt(getPortalCacheUpdatedAt(HM_OVERVIEW_CACHE_KEY));
      setError(null);
    };
    showing.add(show);
    void loadOverview();
    return () => {
      showing.delete(show);
    };
  }, [loadOverview]);

  useEffect(() => {
    const onFocus = () => {
      // One of them loads it for the rest.
      if (Date.now() - lastReturn < 1_000) return;
      lastReturn = Date.now();
      void loadOverview(true);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [loadOverview]);

  return {
    campaigns: overview.campaigns,
    campaignDetails: overview.campaignDetails,
    sessions: overview.sessions,
    hasRecruitment: overview.hasRecruitment,
    interviewsOn: overview.interviewsOn,
    rejectionEmailsOn: overview.rejectionEmailsOn === true,
    loading,
    error,
    lastRefreshAt,
    loadOverview,
    cacheTtlMs: PORTAL_CACHE_TTL_MS,
  };
}
