"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ClientArea } from "@/lib/client/areas";
import { pickUpNewRole } from "@/lib/auth/my-roles";
import { isCommercialLockMessage } from "@/lib/commercial-lock";
import type { HiringStep, HiringStepRecord, NotProceedingReason } from "@/lib/hiring-steps";
import type {
  ClientAccess,
  ClientAccessCode,
  ClientContract,
  ClientDashboardSummary,
  ClientHiringManagerSeat,
  ClientOverviewData,
  ClientPerson,
  ClientPortalUser,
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
  PORTAL_CACHE_TTL_MS,
} from "@/lib/portal-fetch-cache";

export type SeatSlot =
  | { type: "occupied"; label: string; seatNumber: number; manager: ClientHiringManagerSeat }
  | { type: "empty"; label: string; seatNumber: number; accessCode?: ClientAccessCode };

export type ClientEntitlements = BackendClientEntitlements;

type ClientPortalContextValue = {
  /** Null until it has loaded. */
  access: ClientAccess | null;
  accessError: string | null;
  /** The loaders are false if it couldn't be loaded. */
  loadAccess: (force?: boolean) => Promise<boolean>;
  /** Whether they can open this. The backend checks every request itself. */
  can: (area: ClientArea) => boolean;
  portalUsers: ClientPortalUser[];
  assessors: ClientPerson[];
  /** CTRL has switched interviews on for this client. */
  canHaveAssessors: boolean;
  summary: ClientDashboardSummary | null;
  accessCodes: ClientAccessCode[];
  hiringManagers: ClientHiringManagerSeat[];
  sharedCandidates: ClientSharedCandidate[];
  contract: ClientContract | null;
  entitlements: ClientEntitlements | null;
  upgradeRequests: ClientUpgradeRequestRecord[];
  loading: boolean;
  sharedLoading: boolean;
  /** Whether the candidates have ever loaded, so nobody is told there are none too soon. */
  sharedLoaded: boolean;
  sharedError: string | null;
  entitlementsLoading: boolean;
  upgradeRequestsLoading: boolean;
  codeBusy: string | null;
  inviteBusy: string | null;
  releasingManagerId: string | null;
  submittingUpgrade: boolean;
  error: string | null;
  setError: (message: string | null) => void;
  activeHiringManagers: ClientHiringManagerSeat[];
  previousHiringManagers: ClientHiringManagerSeat[];
  seatSlots: SeatSlot[];
  loadOverview: (force?: boolean) => Promise<boolean>;
  loadSharedCandidates: (force?: boolean) => Promise<boolean>;
  loadEntitlements: (force?: boolean) => Promise<boolean>;
  loadUpgradeRequests: (force?: boolean) => Promise<boolean>;
  /** When any of this last arrived. */
  loadedAt: number | null;
  markUpgradeRequestPaid: (billingRequestDocumentId: string) => void;
  submitUpgradeRequest: (input: {
    payload: ClientUpgradeRequestPayload;
    priority?: "low" | "normal" | "high" | "urgent";
  }) => Promise<ClientUpgradeRequestRecord>;
  /** Throws if it fails. `reason` is only for someone who isn't proceeding. */
  setHiringStep: (
    candidate: ClientSharedCandidate,
    step: HiringStep,
    reason?: NotProceedingReason,
  ) => Promise<void>;
  generateSeatCode: (seatLabel: string) => Promise<void>;
  refreshSeatCode: (seatLabel: string, refreshCodeDocumentId: string) => Promise<void>;
  sendSeatInvite: (
    seatLabel: string,
    email: string,
    accessCodeDocumentId?: string,
    allowBothRoles?: boolean,
  ) => Promise<SeatInviteResult>;
  /** These throw if they fail. `bothRoles` means nothing was changed. */
  invitePortalUser: (invite: PortalUserInvite) => Promise<SeatInviteResult>;
  /** Gives back the link they join with. Throws if it fails. */
  inviteAssessor: (email: string) => Promise<string | null>;
  /** For an owner: gives themselves another role straight away, with no email. Throws if it fails. */
  addOwnRole: (role: OwnRole) => Promise<SeatInviteResult>;
  setPortalUserAreas: (
    user: ClientPortalUser,
    areas: readonly ClientArea[],
    allowBothRoles?: boolean,
    /** Makes them a sub-owner, or stops them being one. */
    owner?: boolean,
  ) => Promise<BothRolesQuestion | null>;
  /** They're the owner who can change the others. */
  isMainOwner: boolean;
  /** Cancels the invitation of someone who hasn't joined yet. */
  removePerson: (person: ClientPerson) => Promise<void>;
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

/** One person would pass candidates on and receive them. The owner can allow it. */
export type BothRolesQuestion = { canAllow: boolean };

/** `bothRoles`: nothing was sent, and someone has to agree to it first. */
export type SeatInviteResult =
  | { inviteAcceptUrl: string | null; /** Theirs to switch to, if they gave it to themselves. */ roleId?: string; bothRoles?: undefined }
  | { bothRoles: BothRolesQuestion };

export type OwnRole =
  | { role: "hiring_manager"; seatNumber: number; allowBothRoles?: boolean }
  | { role: "assessor" };

export type PortalUserInvite =
  | { email: string; owner: true }
  | {
      email: string;
      owner: false;
      areas: readonly ClientArea[];
      allowBothRoles?: boolean;
    };

const EMPTY_OVERVIEW: ClientOverviewData = {
  summary: null,
  accessCodes: [],
  hiringManagers: [],
  portalUsers: [],
  assessors: [],
  canHaveAssessors: false,
};

export function invalidateClientOverviewCache() {
  invalidatePortalCache("client:dashboard");
}

/** Sends a change. `both_roles` is a question for the owner, not a failure. */
async function change(
  url: string,
  method: "POST" | "PUT" | "DELETE",
  body: unknown,
  problem: string,
): Promise<SeatInviteResult> {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const answer = (await response.json().catch(() => ({}))) as {
    data?: { inviteAcceptUrl?: string; roleId?: string };
    error?: string;
    code?: string;
    canAllow?: boolean;
  };
  if (response.ok) return { inviteAcceptUrl: answer.data?.inviteAcceptUrl ?? null, roleId: answer.data?.roleId };
  if (answer.code === "both_roles") {
    return { bothRoles: { canAllow: answer.canAllow === true } };
  }
  throw new Error(answer.error || problem);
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
  const [access, setAccess] = useState<ClientAccess | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [portalUsers, setPortalUsers] = useState<ClientPortalUser[]>([]);
  const [assessors, setAssessors] = useState<ClientPerson[]>([]);
  const [canHaveAssessors, setCanHaveAssessors] = useState(false);
  const [summary, setSummary] = useState<ClientDashboardSummary | null>(null);
  const [accessCodes, setAccessCodes] = useState<ClientAccessCode[]>([]);
  const [hiringManagers, setHiringManagers] = useState<ClientHiringManagerSeat[]>([]);
  const [sharedCandidates, setSharedCandidates] = useState<ClientSharedCandidate[]>([]);
  const [contract, setContract] = useState<ClientContract | null>(null);
  const [entitlements, setEntitlements] = useState<ClientEntitlements | null>(null);
  const [upgradeRequests, setUpgradeRequests] = useState<ClientUpgradeRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  // Whoever can see them asks for them at once, so start in the loading state.
  const [sharedLoading, setSharedLoading] = useState(true);
  const [sharedLoaded, setSharedLoaded] = useState(false);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const [sharedError, setSharedError] = useState<string | null>(null);
  const [entitlementsLoading, setEntitlementsLoading] = useState(false);
  const [upgradeRequestsLoading, setUpgradeRequestsLoading] = useState(false);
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

  const seatSlots = useMemo<SeatSlot[]>(() => {
    const limit = summary?.seats?.limit ?? 0;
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
  }, [accessCodes, activeHiringManagers, summary?.seats?.limit]);

  const can = useCallback(
    (area: ClientArea) => access?.areas.includes(area) ?? false,
    [access],
  );

  const loadAccess = useCallback(async (force = false) => {
    try {
      setAccess(
        await fetchPortalJson<ClientAccess | null>({
          key: "client:access",
          url: "/api/client/access",
          fallback: null,
          force,
          minRefetchMs: 0,
        }),
      );
      setAccessError(null);
      return true;
    } catch (problem) {
      setAccessError(
        problem instanceof Error ? problem.message : "We couldn't load your access",
      );
      return false;
    }
  }, []);

  const loadOverview = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const next = await fetchOverviewCached(force);
      setSummary(next.summary);
      setAccessCodes(next.accessCodes);
      setHiringManagers(next.hiringManagers);
      setPortalUsers(next.portalUsers);
      setAssessors(next.assessors ?? []);
      setCanHaveAssessors(next.canHaveAssessors === true);
      setContract(next.summary?.activeContract ?? null);
      setError(null);
      setLoadedAt(Date.now());
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "We couldn't load the dashboard";
      // Unpaid activation locks operational APIs — show payment CTA, not a red error.
      const locked = isCommercialLockMessage(message);
      setError(locked ? null : message);
      return locked;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSharedCandidates = useCallback(async (force = false) => {
    setSharedLoading(true);
    try {
      setSharedCandidates(
        await fetchPortalJson<ClientSharedCandidate[]>({
          key: "client:shared",
          url: "/api/client/shared-candidates",
          fallback: [],
          force,
          allowEmpty: true,
        }),
      );
      setSharedLoaded(true);
      setSharedError(null);
      return true;
    } catch (problem) {
      setSharedError(
        problem instanceof Error ? problem.message : "We couldn't load the candidates",
      );
      return false;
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
      if (loadId !== entitlementsLoadIdRef.current) return true;
      setEntitlements(data);
      if (data?.contract) setContract(data.contract);
      return true;
    } catch {
      // Entitlements are optional on some pages — avoid global error banners.
      return false;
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
      if (loadId !== upgradeRequestsLoadIdRef.current) return true;
      setUpgradeRequests(data);
      return true;
    } catch {
      // Billing list failures should not block the rest of the portal.
      return false;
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
    void loadAccess();
    void loadOverview(false);
  }, [loadAccess, loadOverview]);

  const setHiringStep = async (
    candidate: ClientSharedCandidate,
    step: HiringStep,
    reason?: NotProceedingReason,
  ) => {
    const response = await fetch(
      `/api/client/shared-candidates/${encodeURIComponent(candidate.documentId)}/step`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step, reason }),
      },
    );
    const body = (await response.json().catch(() => ({}))) as {
      data?: { steps: HiringStepRecord[] };
      error?: string;
    };
    invalidatePortalCache("client:shared");
    if (!response.ok || !body.data) {
      // A colleague may have moved them, or the hiring manager taken them back.
      void loadSharedCandidates(true);
      throw new Error(body.error || "We couldn't save that");
    }
    const { steps } = body.data;
    setSharedCandidates((current) =>
      current.map((item) =>
        item.documentId === candidate.documentId ? { ...item, steps } : item,
      ),
    );
    // The overview counts who hasn't been picked up.
    void loadOverview(true);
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
        throw new Error((body as { error?: string }).error || "We couldn't create an access code");
      }
      invalidateClientOverviewCache();
      await loadOverview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't create an access code");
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
        throw new Error((body as { error?: string }).error || "We couldn't refresh the access code");
      }
      invalidateClientOverviewCache();
      await loadOverview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't refresh the access code");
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
      const result = await change(
        "/api/client/hiring-managers/invite",
        "POST",
        {
          email,
          accessCodeDocumentId,
          seatLabel,
          seatNumber: parseSeatNumber(seatLabel),
          allowBothRoles,
        },
        "We couldn't send the invite",
      );
      if (!result.bothRoles) await reloadOverview();
      return result;
    } finally {
      setInviteBusy(null);
    }
  };

  const reloadOverview = async () => {
    invalidateClientOverviewCache();
    await loadOverview(true);
  };

  const invitePortalUser = async (invite: PortalUserInvite) => {
    const result = await change(
      "/api/client/users",
      "POST",
      invite,
      "We couldn't send the invitation",
    );
    if (!result.bothRoles) await reloadOverview();
    return result;
  };

  const inviteAssessor = async (email: string) => {
    const result = await change("/api/client/assessors", "POST", { email }, "We couldn't send the invitation");
    await reloadOverview();
    return result.bothRoles ? null : result.inviteAcceptUrl;
  };

  const addOwnRole = async (role: OwnRole) => {
    const result = await change("/api/client/own-roles", "POST", role, "We couldn't give you that role");
    if (!result.bothRoles) await Promise.all([reloadOverview(), pickUpNewRole()]);
    return result;
  };

  const setPortalUserAreas = async (
    user: ClientPortalUser,
    areas: readonly ClientArea[],
    allowBothRoles?: boolean,
    owner?: boolean,
  ) => {
    const { bothRoles } = await change(
      `/api/client/users/${user.id}`,
      "PUT",
      { areas, owner, allowBothRoles },
      "We couldn't change their access",
    );
    if (bothRoles) return bothRoles;
    await Promise.all([
      reloadOverview(),
      user.id === access?.membershipId ? loadAccess(true) : null,
    ]);
    return null;
  };

  const removePerson = async (person: ClientPerson) => {
    await change(
      `/api/client/users/${person.invited ? "invitations/" : ""}${person.id}`,
      "DELETE",
      undefined,
      person.invited ? "We couldn't cancel the invitation" : "We couldn't remove them",
    );
    await reloadOverview();
  };

  const giveCampaigns = async (
    from: ClientHiringManagerSeat,
    to: ClientHiringManagerSeat,
  ) => {
    await change(
      `/api/client/seats/${from.seatId}/move-campaigns`,
      "POST",
      { toSeatId: to.seatId },
      "We couldn't move the campaigns",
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
      await change(
        `/api/client/hiring-managers/${manager.documentId}/release`,
        "POST",
        {},
        "We couldn't release the seat",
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
        throw new Error("We couldn't find your client account");
      }

      const response = await fetch("/api/client/auto-renew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoRenew: checked }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || "We couldn't change auto-renew");
      }
      invalidatePortalCache("client:entitlements");
      await loadEntitlements(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't change auto-renew");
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
        throw new Error((body as { error?: string }).error || "We couldn't open your invoices and bank details");
      }
      if (body.data?.url) {
        window.location.href = body.data.url;
      } else {
        throw new Error("We couldn't open your invoices and bank details");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't open your invoices and bank details");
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
        throw new Error((body as { error?: string }).error || "We couldn't send your upgrade request");
      }
      const data = (body as { data: ClientUpgradeRequestRecord }).data;
      invalidatePortalCache("client:upgrade-requests");
      await loadUpgradeRequests(true);
      if (data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't send your upgrade request");
      throw err;
    } finally {
      setSubmittingUpgrade(false);
    }
  };

  return {
    access,
    accessError,
    loadAccess,
    can,
    portalUsers,
    assessors,
    canHaveAssessors,
    summary,
    accessCodes,
    hiringManagers,
    sharedCandidates,
    contract,
    entitlements,
    upgradeRequests,
    loading,
    sharedLoading,
    sharedLoaded,
    sharedError,
    entitlementsLoading,
    upgradeRequestsLoading,
    codeBusy,
    inviteBusy,
    releasingManagerId,
    submittingUpgrade,
    error,
    setError,
    activeHiringManagers,
    previousHiringManagers,
    seatSlots,
    loadOverview,
    loadSharedCandidates,
    loadEntitlements,
    loadUpgradeRequests,
    loadedAt,
    markUpgradeRequestPaid,
    submitUpgradeRequest,
    setHiringStep,
    generateSeatCode,
    refreshSeatCode,
    sendSeatInvite,
    invitePortalUser,
    inviteAssessor,
    addOwnRole,
    setPortalUserAreas,
    isMainOwner: portalUsers.some((user) => user.isMainOwner && user.id === access?.membershipId),
    removePerson,
    releaseHiringManager,
    moveCampaigns,
    updateAutoRenew,
    autoRenewBusy,
    redirectToBillingPortal,
  };
}
