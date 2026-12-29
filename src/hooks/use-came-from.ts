"use client";

import { useLayoutEffect, useState, type MouseEvent } from "react";

const PORTAL = "/hiring-manager-dashboard";
const tidy = (path: string) => path.replace(/\/+$/, "");
/** One person's report, or the full copy of it. */
const isReport = (path: string) => /^\/hiring-manager-dashboard\/candidates\/(?!compare(\/|$))[^/]+/.test(path);

function nameFor(path: string) {
  const [area, id, sessions, session] = path.slice(PORTAL.length + 1).split("/");
  if (!area) return "Overview";
  if (area === "campaigns") return !id ? "Campaigns" : session && sessions === "sessions" ? "Session" : id === "create" ? "Back" : "Campaign";
  if (area === "candidates") return id === "compare" ? "Compare" : "Candidates";
  return area === "sessions" ? "Session" : "Back";
}

type Entry = { index: number; url: string | null };
type History = { entries: () => Entry[]; currentEntry: Entry | null };

/** The page they opened these reports from, however many people they've looked at since. */
function cameFrom() {
  const history = (window as { navigation?: History }).navigation;
  const now = history?.currentEntry?.index ?? -1;
  if (!history || now < 1) return null;
  for (const { index, url } of history.entries().slice(0, now).reverse()) {
    if (!url) return null;
    const { origin, pathname, search } = new URL(url);
    const path = tidy(pathname);
    if (origin !== window.location.origin || (path !== PORTAL && !path.startsWith(`${PORTAL}/`))) return null;
    if (!isReport(path)) return { href: `${pathname}${search}`, label: nameFor(path), steps: index - now };
  }
  return null;
}

/**
 * Where a report's back link goes. Going back one step at a time would only
 * show the last person again after moving between people.
 */
export function useCameFrom(otherwise: { href: string; label: string }, page: string) {
  const [from, setFrom] = useState<{ href: string; label: string } | null>(null);
  useLayoutEffect(() => setFrom(cameFrom()), [page]);
  const onClick = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const place = cameFrom();
    if (!place) return;
    // Goes back to it, not to a new copy, so it's where they left it.
    event.preventDefault();
    window.history.go(place.steps);
  };
  return { href: from?.href ?? otherwise.href, label: from?.label ?? otherwise.label, onClick };
}
