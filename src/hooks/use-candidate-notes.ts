"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import type { SharedCandidateNote } from "@/types/shared-candidate-note.types";

export type NotesPortal = "client" | "hiring-manager";

async function ask<T>(path: string, failed: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { cache: "no-store", ...init });
  } catch {
    throw new Error(`${failed}. Check your connection and try again.`);
  }
  const body = (await response.json().catch(() => ({}))) as { data?: T; error?: string };
  if (!response.ok || !body.data) throw new Error(body.error || `${failed}. Try again.`);
  return body.data;
}
const send = (method: string, content: string): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ content }),
});

/**
 * What's been written about one candidate, newest first. Adding and editing
 * throw with what to tell the writer. `wait` puts off loading, for when they
 * may be flicking past.
 */
export function useCandidateNotes(portal: NotesPortal, candidateId: string, wait = 0) {
  const path = `/api/${portal}/shared-candidates/${encodeURIComponent(candidateId)}/notes`;
  /** Null until they've loaded. */
  const [notes, setNotes] = useState<SharedCandidateNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(path);

  const reload = useCallback(async () => {
    try {
      const data = await ask<SharedCandidateNote[]>(path, "We couldn't load the notes");
      if (latest.current === path) { setNotes(data); setError(null); }
      return true;
    } catch (problem) {
      if (latest.current === path) setError((problem as Error).message);
      return false;
    }
  }, [path]);

  useEffect(() => {
    latest.current = path;
    setNotes(null);
    setError(null);
    const timer = window.setTimeout(() => void reload(), wait);
    return () => {
      window.clearTimeout(timer);
      latest.current = "";
    };
  }, [path, reload, wait]);
  usePortalReload(reload);

  const add = async (content: string) => {
    const note = await ask<SharedCandidateNote>(path, "We couldn't save the note", send("POST", content));
    setNotes((current) => [note, ...(current ?? [])]);
    // They may not have loaded yet, so the list could be missing the others.
    if (!notes) void reload();
  };
  const edit = async (note: SharedCandidateNote, content: string) => {
    const edited = await ask<Pick<SharedCandidateNote, "documentId" | "content" | "editedAt">>(
      `${path}/${encodeURIComponent(note.documentId)}`, "We couldn't save the note", send("PUT", content),
    );
    const before = { content: note.content, createdAt: note.editedAt ?? note.createdAt };
    setNotes((current) => current?.map((one) => one.documentId === note.documentId ? { ...note, ...edited, earlier: [before, ...note.earlier] } : one) ?? null);
  };
  return { notes, error, reload, add, edit };
}
