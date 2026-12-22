"use client";

import { useCallback, useEffect, useState } from "react";
import type { Stage2Interview } from "@/lib/assessor/stage2-fixtures";

export type InterviewRecord = {
  notes: Record<string, string>;
  ticks: Record<string, boolean>;
  currentQuestion: number;
};

const EMPTY: InterviewRecord = { notes: {}, ticks: {}, currentQuestion: 0 };

const storageKey = (id: string) => `ctrl-assessor-prototype-record:${id}`;

/**
 * The assessor's notes and ticked indicators. Prototype only: kept in this
 * browser's storage. In production they would be saved to the domain API as
 * the assessor works, like assessment progress is today.
 */
export function useInterviewRecord(interview: Stage2Interview) {
  const [record, setRecord] = useState<InterviewRecord>(EMPTY);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey(interview.id));
      if (raw) setRecord({ ...EMPTY, ...JSON.parse(raw) });
    } catch {
      // Storage unavailable: keep the in-memory record.
    }
    setLoaded(true);
  }, [interview.id]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storageKey(interview.id), JSON.stringify(record));
    } catch {
      // Storage unavailable.
    }
  }, [record, loaded, interview.id]);

  const update = useCallback((patch: (current: InterviewRecord) => Partial<InterviewRecord>) => {
    setRecord((current) => ({ ...current, ...patch(current) }));
  }, []);

  return { record, update };
}

export function formatInterviewTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).format(new Date(iso));
}

export function formatInterviewDate(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" }).format(new Date(iso));
}
