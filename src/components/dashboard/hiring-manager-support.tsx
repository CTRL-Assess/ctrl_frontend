"use client";

import { useState } from "react";
import { PageHeader, PageHeaderActions, headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { QuickAnswers } from "@/components/dashboard/brief/quick-answers";
import { MyTickets, useMyTickets } from "@/components/dashboard/client/portal/my-tickets";
import { type SupportKind, SupportForm } from "@/components/dashboard/client/portal/support-form";
import { TeamMessages } from "@/components/dashboard/messages/team-messages";
import { useCandidatesWaiting } from "@/hooks/use-candidate-messages";

const ANSWERS = [
  ["A candidate can't get into a session", "Check they have the right access code. It's on the session's page, with a join link you can copy. Codes stop working when a session is full or has ended."],
  ["Someone joined but can't start", "If it's in person, you need to let them in. Open the session and choose Unlock assessments. You can do this from the start time."],
  ["A candidate's assessment stopped", "Open their report and choose Give another go. You'll need to say why, and they can start again when they're ready."],
  ["Can I change the weights?", "Yes, until the first candidate starts. After that they lock, so everyone is scored the same way."],
  ["Can I change a decision?", "Yes. Open the candidate's report and choose Change decision. If you passed them on, you can do this until recruitment starts checks."],
  ["Does rejecting someone email them?", "No. You choose when to tell them, from the Candidates page."],
] as const;

export function HiringManagerSupport() {
  const mine = useMyTickets();
  const [form, setForm] = useState<SupportKind | null>(null);
  const { forYou, open } = mine;
  const writing = useCandidatesWaiting();
  const waiting = [
    writing ? `${writing} ${writing === 1 ? "candidate" : "candidates"}` : null,
    forYou ? `${forYou} ${forYou === 1 ? "ticket" : "tickets"}` : null,
  ].filter(Boolean).join(" and ");

  return (
    <>
      <PageHeader
        title="Support"
        lead={
          waiting ? `${waiting} ${writing + forYou === 1 ? "is" : "are"} waiting for your reply.`
            : open ? `${open} open ${open === 1 ? "ticket" : "tickets"}.`
              : undefined
        }
      >
        <PageHeaderActions>
          <button type="button" className={headerMainClass} onClick={() => setForm("ticket")}>Create ticket</button>
          <button type="button" className={headerQuietClass} onClick={() => setForm("message")}>Message CTRL Support</button>
        </PageHeaderActions>
      </PageHeader>

      <div className="space-y-5">
        <TeamMessages />
        <MyTickets from={mine} />
        <QuickAnswers title="Quick answers" answers={ANSWERS} />
      </div>

      {form ? <SupportForm key={form} kind={form} about={form === "message" ? "Ask about your campaigns, candidates or account." : undefined} onClose={() => setForm(null)} onSent={mine.reload} /> : null}
    </>
  );
}
