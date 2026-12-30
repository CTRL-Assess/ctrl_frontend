"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { goBack } from "@/lib/leave-page";

/**
 * What a page shows, kept in its address, so links and Back work. Anything not
 * chosen is "". Opening one of `panels` adds a step, so Back closes it.
 */
export function usePageAddress<Key extends string>(keys: readonly Key[], panels: readonly Key[]) {
  type Settings = Record<Key, string>;
  const settingsFrom = (address: string) => {
    const asked = new URLSearchParams(address);
    return Object.fromEntries(keys.map((key) => [key, asked.get(key) ?? ""])) as Settings;
  };
  const asked = useSearchParams().toString();
  const [settings, setSettings] = useState(() => settingsFrom(asked));
  const written = useRef(asked);
  /** Opening the panel added a step to go back to. */
  const added = useRef(false);
  // A link to this page, or going back, asks for something else. What they've
  // just typed can arrive here late, so go by the address itself.
  useEffect(() => {
    const address = new URLSearchParams(window.location.search).toString();
    if (asked !== address || asked === written.current) return;
    written.current = asked;
    added.current = false;
    setSettings(settingsFrom(asked));
    // Only the address matters. The keys are always the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);
  const isOpen = (all: Settings) => panels.some((key) => all[key]);
  const change = (next: Partial<Settings>) => {
    const all = { ...settings, ...next };
    setSettings(all);
    written.current = addressOf(all);
    if (isOpen(settings) && !isOpen(all) && added.current) {
      added.current = false;
      goBack();
      return;
    }
    const address = new URL(window.location.href);
    address.search = written.current;
    if (!isOpen(settings) && isOpen(all)) {
      added.current = true;
      window.history.pushState(null, "", address);
    } else {
      window.history.replaceState(null, "", address);
    }
  };
  return { settings, change };
}

export const addressOf = (settings: Record<string, string>) =>
  new URLSearchParams(Object.entries(settings).filter(([, value]) => value)).toString();
