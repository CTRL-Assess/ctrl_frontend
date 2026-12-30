"use client";

import { useState } from "react";
import { LifeBuoy, MessageSquare, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MyTickets, useMyTickets } from "@/components/dashboard/client/portal/my-tickets";
import { type SupportKind, SupportForm } from "@/components/dashboard/client/portal/support-form";
import { HiringManagerPageHeader } from "@/components/dashboard/hiring-manager-page-header";
import { PortalPanel } from "@/components/dashboard/portal/portal-ui";

/** Support tickets, for the portals whose people only need the list and two buttons. */
export function PortalSupportPage({ description, about }: {
  description: string;
  /** What a message to CTRL Support is for. */
  about: string;
}) {
  const mine = useMyTickets();
  const [form, setForm] = useState<SupportKind | null>(null);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
      <HiringManagerPageHeader eyebrow="Help" title="Support" description={description} icon={LifeBuoy} />
      <div className="flex flex-wrap gap-2.5">
        <Button type="button" className="h-10 gap-2" onClick={() => setForm("ticket")}><Ticket className="h-4 w-4" aria-hidden="true" />Create ticket</Button>
        <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => setForm("message")}><MessageSquare className="h-4 w-4" aria-hidden="true" />Message CTRL Support</Button>
      </div>
      <PortalPanel><MyTickets from={mine} /></PortalPanel>
      {form ? <SupportForm key={form} kind={form} about={form === "message" ? about : undefined} onClose={() => setForm(null)} onSent={mine.reload} /> : null}
    </div>
  );
}
