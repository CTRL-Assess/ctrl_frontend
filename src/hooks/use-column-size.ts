"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

export type ColumnSize = "full" | "half";
/** The script in app/layout.tsx reads the same key and width, before the page is drawn. */
const KEY = "ctrl-portal-column";
/** Narrower than this and the page needs the room, so it opens at half size. */
const ROOMY = 1360;

function remembered(startFull: boolean): ColumnSize {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === "full" || saved === "half") return saved;
  } catch {
    // Storage is off, so go by the window.
  }
  return startFull || window.innerWidth >= ROOMY ? "full" : "half";
}

/** Long enough for the last row to rise into place, or the last area to fold away. */
const MOVING_MS = { full: 1_100, half: 520 } as const;

/**
 * The left column's size: full, or half for more room. Kept between visits.
 * Start full for people new to it, whatever the window, until they choose.
 */
export function useColumnSize(startFull = false) {
  const [size, setSize] = useState<ColumnSize>("full");
  useLayoutEffect(() => {
    const at = remembered(startFull);
    document.documentElement.dataset.ctrlColumn = at;
    setSize(at);
  }, [startFull]);
  const moving = useRef<number>();
  const toggle = useCallback(() => {
    const next: ColumnSize = document.documentElement.dataset.ctrlColumn === "half" ? "full" : "half";
    const { dataset } = document.documentElement;
    dataset.ctrlColumn = next;
    dataset.ctrlColumnMoving = next === "full" ? "opening" : "closing";
    window.clearTimeout(moving.current);
    moving.current = window.setTimeout(() => delete dataset.ctrlColumnMoving, MOVING_MS[next]);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // It still changes for this visit.
    }
    setSize(next);
  }, []);
  return { size, toggle };
}
