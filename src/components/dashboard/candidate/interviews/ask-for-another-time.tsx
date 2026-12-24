"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CandidateInterview } from "@/types/interview.types";
import { useInterviewStep } from "./use-interview-step";

/** "I can't make this time", with a short note for the hiring manager. */
export function AskForAnotherTime({ interview, onSent }: { interview: CandidateInterview; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const { busy, error, send } = useInterviewStep(interview.id);
  const id = useId();
  const booked = interview.status === "booked";
  const label = booked ? "I can't make this time" : "None of these times suit me";

  if (!open) {
    return (
      <Button variant="outline" className="min-h-11" onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }
  return (
    <form
      className="space-y-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        void send("change-request", { method: "POST", body: { note: note.trim() } }).then((sent) => sent && onSent());
      }}
    >
      <div>
        <Label htmlFor={`${id}-note`}>When are you free?</Label>
        <Textarea
          id={`${id}-note`}
          autoFocus
          value={note}
          maxLength={1_000}
          disabled={busy}
          aria-describedby={`${id}-help`}
          onChange={(event) => setNote(event.target.value)}
          className="mt-1.5 min-h-[88px] bg-card text-base leading-6"
        />
        <p id={`${id}-help`} className="mt-1.5 text-muted-foreground">
          The hiring manager reads this.{booked ? " Your interview stays booked until they let you choose another time." : ""}
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" disabled={busy || !note.trim()}>
          {busy ? "Sending…" : "Send"}
        </Button>
        <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
