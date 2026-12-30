import { historyLabel } from "@/lib/client/final-candidates";
import { fetchPortalJson, getPortalCacheUpdatedAt, peekPortalCache } from "@/lib/portal-fetch-cache";
import type { ClientAuditLog, ClientPerson, ClientSharedCandidate } from "@/types/client-portal";

const KEY = "client:activity";

/** Uses what was loaded moments ago, unless it's told to check again. */
export const loadClientActivity = (force = false) =>
  fetchPortalJson<ClientAuditLog[]>({ key: KEY, url: "/api/client/audit-logs", fallback: [], force, allowEmpty: true, ttlMs: 10_000 });
/** What was last loaded, to show while the latest arrives. */
export const lastClientActivity = () => (getPortalCacheUpdatedAt(KEY) ? peekPortalCache<ClientAuditLog[]>(KEY) ?? null : null);

/**
 * What each thing CTRL records means, after the name of whoever did it. The
 * backend sends a code and who did it, so names come from what this person can
 * already see: `{candidate}` and `{person}`, or the words after the line.
 */
const SENTENCES: Record<string, string> = {
  "agreement.accept": "accepted the agreement with CTRL",
  "campaign.create": "created a campaign",
  "campaign.go-live": "made a campaign live",
  "campaign.update": "changed a campaign",
  "campaign.archive": "archived a campaign",
  "campaign.move": "gave a campaign to another hiring manager",
  "campaign.review": "reviewed a campaign",
  "campaign.assessment-stack.update": "changed a campaign's assessments",
  "campaign.interviews.update": "changed a campaign's interviews",
  "campaign.interview-questions.update": "changed a campaign's interview questions",
  "campaign.assessor.add": "added an assessor to a campaign",
  "campaign.assessor.remove": "took an assessor off a campaign",
  "campaign.helper.add": "added a helper to a campaign",
  "campaign.helper.remove": "took a helper off a campaign",
  "assessment-session.create": "created a session",
  "assessment-session.update": "changed a session",
  "candidate-assignment.create": "invited {candidate|a candidate}",
  "candidate-assignment.update": "changed {candidate|a candidate}'s details",
  "candidate-assignment.unlock": "let {candidate|a candidate} start",
  "candidate-assignment.invitation.resend": "sent {candidate|a candidate} their invitation again",
  "candidate-assignment.invitation.accept": "accepted an invitation",
  "candidate-assignment.access-code-link": "joined with an access code",
  "candidate-assignment.access-code-claim": "joined with an access code",
  "candidate-decision.create": "recorded a decision about {candidate|a candidate}",
  "candidate.hiring-step": "moved {candidate|a candidate} to another step",
  "candidate.another-go": "gave {candidate|a candidate} another go at an assessment",
  "candidate.outreach.requested": "sent {candidate|a candidate} a message",
  "interview.send": "invited {candidate|a candidate} to an interview",
  "organization.member-access.change": "changed what {person|someone} can open",
  "organization.both-roles.allowed": "let {person|one person} be a hiring manager and see final candidates",
  "organization.seat_invitation.created": "invited a hiring manager",
  "organization.client_invitation.created": "invited someone to the account team",
  "organization.assessor_invitation.created": "invited an assessor",
  "support.ticket.created": "created a support ticket",
  "support.ticket.updated": "updated a support ticket",
  "support.ticket.closed": "closed a support ticket",
};
/** Nobody at the client did these. */
const FROM_CTRL: Record<string, string> = {
  "billing.auto_renew.raised": "Your contract's renewal was raised",
  "billing.seats.unbilled": "Extra seats are being checked by CTRL",
  "organization.commercial.lapse": "Your account was paused because a payment is due",
  "organization.lifecycle.changed": "CTRL changed your account's status",
  "organization.billing_access_suspended": "Your account was paused because a payment is due",
  "organization.billing_access_restored": "Your account was opened again",
  "assessment.result.evidence_rescored": "A call simulation was marked again",
  "assessment.evidence_review.decided": "CTRL checked how an assessment was marked",
};

/** The step and its record are saved together, but not at quite the same moment. */
const SAME_MOMENT_MS = 10_000;

type Known = { candidates: readonly ClientSharedCandidate[]; people: readonly Pick<ClientPerson, "id" | "name">[] };

/** One thing that happened, in a sentence. Only names what this person can already see. */
export function describeActivity(log: ClientAuditLog, { candidates, people }: Known): string {
  const system = FROM_CTRL[log.actionType];
  if (system) return system;
  const who = log.actorDisplayName || (log.actorUserId === "system" ? "CTRL" : "Someone");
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
    if (said) return `${who} ${said} ${candidate.candidateName}`;
  }
  const sentence = SENTENCES[log.actionType];
  // Something newer than this website. Plain enough to read, and nothing is hidden.
  if (!sentence) return `${who}: ${log.actionType.replace(/[._-]+/g, " ")}`;
  const names = { candidate: candidate?.candidateName, person: people.find(({ id }) => id === log.resourceId)?.name };
  return `${who} ${sentence.replace(/\{(candidate|person)\|([^}]*)\}/, (_, kind: keyof typeof names, otherwise: string) => names[kind] ?? otherwise)}`;
}

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
export const ACTIVITY_TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
export function activityDay(at: string, now = new Date()) {
  const day = DAY.format(new Date(at));
  if (day === DAY.format(now)) return "Today";
  return day === DAY.format(new Date(now.getTime() - 86_400_000)) ? "Yesterday" : day;
}

export const newestFirst = (logs: readonly ClientAuditLog[]) => [...logs].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
