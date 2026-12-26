"use client";

import { useCallback, useState } from "react";
import { LifeBuoy, MessageSquare, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HiringManagerPageHeader } from "@/components/dashboard/hiring-manager-page-header";
import { ContactFormDialog } from "@/components/dashboard/contact-form-dialog";
import { CreateTicketDialog } from "@/components/dashboard/create-ticket-dialog";
import { CandidateTicketHistory } from "@/components/dashboard/candidate-ticket-history";

/** Support tickets, for the portals whose people only need the list and two buttons. */
export function PortalSupportPage({
  description,
  subject,
}: {
  description: string;
  /** What a message to CTRL Support starts out being about. */
  subject: string;
}) {
  const [ticketRefreshKey, setTicketRefreshKey] = useState(0);

  const handleTicketCreated = useCallback(() => {
    setTicketRefreshKey((key) => key + 1);
  }, []);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
      <HiringManagerPageHeader
        eyebrow="Help"
        title="Support"
        description={description}
        icon={LifeBuoy}
      />

      <CandidateTicketHistory
        refreshKey={ticketRefreshKey}
        showContactBadge={false}
        labels={{
          sectionEyebrow: "Your tickets",
          sectionTitle: "Your tickets",
          sectionDescriptionOpen: (count) =>
            `${count} open ticket${count !== 1 ? "s" : ""}. Choose one to read it.`,
          sectionDescriptionEmpty:
            "Your support tickets and messages to CTRL.",
          emptyTitle: "No support tickets yet",
          emptyDescription:
            "Raise a ticket or message CTRL Support. Replies show here.",
          historyLabel: "Tickets",
        }}
        headerActions={
          <>
            <CreateTicketDialog onSuccess={handleTicketCreated}>
              <Button className="h-9 gap-2 rounded-xl text-xs font-semibold">
                <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                Create ticket
              </Button>
            </CreateTicketDialog>
            <ContactFormDialog
              recipient="CTRL Support"
              defaultSubject={subject}
              triggerVariant="outline"
              onSuccess={handleTicketCreated}
            >
              <Button
                variant="outline"
                className="h-9 gap-2 rounded-xl text-xs font-semibold"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                Contact support
              </Button>
            </ContactFormDialog>
          </>
        }
      />
    </div>
  );
}
