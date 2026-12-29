"use client";

import { Button } from "@/components/ui/button";
import { AddNote, CandidateNote } from "@/components/dashboard/candidate-note";
import { useCandidateNotes } from "@/hooks/use-candidate-notes";

/** Recruitment's notes on someone who was passed on to them, with the hiring managers'. */
export function SharedCandidateNotesPanel({ candidateId }: { candidateId: string }) {
  const { notes, error, reload, add, edit } = useCandidateNotes("client", candidateId);
  return (
    <section aria-label="Notes" className="space-y-3 rounded-md border border-border bg-background p-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Notes</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Hiring managers and recruitment can both read these. Don&apos;t write down what a background check found.
        </p>
      </div>
      <AddNote onAdd={add} />
      {error && !notes ? (
        <div role="alert" className="text-sm">
          <p className="text-destructive">{error}</p>
          <Button type="button" variant="outline" size="sm" className="mt-2 min-h-10" onClick={() => void reload()}>Try again</Button>
        </div>
      ) : !notes ? (
        <p role="status" className="text-sm text-muted-foreground">Loading notes…</p>
      ) : notes.length ? (
        <ul aria-label="Notes">
          {notes.map((note) => (
            <CandidateNote key={note.createdAt + note.authorName} note={note} onEdit={edit} onReload={() => void reload()} className="border-t border-border py-4 last:pb-0" />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No notes yet.</p>
      )}
    </section>
  );
}
