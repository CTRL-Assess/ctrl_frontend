"use client";

import { useState } from "react";
import { headerMainClass, headerQuietClass, PageHeader, PageHeaderActions } from "@/components/dashboard/brief/page-header";
import { MyTickets, useMyTickets } from "@/components/dashboard/client/portal/my-tickets";
import { type SupportKind, SupportForm } from "@/components/dashboard/client/portal/support-form";

/** Support tickets, for the portals whose people only need the list and two buttons. */
export function PortalSupportPage({ description, about }: {
  description: string;
  /** What a message to CTRL Support is for. */
  about: string;
}) {
  const mine = useMyTickets();
  const [form, setForm] = useState<SupportKind | null>(null);

  return (
    <>
      <PageHeader title="Support" lead={description}>
        <PageHeaderActions>
          <button type="button" className={headerMainClass} onClick={() => setForm("ticket")}>Create ticket</button>
          <button type="button" className={headerQuietClass} onClick={() => setForm("message")}>Message CTRL Support</button>
        </PageHeaderActions>
      </PageHeader>
      <MyTickets from={mine} />
      {form ? <SupportForm key={form} kind={form} about={form === "message" ? about : undefined} onClose={() => setForm(null)} onSent={mine.reload} /> : null}
    </>
  );
}
