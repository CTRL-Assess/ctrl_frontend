"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";

const MINUTE = 60_000;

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

/**
 * When the portal last heard from CTRL, and a way to check again now. `load`
 * gets what every page of that portal shares, and is false if it couldn't.
 */
export function useRefreshOf(load: () => Promise<boolean>, loadedAt: number | null) {
  const { at, loading, failed } = useSyncExternalStore(subscribe, () => state, () => START);
  const refresh = useCallback(async (quiet = false) => {
    if (state.loading) return;
    setState({ loading: true });
    const done = await Promise.all([load(), ...[...reloads].map((reload) => reload(quiet).catch(() => false))]);
    const failed = done.includes(false);
    setState({ loading: false, failed, ...(failed ? {} : { at: Date.now() }) });
  }, [load]);
  return { at: Math.max(at ?? 0, loadedAt ?? 0) || null, loading, failed, refresh };
}
export type PortalRefresh = ReturnType<typeof useRefreshOf>;

/** For the hiring manager portal. */
export function usePortalRefresh() {
  const { lastRefreshAt, loadOverview } = useHiringManagerPortal();
  const load = useCallback(() => loadOverview(true), [loadOverview]);
  return useRefreshOf(load, lastRefreshAt);
}

/** Checks for news once a minute while they're looking. Used once, by the page frame. */
export function usePortalMinuteCheck({ at, refresh }: PortalRefresh) {
  const last = useRef(at);
  last.current = at;
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible" || holds.size || isTyping()) return;
      if (Date.now() - (last.current ?? 0) >= MINUTE - 5_000) void refresh(true);
    };
    const timer = window.setInterval(check, MINUTE);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh]);
}
