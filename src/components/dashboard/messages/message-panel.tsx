"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { SidePanel } from "@/components/dashboard/client/portal/side-panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import { newMessageKey, type CandidateMessage } from "@/lib/candidate-messages";

const WHEN = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const when = (at: string) => (Number.isNaN(Date.parse(at)) ? "" : WHEN.format(new Date(at)));

/** What's been said, and a box to answer. The candidate and their hiring team each see it from their side. */
export function MessagePanel({ title, about, status, messages, problem, nothing, mine, write, note, send, sent, other, returnTo, onTryAgain, onClose }: {
  title: string;
  about: string;
  status?: ReactNode;
  /** Oldest first. Null while they load. */
  messages: readonly CandidateMessage[] | null;
  /** Why they couldn't be loaded. */
  problem: string | null;
  /** What to say before anyone has written. */
  nothing: ReactNode;
  /** Whether the person looking wrote this one. */
  mine: (message: CandidateMessage) => boolean;
  /** What the box is called, such as "Your reply". */
  write: string;
  /** Who will see it. */
  note: string;
  /** What the button says. */
  send: string;
  /** Sends what they wrote. Sending again after a problem uses the same key, so it's never saved twice. */
  sent: (text: string, idempotencyKey: string) => Promise<void>;
  /** Something else they can do instead of writing. */
  other?: { label: string; run: () => Promise<void> } | null;
  returnTo: string;
  onTryAgain: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const draft = useRef({ text: "", key: "" });
  const end = useRef<HTMLLIElement>(null);
  const written = Boolean(text.trim());
  useHoldPortalRefresh(written || busy);

  const newest = messages?.at(-1)?.id;
  useEffect(() => {
    if (newest) end.current?.scrollIntoView({ block: "nearest" });
  }, [newest]);

  const run = async (work: () => Promise<void>, done: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaid("");
    try {
      await work();
      setSaid(done);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const submit = () => run(async () => {
    const message = text.trim();
    if (draft.current.text !== message) draft.current = { text: message, key: newMessageKey() };
    await sent(message, draft.current.key);
    draft.current = { text: "", key: "" };
    setText("");
  }, "Sent.");

  return (
    <SidePanel
      title={title}
      about={about}
      status={status}
      returnTo={returnTo}
      busy={busy}
      unsaved={written ? { title: "Leave without sending?", about: "What you've written will be lost." } : null}
      onClose={onClose}
      foot={messages ? (
        <form onSubmit={(event) => { event.preventDefault(); if (written) void submit(); }}>
          <div className="ctrl-field">
            <Label htmlFor="message-text">{write}</Label>
            <Textarea id="message-text" rows={4} maxLength={5000} disabled={busy} value={text} aria-describedby="message-note" onChange={(event) => { setText(event.target.value); setSaid(""); }} />
          </div>
          <p id="message-note" className="mt-2 text-[0.875rem] text-muted-foreground">{note}</p>
          {error ? <p role="alert" className="mt-2 text-[0.9375rem] text-destructive">{error}</p> : null}
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <Button type="submit" className="h-10" disabled={busy || !written}>{busy ? "Saving…" : send}</Button>
            {other ? <Button type="button" variant="outline" className="h-10" disabled={busy || written} onClick={() => void run(other.run, "Done.")}>{other.label}</Button> : null}
            <p role="status" className="text-[0.9375rem] font-medium text-success">{said}</p>
          </div>
        </form>
      ) : undefined}
    >
      {messages?.length ? (
        <ol aria-label="Messages" className="-mt-3.5">
          {messages.map((message, index) => (
            <li key={message.id} ref={index === messages.length - 1 ? end : undefined} className="border-b border-border py-3.5 text-[0.9375rem] last:border-0">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-semibold">{mine(message) ? "You" : message.by}</span>
                <time className="text-[0.875rem] tabular-nums text-muted-foreground" dateTime={message.at}>{when(message.at)}</time>
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words">{message.text}</p>
            </li>
          ))}
        </ol>
      ) : messages ? <div className="text-[0.9375rem] text-muted-foreground">{nothing}</div>
        : problem ? (
          <div role="alert" className="text-[0.9375rem]"><p className="text-destructive">{problem}</p><Button type="button" variant="outline" className="mt-3 h-10" onClick={onTryAgain}>Try again</Button></div>
        ) : <p role="status" className="text-[0.9375rem] text-muted-foreground">Loading messages…</p>}
    </SidePanel>
  );
}
