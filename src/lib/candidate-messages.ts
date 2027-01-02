import { fetchClient } from "@/lib/fetch-client";
import { normalizePortalError } from "@/lib/portal-fetch-cache";

/** One thing a candidate or their hiring team said. */
export type CandidateMessage = { id: string; fromCandidate: boolean; by: string; text: string; at: string };

/** What a candidate and their hiring team have said about one application. */
export type CandidateConversation = { assignmentId: string; role: string; startsAt: string; messages: CandidateMessage[] };

/** One row of the hiring manager's list. */
export type ConversationSummary = {
  assignmentId: string;
  candidateName: string;
  campaignId: string;
  campaignTitle: string;
  /** How many of the candidate's messages nobody has dealt with. */
  waiting: number;
  lastAt: string;
  lastFromCandidate: boolean;
};

async function ask<T>(url: string, otherwise: string, body?: unknown): Promise<T> {
  const response = await fetchClient(url, body === undefined ? { cache: "no-store" } : { method: "POST", body: JSON.stringify(body) });
  const answer = (await response.json().catch(() => ({}))) as { data?: T; error?: unknown; message?: unknown };
  if (!response.ok || answer.data === undefined) {
    const said = [answer.error, answer.message].find((text): text is string => typeof text === "string" && text !== "");
    throw new Error(said ? normalizePortalError(said) : otherwise);
  }
  return answer.data;
}

/** Sent twice, a message with the same one is only saved once. */
export const newMessageKey = () => crypto.randomUUID();

const thread = (assignmentId: string) => `/api/hiring-manager/candidate-sessions/${encodeURIComponent(assignmentId)}`;

export const candidateMessages = {
  mine: () => ask<CandidateConversation[]>("/api/candidate/messages", "We couldn't load your messages."),
  send: (body: { assignmentId: string; text: string; idempotencyKey: string }) =>
    ask<{ messageId: string }>("/api/candidate/messages", "We couldn't send your message. Try again.", body),
  forTeam: () => ask<ConversationSummary[]>("/api/hiring-manager/messages", "We couldn't load your candidates' messages."),
  open: (assignmentId: string) => ask<{ messages: CandidateMessage[]; waiting: number }>(`${thread(assignmentId)}/messages`, "We couldn't open these messages."),
  reply: (assignmentId: string, body: { text: string; lastReadId: string; idempotencyKey: string }) =>
    ask<{ messageId: string }>(`${thread(assignmentId)}/messages`, "We couldn't send your reply. Try again.", body),
  /** For one that doesn't need a reply. */
  done: (assignmentId: string, lastReadId: string) =>
    ask<{ marked: number }>(`${thread(assignmentId)}/messages/done`, "We couldn't save that. Try again.", { lastReadId }),
};
