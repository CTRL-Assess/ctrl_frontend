"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ClientAccessCode,
  ClientCampaignListItem,
  ClientContract,
  ClientDashboardSummary,
  ClientHiringManagerSeat,
  ClientSharedCandidate,
} from "@/types/client-portal";
import type {
  ClientUpgradeRequestPayload,
  ClientUpgradeRequestRecord,
} from "@/lib/client/entitlements";
import type { BackendClientEntitlements } from "@/types/client-portal";
import {
  fetchPortalJson,
  invalidatePortalCache,
  isCommercialLockMessage,
  PORTAL_CACHE_TTL_MS,
} from "@/lib/portal-fetch-cache";
import { getClientSharedCandidateReopenBffPath, getClientSharedCandidateStatusBffPath } from "@/lib/client-shared-candidate-routes";

export type SeatSlot =
  | { type: "occupied"; label: string; seatNumber: number; manager: ClientHiringManagerSeat }
  | { type: "empty"; label: string; seatNumber: number; accessCode?: ClientAccessCode };

export type ClientEntitlements = BackendClientEntitlements;

type ClientPortalContextValue = {
  summary: ClientDashboardSummary | null;
  campaigns: ClientCampaignListItem[];
  accessCodes: ClientAccessCode[];
  hiringManagers: ClientHiringManagerSeat[];
  sharedCandidates: ClientSharedCandidate[];
  contract: ClientContract | null;
  entitlements: ClientEntitlements | null;
  upgradeRequests: ClientUpgradeRequestRecord[];
  loading: boolean;
  sharedLoading: boolean;
  entitlementsLoading: boolean;
  upgradeRequestsLoading: boolean;
  reviewingCandidateId: string | null;
  codeBusy: string | null;
  inviteBusy: string | null;
  releasingManagerId: string | null;
  submittingUpgrade: boolean;
  error: string | null;
  setError: (message: string | null) => void;
  activeHiringManagers: ClientHiringManagerSeat[];
  previousHiringManagers: ClientHiringManagerSeat[];
  pendingSharedCandidates: ClientSharedCandidate[];
  seatSlots: SeatSlot[];
  loadOverview: (force?: boolean) => Promise<void>;
  loadSharedCandidates: (reviewStatus?: string, force?: boolean) => Promise<void>;
  loadEntitlements: (force?: boolean) => Promise<void>;
  loadUpgradeRequests: (force?: boolean) => Promise<void>;
  markUpgradeRequestPaid: (billingRequestDocumentId: string) => void;
  submitUpgradeRequest: (input: {
    payload: ClientUpgradeRequestPayload;
    priority?: "low" | "normal" | "high" | "urgent";
  }) => Promise<ClientUpgradeRequestRecord>;
  updateSharedCandidateStatus: (
    id: string,
    reviewStatus: ClientSharedCandidate["reviewStatus"]
  ) => Promise<void>;
  reopenSharedCandidateStatus: (id: string, reason: string) => Promise<void>;
  generateSeatCode: (seatLabel: string) => Promise<void>;
  refreshSeatCode: (seatLabel: string, refreshCodeDocumentId: string) => Promise<void>;
  sendSeatInvite: (
    seatLabel: string,
    email: string,
    accessCodeDocumentId?: string,
    allowBothRoles?: boolean,
  ) => Promise<SeatInviteResult>;
  /** Gives their campaigns to `newOwner` first, if there is one. Throws if it fails. */
  releaseHiringManager: (
    manager: ClientHiringManagerSeat,
    newOwner?: ClientHiringManagerSeat,
  ) => Promise<void>;
  /** Gives every campaign `from` still has to `to`. Throws if it fails. */
  moveCampaigns: (
    from: ClientHiringManagerSeat,
    to: ClientHiringManagerSeat,
  ) => Promise<void>;
  updateAutoRenew: (checked: boolean) => Promise<void>;
  autoRenewBusy: boolean;
  redirectToBillingPortal: () => Promise<void>;
};

/** `bothRoles`: nothing was sent, because this person already sees final candidates. */
export type SeatInviteResult =
  | { inviteAcceptUrl: string | null; bothRoles?: undefined }
  | { bothRoles: { canAllow: boolean } };

export type ClientOverviewData = {
  summary: ClientDashboardSummary | null;
  campaigns: ClientCampaignListItem[];
  accessCodes: ClientAccessCode[];
  hiringManagers: ClientHiringManagerSeat[];
};

const EMPTY_OVERVIEW: ClientOverviewData = {
  summary: null,
  campaigns: [],
  accessCodes: [],
  hiringManagers: [],
};

export function invalidateClientOverviewCache() {
  invalidatePortalCache("client:dashboard");
}

function applyOverview(state: ClientOverviewData) {
  return {
    summary: state.summary,
    campaigns: state.campaigns,
    accessCodes: state.accessCodes,
    hiringManagers: state.hiringManagers,
    contract: state.summary?.activeContract ?? null,
  };
}

function parseSeatNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (typeof value !== "string") return null;
  const numeric = Number(value.match(/\d+/)?.[0] ?? value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : null;
}

async function fetchOverviewCached(force = false) {
  return fetchPortalJson<ClientOverviewData>({
    key: "client:dashboard",
    url: "/api/client/dashboard",
    fallback: EMPTY_OVERVIEW,
    force,
    allowEmpty: true,
    transform: (body) => {
      const record = body as { data?: ClientOverviewData };
      return record.data ?? EMPTY_OVERVIEW;
    },
  });
}

export function useClientPortalState(): ClientPortalContextValue {
  const [summary, setSummary] = useState<ClientDashboardSummary | null>(null);
  const [campaigns, setCampaigns] = useState<ClientCampaignListItem[]>([]);
  const [accessCodes, setAccessCodes] = useState<ClientAccessCode[]>([]);
  const [hiringManagers, setHiringManagers] = useState<ClientHiringManagerSeat[]>([]);
  const [sharedCandidates, setSharedCandidates] = useState<ClientSharedCandidate[]>([]);
  const [contract, setContract] = useState<ClientContract | null>(null);
  const [entitlements, setEntitlements] = useState<ClientEntitlements | null>(null);
  const [upgradeRequests, setUpgradeRequests] = useState<ClientUpgradeRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  // Only the Candidates page reads this and it loads on mount, so start in the
  // loading state rather than flashing "No candidates yet" for a frame.
  const [sharedLoading, setSharedLoading] = useState(true);
  const [entitlementsLoading, setEntitlementsLoading] = useState(false);
  const [upgradeRequestsLoading, setUpgradeRequestsLoading] = useState(false);
  const [reviewingCandidateId, setReviewingCandidateId] = useState<string | null>(null);
  const [codeBusy, setCodeBusy] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState<string | null>(null);
  const [releasingManagerId, setReleasingManagerId] = useState<string | null>(null);
  const [autoRenewBusy, setAutoRenewBusy] = useState(false);
  const [submittingUpgrade, setSubmittingUpgrade] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entitlementsLoadIdRef = useRef(0);
  const upgradeRequestsLoadIdRef = useRef(0);

  const activeHiringManagers = useMemo(
    () => hiringManagers.filter((m) => m.status !== "previous"),
    [hiringManagers]
  );

  const previousHiringManagers = useMemo(
    () => hiringManagers.filter((m) => m.status === "previous"),
    [hiringManagers]
  );

  const pendingSharedCandidates = useMemo(
    () => sharedCandidates.filter((c) => c.reviewStatus === "pending_review"),
    [sharedCandidates]
  );

  const seatSlots = useMemo<SeatSlot[]>(() => {
    const limit = summary?.seats.limit ?? 0;
    const managersBySeat = new Map<number, ClientHiringManagerSeat>();
    const codesBySeat = new Map<number, ClientAccessCode>();

    for (const manager of activeHiringManagers) {
      const seatNumber = parseSeatNumber(manager.seatNumber ?? manager.seatLabel);
      if (seatNumber) managersBySeat.set(seatNumber, manager);
    }

    for (const code of accessCodes) {
      const seatNumber = parseSeatNumber(code.seatNumber ?? code.seatLabel);
      if (seatNumber) codesBySeat.set(seatNumber, code);
    }

    return Array.from({ length: limit }, (_, index) => {
      const seatNumber = index + 1;
      const label = `Seat ${seatNumber}`;
      const manager = managersBySeat.get(seatNumber);
      if (manager) {
        return { type: "occupied", label, seatNumber, manager } as const;
      }
      const accessCode = codesBySeat.get(seatNumber);
      return { type: "empty", label, seatNumber, accessCode } as const;
    });
  }, [accessCodes, activeHiringManagers, summary?.seats.limit]);

  const loadOverview = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const overview = await fetchOverviewCached(force);
      const next = applyOverview(overview);
      setSummary(next.summary);
      setCampaigns(next.campaigns);
      setAccessCodes(next.accessCodes);
      setHiringManagers(next.hiringManagers);
      setContract(next.contract);
      setError(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Client dashboard could not be loaded";
      // Unpaid activation locks operational APIs — show payment CTA, not a red error.
      if (isCommercialLockMessage(message)) {
        setError(null);
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSharedCandidates = useCallback(async (reviewStatus?: string, force = false) => {
    setSharedLoading(true);
    const cacheKey = `client:shared:${reviewStatus ?? "all"}`;
    const query = reviewStatus ? `?reviewStatus=${encodeURIComponent(reviewStatus)}` : "";

    try {
      const data = await fetchPortalJson<ClientSharedCandidate[]>({
        key: cacheKey,
        url: `/api/client/shared-candidates${query}`,
        fallback: [],
        force,
        allowEmpty: true,
      });
      setSharedCandidates(data);
    } catch {
      // Keep existing list — shared candidates are secondary data.
    } finally {
      setSharedLoading(false);
    }
  }, []);

  const loadEntitlements = useCallback(async (force = false) => {
    if (force) invalidatePortalCache("client:entitlements");
    const loadId = ++entitlementsLoadIdRef.current;
    setEntitlementsLoading(true);
    try {
      const data = await fetchPortalJson<ClientEntitlements | null>({
        key: "client:entitlements",
        url: "/api/client/entitlements",
        fallback: null,
        force,
        allowEmpty: true,
      });
      if (loadId !== entitlementsLoadIdRef.current) return;
      setEntitlements(data);
      if (data?.contract) setContract(data.contract);
    } catch {
      // Entitlements are optional on some pages — avoid global error banners.
    } finally {
      if (loadId === entitlementsLoadIdRef.current) {
        setEntitlementsLoading(false);
      }
    }
  }, []);

  const loadUpgradeRequests = useCallback(async (force = false) => {
    if (force) invalidatePortalCache("client:upgrade-requests");
    const loadId = ++upgradeRequestsLoadIdRef.current;
    setUpgradeRequestsLoading(true);
    try {
      const data = await fetchPortalJson<ClientUpgradeRequestRecord[]>({
        key: "client:upgrade-requests",
        url: "/api/client/upgrade-requests",
        fallback: [],
        force,
        allowEmpty: true,
      });
      if (loadId !== upgradeRequestsLoadIdRef.current) return;
      setUpgradeRequests(data);
    } catch {
      // Billing list failures should not block the rest of the portal.
    } finally {
      if (loadId === upgradeRequestsLoadIdRef.current) {
        setUpgradeRequestsLoading(false);
      }
    }
  }, []);

  const markUpgradeRequestPaid = useCallback((billingRequestDocumentId: string) => {
    setUpgradeRequests((current) =>
      current.map((request) =>
        request.id === billingRequestDocumentId
          ? { ...request, billingStatus: "paid", status: "paid" }
          : request
      )
    );
  }, []);

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  const updateSharedCandidateStatus = async (
    id: string,
    reviewStatus: ClientSharedCandidate["reviewStatus"]
  ) => {
    setReviewingCandidateId(id);
    try {
      const response = await fetch(getClientSharedCandidateStatusBffPath(id), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ reviewStatus }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || "Review status could not be updated");
      }
      invalidatePortalCache("client:shared:all");
      await Promise.all([loadSharedCandidates(undefined, true), loadOverview(true)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review status could not be updated");
    } finally {
      setReviewingCandidateId(null);
    }
  };

  const reopenSharedCandidateStatus = async (id: string, reason: string) => {
    setReviewingCandidateId(id);
    try {
      const response = await fetch(getClientSharedCandidateReopenBffPath(id), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ reason }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || "Candidate outcome could not be reopened");
      }
      invalidatePortalCache("client:shared:all");
      await Promise.all([loadSharedCandidates(undefined, true), loadOverview(true)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Candidate outcome could not be reopened");
      throw err;
    } finally {
      setReviewingCandidateId(null);
    }
  };

  const generateSeatCode = async (seatLabel: string) => {
    setCodeBusy(seatLabel);
    try {
      const response = await fetch("/api/client/access-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatLabel, seatNumber: parseSeatNumber(seatLabel) }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || "Access code could not be generated");
      }
      invalidateClientOverviewCache();
      await loadOverview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Access code could not be generated");
    } finally {
      setCodeBusy(null);
    }
  };

  const refreshSeatCode = async (seatLabel: string, refreshCodeDocumentId: string) => {
    setCodeBusy(seatLabel);
    try {
      const response = await fetch(`/api/client/access-codes/${refreshCodeDocumentId}/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatLabel, seatNumber: parseSeatNumber(seatLabel) }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || "Access code could not be refreshed");
      }
      invalidateClientOverviewCache();
      await loadOverview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Access code could not be refreshed");
    } finally {
      setCodeBusy(null);
    }
  };

  const sendSeatInvite = async (
    seatLabel: string,
    email: string,
    accessCodeDocumentId?: string,
    allowBothRoles?: boolean,
  ): Promise<SeatInviteResult> => {
    setInviteBusy(seatLabel);
    try {
      const response = await fetch("/api/client/hiring-managers/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          accessCodeDocumentId,
          seatLabel,
          seatNumber: parseSeatNumber(seatLabel),
          allowBothRoles,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          canAllow?: boolean;
        };
        if (body.code === "both_roles") {
          return { bothRoles: { canAllow: body.canAllow === true } };
        }
        throw new Error(body.error || "Invite could not be sent");
      }
      const body = (await response.json().catch(() => ({}))) as {
        data?: { inviteAcceptUrl?: string; inviteUrl?: string };
      };
      invalidateClientOverviewCache();
      await loadOverview(true);
      return {
        inviteAcceptUrl:
          body.data?.inviteAcceptUrl ?? body.data?.inviteUrl ?? null,
      };
    } finally {
      setInviteBusy(null);
    }
  };

  const post = async (url: string, body: unknown, problem: string) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return;
    const { error } = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(error || problem);
  };

  const giveCampaigns = async (
    from: ClientHiringManagerSeat,
    to: ClientHiringManagerSeat,
  ) => {
    await post(
      `/api/client/seats/${from.seatId}/move-campaigns`,
      { toSeatId: to.seatId },
      "The campaigns could not be moved",
    );
    invalidateClientOverviewCache();
  };

  const moveCampaigns = async (
    from: ClientHiringManagerSeat,
    to: ClientHiringManagerSeat,
  ) => {
    await giveCampaigns(from, to);
    await loadOverview(true);
  };

  const releaseHiringManager = async (
    manager: ClientHiringManagerSeat,
    newOwner?: ClientHiringManagerSeat,
  ) => {
    setReleasingManagerId(manager.documentId);
    try {
      // Campaigns first: if that fails, nothing about the person has changed.
      if (newOwner) await giveCampaigns(manager, newOwner);
      await post(
        `/api/client/hiring-managers/${manager.documentId}/release`,
        {},
        "Hiring manager could not be released",
      );
      invalidateClientOverviewCache();
    } finally {
      setReleasingManagerId(null);
      await loadOverview(true);
    }
  };

  const updateAutoRenew = async (checked: boolean) => {
    setAutoRenewBusy(true);
    try {
      const clientDocumentId = summary?.client?.documentId || entitlements?.client?.documentId;
      if (!clientDocumentId) {
        throw new Error("Client account could not be resolved");
      }

      const response = await fetch("/api/client/auto-renew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoRenew: checked }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || "Auto-renew could not be updated");
      }
      invalidatePortalCache("client:entitlements");
      await loadEntitlements(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-renew could not be updated");
    } finally {
      setAutoRenewBusy(false);
    }
  };

  const redirectToBillingPortal = async () => {
    try {
      const response = await fetch("/api/client/billing/portal", {
        method: "POST",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error((body as { error?: string }).error || "Could not load billing portal");
      }
      if (body.data?.url) {
        window.location.href = body.data.url;
      } else {
        throw new Error("Billing portal URL was not returned");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load billing portal");
    }
  };

  const submitUpgradeRequest = async (input: {
    payload: ClientUpgradeRequestPayload;
    priority?: "low" | "normal" | "high" | "urgent";
  }) => {
    setSubmittingUpgrade(true);
    try {
      const response = await fetch("/api/client/upgrade-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error((body as { error?: string }).error || "Upgrade request could not be submitted");
      }
      const data = (body as { data: ClientUpgradeRequestRecord }).data;
      invalidatePortalCache("client:upgrade-requests");
      await loadUpgradeRequests(true);
      if (data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upgrade request could not be submitted");
      throw err;
    } finally {
      setSubmittingUpgrade(false);
    }
  };

  return {
    summary,
    campaigns,
    accessCodes,
    hiringManagers,
    sharedCandidates,
    contract,
    entitlements,
    upgradeRequests,
    loading,
    sharedLoading,
    entitlementsLoading,
    upgradeRequestsLoading,
    reviewingCandidateId,
    codeBusy,
    inviteBusy,
    releasingManagerId,
    submittingUpgrade,
    error,
    setError,
    activeHiringManagers,
    previousHiringManagers,
    pendingSharedCandidates,
    seatSlots,
    loadOverview,
    loadSharedCandidates,
    loadEntitlements,
    loadUpgradeRequests,
    markUpgradeRequestPaid,
    submitUpgradeRequest,
    updateSharedCandidateStatus,
    reopenSharedCandidateStatus,
    generateSeatCode,
    refreshSeatCode,
    sendSeatInvite,
    releaseHiringManager,
    moveCampaigns,
    updateAutoRenew,
    autoRenewBusy,
    redirectToBillingPortal,
  };
}
