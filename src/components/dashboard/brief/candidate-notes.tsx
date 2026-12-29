"use client";

import { useState } from "react";
import { BriefCard, BriefCardTitle } from "@/components/dashboard/brief/brief-ui";
import { AddNote, CandidateNote, NoteAuthor } from "@/components/dashboard/candidate-note";
import { useCandidateNotes } from "@/hooks/use-candidate-notes";

const SHOWN = 3;
const linkButton = "inline-flex min-h-10 items-center rounded-md text-[0.9375rem] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Says who else can read them, because it changes with the decision. */
function whoReads(name: string, decision: string | null | undefined) {
  if (decision === "approved") return "Recruitment can read these too.";
  if (decision === "rejected") return `Recruitment can't read these, because you rejected ${name}.`;
  return `Recruitment can read these if you pass ${name} on.`;
}

/** What the hiring managers and recruitment have written about someone, under the decision. */
export function NotesTray({ candidateId, name, decision }: { candidateId: string; name: string; decision: string | null | undefined }) {
  const { notes, error, reload, add, edit } = useCandidateNotes("hiring-manager", candidateId);
  const [all, setAll] = useState(false);
  const shown = all ? notes : notes?.slice(0, SHOWN);
  return (
    <BriefCard boxed aria-labelledby="notes">
      <BriefCardTitle id="notes">Notes</BriefCardTitle>
      <p className="mb-3 mt-1 break-words text-[0.875rem] text-muted-foreground">{whoReads(name, decision)}</p>
      <AddNote onAdd={add} />
      {error && !notes ? <div role="alert" className="mt-4 text-[0.9375rem]"><p className="text-destructive">{error}</p><button type="button" onClick={() => void reload()} className={linkButton}>Try again</button></div> : null}
      {!notes && !error ? <p role="status" className="mt-4 text-[0.9375rem] text-muted-foreground">Loading notes…</p> : null}
      {shown?.length ? (
        <ul aria-label="Notes" className="mt-5">
          {shown.map((note) => <CandidateNote key={note.createdAt + note.authorName} note={note} onEdit={edit} onReload={() => void reload()} className="border-t border-border py-4 last:pb-0" />)}
        </ul>
      ) : null}
      {notes && notes.length > SHOWN && !all ? <button type="button" onClick={() => setAll(true)} className={`${linkButton} mt-2`}>Show all {notes.length} notes</button> : null}
    </BriefCard>
  );
}

/** The two newest, to read before opening the report. */
export function QuickNotes({ candidateId }: { candidateId: string }) {
  const { notes, error } = useCandidateNotes("hiring-manager", candidateId, 250);
  if (!notes) return <p role="status" className="text-[0.9375rem] text-muted-foreground">{error ?? "Loading notes…"}</p>;
  if (!notes.length) return <p className="text-[0.9375rem] text-muted-foreground">No notes yet. You can write one in the report.</p>;
  return (
    <>
      <ul className="space-y-4">
        {notes.slice(0, 2).map((note) => (
          <li key={note.documentId} className="text-[0.9375rem]">
            <NoteAuthor note={note} />
            <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words">{note.content}</p>
          </li>
        ))}
      </ul>
      {notes.length > 2 ? <p className="mt-3 text-[0.9375rem] text-muted-foreground">{notes.length - 2} more in the report.</p> : null}
    </>
  );
}
