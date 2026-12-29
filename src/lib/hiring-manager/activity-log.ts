import { fetchPortalJson, getPortalCacheUpdatedAt, peekPortalCache } from "@/lib/portal-fetch-cache";

export type AuditLogRow = {
  id?: string;
  documentId?: string;
  actorUserId: string;
  actorRole: string;
  actionType: string;
  resource: string;
  occurredAt: string;
  actorDisplayName?: string;
  resourceDisplayName?: string | null;
  summary?: string;
};

const KEY = "hm:activity";

/** Uses what was loaded moments ago, unless it's told to check again. */
export const loadActivityLog = (force = false) =>
  fetchPortalJson<AuditLogRow[]>({ key: KEY, url: "/api/hiring-manager/audit-logs", fallback: [], force, ttlMs: 10_000 });

/** What was last loaded, to show while the latest arrives. */
export const lastActivityLog = () => (getPortalCacheUpdatedAt(KEY) ? peekPortalCache<AuditLogRow[]>(KEY) ?? null : null);
