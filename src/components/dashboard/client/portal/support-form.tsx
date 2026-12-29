"use client";

import { useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { CheckedInput, CheckedTextarea, Choices, goToProblem } from "@/components/dashboard/client/portal/checked-field";
import { useLeaveCheck } from "@/components/dashboard/client/portal/leave-check";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import { SupportTicketService } from "@/services/support-ticket.service";

export type SupportKind = "ticket" | "message";
type Priority = "low" | "normal" | "high" | "urgent";

const ABOUT = [
  { id: "bug", label: "Something isn't working" },
  { id: "access_issue", label: "I can't get in" },
  { id: "assessment_issue", label: "Problem with an assessment" },
  { id: "reasonable_adjustment", label: "Reasonable adjustment" },
  { id: "feature_request", label: "Suggest an improvement" },
  { id: "general", label: "Something else" },
] as const;
const PRIORITIES: readonly { id: Priority; label: string }[] = [
  { id: "low", label: "Low" },
  { id: "normal", label: "Normal" },
  { id: "high", label: "High" },
  { id: "urgent", label: "Urgent" },
];

const FORMS = {
  ticket: { title: "Create a support ticket", about: "Tell us what's happened and we'll look into it.", sent: "Ticket sent", send: "Send ticket", box: "What happened", least: 20, priorities: PRIORITIES },
  message: { title: "Message CTRL Support", about: "Ask about your contract, seats, billing or account.", sent: "Message sent", send: "Send message", box: "Message", least: 10, priorities: PRIORITIES.filter(({ id }) => id === "normal" || id === "urgent") },
} as const;

/** A ticket, or a message, to CTRL. Both become a ticket they can follow. */
export function SupportForm({ kind, onClose, onSent }: { kind: SupportKind; onClose: () => void; onSent: () => void }) {
  const words = FORMS[kind];
  const [about, setAbout] = useState<(typeof ABOUT)[number]["id"] | null>(null);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  /** Its reference, once it's sent. */
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useHoldPortalRefresh(true);

  const started = sent === null && Boolean(about || subject.trim() || text.trim());
  const { check, dialog } = useLeaveCheck(started ? { title: "Leave without sending?", about: "CTRL hasn't been sent anything, and what you've written will be lost." } : null);
  const close = () => { if (!sending) check(onClose); };

  const length = text.trim().length;
  const problems = {
    about: kind === "ticket" && !about ? "Choose what it's about." : null,
    subject: subject.trim() ? null : "Add a subject.",
    text: !length ? (kind === "ticket" ? "Tell us what happened." : "Write a message.")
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
        category: kind === "message" ? "contact" : about!,
        priority,
        metadata: kind === "message" ? { recipient: "CTRL Support" } : { pageUrl: window.location.pathname, userAgent: navigator.userAgent },
      });
      setSent(ticket?.ticketNumber ?? "");
      onSent();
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
                    {sent ? <>Your reference is <span className="font-semibold text-foreground">{sent}</span>. </> : null}We&apos;ll reply in your tickets.
                  </DialogDescription>
                </div>
              </div>
              <div className="flex justify-end"><Button type="button" className="h-10" onClick={onClose}>Done</Button></div>
            </>
          ) : (
            <form ref={form} noValidate className="grid gap-5" onSubmit={(event) => { event.preventDefault(); void send(); }}>
              <div className="pr-10">
                <DialogTitle className="text-[1.25rem] leading-tight">{words.title}</DialogTitle>
                <DialogDescription className="mt-1 text-[0.9375rem]">{words.about}</DialogDescription>
              </div>
              {kind === "ticket" ? <Choices label="What it's about" choices={ABOUT} value={about} onChange={setAbout} problem={tried ? problems.about : null} disabled={sending} /> : null}
              <CheckedInput label="Subject" value={subject} onChange={setSubject} problem={problems.subject} tried={tried} placeholder={kind === "ticket" ? "What's the problem?" : "What's it about?"} maxLength={200} disabled={sending} />
              <CheckedTextarea label={words.box} value={text} onChange={setText} problem={problems.text} tried={tried} placeholder={kind === "ticket" ? "What you were doing, and what you saw" : "What you want to ask"} maxLength={5000} rows={6} disabled={sending} className="resize-y" />
              <Choices label="How urgent it is" choices={words.priorities} value={priority} onChange={setPriority} disabled={sending} />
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
