"use client";

import { useEffect, useState } from "react";
import { BriefCard, BriefCardTitle, BriefPill } from "@/components/dashboard/brief/brief-ui";
import { messageDay, MessageRow } from "@/components/dashboard/messages/message-row";
import { TeamMessagePanel } from "@/components/dashboard/messages/team-message-panel";
import { Button } from "@/components/ui/button";
import { loadTeamMessages, useTeamMessages } from "@/hooks/use-candidate-messages";
import type { ConversationSummary } from "@/lib/candidate-messages";

const rowId = (assignmentId: string) => `messages-${assignmentId}`;

/** Candidates who have written to the hiring team. Only the team sees these, not CTRL. */
export function TeamMessages() {
  const { list, error } = useTeamMessages();
  const [open, setOpen] = useState<ConversationSummary | null>(null);
  useEffect(() => void loadTeamMessages(), []);

  return (
    <BriefCard aria-labelledby="from-candidates">
      <BriefCardTitle id="from-candidates">From candidates</BriefCardTitle>
      {list?.length ? (
        <ul className="mt-3 divide-y divide-border">
          {list.map((conversation) => (
            <MessageRow
              key={conversation.assignmentId}
              id={rowId(conversation.assignmentId)}
              title={conversation.candidateName}
              about={`${conversation.campaignTitle}, ${conversation.lastFromCandidate ? "wrote" : "last reply"} ${messageDay(conversation.lastAt)}`}
              pill={conversation.waiting ? <BriefPill tone="now">Waiting for a reply</BriefPill> : null}
              onOpen={() => setOpen(conversation)}
            />
          ))}
        </ul>
      ) : list ? <p className="mt-2 text-muted-foreground">No candidates have written to you. When one does, their message shows here and we email you.</p>
        : error ? (
          <div role="alert" className="mt-2"><p className="text-destructive">{error}</p><Button variant="outline" className="mt-3 h-10" onClick={() => void loadTeamMessages(true)}>Try again</Button></div>
        ) : <p role="status" className="mt-2 text-muted-foreground">Loading messages…</p>}
      {open ? <TeamMessagePanel conversation={open} returnTo={rowId(open.assignmentId)} onClose={() => setOpen(null)} /> : null}
    </BriefCard>
  );
}
