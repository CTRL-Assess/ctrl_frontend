"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { CheckedInput, CheckedTextarea, Choices, goToProblem } from "@/components/dashboard/client/portal/checked-field";
import { useLeaveCheck } from "@/components/dashboard/client/portal/leave-check";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import type { ClientOutreachTemplateKey, ClientOutreachTemplatePrefill, ClientOutreachTemplates, ClientSharedCandidate } from "@/types/client-portal";

export type MessageStart = ClientOutreachTemplateKey | "blank";

const STARTS: readonly { id: MessageStart; label: string }[] = [
  { id: "inperson", label: "In-person interview" },
  { id: "phone", label: "Phone call" },
  { id: "not_proceeding", label: "Not proceeding" },
  { id: "blank", label: "Blank" },
];
const EMPTY: ClientOutreachTemplatePrefill = { subject: "", body: "" };

async function answer<T>(asking: Promise<Response>, problem: string): Promise<T | undefined> {
  const response = await asking.catch(() => {
    throw new Error(`${problem}. Check your connection and try again.`);
  });
  const body = (await response.json().catch(() => ({}))) as { data?: T; error?: string };
  if (!response.ok) throw new Error(body.error || `${problem}. Try again.`);
  return body.data;
}

/** An email to one candidate. It can start from a ready-made message, and each keeps what they've changed. */
export function MessageDialog({ candidate, start, onClose }: { candidate: ClientSharedCandidate; start: MessageStart; onClose: () => void }) {
  const path = `/api/client/shared-candidates/${encodeURIComponent(candidate.documentId)}`;
  const [chosen, setChosen] = useState<MessageStart>(start);
  /** Null until they've loaded. */
  const [ready, setReady] = useState<Partial<ClientOutreachTemplates> | null>(null);
  const [changed, setChanged] = useState<Partial<Record<MessageStart, ClientOutreachTemplatePrefill>>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const written = !sent && Object.keys(changed).length > 0;
  const { check, dialog } = useLeaveCheck(written ? { title: "Leave without sending?", about: `${candidate.candidateName} hasn't been sent anything, and what you've written will be lost.` } : null);
  const close = () => { if (!sending) check(onClose); };
  useHoldPortalRefresh(true);

  useEffect(() => {
    let gone = false;
    answer<ClientOutreachTemplates>(fetch(`${path}/message-templates`), "We couldn't load the ready-made messages").then(
      (templates) => { if (!gone) setReady(templates ?? {}); },
      (problem: Error) => {
        if (gone) return;
        setReady({});
        setError(problem.message);
      },
    );
    return () => {
      gone = true;
    };
  }, [path]);

  const original = (chosen === "blank" ? undefined : ready?.[chosen]) ?? EMPTY;
  const { subject, body } = changed[chosen] ?? original;
  const write = (next: Partial<ClientOutreachTemplatePrefill>) => setChanged((all) => ({ ...all, [chosen]: { subject, body, ...next } }));
  const loading = !ready && chosen !== "blank";

  const send = async () => {
    if (sending) return;
    if (!subject.trim() || !body.trim()) {
      setTried(true);
      goToProblem(form.current);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const result = await answer<{ sent?: string[] }>(
        fetch(`${path}/message`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject: subject.trim(), body: body.trim(), ...(chosen === "blank" ? {} : { templateKey: chosen }) }),
        }),
        "We couldn't send the message",
      );
      if (!result?.sent?.length) throw new Error("The message wasn't delivered. Check the candidate's email address.");
      setSent(true);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="max-h-[calc(100dvh-1.5rem)] max-w-[38rem] gap-5 overflow-y-auto rounded-xl bg-card max-sm:w-[calc(100%-1.5rem)] sm:rounded-xl"
      >
        {sent ? (
          <>
            <div className="flex items-start gap-3 pr-10">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-success" aria-hidden="true" />
              <div>
                <DialogTitle className="text-[1.25rem] leading-tight">Message sent</DialogTitle>
                <DialogDescription className="mt-1 text-[0.9375rem]">{candidate.candidateName}&apos;s reply will come to your email address.</DialogDescription>
              </div>
            </div>
            <div className="flex justify-end"><Button type="button" className="h-10" onClick={onClose}>Done</Button></div>
          </>
        ) : (
          <form ref={form} noValidate className="grid gap-5" onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <div className="pr-10">
              <DialogTitle className="break-words text-[1.25rem] leading-tight">Message {candidate.candidateName}</DialogTitle>
              <DialogDescription className="mt-1 break-all text-[0.9375rem]">To {candidate.candidateEmail}</DialogDescription>
            </div>
            <Choices label="Start from" choices={STARTS} value={chosen} disabled={sending} onChange={(next) => { setChosen(next); setError(null); setTried(false); }} />
            <CheckedInput key={`${chosen}-subject`} label="Subject" problem={subject.trim() || loading ? null : "Add a subject."} tried={tried} placeholder={loading ? "Loading…" : "What it's about"} maxLength={200} value={subject} onChange={(next) => write({ subject: next })} disabled={loading || sending} />
            <CheckedTextarea key={`${chosen}-body`} label="Message" problem={body.trim() || loading ? null : "Write a message."} tried={tried} placeholder={loading ? "Loading…" : "What you want to say"} maxLength={10_000} rows={9} value={body} onChange={(next) => write({ body: next })} disabled={loading || sending} className="resize-y" />
            {error ? <p role="alert" className="text-[0.9375rem] text-destructive">{error}</p> : null}
            <div className="flex justify-end gap-2.5">
              <Button type="button" variant="outline" className="h-10" disabled={sending} onClick={close}>Cancel</Button>
              <Button type="submit" className="h-10" disabled={loading || sending}>{sending ? "Sending…" : "Send email"}</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
    {dialog}
    </>
  );
}
