"use client";

import { useEffect, useState } from "react";
import { BriefCard, BriefCardTitle } from "@/components/dashboard/brief/brief-ui";
import { MessagePanel } from "@/components/dashboard/messages/message-panel";
import { messageDay, MessageRow } from "@/components/dashboard/messages/message-row";
import { Button } from "@/components/ui/button";
import { loadMyMessages, useMyMessages } from "@/hooks/use-candidate-messages";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { applicationName } from "@/lib/candidate/application-name";
import { candidateMessages } from "@/lib/candidate-messages";

/** A candidate writing to their hiring team about one session, under what's been said already. */
export function MyMessagePanel({ assignmentId, about, returnTo, onClose }: { assignmentId: string; about: string; returnTo: string; onClose: () => void }) {
  const { list, error } = useMyMessages();
  useEffect(() => void loadMyMessages(), []);
  usePortalReload(() => loadMyMessages(true));
  const messages = list ? list.find((conversation) => conversation.assignmentId === assignmentId)?.messages ?? [] : null;

  return (
    <MessagePanel
      title="Message the hiring team"
      about={about}
      messages={messages}
      problem={error}
      nothing={<p>Ask about dates, interviews, the role or what happens next. If something isn&apos;t working, tell CTRL on the Support page.</p>}
      mine={({ fromCandidate }) => fromCandidate}
      write="Your message"
      note="Your hiring team will reply here, and we'll email you when they do."
      send="Send message"
      sent={async (text, idempotencyKey) => {
        await candidateMessages.send({ assignmentId, text, idempotencyKey });
        await loadMyMessages(true);
      }}
      returnTo={returnTo}
      onTryAgain={() => void loadMyMessages(true)}
      onClose={onClose}
    />
  );
}

/** Everything a candidate and their hiring teams have said. Nothing shows until they've written. */
export function MyMessages() {
  const { list, error } = useMyMessages();
  const [open, setOpen] = useState<{ assignmentId: string; about: string } | null>(null);
  useEffect(() => void loadMyMessages(), []);
  usePortalReload(() => loadMyMessages(true));
  if (!list?.length && !error) return null;

  return (
    <BriefCard aria-labelledby="my-messages">
      <BriefCardTitle id="my-messages">Your messages to the hiring team</BriefCardTitle>
      {list?.length ? (
        <ul className="mt-3 divide-y divide-border">
          {list.map(({ assignmentId, role, startsAt, messages }) => {
            const name = applicationName(role, startsAt);
            const last = messages.at(-1);
            return (
              <MessageRow
                key={assignmentId}
                id={`messages-${assignmentId}`}
                title={name}
                about={last ? `${last.fromCandidate ? "You wrote" : `${last.by} replied`} on ${messageDay(last.at)}` : ""}
                onOpen={() => setOpen({ assignmentId, about: name })}
              />
            );
          })}
        </ul>
      ) : (
        <div role="alert" className="mt-2"><p className="text-destructive">{error}</p><Button variant="outline" className="mt-3 h-10" onClick={() => void loadMyMessages(true)}>Try again</Button></div>
      )}
      {open ? <MyMessagePanel assignmentId={open.assignmentId} about={open.about} returnTo={`messages-${open.assignmentId}`} onClose={() => setOpen(null)} /> : null}
    </BriefCard>
  );
}
