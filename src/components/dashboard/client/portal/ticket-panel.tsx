"use client";

import { useCallback, useEffect, useState } from "react";
import { Part } from "@/components/dashboard/brief/candidate-quick-look";
import { BriefPill } from "@/components/dashboard/brief/brief-ui";
import { SidePanel } from "@/components/dashboard/client/portal/side-panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import { type SupportTicket, type SupportTicketMessage, SupportTicketService } from "@/services/support-ticket.service";

const STATUS: Record<string, string> = {
  open: "Open",
  in_progress: "In progress",
  awaiting_user: "Waiting for you",
  resolved: "Resolved",
  closed: "Closed",
};
export const ticketStatus = ({ status }: SupportTicket) => {
  const key = status?.toLowerCase().replace(/[\s-]+/g, "_") ?? "";
  return key in STATUS ? key : "open";
};
export function TicketPill({ ticket }: { ticket: SupportTicket }) {
  const status = ticketStatus(ticket);
  return <BriefPill tone={status === "awaiting_user" ? "now" : status === "resolved" ? "live" : "quiet"}>{STATUS[status]}</BriefPill>;
}

const WHEN = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const when = (at: string) => (Number.isNaN(Date.parse(at)) ? "" : WHEN.format(new Date(at)));

function author({ author: by }: SupportTicketMessage) {
  const name = [by?.firstName, by?.lastName].filter(Boolean).join(" ");
  const role = by?.role?.type || by?.role?.name?.toLowerCase() || "";
  return name || (!by || role.includes("admin") ? "CTRL Support" : by.email || "You");
}

/** One ticket: what was said, and a box to reply. */
export function TicketPanel({ ticket: opened, returnTo, onClose, onChanged }: { ticket: SupportTicket; returnTo: string; onClose: () => void; onChanged: () => void }) {
  const [ticket, setTicket] = useState(opened);
  const [messages, setMessages] = useState<SupportTicketMessage[] | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = ticket.documentId || ticket.id;
  const status = ticketStatus(ticket);
  const asking = status === "awaiting_user";
  const canWrite = asking || status === "open" || status === "in_progress";
  const written = Boolean(reply.trim());
  /** Nothing was broken if they asked for an adjustment. */
  const fixed = ticket.category === "reasonable_adjustment" ? "sorted" : "fixed";
  useHoldPortalRefresh(written);

  const load = useCallback(async () => {
    try {
      setMessages(await SupportTicketService.getTicketMessages(id));
      setError(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't load the replies.");
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  const run = async (work: () => Promise<void>, otherwise: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
      setReply("");
      onChanged();
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : otherwise);
    } finally {
      setBusy(false);
    }
  };
  const send = () => run(async () => void (await SupportTicketService.addTicketMessage(id, { body: reply.trim() })), "We couldn't send your reply.");
  const answer = (yes: boolean) => run(async () => {
    setTicket(await SupportTicketService.confirmTicketResolution(id, yes ? "confirm" : "reopen", yes ? undefined : reply.trim() || undefined));
  }, "We couldn't save your answer.");

  return (
    <SidePanel
      title={ticket.subject}
      about={[ticket.ticketNumber, ticket.createdAt && `sent ${when(ticket.createdAt)}`].filter(Boolean).join(", ")}
      status={<TicketPill ticket={ticket} />}
      returnTo={returnTo}
      busy={busy}
      unsaved={written ? { title: "Leave without sending your reply?", about: "What you've written will be lost." } : null}
      onClose={onClose}
      foot={canWrite ? (
        <form onSubmit={(event) => { event.preventDefault(); void (asking ? answer(false) : send()); }}>
          {asking ? <p className="mb-3"><span className="font-semibold">Is this {fixed}?</span> CTRL thinks it is.</p> : null}
          <div className="ctrl-field space-y-2">
            <Label htmlFor="ticket-reply">{asking ? "What's still wrong, if anything" : "Your reply"}</Label>
            <Textarea id="ticket-reply" placeholder={asking ? `Only if it isn't ${fixed}` : "Write a reply"} rows={3} maxLength={5000} disabled={busy} value={reply} onChange={(event) => setReply(event.target.value)} />
          </div>
          {error && messages ? <p role="alert" className="mt-2 text-[0.9375rem] text-destructive">{error}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2.5">
            {asking ? (
              <>
                <Button type="button" className="h-10" disabled={busy || written} onClick={() => void answer(true)}>Yes, it&apos;s {fixed}</Button>
                <Button type="submit" variant="outline" className="h-10" disabled={busy}>No, I still need help</Button>
              </>
            ) : <Button type="submit" className="h-10" disabled={busy || !written}>{busy ? "Sending…" : "Send reply"}</Button>}
          </div>
        </form>
      ) : undefined}
    >
      <div className="space-y-7">
        <Part title="What you sent"><p className="whitespace-pre-wrap break-words text-[0.9375rem]">{ticket.description}</p></Part>
        <Part title="Replies">
          {messages?.length ? (
            <ol className="-mt-1">
              {messages.map((message) => (
                <li key={message.documentId || message.id} className="border-b border-border py-3.5 text-[0.9375rem] last:border-0">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-semibold">{author(message)}</span><time className="text-[0.875rem] tabular-nums text-muted-foreground" dateTime={message.createdAt}>{when(message.createdAt)}</time></p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{message.body}</p>
                </li>
              ))}
            </ol>
          ) : messages ? <p className="text-[0.9375rem] text-muted-foreground">{canWrite ? "No replies yet. CTRL's reply will show here." : "There weren't any replies."}</p>
            : error ? (
              <div role="alert" className="text-[0.9375rem]"><p className="text-destructive">{error}</p><Button type="button" variant="outline" className="mt-3 h-10" onClick={() => void load()}>Try again</Button></div>
            ) : <p role="status" className="text-[0.9375rem] text-muted-foreground">Loading replies…</p>}
        </Part>
      </div>
    </SidePanel>
  );
}
