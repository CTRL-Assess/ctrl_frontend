"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useSyncExternalStore } from "react";

const MINUTE = 60_000;

/** What the whole portal shows, and how to load it again. Each portal's frame gives its own. */
export type PortalSource = { lastRefreshAt: number | null; load: (force: boolean) => Promise<boolean> };
export const PortalSourceContext = createContext<PortalSource>({ lastRefreshAt: null, load: async () => true });

/** Loads a page's own data again. False if it couldn't. Quiet means nobody asked, so don't show an error. */
type Reload = (quiet: boolean) => Promise<boolean>;

/** The page that's open says how to load it, so one button in the left column works everywhere. */
const reloads = new Set<Reload>();
/** Anything half done that new data could disturb. */
const holds = new Set<object>();

type State = { at: number | null; loading: boolean; failed: boolean };
const START: State = { at: null, loading: false, failed: false };
let state = START;
const listeners = new Set<() => void>();
function setState(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Registers how to load this page again. */
export function usePortalReload(reload: Reload) {
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  useEffect(() => {
    const run: Reload = (quiet) => latest.current(quiet);
    reloads.add(run);
    return () => void reloads.delete(run);
  }, []);
}

/** Puts off the minute check while they're part way through something. */
export function useHoldPortalRefresh(holding: boolean) {
  useEffect(() => {
    if (!holding) return;
    const hold = {};
    holds.add(hold);
    return () => void holds.delete(hold);
  }, [holding]);
}

const isTyping = () => {
  const active = document.activeElement;
  return active instanceof HTMLElement && (active.isContentEditable || active.matches("input:not([type=checkbox], [type=radio]), textarea, select"));
};

/** When the portal last heard from CTRL, and a way to check again now. */
export function usePortalRefresh() {
  const { lastRefreshAt, load } = useContext(PortalSourceContext);
  const { at, loading, failed } = useSyncExternalStore(subscribe, () => state, () => START);
  const refresh = useCallback(async (quiet = false) => {
    if (state.loading) return;
    setState({ loading: true });
    const done = await Promise.all([load(true), ...[...reloads].map((reload) => reload(quiet).catch(() => false))]);
    const failed = done.includes(false);
    setState({ loading: false, failed, ...(failed ? {} : { at: Date.now() }) });
  }, [load]);
  return { at: Math.max(at ?? 0, lastRefreshAt ?? 0) || null, loading, failed, refresh };
}

/** Checks for news once a minute while they're looking. Used once, by the page frame. */
export function usePortalMinuteCheck() {
  const { at, refresh } = usePortalRefresh();
  const last = useRef(at);
  last.current = at;
  useEffect(() => {
    /** So one that failed isn't tried again straight away. */
    let tried = 0;
    const check = () => {
      if (document.visibilityState !== "visible" || holds.size || isTyping()) return;
      if (Date.now() - Math.max(last.current ?? 0, tried) < MINUTE - 5_000) return;
      tried = Date.now();
      void refresh(true);
    };
    // Looks every 15 seconds for whether a minute has passed. Looking once a
    // minute could just miss it, and leave them waiting nearly two.
    const timer = window.setInterval(check, MINUTE / 4);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh]);
}
