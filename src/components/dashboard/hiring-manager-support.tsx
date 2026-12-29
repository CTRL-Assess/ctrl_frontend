"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BriefPanel, BriefPanelActions, briefPanelMainClass, briefPanelQuietClass } from "@/components/dashboard/brief/brief-panel";
import { BriefCard, BriefCardTitle, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { ContactFormDialog } from "@/components/dashboard/contact-form-dialog";
import { CreateTicketDialog } from "@/components/dashboard/create-ticket-dialog";
import { TicketDetailDialog } from "@/components/dashboard/candidate/ticket-detail-dialog";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { SupportTicketService, type SupportTicket } from "@/services/support-ticket.service";

const STATUS: Record<string, string> = {
  open: "Open",
  in_progress: "In progress",
  awaiting_user: "Waiting for you",
  resolved: "Resolved",
  closed: "Closed",
};
const statusOf = ({ status }: SupportTicket) => status?.toLowerCase().replace(/[\s-]+/g, "_") || "open";
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const updated = ({ updatedAt, createdAt }: SupportTicket) => {
  const at = new Date(updatedAt || createdAt);
  return Number.isNaN(at.getTime()) ? "" : `, updated ${day.format(at)}`;
};

const ANSWERS = [
  ["A candidate can't get into a session", "Check they're using the access code for that session. You'll find it on the session's page, with a join link you can copy. If the session is full or has ended, the code won't work."],
  ["Someone joined but can't start", "In an in-person session, you unlock each person once you've checked they're in the room. Open the session and choose Unlock assessments. You can do this from the start time."],
  ["Can I change the weights?", "Yes, until the first candidate starts. After that they lock, so everyone is scored the same way."],
  ["Can I change a decision?", "Yes. Open the candidate's report and choose Change decision. If you passed them on, you can do this until recruitment starts checks."],
  ["Does rejecting someone email them?", "No. You choose when to tell them, from the Candidates page."],
] as const;

export function HiringManagerSupport() {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(() => SupportTicketService.getCachedMyTickets() ?? null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<SupportTicket | null>(null);

  const load = useCallback(async (force: boolean) => {
    setError(null);
    try {
      setTickets(await SupportTicketService.getMyTickets({ force }));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't load your tickets. Try again.");
    }
  }, []);
  useEffect(() => {
    void load(false);
  }, [load]);
  const reload = () => void load(true);

  const forYou = tickets?.filter((ticket) => statusOf(ticket) === "awaiting_user").length ?? 0;
  const open = tickets?.filter((ticket) => ["open", "in_progress"].includes(statusOf(ticket))).length ?? 0;

  return (
    <>
      <BriefPanel
        title="Support"
        lead={
          forYou ? `${forYou} ${forYou === 1 ? "ticket is" : "tickets are"} waiting for your reply.`
            : open ? `${open} open ${open === 1 ? "ticket" : "tickets"}.`
              : "Get help with sessions, campaigns, assessments or access."
        }
      >
        <BriefPanelActions>
          <CreateTicketDialog onSuccess={reload}>
            <button type="button" className={briefPanelMainClass}>Create ticket</button>
          </CreateTicketDialog>
          <ContactFormDialog recipient="CTRL Support" defaultSubject="Hiring manager support request" triggerVariant="outline" onSuccess={reload}>
            <button type="button" className={briefPanelQuietClass}>Message CTRL Support</button>
          </ContactFormDialog>
        </BriefPanelActions>
      </BriefPanel>

      <div className="space-y-5">
        {error ? <PortalAlert><p>{error}</p><Button variant="outline" className="mt-3 min-h-12 px-6" onClick={reload}>Try again</Button></PortalAlert> : null}
        {tickets ? (
          <BriefCard aria-labelledby="tickets">
            <BriefCardTitle id="tickets">Your tickets</BriefCardTitle>
            {tickets.length ? (
              <ul className="mt-3 divide-y divide-border">
                {tickets.map((ticket) => (
                  <li key={ticket.id || ticket.ticketNumber}>
                    <button
                      type="button"
                      onClick={() => setSelected(ticket)}
                      className="flex w-full items-center justify-between gap-4 rounded-md py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="min-w-0">
                        <span className="block break-words font-semibold">{ticket.subject}</span>
                        <span className="block text-muted-foreground">{ticket.ticketNumber || "No reference yet"}{updated(ticket)}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="rounded-md bg-muted px-2.5 py-1 text-[0.9375rem] font-medium">{STATUS[statusOf(ticket)] ?? "Open"}</span>
                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-muted-foreground">You don&apos;t have any tickets. Replies show here when you do.</p>}
          </BriefCard>
        ) : error ? null : <BriefLoading label="Loading your tickets…" />}

        <BriefCard aria-labelledby="answers">
          <BriefCardTitle id="answers">Quick answers</BriefCardTitle>
          <div className="mt-3 divide-y divide-border">
            {ANSWERS.map(([question, answer]) => (
              <details key={question} className="group py-1">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-md font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  {question}
                  <ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                </summary>
                <p className="max-w-[46rem] pb-4 text-muted-foreground">{answer}</p>
              </details>
            ))}
          </div>
        </BriefCard>
      </div>

      <TicketDetailDialog ticket={selected} open={selected !== null} onOpenChange={(isOpen) => !isOpen && setSelected(null)} onTicketUpdated={reload} />
    </>
  );
}
