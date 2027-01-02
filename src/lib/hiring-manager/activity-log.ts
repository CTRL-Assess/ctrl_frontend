import { activitySentence, type CandidateCounts } from "@/lib/activity-sentences";
import { fetchPortalJson, getPortalCacheUpdatedAt, peekPortalCache } from "@/lib/portal-fetch-cache";

export type AuditLogRow = {
  id?: string;
  documentId?: string;
  actorUserId: string;
  actorRole: string;
  actionType: string;
  resource: string;
  resourceId?: string | null;
  campaignId?: string | null;
  occurredAt: string;
  actorDisplayName?: string;
  candidates?: CandidateCounts;
};
export type ActivityEntry = { log: AuditLogRow; text: string; campaign?: string };

const KEY = "hm:activity";

/** Uses what was loaded moments ago, unless it's told to check again. */
export const loadActivityLog = (force = false) =>
  fetchPortalJson<AuditLogRow[]>({ key: KEY, url: "/api/hiring-manager/audit-logs", fallback: [], force, ttlMs: 10_000 });

/** What was last loaded, to show while the latest arrives. */
export const lastActivityLog = () => (getPortalCacheUpdatedAt(KEY) ? peekPortalCache<AuditLogRow[]>(KEY) ?? null : null);

type Campaign = { id: string; name: string; joinedCandidates: readonly { id: string; name: string }[] };

/** What happened, newest first, each with its sentence. Only names campaigns and candidates this person can already open. */
export function describeActivityLog(logs: readonly AuditLogRow[], campaigns: readonly Campaign[]): ActivityEntry[] {
  const campaignNames = new Map(campaigns.map(({ id, name }) => [id, name]));
  const candidateNames = new Map(campaigns.flatMap(({ joinedCandidates }) => joinedCandidates.map(({ id, name }) => [id, name] as const)));
  return [...logs]
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .map((log) => ({
      log,
      text: activitySentence(log, { candidate: candidateNames.get(log.resourceId ?? "") }),
      campaign: campaignNames.get(log.campaignId ?? "") ?? campaignNames.get(log.resourceId ?? ""),
    }));
}
