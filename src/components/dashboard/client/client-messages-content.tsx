"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { BriefCard, BriefCardTitle, BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { PageHeader } from "@/components/dashboard/brief/page-header";
import { type SupportKind, SupportForm } from "@/components/dashboard/client/portal/support-form";
import { TicketPanel, TicketPill, ticketStatus } from "@/components/dashboard/client/portal/ticket-panel";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { type SupportTicket, SupportTicketService } from "@/services/support-ticket.service";

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const updated = ({ createdAt, updatedAt }: SupportTicket) => {
  const at = new Date(updatedAt || createdAt);
  return Number.isNaN(at.getTime()) ? "" : `, updated ${DAY.format(at)}`;
};
const rowId = (ticket: SupportTicket) => `ticket-${ticket.documentId || ticket.id}`;

/** Two ways to get help, then everything they've sent. */
export function ClientMessagesContent() {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(() => SupportTicketService.getCachedMyTickets());
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState<SupportKind | null>(null);
  const [selected, setSelected] = useState<SupportTicket | null>(null);

  const load = useCallback(async (force: boolean, quiet = false) => {
    try {
      setTickets(await SupportTicketService.getMyTickets({ force }));
      setError(null);
      return true;
    } catch {
      // What it throws can be a bare status code.
      if (!quiet) setError("We couldn't load your tickets.");
      return false;
    }
  }, []);
  usePortalReload((quiet) => load(true, quiet));
  useEffect(() => void load(false), [load]);

  const forYou = tickets?.filter((ticket) => ticketStatus(ticket) === "awaiting_user").length ?? 0;
  return (
    <>
      <PageHeader title="Support" lead={forYou ? `${forYou} ${forYou === 1 ? "ticket is" : "tickets are"} waiting for your answer.` : "Get help from CTRL, and follow up anything you've sent."} />
      <div className="space-y-8">
        <div className="grid gap-4 md:grid-cols-2">
          <Way title="Something's wrong" about="You can't sign in, a page isn't working or something looks wrong. You'll get a number to follow it up." button="Create a ticket" onClick={() => setWriting("ticket")} />
          <Way title="Ask a question" about="About your contract, seats, billing or account. It isn't live chat, but we'll reply in your tickets." button="Send message" onClick={() => setWriting("message")} />
        </div>

        <section aria-labelledby="tickets">
          <h2 id="tickets" className="text-[1.0625rem] font-semibold">Your tickets</h2>
          {error ? <PortalAlert className="mt-3"><p>{error}</p><Button variant="outline" className="mt-3 h-10" onClick={() => void load(true)}>Try again</Button></PortalAlert> : null}
          {tickets?.length ? (
            <ul className="mt-2 border-t border-border">
              {tickets.map((ticket) => (
                <li key={rowId(ticket)} className="border-b border-border">
                  <button
                    id={rowId(ticket)}
                    type="button"
                    onClick={() => setSelected(ticket)}
                    className="-mx-3 flex w-[calc(100%+1.5rem)] items-center justify-between gap-4 rounded-md px-3 py-3.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="min-w-0">
                      <span className="block break-words font-semibold">{ticket.subject}</span>
                      <span className="block text-[0.9375rem] text-muted-foreground">{ticket.ticketNumber || "No reference yet"}{updated(ticket)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2.5"><TicketPill ticket={ticket} /><ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" /></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : tickets ? <div className="mt-2"><BriefEmpty title="No tickets yet">Anything you send CTRL shows here, with the replies.</BriefEmpty></div>
            : error ? null : <div className="mt-2"><BriefLoading label="Loading your tickets…" /></div>}
        </section>
      </div>

      {writing ? <SupportForm key={writing} kind={writing} onClose={() => setWriting(null)} onSent={() => void load(true)} /> : null}
      {selected ? <TicketPanel key={rowId(selected)} ticket={selected} returnTo={rowId(selected)} onClose={() => setSelected(null)} onChanged={() => void load(true)} /> : null}
    </>
  );
}

function Way({ title, about, button, onClick }: { title: string; about: string; button: string; onClick: () => void }) {
  return (
    <BriefCard boxed className="flex flex-col items-start">
      <BriefCardTitle>{title}</BriefCardTitle>
      <p className="mb-4 mt-1 text-[0.9375rem] text-muted-foreground">{about}</p>
      <Button type="button" variant="outline" className="mt-auto h-10" onClick={onClick}>{button}</Button>
    </BriefCard>
  );
}
