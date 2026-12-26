"use client";

import { useCallback, useState } from "react";
import { LifeBuoy, Mail, MessageSquare, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClientPageHeader } from "@/components/dashboard/client/client-portal-ui";
import { ContactFormDialog } from "@/components/dashboard/contact-form-dialog";
import { CreateTicketDialog } from "@/components/dashboard/create-ticket-dialog";
import { CandidateTicketHistory } from "@/components/dashboard/candidate-ticket-history";
import {
  PortalEyebrow,
  PortalPanel,
  PortalSectionHeader,
  portalBadgeClass,
} from "@/components/dashboard/portal/portal-ui";
import { portalIconWrapLgClass } from "@/components/dashboard/portal/portal-design-tokens";

export function ClientMessagesContent() {
  const [ticketRefreshKey, setTicketRefreshKey] = useState(0);

  const handleTicketCreated = useCallback(() => {
    setTicketRefreshKey((key) => key + 1);
  }, []);

  return (
    <div className="relative mx-auto max-w-7xl space-y-8 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
      <ClientPageHeader
        title="Support"
        description="Raise a ticket or message CTRL Support. You can follow up anything you've sent."
      />

      <section className="space-y-4">
        <PortalSectionHeader
          eyebrow="Get help"
          title="How to get help"
          description="For problems or questions about your account, raise a ticket here. To add seats, delivery methods or assessments, go to Billing."
        />

        <div className="grid gap-4 md:grid-cols-2">
          <PortalPanel className="flex flex-col">
            <div className="flex flex-1 flex-col gap-4 p-6">
              <div className={portalIconWrapLgClass}>
                <Ticket className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <PortalEyebrow>Support request</PortalEyebrow>
                <h2 className="font-display text-lg font-semibold">Raise a support ticket</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Tell us if you can&apos;t sign in, a page isn&apos;t working or something looks
                  wrong. We&apos;ll look into it.
                </p>
              </div>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li>· You get a ticket number, so you can follow it up</li>
                <li>· We can see which page you were on</li>
              </ul>
              <div className="mt-auto pt-2">
                <CreateTicketDialog onSuccess={handleTicketCreated}>
                  <Button className="h-10 w-full gap-2 rounded-xl font-semibold">
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                    Create a ticket
                  </Button>
                </CreateTicketDialog>
              </div>
            </div>
          </PortalPanel>

          <PortalPanel className="flex flex-col">
            <div className="flex flex-1 flex-col gap-4 p-6">
              <div className={portalIconWrapLgClass}>
                <Mail className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <PortalEyebrow>Account support</PortalEyebrow>
                <h2 className="font-display text-lg font-semibold">Message CTRL Support</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Ask about your contract, seats, billing or account.
                </p>
              </div>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li>· This isn&apos;t live chat, but we&apos;ll reply to your message</li>
                <li>· You&apos;ll find it in your tickets below</li>
              </ul>
              <div className="mt-auto pt-2">
                <ContactFormDialog
                  recipient="CTRL Support"
                  defaultSubject="Question for CTRL"
                  triggerVariant="outline"
                  onSuccess={handleTicketCreated}
                >
                  <Button
                    variant="outline"
                    className="h-10 w-full gap-2 rounded-xl font-semibold"
                  >
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    Send message
                  </Button>
                </ContactFormDialog>
              </div>
            </div>
          </PortalPanel>
        </div>
      </section>

      <CandidateTicketHistory refreshKey={ticketRefreshKey} />
    </div>
  );
}
