"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Textarea } from "@/components/ui/textarea";
import { onPortalCacheCleared } from "@/lib/portal-fetch-cache";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import type { SharedCandidateNote } from "@/types/shared-candidate-note.types";
import { cn } from "@/lib/utils";

export const NOTE_LENGTH = 2_000;

const thisYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const anotherYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
export const noteTime = (at: string) => {
  const date = new Date(at);
  return (date.getFullYear() === new Date().getFullYear() ? thisYear : anotherYear).format(date);
};

export function NoteAuthor({ note }: { note: SharedCandidateNote }) {
  return (
    <p className="text-[0.875rem] leading-snug text-muted-foreground">
      <span className="font-semibold text-foreground">{note.authorName}</span>
      {note.authorRole === "client" ? ", recruitment" : null}
      <time className="block tabular-nums" dateTime={note.createdAt}>{noteTime(note.createdAt)}</time>
    </p>
  );
}

const quietButton = "inline-flex min-h-9 items-center gap-1 rounded-md text-[0.875rem] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** One note. Whoever wrote it can correct it, and anyone can see what it said before. */
export function CandidateNote({ note, onEdit, onReload, className }: {
  note: SharedCandidateNote;
  /** Throws with what to tell them if it couldn't be saved. */
  onEdit: (note: SharedCandidateNote, content: string) => Promise<void>;
  onReload: () => void;
  className?: string;
}) {
  const draftKey = `edit:${note.createdAt}:${note.authorName}`;
  const [draft, setDraft] = useState<string | null>(() => drafts.get(draftKey) ?? null);
  // Kept if they look at someone else before saving.
  useEffect(() => {
    if (draft === null || draft === note.content) drafts.delete(draftKey);
    else drafts.set(draftKey, draft);
  }, [draft, draftKey, note.content]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  const editing = draft !== null;
  useHoldPortalRefresh(editing);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing) field.current?.setSelectionRange(field.current.value.length, field.current.value.length);
    if (editing) field.current?.focus();
    else if (wasEditing.current) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const close = () => {
    setDraft(null);
    setError(null);
    // It may not have saved because it's been changed somewhere else.
    if (error) onReload();
  };
  const save = async () => {
    const content = draft!.trim();
    if (!content || saving) return;
    if (content === note.content) return close();
    setSaving(true);
    setError(null);
    try {
      await onEdit(note, content);
      setDraft(null);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className={cn("text-[0.9375rem]", className)}>
      <div className="flex items-start justify-between gap-3">
        <NoteAuthor note={note} />
        {note.canEdit && !editing ? <button ref={editButton} type="button" onClick={() => setDraft(note.content)} className={cn(quietButton, "-mt-1.5 shrink-0")}>Edit<span className="sr-only"> your note from {noteTime(note.createdAt)}</span></button> : null}
      </div>
      {editing ? (
        <div className="mt-2">
          <label htmlFor={id} className="sr-only">Your note</label>
          <Textarea ref={field} id={id} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape" && !saving) { event.stopPropagation(); close(); } }} maxLength={NOTE_LENGTH} rows={4} aria-describedby={error ? `${id}-error` : undefined} aria-invalid={error ? true : undefined} />
          {error ? <p id={`${id}-error`} role="alert" className="mt-2 text-destructive">{error}</p> : null}
          <div className="mt-2 flex gap-2">
            <Button type="button" size="sm" className="min-h-10" disabled={saving || !draft.trim()} onClick={() => void save()}>{saving ? "Saving…" : "Save"}</Button>
            <Button type="button" size="sm" variant="outline" className="min-h-10" disabled={saving} onClick={close}>Cancel</Button>
          </div>
        </div>
      ) : <p className="mt-1.5 whitespace-pre-wrap break-words">{note.content}</p>}
      {note.editedAt ? (
        <Collapsible>
          <CollapsibleTrigger className={cn(quietButton, "group mt-0.5")}>
            Edited {noteTime(note.editedAt)}<span className="sr-only">. What it said before</span>
            <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />
          </CollapsibleTrigger>
          <CollapsibleContent className="ctrl-drop overflow-hidden">
            <ol aria-label="What it said before" className="mt-1 space-y-3 border-l-2 border-border pl-3">
              {note.earlier.map((version) => (
                <li key={version.createdAt} className="text-muted-foreground">
                  <time className="block text-[0.875rem] tabular-nums" dateTime={version.createdAt}>{noteTime(version.createdAt)}</time>
                  <p className="whitespace-pre-wrap break-words">{version.content}</p>
                </li>
              ))}
            </ol>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </li>
  );
}

/** Half-written notes, by candidate. Kept in this tab only, and gone at sign-out. */
const drafts = new Map<string, string>();
onPortalCacheCleared(() => drafts.clear());

/** Where a new note is written. Their words stay if it can't be saved. */
export function AddNote({ onAdd, draftFor }: { onAdd: (content: string) => Promise<void>; /** Whose note it is, to keep it if they look at someone else. */ draftFor?: string }) {
  const [draft, setDraft] = useState(() => (draftFor && drafts.get(draftFor)) || "");
  useEffect(() => {
    if (draftFor) drafts.set(draftFor, draft);
  }, [draft, draftFor]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const id = useId();
  useHoldPortalRefresh(Boolean(draft.trim()));
  const left = NOTE_LENGTH - draft.length;
  const save = async () => {
    const content = draft.trim();
    if (!content || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onAdd(content);
      setDraft("");
      setAdded(true);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div>
      <label htmlFor={id} className="sr-only">Write a note</label>
      <Textarea id={id} value={draft} onChange={(event) => { setDraft(event.target.value); setAdded(false); }} placeholder="Write a note" maxLength={NOTE_LENGTH} rows={3} readOnly={saving} aria-describedby={error ? `${id}-error` : undefined} aria-invalid={error ? true : undefined} />
      {error ? <p id={`${id}-error`} role="alert" className="mt-2 text-[0.9375rem] text-destructive">{error}</p> : null}
      <div className="mt-2 flex items-center justify-between gap-3">
        <Button type="button" variant="outline" className="min-h-10" disabled={saving || !draft.trim()} onClick={() => void save()}>{saving ? "Saving…" : "Add note"}</Button>
        {left <= 200 ? <p className="text-[0.875rem] tabular-nums text-muted-foreground">{left === 1 ? "1 character left" : `${left} characters left`}</p> : null}
      </div>
      <p role="status" className="sr-only">{added ? "Note added" : ""}</p>
    </div>
  );
}
