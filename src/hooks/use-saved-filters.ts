"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";

export type SavedFilter = { id: string; name: string; /** The list's settings, as they are in the address. */ query: string };
/** Plenty to choose from, and few enough to read. */
export const MOST_SAVED = 20;

const isSaved = (value: unknown): value is SavedFilter => {
  const item = value as SavedFilter | null;
  return typeof item?.id === "string" && typeof item.name === "string" && typeof item.query === "string";
};

/** Settings worth keeping. A name or email someone typed never is. */
export function withoutTyped(query: string) {
  const params = new URLSearchParams(query);
  params.delete("q");
  return params.toString();
}

/** Filters someone has named, kept in this browser for them and the client they're working for. */
export function useSavedFilters() {
  const { user } = useAuth();
  const key = user ? `ctrl-saved-filters:${user.id}:${user.roleOrganizationName ?? ""}` : null;
  const [saved, setSaved] = useState<SavedFilter[]>([]);
  useEffect(() => {
    if (!key) return;
    const read = () => {
      try {
        const found: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
        setSaved(Array.isArray(found) ? found.filter(isSaved) : []);
      } catch {
        setSaved([]);
      }
    };
    read();
    // Another tab may have changed them.
    const onStorage = (event: StorageEvent) => event.key === key && read();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);

  const keep = useCallback((next: SavedFilter[]) => {
    setSaved(next);
    try {
      if (key) localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Private windows can refuse. They still work until the page closes.
    }
  }, [key]);

  return useMemo(() => ({
    saved,
    save: (name: string, query: string) => keep([...saved, { id: crypto.randomUUID(), name: name.trim(), query: withoutTyped(query) }]),
    rename: (id: string, name: string) => keep(saved.map((item) => (item.id === id ? { ...item, name: name.trim() } : item))),
    remove: (id: string) => keep(saved.filter((item) => item.id !== id)),
  }), [keep, saved]);
}
