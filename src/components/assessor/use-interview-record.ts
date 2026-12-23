"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { startingRecord, type InterviewRecord } from "@/lib/assessor/interview-record";
import type { Stage2Interview } from "@/lib/assessor/stage2-fixtures";

/**
 * Keeps an interview's shared form in this browser's storage. PROTOTYPE ONLY:
 * two tabs stand in for two assessors, and each change reaches the other tab
 * straight away. In production this is saved to the domain API as they type,
 * and other screens ask for changes every couple of seconds.
 */
const PREFIX = "ctrl-assessor-prototype-record:v2:";
const CHANGED = "ctrl-assessor-prototype-changed";

/** Records the browser refused to store, so typing isn't lost on screen. */
const unsaved = new Map<string, string>();

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

function read(key: string): string | null {
  const pending = unsaved.get(key);
  if (pending) return pending;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
  window.dispatchEvent(new Event(CHANGED));
}

function parse(raw: string | null, interview: Stage2Interview): InterviewRecord {
  const start = startingRecord(interview);
  if (!raw) return start;
  try {
    return { ...start, ...(JSON.parse(raw) as Partial<InterviewRecord>) };
  } catch {
    return start;
  }
}

export function useInterviewRecord(interview: Stage2Interview) {
  const key = `${PREFIX}${interview.id}`;
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const saveFailed = useSyncExternalStore(subscribe, () => unsaved.has(key), () => false);
  const record = useMemo(() => parse(raw, interview), [raw, interview]);

  /** Always applied to the latest saved copy, not to what this screen last drew. */
  const change = useCallback(
    (apply: (current: InterviewRecord) => InterviewRecord) => {
      const current = parse(read(key), interview);
      const next = apply(current);
      if (next !== current) write(key, JSON.stringify({ ...next, savedAt: new Date().toISOString() }));
    },
    [key, interview],
  );

  return { record, change, saveFailed };
}

/** Clears every made-up interview in this browser. */
export function resetPrototype() {
  unsaved.clear();
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Storage unavailable: nothing was kept.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function formatInterviewTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).format(new Date(iso));
}

export function formatInterviewDate(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" }).format(new Date(iso));
}
