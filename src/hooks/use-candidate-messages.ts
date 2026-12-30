"use client";

import { useSyncExternalStore } from "react";
import { candidateMessages, type CandidateConversation, type ConversationSummary } from "@/lib/candidate-messages";
import { onPortalCacheCleared } from "@/lib/portal-fetch-cache";

/** Loaded this recently, there's no need to ask again. */
const NEW_MS = 30_000;

type State<T> = { list: T[] | null; error: string | null };

/** One list, shared by everything on the page that shows it. Kept only in this tab's memory. */
function sharedList<T>(ask: () => Promise<T[]>) {
  const start: State<T> = { list: null, error: null };
  let state = start;
  let at = 0;
  let asking: Promise<boolean> | null = null;
  const listeners = new Set<() => void>();
  const show = (next: State<T>) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  // At sign-out, so the next person never sees it, even if an answer is on its way.
  onPortalCacheCleared(() => {
    asking = null;
    at = 0;
    show(start);
  });

  /** False if it couldn't be loaded. */
  const load = (force = false): Promise<boolean> => {
    if (asking) return asking;
    if (!force && Date.now() - at < NEW_MS) return Promise.resolve(true);
    const request: Promise<boolean> = ask().then(
      (list) => {
        if (asking !== request) return true;
        at = Date.now();
        asking = null;
        show({ list, error: null });
        return true;
      },
      (problem: unknown) => {
        if (asking !== request) return false;
        asking = null;
        // What's already here is still worth showing.
        show({ ...state, error: problem instanceof Error ? problem.message : "We couldn't load your messages." });
        return false;
      },
    );
    asking = request;
    return request;
  };
  const use = () => useSyncExternalStore(subscribe, () => state, () => start);
  return { load, use };
}

const mine = sharedList<CandidateConversation>(candidateMessages.mine);
/** What a candidate and their hiring teams have said. */
export const useMyMessages = mine.use;
export const loadMyMessages = mine.load;

const team = sharedList<ConversationSummary>(candidateMessages.forTeam);
/** Candidates who have written to this hiring manager, or to someone they work with. */
export const useTeamMessages = team.use;
export const loadTeamMessages = team.load;
/** How many candidates are waiting for a reply. */
export const useCandidatesWaiting = () => useTeamMessages().list?.filter(({ waiting }) => waiting).length ?? 0;
