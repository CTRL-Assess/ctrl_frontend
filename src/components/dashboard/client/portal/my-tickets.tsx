"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { BriefCard, BriefCardTitle, BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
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

/** Everything they've sent CTRL. Call `reload` after sending something. */
export function useMyTickets() {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(() => SupportTicketService.getCachedMyTickets());
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (force: boolean, quiet = false) => {
    try {
      setTickets(await SupportTicketService.getMyTickets({ force }));
      setFailed(false);
      return true;
    } catch {
      if (!quiet) setFailed(true);
      return false;
    }
  }, []);
  usePortalReload((quiet) => load(true, quiet));
  useEffect(() => void load(false), [load]);

  const count = (...statuses: string[]) => tickets?.filter((ticket) => statuses.includes(ticketStatus(ticket))).length ?? 0;
  return {
    tickets,
    failed,
    reload: useCallback(() => void load(true), [load]),
    /** Waiting for their answer. */
    forYou: count("awaiting_user"),
    open: count("open", "in_progress"),
  };
}

/** The list, and the one they've opened. */
export function MyTickets({ from: { tickets, failed, reload }, title = "Your tickets", problem = "We couldn't load your tickets.", loading = "Loading your tickets…", nothing = "No tickets yet" }: {
  from: ReturnType<typeof useMyTickets>;
  title?: string;
  problem?: string;
  loading?: string;
  nothing?: string;
}) {
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  return (
    <BriefCard aria-labelledby="tickets">
      <BriefCardTitle id="tickets">{title}</BriefCardTitle>
      {failed ? <PortalAlert className="mt-3"><p>{problem}</p><Button variant="outline" className="mt-3 h-10" onClick={reload}>Try again</Button></PortalAlert> : null}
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
      ) : tickets ? <div className="mt-2"><BriefEmpty title={nothing}>Anything you send CTRL shows here, with the replies.</BriefEmpty></div>
        : failed ? null : <div className="mt-2"><BriefLoading label={loading} /></div>}
      {selected ? <TicketPanel key={rowId(selected)} ticket={selected} returnTo={rowId(selected)} onClose={() => setSelected(null)} onChanged={reload} /> : null}
    </BriefCard>
  );
}
