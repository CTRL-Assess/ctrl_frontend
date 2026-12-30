"use client";

import { useState } from "react";
import { BriefCard, BriefCardTitle } from "@/components/dashboard/brief/brief-ui";
import { PageHeader } from "@/components/dashboard/brief/page-header";
import { MyTickets, useMyTickets } from "@/components/dashboard/client/portal/my-tickets";
import { type SupportKind, SupportForm } from "@/components/dashboard/client/portal/support-form";
import { Button } from "@/components/ui/button";

/** Two ways to get help, then everything they've sent. */
export function ClientMessagesContent() {
  const mine = useMyTickets();
  const [writing, setWriting] = useState<SupportKind | null>(null);
  const { forYou } = mine;
  return (
    <>
      <PageHeader title="Support" lead={forYou ? `${forYou} ${forYou === 1 ? "ticket is" : "tickets are"} waiting for your answer.` : "Get help from CTRL, and follow up anything you've sent."} />
      <div className="space-y-8">
        <div className="grid gap-4 md:grid-cols-2">
          <Way title="Something's wrong" about="You can't sign in, a page isn't working or something looks wrong. You'll get a number to follow it up." button="Create a ticket" onClick={() => setWriting("ticket")} />
          <Way title="Ask a question" about="About your contract, seats, billing or account. It isn't live chat, but we'll reply in your tickets." button="Send message" onClick={() => setWriting("message")} />
        </div>
        <MyTickets from={mine} />
      </div>
      {writing ? <SupportForm key={writing} kind={writing} onClose={() => setWriting(null)} onSent={mine.reload} /> : null}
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
