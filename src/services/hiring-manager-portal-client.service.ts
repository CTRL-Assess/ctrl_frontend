import type { CampaignDetailsInput } from "@/lib/hiring-manager/campaign-details";
import type {
  RejectionEmailResult,
  RejectionMessage,
} from "@/lib/hiring-manager/rejection-message";
import { validateCandidateReport } from "@/lib/hiring-manager/validate-report";
import {
  getPortalCacheUpdatedAt,
  invalidatePortalCache,
  onPortalCacheCleared,
  PORTAL_CACHE_TTL_MS,
} from "@/lib/portal-fetch-cache";
import type {
  HiringManagerAssessmentResult,
  HiringManagerCampaignDetail,
  HiringManagerCampaignListItem,
  AddedCampaignAssessor,
  HiringManagerCampaignTeam,
  HiringManagerCandidateReport,
  HiringManagerSessionListItem,
} from "@/types/hiring-manager.types";

export type {
  HiringManagerAssessmentResult,
  HiringManagerCampaignDetail,
  HiringManagerCampaignListItem,
  HiringManagerCandidateReport,
  HiringManagerRejectionEmail,
  HiringManagerResolvedStackItem,
  HiringManagerResolvedStackSummary,
  HiringManagerSessionListItem,
} from "@/types/hiring-manager.types";

type CampaignDetailResponse = {
  data?: HiringManagerCampaignDetail;
  error?: string;
};

type HiringManagerOverview = {
  campaigns: HiringManagerCampaignListItem[];
  campaignDetails: HiringManagerCampaignDetail[];
  sessions: HiringManagerSessionListItem[];
};

export type SessionCreateInput = {
  campaignDocumentId: string;
  name: string;
  candidateLimit: number;
  startsAt?: string | null;
  location?: string | null;
  mode?: "in_person" | "remote" | null;
};

type SessionCreateResponse = {
  data?: HiringManagerSessionListItem;
  error?: string;
};

type CandidateReportResponse = {
  data?: HiringManagerCandidateReport;
  error?: string;
};

const HM_OVERVIEW_CACHE_KEY = "hm:overview";

let overviewSyncedAt = 0;

const campaignDetailsInFlight = new Map<string, Promise<HiringManagerCampaignDetail | null>>();
const campaignDetailsCache = new Map<string, HiringManagerCampaignDetail | null>();

/** Kept only in this tab's memory, so a report opens at once while the latest loads. */
const REPORT_KEPT_MS = 5 * 60_000;
const REPORTS_KEPT = 12;
/** Loaded so recently that there's no need to check it again. */
const REPORT_NEW_MS = 10_000;
/** The server allows 30 reports a minute. This leaves most of them for reports people really open. */
const PRELOADS_A_MINUTE = 12;

type KeptReport = { report: HiringManagerCandidateReport; at: number };
const reports = new Map<string, KeptReport>();
const reportsInFlight = new Map<string, Promise<HiringManagerCandidateReport>>();
let preloads: number[] = [];

function forgetReports(candidateSessionId?: string) {
  if (candidateSessionId) {
    reports.delete(candidateSessionId);
    reportsInFlight.delete(candidateSessionId);
    return;
  }
  reports.clear();
  reportsInFlight.clear();
}

onPortalCacheCleared(() => {
  overviewSyncedAt = 0;
  campaignDetailsInFlight.clear();
  campaignDetailsCache.clear();
  forgetReports();
});

function isFresh(timestamp: number) {
  return timestamp > 0 && Date.now() - timestamp < PORTAL_CACHE_TTL_MS;
}

function hydrateOverviewCaches(overview: HiringManagerOverview) {
  overviewSyncedAt = Date.now();
  campaignDetailsCache.clear();
  for (const detail of overview.campaignDetails) {
    campaignDetailsCache.set(detail.id, detail);
  }
}

/** Keep campaign-detail cache aligned after overview loads via the portal hook. */
export function syncHiringManagerOverviewCache(overview: HiringManagerOverview) {
  hydrateOverviewCaches(overview);
}

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Request failed with ${response.status}`);
  }
  return body;
}

export class HiringManagerPortalClientService {
  static async getCampaignDetail(
    campaignId: string,
    options?: { force?: boolean }
  ): Promise<HiringManagerCampaignDetail | null> {
    if (
      !options?.force &&
      campaignDetailsCache.has(campaignId) &&
      isFresh(getPortalCacheUpdatedAt(HM_OVERVIEW_CACHE_KEY) ?? overviewSyncedAt)
    ) {
      return campaignDetailsCache.get(campaignId) ?? null;
    }

    const existingRequest = campaignDetailsInFlight.get(campaignId);
    if (!options?.force && existingRequest) return existingRequest;

    const request = fetch(`/api/hiring-manager/campaigns/${campaignId}`, {
      cache: "no-store",
    })
      .then((response) => readJson<CampaignDetailResponse>(response))
      .then((body) => {
        const detail = body.data ?? null;
        campaignDetailsCache.set(campaignId, detail);
        return detail;
      })
      .finally(() => {
        campaignDetailsInFlight.delete(campaignId);
      });

    campaignDetailsInFlight.set(campaignId, request);
    return request;
  }

  /** What was last loaded for this campaign, to show while the latest arrives. */
  static peekCampaignDetail(campaignId: string) {
    return campaignDetailsCache.get(campaignId) ?? null;
  }

  /** The report as it was last loaded. New means there's no need to check it again. */
  static peekCandidateReport(candidateSessionId: string) {
    const kept = reports.get(candidateSessionId);
    const age = kept ? Date.now() - kept.at : Infinity;
    return kept && age < REPORT_KEPT_MS ? { report: kept.report, isNew: age < REPORT_NEW_MS } : null;
  }

  /** Loads a report someone is about to open. Says nothing if it can't, because opening it will. */
  static preloadCandidateReport(candidateSessionId: string) {
    if (this.peekCandidateReport(candidateSessionId)?.isNew || reportsInFlight.has(candidateSessionId)) return;
    preloads = preloads.filter((at) => Date.now() - at < 60_000);
    if (preloads.length >= PRELOADS_A_MINUTE) return;
    preloads.push(Date.now());
    void this.getCandidateReport(candidateSessionId).catch(() => undefined);
  }

  static getCandidateReport(candidateSessionId: string): Promise<HiringManagerCandidateReport> {
    const loading = reportsInFlight.get(candidateSessionId);
    if (loading) return loading;
    const request = this.fetchCandidateReport(candidateSessionId)
      .then(
        (report) => {
          // If something changed meanwhile, this one is already out of date.
          if (reportsInFlight.get(candidateSessionId) === request) {
            reports.delete(candidateSessionId);
            reports.set(candidateSessionId, { report, at: Date.now() });
            if (reports.size > REPORTS_KEPT) reports.delete(reports.keys().next().value!);
          }
          return report;
        },
        (problem: unknown) => {
          if (reportsInFlight.get(candidateSessionId) === request) reports.delete(candidateSessionId);
          throw problem;
        },
      )
      .finally(() => {
        if (reportsInFlight.get(candidateSessionId) === request) reportsInFlight.delete(candidateSessionId);
      });
    reportsInFlight.set(candidateSessionId, request);
    return request;
  }

  private static async fetchCandidateReport(
    candidateSessionId: string
  ): Promise<HiringManagerCandidateReport> {
    const response = await fetch(
      `/api/hiring-manager/candidate-sessions/${encodeURIComponent(candidateSessionId)}/report`,
      { cache: "no-store" }
    );
    const body = await readJson<CandidateReportResponse>(response);
    if (!body.data) {
      throw new Error("We couldn't find this candidate's report.");
    }
    return validateCandidateReport(body.data);
  }

  /** After a change. If it was to one candidate, everyone else's report is still right. */
  static invalidate(candidateSessionId?: string) {
    forgetReports(candidateSessionId);
    invalidatePortalCache(HM_OVERVIEW_CACHE_KEY);
    overviewSyncedAt = 0;
    campaignDetailsInFlight.clear();
    campaignDetailsCache.clear();
  }

  static async createSession(
    input: SessionCreateInput
  ): Promise<HiringManagerSessionListItem | null> {
    const response = await fetch("/api/hiring-manager/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const body = await readJson<SessionCreateResponse>(response);

    this.invalidate();

    return body.data ?? null;
  }

  static async removeCandidateFromSession(input: {
    sessionId: string;
    candidateSessionId: string;
    reason: string;
  }): Promise<void> {
    const response = await fetch(
      `/api/hiring-manager/sessions/${input.sessionId}/candidates/${input.candidateSessionId}/remove`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ reason: input.reason }),
      }
    );
    await readJson<{ data?: unknown; error?: string }>(response);

    this.invalidate();
  }

  static async deleteSession(sessionId: string): Promise<void> {
    const response = await fetch(`/api/hiring-manager/sessions/${sessionId}`, {
      method: "DELETE",
    });
    await readJson<{ data?: unknown; error?: string }>(response);
    this.invalidate();
  }

  static async goLive(campaignId: string): Promise<void> {
    await readJson(
      await fetch(`/api/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/go-live`, {
        method: "POST",
      }),
    );
    this.invalidate();
  }

  /** Saves only the details that are passed in. */
  static async updateCampaign(
    campaignId: string,
    changes: Partial<CampaignDetailsInput>,
  ): Promise<void> {
    await readJson(
      await fetch(`/api/hiring-manager/campaigns/${encodeURIComponent(campaignId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      }),
    );
    this.invalidate();
  }

  static async getCampaignTeam(campaignId: string): Promise<HiringManagerCampaignTeam> {
    const { data } = await readJson<{ data: HiringManagerCampaignTeam }>(
      await fetch(`/api/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/team`, {
        cache: "no-store",
      }),
    );
    return data;
  }

  static async changeCampaignHelper(
    campaignId: string,
    membershipId: string,
    action: "add" | "remove",
  ): Promise<void> {
    await readJson(
      await fetch(
        `/api/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/helpers/${encodeURIComponent(membershipId)}`,
        { method: action === "add" ? "PUT" : "DELETE" },
      ),
    );
  }

  static async addCampaignAssessor(
    campaignId: string,
    /** `self` is whoever is signed in, who doesn't need an invitation. */
    who: { email: string } | { self: true },
  ): Promise<AddedCampaignAssessor> {
    const { data } = await readJson<{ data: AddedCampaignAssessor }>(
      await fetch(`/api/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/assessors`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(who),
      }),
    );
    return data;
  }

  static async removeCampaignAssessor(campaignId: string, assessorId: string): Promise<void> {
    await readJson(
      await fetch(
        `/api/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/assessors/${encodeURIComponent(assessorId)}`,
        { method: "DELETE" },
      ),
    );
  }

  static async deleteCampaign(campaignId: string): Promise<void> {
    const response = await fetch(`/api/hiring-manager/campaigns/${campaignId}`, {
      method: "DELETE",
    });
    await readJson<{ data?: unknown; error?: string }>(response);
    this.invalidate();
  }

  static async unlockCandidate(candidateSessionId: string): Promise<void> {
    const response = await fetch(
      `/api/hiring-manager/candidate-sessions/${candidateSessionId}/unlock`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
      }
    );
    await readJson<{ data?: unknown; error?: string }>(response);
    this.invalidate();
  }

  static async submitCandidateDecision(input: {
    candidateSessionId: string;
    decision: "approve" | "reject" | "reopen";
    note?: string;
  }): Promise<{ hmDecision: "approved" | "rejected" | "pending" }> {
    const response = await fetch(
      `/api/hiring-manager/candidate-sessions/${encodeURIComponent(input.candidateSessionId)}/decision`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          decision: input.decision,
          note: input.note,
        }),
      }
    );
    const body = await readJson<{
      data: { hmDecision: "approved" | "rejected" | "pending" };
      error?: string;
    }>(response);

    this.invalidate(input.candidateSessionId);

    return { hmDecision: body.data.hmDecision };
  }

  /** Lets them take an assessment again after it stopped. */
  static async giveAnotherGo({ candidateSessionId, ...body }: { candidateSessionId: string; attemptId: string; reason: string }): Promise<void> {
    try {
      await readJson<{ error?: string }>(
        await fetch(`/api/hiring-manager/candidate-sessions/${encodeURIComponent(candidateSessionId)}/another-go`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
    } finally {
      // A refusal usually means the page was out of date.
      this.invalidate(candidateSessionId);
    }
  }

  static async getRejectionEmailTemplate(): Promise<RejectionMessage> {
    const body = await readJson<{ data: RejectionMessage; error?: string }>(
      await fetch("/api/hiring-manager/rejection-emails"),
    );
    return body.data;
  }

  /** Emails each rejected candidate once. Sending again skips them. */
  static async sendRejectionEmails(
    input: RejectionMessage & { assignmentIds: string[] },
  ): Promise<RejectionEmailResult> {
    const body = await readJson<{ data: RejectionEmailResult; error?: string }>(
      await fetch("/api/hiring-manager/rejection-emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
    );
    this.invalidate();
    return body.data;
  }

  /** Sends a rejection email that couldn't be delivered again, as it was. */
  static async retryRejectionEmail(assignmentId: string): Promise<void> {
    await readJson<{ data: { queued: boolean }; error?: string }>(
      await fetch(`/api/hiring-manager/rejection-emails/${encodeURIComponent(assignmentId)}/retry`, {
        method: "POST",
      }),
    );
    this.invalidate();
  }

  static async inviteCandidatesToSession(
    sessionId: string,
    emails: string[]
  ): Promise<{ sent: string[]; failed: string[]; queued: boolean }> {
    const response = await fetch(
      `/api/hiring-manager/sessions/${sessionId}/invite-candidates`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ emails }),
      }
    );
    const body = await readJson<{
      data?: {
        sent?: string[];
        failed?: string[] | Array<{ email?: string; error?: string }>;
        queued?: boolean;
        delivery?: string;
      };
      error?: string;
    }>(response);

    this.invalidate();
    const failedRaw = body.data?.failed ?? [];
    const failed = failedRaw.map((item) =>
      typeof item === "string"
        ? item
        : [item.email, item.error].filter(Boolean).join(": ") || "We couldn't send the invitation",
    );
    return {
      sent: body.data?.sent ?? [],
      failed,
      queued: body.data?.queued ?? body.data?.delivery === "queued",
    };
  }

  static async updateSessionStatus(
    sessionId: string,
    status: "closed"
  ): Promise<boolean> {
    try {
      const response = await fetch(`/api/hiring-manager/sessions/${sessionId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await readJson<{ data?: unknown; error?: string }>(response);
      this.invalidate();
      return true;
    } catch (err) {
      console.error("[updateSessionStatus] Failed to update session status", err);
      return false;
    }
  }

  static async resendCandidateInvite(candidateSessionId: string): Promise<void> {
    const response = await fetch(
      `/api/hiring-manager/candidate-sessions/${encodeURIComponent(candidateSessionId)}/resend`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
      }
    );
    await readJson<{ data?: unknown; error?: string }>(response);
    this.invalidate();
  }
}
