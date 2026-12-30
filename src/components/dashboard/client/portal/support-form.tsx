"use client";

import { useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { CheckedInput, CheckedTextarea, Choices, goToProblem } from "@/components/dashboard/client/portal/checked-field";
import { useLeaveCheck } from "@/components/dashboard/client/portal/leave-check";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import { SupportTicketService } from "@/services/support-ticket.service";

const ABOUT = [
  { id: "bug", label: "Something isn't working" },
  { id: "access_issue", label: "I can't get in" },
  { id: "assessment_issue", label: "Problem with an assessment" },
  { id: "reasonable_adjustment", label: "Reasonable adjustment" },
  { id: "feature_request", label: "Suggest an improvement" },
  { id: "general", label: "Something else" },
] as const;
type About = (typeof ABOUT)[number]["id"];

type Words = {
  title: string;
  about: string;
  sent: string;
  /** Where the answer will be. */
  reply: string;
  send: string;
  box: string;
  hint: string;
  /** What to say when the box is empty. */
  empty: string;
  least: number;
  /** What it can be about. Without any, it's always `category`. */
  choices?: readonly { id: About; label: string }[];
  category?: "contact" | "reasonable_adjustment";
  /** Sent as the subject, so they aren't asked for one. */
  subject?: string;
  subjectHint?: string;
};
const TICKET: Words = {
  title: "Create a support ticket", about: "Tell us what's happened and we'll look into it.", sent: "Ticket sent", reply: "We'll reply in your tickets.", send: "Send ticket",
  box: "What happened", hint: "What you were doing, and what you saw", empty: "Tell us what happened.", least: 20, choices: ABOUT, subjectHint: "What's the problem?",
};
const FORMS = {
  ticket: TICKET,
  message: {
    title: "Message CTRL Support", about: "Ask about your contract, seats, billing or account.", sent: "Message sent", reply: "We'll reply in your tickets.", send: "Send message",
    box: "Message", hint: "What you want to ask", empty: "Write a message.", least: 10, category: "contact", subjectHint: "What's it about?",
  },
  // The two a candidate sends. They don't need to know what a ticket is.
  problem: {
    ...TICKET, title: "Tell us what's wrong", about: "This goes to CTRL, not your hiring team.", sent: "Sent to CTRL", reply: "We'll reply on the Support page, and email you when we do.", send: "Send",
    // They ask for an adjustment on its own form, and don't suggest improvements.
    choices: ABOUT.filter(({ id }) => id !== "reasonable_adjustment" && id !== "feature_request"),
  },
  adjustment: {
    title: "Ask for an adjustment", about: "This goes to CTRL, who arrange it with your hiring team. You don't need to share medical details.", sent: "Sent to CTRL", reply: "We'll reply on the Support page, and email you when we do.", send: "Send",
    box: "What you need", hint: "Such as extra time, screen reader support or another format", empty: "Tell us what you need.", least: 10, category: "reasonable_adjustment", subject: "Reasonable adjustment request",
  },
} as const satisfies Record<string, Words>;
export type SupportKind = keyof typeof FORMS;

/** Something to send CTRL. Each kind becomes a ticket they can follow. The server decides how urgent it is. */
export function SupportForm({ kind, about: intro, start, onClose, onSent }: {
  kind: SupportKind;
  /** What to use it for, if this portal needs its own words. */
  about?: string;
  /** What's filled in already. */
  start?: { about: About; subject: string; text: string };
  onClose: () => void;
  onSent?: () => void;
}) {
  const words: Words = FORMS[kind];
  const [about, setAbout] = useState<About | null>(start?.about ?? null);
  const [subject, setSubject] = useState(words.subject ?? start?.subject ?? "");
  const [text, setText] = useState(start?.text ?? "");
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  /** Its reference, once it's sent. */
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useHoldPortalRefresh(true);

  const started = sent === null && (about !== (start?.about ?? null) || subject !== (words.subject ?? start?.subject ?? "") || text !== (start?.text ?? ""));
  const { check, dialog } = useLeaveCheck(started ? { title: "Leave without sending?", about: "CTRL hasn't been sent anything, and what you've written will be lost." } : null);
  const close = () => { if (!sending) check(onClose); };

  const length = text.trim().length;
  const problems = {
    about: words.choices && !about ? "Choose what it's about." : null,
    subject: subject.trim() ? null : "Add a subject.",
    text: !length ? words.empty
      : length < words.least ? `Add a bit more. It needs at least ${words.least} characters.` : null,
  };

  const send = async () => {
    if (sending) return;
    if (problems.about || problems.subject || problems.text) {
      setTried(true);
      goToProblem(form.current);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const ticket = await SupportTicketService.createTicket({
        subject: subject.trim(),
        description: text.trim(),
        category: words.category ?? about!,
        metadata: kind === "message" ? { recipient: "CTRL Support" } : { pageUrl: window.location.pathname, userAgent: navigator.userAgent },
      });
      setSent(ticket?.ticketNumber ?? "");
      onSent?.();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't send it. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && close()}>
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] max-w-[36rem] gap-5 overflow-y-auto rounded-xl bg-card max-sm:w-[calc(100%-1.5rem)] sm:rounded-xl">
          {sent !== null ? (
            <>
              <div className="flex items-start gap-3 pr-10">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-success" aria-hidden="true" />
                <div>
                  <DialogTitle className="text-[1.25rem] leading-tight">{words.sent}</DialogTitle>
                  <DialogDescription className="mt-1 text-[0.9375rem]">
                    {sent ? <>Your reference is <span className="font-semibold text-foreground">{sent}</span>. </> : null}{words.reply}
                  </DialogDescription>
                </div>
              </div>
              <div className="flex justify-end"><Button type="button" className="h-10" onClick={onClose}>Done</Button></div>
            </>
          ) : (
            <form ref={form} noValidate className="grid gap-5" onSubmit={(event) => { event.preventDefault(); void send(); }}>
              <div className="pr-10">
                <DialogTitle className="text-[1.25rem] leading-tight">{words.title}</DialogTitle>
                <DialogDescription className="mt-1 text-[0.9375rem]">{intro ?? words.about}</DialogDescription>
              </div>
              {words.choices ? <Choices label="What it's about" choices={words.choices} value={about} onChange={setAbout} problem={tried ? problems.about : null} disabled={sending} /> : null}
              {words.subject ? null : <CheckedInput label="Subject" value={subject} onChange={setSubject} problem={problems.subject} tried={tried} placeholder={words.subjectHint} maxLength={200} disabled={sending} />}
              <CheckedTextarea label={words.box} value={text} onChange={setText} problem={problems.text} tried={tried} placeholder={words.hint} maxLength={5000} rows={6} disabled={sending} className="resize-y" />
              {error ? <p role="alert" className="text-[0.9375rem] text-destructive">{error}</p> : null}
              <div className="flex justify-end gap-2.5">
                <Button type="button" variant="outline" className="h-10" disabled={sending} onClick={close}>Cancel</Button>
                <Button type="submit" className="h-10" disabled={sending}>{sending ? "Sending…" : words.send}</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      {dialog}
    </>
  );
}
