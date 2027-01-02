import { activityActor, activitySentence } from "@/lib/activity-sentences";
import { historyLabel } from "@/lib/client/final-candidates";
import { fetchPortalJson, getPortalCacheUpdatedAt, peekPortalCache } from "@/lib/portal-fetch-cache";
import type { ClientAuditLog, ClientPerson, ClientSharedCandidate } from "@/types/client-portal";

const KEY = "client:activity";

/** Uses what was loaded moments ago, unless it's told to check again. */
export const loadClientActivity = (force = false) =>
  fetchPortalJson<ClientAuditLog[]>({ key: KEY, url: "/api/client/audit-logs", fallback: [], force, allowEmpty: true, ttlMs: 10_000 });
/** What was last loaded, to show while the latest arrives. */
export const lastClientActivity = () => (getPortalCacheUpdatedAt(KEY) ? peekPortalCache<ClientAuditLog[]>(KEY) ?? null : null);

/** The step and its record are saved together, but not at quite the same moment. */
const SAME_MOMENT_MS = 10_000;

type Known = { candidates: readonly ClientSharedCandidate[]; people: readonly Pick<ClientPerson, "id" | "name">[] };

/** One thing that happened, in a sentence. Only names what this person can already see. */
export function describeActivity(log: ClientAuditLog, { candidates, people }: Known): string {
  const candidate = candidates.find(({ documentId }) => documentId === log.resourceId);
  if (candidate && (log.actionType === "candidate.hiring-step" || log.actionType === "candidate-decision.create")) {
    const at = Date.parse(log.occurredAt);
    const index = candidate.steps.findIndex((record) => Math.abs(Date.parse(record.at) - at) < SAME_MOMENT_MS);
    const said = candidate.steps[index] && {
      "Passed on": "passed on",
      "Checks started": "started checks for",
      "Checks stopped": "stopped checks for",
      Hired: "marked as hired",
      "Not proceeding": "closed",
    }[historyLabel(candidate.steps[index], index)];
    if (said) return `${activityActor(log)} ${said} ${candidate.candidateName}`;
  }
  return activitySentence(log, { candidate: candidate?.candidateName, person: people.find(({ id }) => id === log.resourceId)?.name });
}

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
export const ACTIVITY_TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
export function activityDay(at: string, now = new Date()) {
  const day = DAY.format(new Date(at));
  if (day === DAY.format(now)) return "Today";
  return day === DAY.format(new Date(now.getTime() - 86_400_000)) ? "Yesterday" : day;
}

export const newestFirst = (logs: readonly ClientAuditLog[]) => [...logs].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
