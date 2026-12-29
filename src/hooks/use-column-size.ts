"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

export type ColumnSize = "full" | "half";
/** The script in app/layout.tsx reads the same key and width, before the page is drawn. */
const KEY = "ctrl-portal-column";
/** Narrower than this and the page needs the room, so it opens at half size. */
const ROOMY = 1360;

function remembered(): ColumnSize {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === "full" || saved === "half") return saved;
  } catch {
    // Storage is off, so go by the window.
  }
  return window.innerWidth < ROOMY ? "half" : "full";
}

/** Long enough for the last row to rise into place. */
const OPENING_MS = 1_100;

/** The left column's size: full, or half for more room. Kept between visits. */
export function useColumnSize() {
  const [size, setSize] = useState<ColumnSize>("full");
  useLayoutEffect(() => {
    const at = remembered();
    document.documentElement.dataset.ctrlColumn = at;
    setSize(at);
  }, []);
  const opening = useRef<number>();
  const toggle = useCallback(() => {
    const next: ColumnSize = document.documentElement.dataset.ctrlColumn === "half" ? "full" : "half";
    const { dataset } = document.documentElement;
    dataset.ctrlColumn = next;
    window.clearTimeout(opening.current);
    delete dataset.ctrlColumnOpening;
    if (next === "full") {
      dataset.ctrlColumnOpening = "";
      opening.current = window.setTimeout(() => delete dataset.ctrlColumnOpening, OPENING_MS);
    }
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // It still changes for this visit.
    }
    setSize(next);
  }, []);
  return { size, toggle };
}
