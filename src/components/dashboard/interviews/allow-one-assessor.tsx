"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ManagerInterview } from "@/types/interview.types";
import { useInterviewChange } from "./use-interview-change";

/** Lets an interview go ahead without a second assessor, and says why. */
export function AllowOneAssessor({ assignmentId, interview, onChange }: { assignmentId: string; interview: ManagerInterview; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const noteId = useId();
  const { busy, error, change } = useInterviewChange(assignmentId, onChange);
  if (!open) {
    return <Button type="button" variant="outline" className="min-h-11 bg-background sm:min-h-9" onClick={() => setOpen(true)}>Allow one assessor</Button>;
  }
  return (
    <form
      className="space-y-3 font-normal"
      onSubmit={(event) => {
        event.preventDefault();
        void change(`/${interview.id}/one-assessor`, { method: "POST", body: { note: note.trim() } });
      }}
    >
      {error ? <p role="alert" className="text-destructive">{error}</p> : null}
      <div className="space-y-1.5">
        <label htmlFor={noteId} className="font-medium">Why can this go ahead with one assessor?</label>
        <Textarea id={noteId} rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} className="bg-background" />
        <p>This stays on the interview&apos;s record.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11 sm:min-h-9" disabled={busy || !note.trim()}>Allow it</Button>
        <Button type="button" variant="ghost" className="min-h-11 sm:min-h-9" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}
